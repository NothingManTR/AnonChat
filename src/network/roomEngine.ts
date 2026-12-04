import { decryptJson, encryptJson, type RoomKeyMaterial } from '../crypto/e2ee';
import { randomId } from '../crypto/encoding';
import { FileReassembler, type PreparedFile } from '../protocol/media';
import { IncomingRateLimiter } from '../protocol/spamGuard';
import {
  EVENT_TIME_SKEW_SEC,
  NOSTR_KIND_PUBLIC_CHAT,
  NOSTR_KIND_ROOM,
  PUBLIC_ROOM_FIXED_TTL,
  parseWireMessage,
  resolveEffectiveTtl,
  sanitizeExcerpt,
  sanitizeNickname,
  type ReplyPreview,
  type RoomMode,
  type TtlOption,
  type VoiceSignalWireMessage,
  type WireMessage,
} from '../protocol/types';
import type { RelayTransport, SignedNostrEvent } from './transport';

export interface AttachmentData {
  fileId: string;
  name: string;
  mime: string;
  size: number;
  isImage: boolean;
  exifStripped: boolean;
  objectUrl: string | null;
  bytes: Uint8Array;
}

export interface ChatMessage {
  id: string;
  kind: 'text' | 'file' | 'system';
  senderPubkey: string;
  senderName: string;
  isSelf: boolean;
  text: string;
  replyTo?: ReplyPreview;
  attachment?: AttachmentData;
  ts: number;
  ttl: TtlOption;
  expiresAt: number | null;
}

export interface PeerInfo {
  pubkey: string;
  name: string;
  lastSeen: number;
}

export interface VoicePeerSummary {
  pubkey: string;
  name: string;
  muted: boolean;
  lastSeen: number;
}

export interface VoiceSignalHandlers {
  onVoiceState: (pubkey: string, name: string, active: boolean, muted: boolean) => void;
  onVoiceSignal: (fromPubkey: string, signal: VoiceSignalWireMessage) => void;
}

export interface IncomingTransferProgress {
  fileId: string;
  name: string;
  senderName: string;
  progress: number;
}

export interface RoomSnapshot {
  mode: RoomMode;
  label: string;
  sasDisplay: string;
  sasEmojis: string[];
  sasHex: string;
  roomTagShort: string;
  messages: ChatMessage[];
  peers: PeerInfo[];
  voicePeers: VoicePeerSummary[];
  typingNames: string[];
  incomingTransfers: IncomingTransferProgress[];
  peerLeft: boolean;
}

export interface RoomEngineConfig {
  transport: RelayTransport;
  material: RoomKeyMaterial;
  mode: RoomMode;
  label: string;
  nickname: string;
  chunkDelayMs?: number;
  presenceIntervalMs?: number;
  peerTimeoutMs?: number;
  voiceHeartbeatIntervalMs?: number;
  voicePeerTimeoutMs?: number;
  ttlSweepIntervalMs?: number;
  onHandshakeAck?: (matchId: string, senderPubkey: string, senderName: string) => void;
  onPeerJoined?: (peerName: string, pubkey: string) => void;
  formatJoinNotice?: (senderName: string) => string;
  formatLeaveNotice?: (isRandom: boolean, senderName: string) => string;
}

const MAX_MESSAGES_IN_RAM = 300;
const TYPING_TIMEOUT_MS = 4500;

function createBlobUrlSafe(bytes: Uint8Array, mime: string): string | null {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function' || typeof Blob === 'undefined') {
    return null;
  }
  const owned = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  owned.set(bytes);
  return URL.createObjectURL(new Blob([owned], { type: mime }));
}

function revokeBlobUrlSafe(url: string | null | undefined): void {
  if (!url) return;
  if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
}

