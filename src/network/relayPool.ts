import { finalizeEvent, verifyEvent } from 'nostr-tools/pure';
import { randomId } from '../crypto/encoding';
import {
  createEphemeralIdentity,
  DEFAULT_RELAYS,
  type EphemeralIdentity,
  type NostrFilter,
  type RelayStatus,
  type RelayTransport,
  type SignedNostrEvent,
} from './transport';

interface ActiveSubscription {
  id: string;
  filter: NostrFilter;
  onEvent: (ev: SignedNostrEvent) => void;
  seenIds: Set<string>;
}

interface RelaySlot {
  url: string;
  custom: boolean;
  ws: WebSocket | null;
  status: RelayStatus;
  reconnectAttempts: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  connectStartedAt: number;
  closedIntentionally: boolean;
}

const MAX_DEDUP_IDS = 2500;
const BASE_BACKOFF_MS = 1500;
const MAX_BACKOFF_MS = 30_000;

export function normalizeRelayUrl(raw: string): string {
  const trimmed = raw.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Geçersiz WebSocket adresi');
  }
  if (parsed.protocol !== 'wss:' && parsed.protocol !== 'ws:') {
    throw new Error('Yalnızca wss:// adresleri desteklenir');
  }
  if (parsed.protocol === 'ws:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
    throw new Error('Güvenlik gereği yalnızca şifreli wss:// relay adresleri kabul edilir');
  }
  return parsed.toString().replace(/\/$/, '');
}

export class NostrRelayPool implements RelayTransport {
  private _identity: EphemeralIdentity;
  private readonly relays = new Map<string, RelaySlot>();
  private readonly subscriptions = new Map<string, ActiveSubscription>();
  private readonly statusListeners = new Set<(statuses: RelayStatus[]) => void>();
  private readonly pendingPublishTimestamps = new Map<string, number>();
  private active = false;

  constructor(initialRelays: readonly string[] = DEFAULT_RELAYS) {
    this._identity = createEphemeralIdentity();
    for (const url of initialRelays) {
      this.registerSlot(url, false);
    }
  }

  get identity(): EphemeralIdentity {
    return this._identity;
  }

  rotateIdentity(): EphemeralIdentity {
    this._identity.wipe();
    this._identity = createEphemeralIdentity();
    return this._identity;
  }

  private registerSlot(url: string, custom: boolean): RelaySlot {
    const normalized = normalizeRelayUrl(url);
    const existing = this.relays.get(normalized);
    if (existing) return existing;

    const slot: RelaySlot = {
      url: normalized,
      custom,
      ws: null,
      status: {
        url: normalized,
        state: 'disconnected',
        latencyMs: null,
        custom,
      },
      reconnectAttempts: 0,
      reconnectTimer: null,
      connectStartedAt: 0,
      closedIntentionally: false,
    };
    this.relays.set(normalized, slot);
    return slot;
  }

  connect(): void {
    this.active = true;
    for (const slot of this.relays.values()) {
      slot.closedIntentionally = false;
      if (!slot.ws || slot.ws.readyState === WebSocket.CLOSED) {
        this.openSocket(slot);
      }
    }
    this.emitStatuses();
  }

  addRelay(rawUrl: string): void {
    const slot = this.registerSlot(rawUrl, true);
    slot.closedIntentionally = false;
    if (this.active) {
      this.openSocket(slot);
    }
    this.emitStatuses();
  }

  removeRelay(rawUrl: string): void {
    const normalized = rawUrl.trim().replace(/\/$/, '');
    const slot = this.relays.get(normalized);
    if (!slot) return;
    slot.closedIntentionally = true;
    if (slot.reconnectTimer) {
      clearTimeout(slot.reconnectTimer);
      slot.reconnectTimer = null;
    }
    try {
      slot.ws?.close();
    } catch {
      // ignore close errors
    }
    slot.ws = null;
    this.relays.delete(normalized);
    this.emitStatuses();
  }

  getStatuses(): RelayStatus[] {
    return Array.from(this.relays.values()).map((s) => ({ ...s.status }));
  }

  onStatusChange(listener: (statuses: RelayStatus[]) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.getStatuses());
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private emitStatuses(): void {
    const snapshot = this.getStatuses();
    for (const listener of this.statusListeners) {
      try {
        listener(snapshot);
      } catch {
        // isolate UI listener errors
      }
    }
  }

  private openSocket(slot: RelaySlot): void {
    if (slot.reconnectTimer) {
      clearTimeout(slot.reconnectTimer);
      slot.reconnectTimer = null;
    }

    slot.connectStartedAt = Date.now();
    slot.status = { ...slot.status, state: 'connecting', lastError: undefined };
    this.emitStatuses();

    let ws: WebSocket;
    try {
      ws = new WebSocket(slot.url);
    } catch (err) {
      slot.status = {
        ...slot.status,
        state: 'error',
        lastError: err instanceof Error ? err.message : 'Bağlantı başlatılamadı',
      };
      this.emitStatuses();
      this.scheduleReconnect(slot);
      return;
    }

    slot.ws = ws;

    ws.onopen = () => {
      if (slot.ws !== ws) return;
      slot.reconnectAttempts = 0;
      slot.status = {
        ...slot.status,
        state: 'connected',
        latencyMs: Math.max(1, Date.now() - slot.connectStartedAt),
        lastError: undefined,
      };
      this.emitStatuses();

      // Re-attach all active subscriptions on this relay
      for (const sub of this.subscriptions.values()) {
        this.sendRaw(ws, ['REQ', sub.id, sub.filter]);
      }
    };

    ws.onmessage = (event) => {
      if (slot.ws !== ws || typeof event.data !== 'string') return;
      this.handleRelayFrame(slot, event.data);
    };

    ws.onerror = () => {
      if (slot.ws !== ws) return;
      slot.status = { ...slot.status, state: 'error', lastError: 'Bağlantı hatası' };
      this.emitStatuses();
    };

    ws.onclose = () => {
      if (slot.ws !== ws) return;
      slot.ws = null;
      if (slot.status.state !== 'error') {
        slot.status = { ...slot.status, state: 'disconnected' };
      }
      this.emitStatuses();
      if (this.active && !slot.closedIntentionally) {
        this.scheduleReconnect(slot);
      }
    };
  }