export class RoomEngine {
  private readonly transport: RelayTransport;
  private readonly material: RoomKeyMaterial;
  private readonly mode: RoomMode;
  private readonly label: string;
  private nickname: string;
  private readonly chunkDelayMs: number;
  private readonly peerTimeoutMs: number;
  private readonly voicePeerTimeoutMs: number;
  private readonly onHandshakeAck?: (matchId: string, senderPubkey: string, senderName: string) => void;
  private readonly onPeerJoined?: (peerName: string, pubkey: string) => void;
  private readonly formatJoinNotice: (senderName: string) => string;
  private readonly formatLeaveNotice: (isRandom: boolean, senderName: string) => string;

  private readonly reassembler = new FileReassembler();
  private readonly incomingLimiter = new IncomingRateLimiter(10_000, 8);
  private readonly messages: ChatMessage[] = [];
  private readonly seenMessageIds = new Set<string>();
  private readonly seenEverPeers = new Set<string>();
  private readonly peers = new Map<string, PeerInfo>();
  private readonly voicePeers = new Map<string, VoicePeerSummary>();
  private readonly typingPeers = new Map<string, { name: string; until: number }>();
  private readonly incomingTransfers = new Map<string, IncomingTransferProgress>();
  private readonly listeners = new Set<(snapshot: RoomSnapshot) => void>();

  private voiceHandlers: VoiceSignalHandlers | null = null;
  private localVoiceActive = false;
  private localVoiceMuted = false;
  private preparedLeaveEvent: SignedNostrEvent | null = null;
  private leaveSent = false;

  private unsubscribeRelay: (() => void) | null = null;
  private unsubscribePublicHistory: (() => void) | null = null;
  private removeVisibilityListener: (() => void) | null = null;
  private presenceTimer: ReturnType<typeof setInterval> | null = null;
  private voiceHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private sweepTimer: ReturnType<typeof setInterval> | null = null;
  private readonly startedAt = Date.now();
  private lastTypingSentAt = 0;
  private peerLeft = false;
  private destroyed = false;

  constructor(config: RoomEngineConfig) {
    this.transport = config.transport;
    this.material = config.material;
    this.mode = config.mode;
    this.label = config.label;
    this.nickname = sanitizeNickname(config.nickname);
    this.chunkDelayMs = config.chunkDelayMs ?? 60;
    this.peerTimeoutMs = config.peerTimeoutMs ?? 22_000;
    this.voicePeerTimeoutMs = config.voicePeerTimeoutMs ?? 15_000;
    this.onHandshakeAck = config.onHandshakeAck;
    this.onPeerJoined = config.onPeerJoined;
    this.formatJoinNotice = config.formatJoinNotice ?? ((name) => `${name} joined the room.`);
    this.formatLeaveNotice =
      config.formatLeaveNotice ??
      ((isRandom, name) =>
        isRandom ? `${name} left the chat. You can match with someone new.` : `${name} left the room.`);

    const presenceIntervalMs = config.presenceIntervalMs ?? 8_000;
    const voiceHeartbeatIntervalMs = config.voiceHeartbeatIntervalMs ?? 6_000;
    const ttlSweepIntervalMs = config.ttlSweepIntervalMs ?? 1000;

    this.start(presenceIntervalMs, voiceHeartbeatIntervalMs, ttlSweepIntervalMs);
  }

  private aadFor(pubkey: string, kind: number = NOSTR_KIND_ROOM): string {
    return `${this.material.roomTag}:${pubkey}:${kind}`;
  }

  private start(
    presenceIntervalMs: number,
    voiceHeartbeatIntervalMs: number,
    ttlSweepIntervalMs: number
  ): void {
    this.unsubscribeRelay = this.transport.subscribe(
      {
        kinds: [NOSTR_KIND_ROOM],
        '#t': [this.material.roomTag],
      },
      (ev) => {
        void this.handleIncomingEvent(ev);
      }
    );

    // Public rooms also subscribe to rolling 5-minute NIP-40 expiring chat events
    // so joining or re-entering within 5 minutes preserves the active conversation window.
    if (this.mode === 'public') {
      const sinceSec = Math.floor(Date.now() / 1000) - PUBLIC_ROOM_FIXED_TTL;
      this.unsubscribePublicHistory = this.transport.subscribe(
        {
          kinds: [NOSTR_KIND_PUBLIC_CHAT],
          '#t': [this.material.roomTag],
          since: sinceSec,
        },
        (ev) => {
          void this.handleIncomingEvent(ev);
        }
      );
    }

    // Announce presence right away and periodically; also keep a fresh pre-signed leave event in RAM
    void this.sendWire({
      type: 'presence',
      senderName: this.nickname,
      inVoice: this.localVoiceActive,
      ts: Date.now(),
    });
    void this.refreshPreparedLeaveEvent();
    this.presenceTimer = setInterval(() => {
      if (this.destroyed) return;
      void this.sendWire({
        type: 'presence',
        senderName: this.nickname,
        inVoice: this.localVoiceActive,
        ts: Date.now(),
      });
      void this.refreshPreparedLeaveEvent();
    }, presenceIntervalMs);

    // Dedicated fast voice heartbeat (6s) so ghost voice indicators expire rapidly (15s)
    this.voiceHeartbeatTimer = setInterval(() => {
      if (this.destroyed || !this.localVoiceActive) return;
      void this.sendWire({
        type: 'voice_state',
        active: true,
        muted: this.localVoiceMuted,
        senderName: this.nickname,
        ts: Date.now(),
      });
    }, voiceHeartbeatIntervalMs);

    this.sweepTimer = setInterval(() => {
      if (this.destroyed) return;
      this.sweepTimers();
    }, ttlSweepIntervalMs);

    // When returning to a mobile/background tab, immediately resync presence so counts converge fast
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      const onVisibilityChange = () => {
        if (this.destroyed || document.visibilityState !== 'visible') return;
        this.sweepTimers();
        void this.sendWire({
          type: 'presence',
          senderName: this.nickname,
          inVoice: this.localVoiceActive,
          ts: Date.now(),
        });
        if (this.localVoiceActive) {
          void this.sendWire({
            type: 'voice_state',
            active: true,
            muted: this.localVoiceMuted,
            senderName: this.nickname,
            ts: Date.now(),
          });
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);
      this.removeVisibilityListener = () => {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      };
    }
  }

  get selfPubkey(): string {
    return this.transport.identity.publicKey;
  }

  get currentNickname(): string {
    return this.nickname;
  }

  evictVoicePeer(pubkey: string): void {
    if (this.voicePeers.delete(pubkey)) {
      this.emit();
    }
  }

  registerVoiceHandlers(handlers: VoiceSignalHandlers | null): void {
    this.voiceHandlers = handlers;
  }

  async sendVoiceState(active: boolean, muted: boolean): Promise<void> {
    this.localVoiceActive = active;
    this.localVoiceMuted = muted;
    if (this.destroyed) return;
    await this.sendWire({
      type: 'voice_state',
      active,
      muted,
      senderName: this.nickname,
      ts: Date.now(),
    });
  }

  async sendVoiceSignal(
    toPubkey: string,
    signalType: 'offer' | 'answer' | 'ice',
    data: { sdp?: string; candidate?: VoiceSignalWireMessage['candidate'] }
  ): Promise<void> {
    if (this.destroyed) return;
    await this.sendWire({
      type: 'voice_signal',
      toPubkey,
      signalType,
      sdp: data.sdp,
      candidate: data.candidate,
      ts: Date.now(),
    });
  }

  private async refreshPreparedLeaveEvent(): Promise<void> {
    if (this.destroyed) return;
    try {
      const payload: WireMessage = {
        type: 'leave',
        senderName: this.nickname,
        ts: Date.now(),
      };
      const aad = this.aadFor(this.transport.identity.publicKey, NOSTR_KIND_ROOM);
      const encrypted = await encryptJson(this.material.encKey, payload, aad);
      if (this.destroyed) return;
      this.preparedLeaveEvent = this.transport.prepareSignedEvent(
        NOSTR_KIND_ROOM,
        [['t', this.material.roomTag]],
        encrypted
      );
    } catch {
      // ignore if destroyed mid-encryption
    }
  }