  private scheduleReconnect(slot: RelaySlot): void {
    if (slot.reconnectTimer || slot.closedIntentionally || !this.active) return;
    const delay = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, slot.reconnectAttempts));
    slot.reconnectAttempts = Math.min(slot.reconnectAttempts + 1, 6);
    slot.reconnectTimer = setTimeout(() => {
      slot.reconnectTimer = null;
      if (this.active && !slot.closedIntentionally && this.relays.has(slot.url)) {
        this.openSocket(slot);
      }
    }, delay);
  }

  private handleRelayFrame(slot: RelaySlot, rawData: string): void {
    let frame: unknown;
    try {
      frame = JSON.parse(rawData);
    } catch {
      return;
    }
    if (!Array.isArray(frame) || typeof frame[0] !== 'string') return;

    const frameType = frame[0];
    if (frameType === 'EVENT' && typeof frame[1] === 'string' && frame[2]) {
      const subId = frame[1];
      const sub = this.subscriptions.get(subId);
      if (!sub) return;

      const ev = frame[2] as SignedNostrEvent;
      if (!ev || typeof ev.id !== 'string' || typeof ev.sig !== 'string') return;

      if (sub.seenIds.has(ev.id)) return;
      try {
        if (!verifyEvent(ev)) return;
      } catch {
        return;
      }

      this.rememberSubEventId(sub, ev.id);
      sub.onEvent(ev);
    } else if (frameType === 'OK' && typeof frame[1] === 'string') {
      const evId = frame[1];
      const sentAt = this.pendingPublishTimestamps.get(evId);
      if (sentAt) {
        slot.status = { ...slot.status, latencyMs: Math.max(1, Date.now() - sentAt) };
        this.emitStatuses();
      }
    }
  }

  private rememberSubEventId(sub: ActiveSubscription, id: string): void {
    sub.seenIds.add(id);
    if (sub.seenIds.size > MAX_DEDUP_IDS) {
      const oldest = sub.seenIds.values().next().value;
      if (oldest) sub.seenIds.delete(oldest);
    }
  }

  private sendRaw(ws: WebSocket | null, payload: unknown[]): boolean {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  subscribe(filter: NostrFilter, onEvent: (ev: SignedNostrEvent) => void): () => void {
    if (!this.active) {
      this.connect();
    }
    const id = `sub_${randomId(8)}`;
    const sub: ActiveSubscription = { id, filter, onEvent, seenIds: new Set<string>() };
    this.subscriptions.set(id, sub);

    for (const slot of this.relays.values()) {
      this.sendRaw(slot.ws, ['REQ', id, filter]);
    }

    return () => {
      if (!this.subscriptions.has(id)) return;
      this.subscriptions.delete(id);
      for (const slot of this.relays.values()) {
        this.sendRaw(slot.ws, ['CLOSE', id]);
      }
    };
  }

  prepareSignedEvent(kind: number, tags: string[][], content: string): SignedNostrEvent {
    return finalizeEvent(
      {
        kind,
        created_at: Math.floor(Date.now() / 1000),
        tags,
        content,
      },
      this._identity.secretKey
    ) as SignedNostrEvent;
  }

  /**
   * Synchronously sends a pre-signed event over every open WebSocket.
   * Used during pagehide/beforeunload when async Web Crypto calls cannot complete.
   */
  publishPreparedSync(signed: SignedNostrEvent): void {
    for (const slot of this.relays.values()) {
      this.sendRaw(slot.ws, ['EVENT', signed]);
    }
  }

  async publish(kind: number, tags: string[][], content: string): Promise<SignedNostrEvent> {
    if (!this.active) {
      this.connect();
    }

    const signed = this.prepareSignedEvent(kind, tags, content);
    this.pendingPublishTimestamps.set(signed.id, Date.now());
    setTimeout(() => this.pendingPublishTimestamps.delete(signed.id), 10_000);

    let sentCount = 0;
    for (const slot of this.relays.values()) {
      if (this.sendRaw(slot.ws, ['EVENT', signed])) {
        sentCount++;
      }
    }

    // If no relay was open yet, wait briefly for at least one socket to open and retry once
    if (sentCount === 0) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      for (const slot of this.relays.values()) {
        if (this.sendRaw(slot.ws, ['EVENT', signed])) {
          sentCount++;
        }
      }
    }

    return signed;
  }

  disconnectAll(): void {
    this.active = false;
    for (const slot of this.relays.values()) {
      slot.closedIntentionally = true;
      if (slot.reconnectTimer) {
        clearTimeout(slot.reconnectTimer);
        slot.reconnectTimer = null;
      }
      if (slot.ws && slot.ws.readyState === WebSocket.OPEN) {
        for (const subId of this.subscriptions.keys()) {
          this.sendRaw(slot.ws, ['CLOSE', subId]);
        }
      }
      try {
        slot.ws?.close();
      } catch {
        // ignore
      }
      slot.ws = null;
      slot.status = { ...slot.status, state: 'disconnected', latencyMs: null };
    }
    this.subscriptions.clear();
    this.pendingPublishTimestamps.clear();
    this.emitStatuses();
  }
}