  /**
   * Synchronously sends the pre-encrypted, pre-signed leave event over open WebSockets.
   * Guarantees peers see "<name> left the room" even on browser Back button or tab close.
   */
  sendLeaveSync(): void {
    if (this.leaveSent || !this.preparedLeaveEvent) return;
    this.leaveSent = true;
    try {
      this.transport.publishPreparedSync(this.preparedLeaveEvent);
    } catch {
      // best-effort synchronous leave
    }
  }

  setNickname(raw: string): void {
    this.nickname = sanitizeNickname(raw);
    if (!this.destroyed) {
      void this.sendWire({ type: 'presence', senderName: this.nickname, ts: Date.now() });
      void this.refreshPreparedLeaveEvent();
    }
  }

  onChange(listener: (snapshot: RoomSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): RoomSnapshot {
    const now = Date.now();
    const typingNames: string[] = [];
    for (const [pk, info] of this.typingPeers) {
      if (info.until > now) {
        typingNames.push(info.name);
      } else {
        this.typingPeers.delete(pk);
      }
    }

    return {
      mode: this.mode,
      label: this.label,
      sasDisplay: this.material.sas.display,
      sasEmojis: [...this.material.sas.emojis],
      sasHex: this.material.sas.hex,
      roomTagShort: this.material.roomTag.slice(0, 10),
      messages: [...this.messages],
      peers: Array.from(this.peers.values()),
      voicePeers: Array.from(this.voicePeers.values()),
      typingNames,
      incomingTransfers: Array.from(this.incomingTransfers.values()),
      peerLeft: this.peerLeft,
    };
  }

  private emit(): void {
    if (this.destroyed) return;
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      try {
        listener(snap);
      } catch {
        // isolate UI errors
      }
    }
  }

  private pushMessage(msg: ChatMessage): void {
    if (this.seenMessageIds.has(msg.id)) return;
    this.seenMessageIds.add(msg.id);

    // Keep messages sorted chronologically (handles out-of-order 5-min public history backfill)
    if (this.messages.length === 0 || this.messages[this.messages.length - 1].ts <= msg.ts) {
      this.messages.push(msg);
    } else {
      let idx = this.messages.length;
      while (idx > 0 && this.messages[idx - 1].ts > msg.ts) {
        idx--;
      }
      this.messages.splice(idx, 0, msg);
    }

    while (this.messages.length > MAX_MESSAGES_IN_RAM) {
      const evicted = this.messages.shift();
      if (evicted?.attachment) {
        revokeBlobUrlSafe(evicted.attachment.objectUrl);
        evicted.attachment.bytes.fill(0);
      }
    }
    this.emit();
  }

  addSystemNotice(text: string): void {
    this.pushMessage({
      id: `sys_${randomId(8)}`,
      kind: 'system',
      senderPubkey: 'system',
      senderName: 'Sistem',
      isSelf: false,
      text,
      ts: Date.now(),
      ttl: 0,
      expiresAt: null,
    });
  }

  private async sendWire(payload: WireMessage): Promise<void> {
    if (this.destroyed) return;
    const isPublicChat = this.mode === 'public' && payload.type === 'chat';
    const kind = isPublicChat ? NOSTR_KIND_PUBLIC_CHAT : NOSTR_KIND_ROOM;
    const aad = this.aadFor(this.transport.identity.publicKey, kind);
    const encrypted = await encryptJson(this.material.encKey, payload, aad);
    const tags: string[][] = [['t', this.material.roomTag]];
    if (isPublicChat) {
      const expSec = Math.floor(Date.now() / 1000) + PUBLIC_ROOM_FIXED_TTL;
      tags.push(['expiration', String(expSec)]);
    }
    await this.transport.publish(kind, tags, encrypted);
  }

  async sendText(rawText: string, ttl: TtlOption = 0, replyTo?: ReplyPreview): Promise<void> {
    const text = rawText.trim();
    if (!text || this.destroyed) return;
    const now = Date.now();
    const id = randomId(12);
    const effectiveTtl = resolveEffectiveTtl(this.mode, ttl);
    const cleanReply: ReplyPreview | undefined = replyTo
      ? {
          id: replyTo.id,
          senderName: sanitizeNickname(replyTo.senderName),
          excerpt: sanitizeExcerpt(replyTo.excerpt),
        }
      : undefined;

    this.pushMessage({
      id,
      kind: 'text',
      senderPubkey: this.transport.identity.publicKey,
      senderName: this.nickname,
      isSelf: true,
      text,
      replyTo: cleanReply,
      ts: now,
      ttl: effectiveTtl,
      expiresAt: effectiveTtl > 0 ? now + effectiveTtl * 1000 : null,
    });

    await this.sendWire({
      type: 'chat',
      id,
      text,
      senderName: this.nickname,
      ttl: effectiveTtl,
      replyTo: cleanReply,
      ts: now,
    });
  }

  async sendFile(prepared: PreparedFile, ttl: TtlOption = 0): Promise<void> {
    if (this.destroyed) return;
    const now = Date.now();
    const id = randomId(12);
    const fileId = randomId(10);
    const isImage = prepared.mime.startsWith('image/');
    const effectiveTtl = resolveEffectiveTtl(this.mode, ttl);

    const copyBytes = new Uint8Array(new ArrayBuffer(prepared.bytes.byteLength));
    copyBytes.set(prepared.bytes);
    const objectUrl = createBlobUrlSafe(copyBytes, prepared.mime);

    this.pushMessage({
      id,
      kind: 'file',
      senderPubkey: this.transport.identity.publicKey,
      senderName: this.nickname,
      isSelf: true,
      text: prepared.name,
      attachment: {
        fileId,
        name: prepared.name,
        mime: prepared.mime,
        size: prepared.bytes.byteLength,
        isImage,
        exifStripped: prepared.exifStripped,
        objectUrl,
        bytes: copyBytes,
      },
      ts: now,
      ttl: effectiveTtl,
      expiresAt: effectiveTtl > 0 ? now + effectiveTtl * 1000 : null,
    });

    await this.sendWire({
      type: 'file_meta',
      id,
      fileId,
      name: prepared.name,
      mime: prepared.mime,
      totalSize: prepared.bytes.byteLength,
      totalChunks: prepared.chunks.length,
      sha256: prepared.sha256,
      exifStripped: prepared.exifStripped,
      senderName: this.nickname,
      ttl: effectiveTtl,
      ts: now,
    });

    for (let i = 0; i < prepared.chunks.length; i++) {
      if (this.destroyed) break;
      await this.sendWire({
        type: 'file_chunk',
        fileId,
        index: i,
        data: prepared.chunks[i],
        ts: Date.now(),
      });
      if (this.chunkDelayMs > 0 && i < prepared.chunks.length - 1) {
        await new Promise((r) => setTimeout(r, this.chunkDelayMs));
      }
    }
  }

  sendTyping(isTyping: boolean): void {
    if (this.destroyed) return;
    const now = Date.now();
    if (isTyping && now - this.lastTypingSentAt < 2000) return;
    this.lastTypingSentAt = now;
    void this.sendWire({
      type: 'typing',
      senderName: this.nickname,
      isTyping,
      ts: now,
    });
  }

  async sendHandshakeAck(matchId: string): Promise<void> {
    if (this.destroyed) return;
    await this.sendWire({
      type: 'handshake_ack',
      matchId,
      senderName: this.nickname,
      ts: Date.now(),
    });
  }

  private async handleIncomingEvent(ev: SignedNostrEvent): Promise<void> {
    if (this.destroyed) return;
    if (ev.pubkey === this.transport.identity.publicKey) return;

    const isPublicHistoryEvent = this.mode === 'public' && ev.kind === NOSTR_KIND_PUBLIC_CHAT;
    const nowSec = Math.floor(Date.now() / 1000);
    if (isPublicHistoryEvent) {
      // Allow up to PUBLIC_ROOM_FIXED_TTL (5 min) rolling history; reject far-future timestamps
      if (ev.created_at < nowSec - PUBLIC_ROOM_FIXED_TTL || ev.created_at > nowSec + EVENT_TIME_SKEW_SEC) {
        return;
      }
    } else if (Math.abs(nowSec - ev.created_at) > EVENT_TIME_SKEW_SEC) {
      return;
    }

    let decoded: unknown;
    try {
      decoded = await decryptJson(this.material.encKey, ev.content, this.aadFor(ev.pubkey, ev.kind));
    } catch {
      // Event either belongs to a different passphrase or tampered AAD — silently drop
      return;
    }

    const msg = parseWireMessage(decoded);
    if (!msg) return;
    if (isPublicHistoryEvent && msg.type !== 'chat') return;

    const now = Date.now();

    switch (msg.type) {
      case 'presence': {
        const existed = this.peers.has(ev.pubkey);
        const isFirstEver = !this.seenEverPeers.has(ev.pubkey);
        this.seenEverPeers.add(ev.pubkey);
        this.peers.set(ev.pubkey, { pubkey: ev.pubkey, name: msg.senderName, lastSeen: now });
        // Immediately clear ghost voice status if peer's presence says they are no longer in voice
        if (msg.inVoice === false && this.voicePeers.delete(ev.pubkey)) {
          this.voiceHandlers?.onVoiceState(ev.pubkey, msg.senderName, false, false);
        }
        if (!existed) {
          // Reply with our own presence (and voice state if active) so newly joined peer immediately sees us
          void this.sendWire({
            type: 'presence',
            senderName: this.nickname,
            inVoice: this.localVoiceActive,
            ts: now,
          });
          if (this.localVoiceActive) {
            void this.sendWire({
              type: 'voice_state',
              active: true,
              muted: this.localVoiceMuted,
              senderName: this.nickname,
              ts: now,
            });
          }
        }
        if (isFirstEver && this.mode === 'private') {
          this.addSystemNotice(this.formatJoinNotice(msg.senderName));
          this.onPeerJoined?.(msg.senderName, ev.pubkey);
        }
        this.emit();
        break;
      }

      case 'leave': {
        this.peers.delete(ev.pubkey);
        this.typingPeers.delete(ev.pubkey);
        if (this.voicePeers.delete(ev.pubkey)) {
          this.voiceHandlers?.onVoiceState(ev.pubkey, msg.senderName, false, false);
        }
        if (this.mode === 'random') {
          this.peerLeft = true;
          this.addSystemNotice(this.formatLeaveNotice(true, msg.senderName));
        } else {
          this.addSystemNotice(this.formatLeaveNotice(false, msg.senderName));
        }
        this.emit();
        break;
      }

      case 'typing': {
        this.peers.set(ev.pubkey, { pubkey: ev.pubkey, name: msg.senderName, lastSeen: now });
        if (msg.isTyping) {
          this.typingPeers.set(ev.pubkey, { name: msg.senderName, until: now + TYPING_TIMEOUT_MS });
        } else {
          this.typingPeers.delete(ev.pubkey);
        }
        this.emit();
        break;
      }

      case 'handshake_ack': {
        this.peers.set(ev.pubkey, { pubkey: ev.pubkey, name: msg.senderName, lastSeen: now });
        this.onHandshakeAck?.(msg.matchId, ev.pubkey, msg.senderName);
        this.emit();
        break;
      }

      case 'chat': {
        const effectiveTtl = resolveEffectiveTtl(this.mode, msg.ttl);
        const eventMs = Math.min(now, ev.created_at * 1000);
        const msgTs = isPublicHistoryEvent ? eventMs : now;
        const expiresAt = effectiveTtl > 0 ? msgTs + effectiveTtl * 1000 : null;
        if (expiresAt !== null && now >= expiresAt) {
          return;
        }
        // Apply defensive incoming rate limit to live messages (never throttle legitimate 5-min history backfill)
        const isLiveEvent = !isPublicHistoryEvent || now - eventMs < 15_000;
        if (isLiveEvent && !this.incomingLimiter.allow(ev.pubkey, now)) {
          return;
        }
        // Never let replayed 5-min public history events (kind 1421) insert departed/refreshed
        // tabs into the live peer list; ephemeral presence (kind 21421) is the source of truth.
        if (!isPublicHistoryEvent) {
          this.peers.set(ev.pubkey, { pubkey: ev.pubkey, name: msg.senderName, lastSeen: now });
        } else if (this.peers.has(ev.pubkey) && eventMs >= this.startedAt) {
          this.peers.set(ev.pubkey, { pubkey: ev.pubkey, name: msg.senderName, lastSeen: now });
        }
        this.typingPeers.delete(ev.pubkey);
        this.pushMessage({
          id: msg.id,
          kind: 'text',
          senderPubkey: ev.pubkey,
          senderName: msg.senderName,
          isSelf: false,
          text: msg.text,
          replyTo: msg.replyTo,
          ts: msgTs,
          ttl: effectiveTtl,
          expiresAt,
        });
        break;
      }

      case 'voice_state': {
        // Reject stale voice_state events (>20s old) so delayed relay frames never create ghost voice peers
        if (Math.abs(nowSec - ev.created_at) > 20) return;
        this.peers.set(ev.pubkey, { pubkey: ev.pubkey, name: msg.senderName, lastSeen: now });
        if (msg.active) {
          this.voicePeers.set(ev.pubkey, {
            pubkey: ev.pubkey,
            name: msg.senderName,
            muted: msg.muted,
            lastSeen: now,
          });
        } else {
          this.voicePeers.delete(ev.pubkey);
        }
        this.voiceHandlers?.onVoiceState(ev.pubkey, msg.senderName, msg.active, msg.muted);
        this.emit();
        break;
      }

      case 'voice_signal': {
        if (msg.toPubkey !== this.transport.identity.publicKey) return;
        this.voiceHandlers?.onVoiceSignal(ev.pubkey, msg);
        break;
      }

      case 'file_meta': {
        this.peers.set(ev.pubkey, { pubkey: ev.pubkey, name: msg.senderName, lastSeen: now });
        this.incomingTransfers.set(msg.fileId, {
          fileId: msg.fileId,
          name: msg.name,
          senderName: msg.senderName,
          progress: 0,
        });
        this.emit();
        try {
          const res = await this.reassembler.addMeta(ev.pubkey, msg, now);
          this.handleReassemblyResult(msg.fileId, res);
        } catch {
          this.incomingTransfers.delete(msg.fileId);
          this.emit();
        }
        break;
      }

      case 'file_chunk': {
        try {
          const res = await this.reassembler.addChunk(ev.pubkey, msg, now);
          this.handleReassemblyResult(msg.fileId, res);
        } catch {
          this.incomingTransfers.delete(msg.fileId);
          this.emit();
        }
        break;
      }
    }
  }

  private handleReassemblyResult(
    fileId: string,
    res: { progress: number; completed: { meta: Extract<WireMessage, { type: 'file_meta' }>; senderPubkey: string; bytes: Uint8Array } | null }
  ): void {
    if (res.completed) {
      this.incomingTransfers.delete(fileId);
      const { meta, senderPubkey, bytes } = res.completed;
      const now = Date.now();
      const effectiveTtl = resolveEffectiveTtl(this.mode, meta.ttl);
      const objectUrl = createBlobUrlSafe(bytes, meta.mime);
      this.pushMessage({
        id: meta.id,
        kind: 'file',
        senderPubkey,
        senderName: meta.senderName,
        isSelf: false,
        text: meta.name,
        attachment: {
          fileId: meta.fileId,
          name: meta.name,
          mime: meta.mime,
          size: bytes.byteLength,
          isImage: meta.mime.startsWith('image/'),
          exifStripped: meta.exifStripped,
          objectUrl,
          bytes,
        },
        ts: now,
        ttl: effectiveTtl,
        expiresAt: effectiveTtl > 0 ? now + effectiveTtl * 1000 : null,
      });
    } else {
      const existing = this.incomingTransfers.get(fileId);
      if (existing) {
        existing.progress = res.progress;
        this.emit();
      }
    }
  }

  sweepTimers(now = Date.now()): void {
    let changed = false;

    // 1. Purge expired TTL messages & revoke their RAM blob URLs
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const m = this.messages[i];
      if (m.expiresAt !== null && now >= m.expiresAt) {
        if (m.attachment) {
          revokeBlobUrlSafe(m.attachment.objectUrl);
          m.attachment.bytes.fill(0);
        }
        this.messages.splice(i, 1);
        changed = true;
      }
    }

    // 2. Evict stale peers & voice peers
    for (const [pk, peer] of this.peers) {
      if (now - peer.lastSeen > this.peerTimeoutMs) {
        this.peers.delete(pk);
        changed = true;
      }
    }
    for (const [pk, vp] of this.voicePeers) {
      if (now - vp.lastSeen > this.voicePeerTimeoutMs) {
        this.voicePeers.delete(pk);
        this.voiceHandlers?.onVoiceState(pk, vp.name, false, false);
        changed = true;
      }
    }

    // 3. Evict stale typing indicators
    for (const [pk, typing] of this.typingPeers) {
      if (now >= typing.until) {
        this.typingPeers.delete(pk);
        changed = true;
      }
    }

    if (changed) {
      this.emit();
    }
  }

  async leave(notifyPeers = true): Promise<void> {
    if (this.destroyed) return;
    if (notifyPeers && !this.leaveSent) {
      this.leaveSent = true;
      try {
        await this.sendWire({ type: 'leave', senderName: this.nickname, ts: Date.now() });
      } catch {
        // best-effort leave notification
      }
    }
    this.destroy();
  }

  /**
   * Immediately purges all RAM messages, binary buffers, blob URLs, and timers without leaving any trace.
   */
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    if (this.presenceTimer) {
      clearInterval(this.presenceTimer);
      this.presenceTimer = null;
    }
    if (this.voiceHeartbeatTimer) {
      clearInterval(this.voiceHeartbeatTimer);
      this.voiceHeartbeatTimer = null;
    }
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    if (this.unsubscribeRelay) {
      this.unsubscribeRelay();
      this.unsubscribeRelay = null;
    }
    if (this.unsubscribePublicHistory) {
      this.unsubscribePublicHistory();
      this.unsubscribePublicHistory = null;
    }
    if (this.removeVisibilityListener) {
      this.removeVisibilityListener();
      this.removeVisibilityListener = null;
    }

    for (const m of this.messages) {
      if (m.attachment) {
        revokeBlobUrlSafe(m.attachment.objectUrl);
        m.attachment.bytes.fill(0);
      }
    }
    this.messages.length = 0;
    this.seenMessageIds.clear();
    this.seenEverPeers.clear();
    this.peers.clear();
    this.voicePeers.clear();
    this.typingPeers.clear();
    this.incomingTransfers.clear();
    this.reassembler.clear();
    this.incomingLimiter.clear();
    this.preparedLeaveEvent = null;
    this.voiceHandlers = null;
    this.localVoiceActive = false;
    this.localVoiceMuted = false;
    this.listeners.clear();
  }
}
