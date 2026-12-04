import { deriveRoomMaterial, decryptJson, encryptJson, type RoomKeyMaterial } from '../crypto/e2ee';
import { deriveSharedSecret, generateEcdhKeyPair, type EphemeralEcdhPair } from '../crypto/ecdh';
import { randomId, wipeBytes } from '../crypto/encoding';
import {
  EVENT_TIME_SKEW_SEC,
  NOSTR_KIND_LOBBY,
  NOSTR_KIND_ROOM,
  parseLobbyPacket,
  parseWireMessage,
  sanitizeNickname,
} from '../protocol/types';
import type { RelayTransport, SignedNostrEvent } from './transport';

export type MatchmakerState = 'idle' | 'searching' | 'locking' | 'handshaking' | 'matched';

export interface MatchCriteria {
  lang: 'tr' | 'en' | 'any';
  topic: string;
  nickname: string;
}

export interface MatchResult {
  matchId: string;
  material: RoomKeyMaterial;
  peerName: string;
  peerPubkey: string;
}

export type MatchStatusKey =
  | 'idle'
  | 'searching'
  | 'locking'
  | 'accepting'
  | 'handshaking'
  | 'timeout'
  | 'matched';

export interface MatchmakerSnapshot {
  state: MatchmakerState;
  statusKey: MatchStatusKey;
  statusText: string;
  elapsedSec: number;
  lobbyTag: string;
}

export interface MatchmakerOptions {
  seekIntervalMs?: number;
  handshakeTimeoutMs?: number;
  skipCooldownMs?: number;
  onMatched: (result: MatchResult) => void;
}

function normalizeTopic(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9çğıöşü_-]+/gi, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
}

export function computeLobbyTag(lang: string, topic: string): string {
  const cleanLang = (lang || 'tr').toLowerCase();
  const cleanTopic = normalizeTopic(topic);
  return cleanTopic
    ? `anonchat:v1:lobby:${cleanLang}:${cleanTopic}`
    : `anonchat:v1:lobby:${cleanLang}:any`;
}

export class RandomMatchmaker {
  private readonly transport: RelayTransport;
  private readonly seekIntervalMs: number;
  private readonly handshakeTimeoutMs: number;
  private readonly skipCooldownMs: number;
  private readonly onMatched: (result: MatchResult) => void;

  private readonly listeners = new Set<(snap: MatchmakerSnapshot) => void>();
  private readonly skippedPeers = new Map<string, number>();

  private state: MatchmakerState = 'idle';
  private statusKey: MatchStatusKey = 'idle';
  private statusText = 'Ready';
  private startedAt = 0;
  private lobbyTag = '';
  private criteria: MatchCriteria = { lang: 'tr', topic: '', nickname: 'Anonim' };

  private peerId = '';
  private ecdhPair: EphemeralEcdhPair | null = null;
  private pendingMatchId: string | null = null;
  private pendingPeerPubkey: string | null = null;

  private unsubLobby: (() => void) | null = null;
  private unsubDirect: (() => void) | null = null;
  private unsubHandshake: (() => void) | null = null;
  private seekTimer: ReturnType<typeof setInterval> | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private handshakeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(transport: RelayTransport, options: MatchmakerOptions) {
    this.transport = transport;
    this.seekIntervalMs = options.seekIntervalMs ?? 2200;
    this.handshakeTimeoutMs = options.handshakeTimeoutMs ?? 4500;
    this.skipCooldownMs = options.skipCooldownMs ?? 30_000;
    this.onMatched = options.onMatched;
  }

  onChange(listener: (snap: MatchmakerSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): MatchmakerSnapshot {
    return {
      state: this.state,
      statusKey: this.statusKey,
      statusText: this.statusText,
      elapsedSec: this.startedAt > 0 ? Math.floor((Date.now() - this.startedAt) / 1000) : 0,
      lobbyTag: this.lobbyTag,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const l of this.listeners) {
      try {
        l(snap);
      } catch {
        // isolate UI errors
      }
    }
  }

  private isSkipped(peerPubkey: string): boolean {
    const until = this.skippedPeers.get(peerPubkey);
    if (!until) return false;
    if (Date.now() > until) {
      this.skippedPeers.delete(peerPubkey);
      return false;
    }
    return true;
  }

  async startSearch(criteria: MatchCriteria, skipPeerPubkey?: string): Promise<void> {
    this.stop();

    if (skipPeerPubkey) {
      this.skippedPeers.set(skipPeerPubkey, Date.now() + this.skipCooldownMs);
    }

    // Rotate Nostr identity on every new match search for unlinkability
    this.transport.rotateIdentity();
    this.criteria = {
      lang: criteria.lang,
      topic: normalizeTopic(criteria.topic),
      nickname: sanitizeNickname(criteria.nickname),
    };
    this.lobbyTag = computeLobbyTag(this.criteria.lang, this.criteria.topic);
    this.peerId = randomId(12);
    this.ecdhPair = await generateEcdhKeyPair();
    this.startedAt = Date.now();
    this.state = 'searching';
    this.statusKey = 'searching';
    this.statusText = 'Searching for an anonymous peer...';
    this.emit();

    this.transport.connect();

    // 1. Subscribe to lobby broadcasts
    this.unsubLobby = this.transport.subscribe(
      {
        kinds: [NOSTR_KIND_LOBBY],
        '#t': [this.lobbyTag],
      },
      (ev) => {
        void this.handleLobbyEvent(ev);
      }
    );

    // 2. Subscribe to direct offers/accepts addressed to our ephemeral pubkey
    this.unsubDirect = this.transport.subscribe(
      {
        kinds: [NOSTR_KIND_LOBBY],
        '#p': [this.transport.identity.publicKey],
      },
      (ev) => {
        void this.handleLobbyEvent(ev);
      }
    );

    // Broadcast SEEK immediately + periodically
    await this.broadcastSeek();
    this.seekTimer = setInterval(() => {
      if (this.state === 'searching') {
        void this.broadcastSeek();
      }
    }, this.seekIntervalMs);

    this.tickTimer = setInterval(() => {
      if (this.state !== 'idle' && this.state !== 'matched') {
        this.emit();
      }
    }, 1000);
  }

  private async broadcastSeek(): Promise<void> {
    if (!this.ecdhPair || this.state !== 'searching') return;
    const payload = {
      type: 'seek' as const,
      peerId: this.peerId,
      ecdhPub: this.ecdhPair.publicJwk,
      lang: this.criteria.lang,
      topic: this.criteria.topic,
      ts: Date.now(),
    };
    await this.transport.publish(NOSTR_KIND_LOBBY, [['t', this.lobbyTag]], JSON.stringify(payload));
  }

  private async handleLobbyEvent(ev: SignedNostrEvent): Promise<void> {
    if (ev.pubkey === this.transport.identity.publicKey) return;
    if (this.state === 'idle' || this.state === 'matched') return;
    if (this.isSkipped(ev.pubkey)) return;

    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - ev.created_at) > EVENT_TIME_SKEW_SEC) return;

    let raw: unknown;
    try {
      raw = JSON.parse(ev.content);
    } catch {
      return;
    }

    const packet = parseLobbyPacket(raw);
    if (!packet || !this.ecdhPair) return;

    // Ignore stale lobby packets (> 10 seconds old)
    if (Math.abs(Date.now() - packet.ts) > 10_000) return;

    if (packet.type === 'seek' && this.state === 'searching') {
      // Deterministic tie-breaker: strictly smaller peerId initiates MATCH_OFFER
      if (this.peerId < packet.peerId) {
        const matchId = randomId(12);
        this.state = 'locking';
        this.statusKey = 'locking';
        this.pendingMatchId = matchId;
        this.pendingPeerPubkey = ev.pubkey;
        this.statusText = 'Match found, initiating key exchange...';
        this.emit();

        const offer = {
          type: 'offer' as const,
          matchId,
          fromPeerId: this.peerId,
          toPeerId: packet.peerId,
          ecdhPub: this.ecdhPair.publicJwk,
          ts: Date.now(),
        };
        await this.transport.publish(NOSTR_KIND_LOBBY, [['p', ev.pubkey]], JSON.stringify(offer));

        // If peer doesn't accept within handshakeTimeoutMs, revert cleanly to searching
        this.armRollbackTimer(matchId);
      }
      return;
    }

    if (packet.type === 'offer' && packet.toPeerId === this.peerId) {
      if (this.state !== 'searching' && !(this.state === 'locking' && packet.matchId < (this.pendingMatchId ?? ''))) {
        return;
      }

      this.state = 'locking';
      this.statusKey = 'accepting';
      this.pendingMatchId = packet.matchId;
      this.pendingPeerPubkey = ev.pubkey;
      this.statusText = 'Accepting match, establishing E2EE channel...';
      this.emit();

      const accept = {
        type: 'accept' as const,
        matchId: packet.matchId,
        fromPeerId: this.peerId,
        toPeerId: packet.fromPeerId,
        ecdhPub: this.ecdhPair.publicJwk,
        ts: Date.now(),
      };
      await this.transport.publish(NOSTR_KIND_LOBBY, [['p', ev.pubkey]], JSON.stringify(accept));

      await this.beginHandshake(packet.matchId, ev.pubkey, packet.ecdhPub);
      return;
    }

    if (
      packet.type === 'accept' &&
      this.state === 'locking' &&
      packet.toPeerId === this.peerId &&
      packet.matchId === this.pendingMatchId &&
      ev.pubkey === this.pendingPeerPubkey
    ) {
      await this.beginHandshake(packet.matchId, ev.pubkey, packet.ecdhPub);
    }
  }

  private armRollbackTimer(matchId: string): void {
    if (this.handshakeTimer) clearTimeout(this.handshakeTimer);
    this.handshakeTimer = setTimeout(() => {
      if (this.pendingMatchId !== matchId || this.state === 'matched' || this.state === 'idle') return;
      this.rollbackToSearch();
    }, this.handshakeTimeoutMs);
  }

  private rollbackToSearch(): void {
    if (this.unsubHandshake) {
      this.unsubHandshake();
      this.unsubHandshake = null;
    }
    this.pendingMatchId = null;
    this.pendingPeerPubkey = null;
    this.state = 'searching';
    this.statusKey = 'timeout';
    this.statusText = 'Handshake timed out, resuming search...';
    this.emit();
    void this.broadcastSeek();
  }

  private async beginHandshake(
    matchId: string,
    peerPubkey: string,
    peerEcdhPub: Parameters<typeof deriveSharedSecret>[1]
  ): Promise<void> {
    if (!this.ecdhPair) return;

    this.state = 'handshaking';
    this.statusKey = 'handshaking';
    this.statusText = 'Verifying ECDH P-256 end-to-end encrypted channel...';
    this.emit();

    let sharedSecret: Uint8Array | null = null;
    let material: RoomKeyMaterial;
    try {
      sharedSecret = await deriveSharedSecret(this.ecdhPair.privateKey, peerEcdhPub);
      material = await deriveRoomMaterial(sharedSecret);
    } catch {
      this.rollbackToSearch();
      return;
    } finally {
      wipeBytes(sharedSecret);
    }

    this.armRollbackTimer(matchId);

    const aadFor = (pk: string) => `${material.roomTag}:${pk}:${NOSTR_KIND_ROOM}`;

    if (this.unsubHandshake) {
      this.unsubHandshake();
      this.unsubHandshake = null;
    }

    this.unsubHandshake = this.transport.subscribe(
      {
        kinds: [NOSTR_KIND_ROOM],
        '#t': [material.roomTag],
      },
      (ev) => {
        if (this.state !== 'handshaking' || this.pendingMatchId !== matchId) return;
        if (ev.pubkey !== peerPubkey) return;
        void (async () => {
          try {
            const decoded = await decryptJson(material.encKey, ev.content, aadFor(ev.pubkey));
            const msg = parseWireMessage(decoded);
            if (msg?.type === 'handshake_ack' && msg.matchId === matchId) {
              // Send one final ACK back to make sure the other side also transitions immediately
              const ackEnv = await encryptJson(
                material.encKey,
                {
                  type: 'handshake_ack',
                  matchId,
                  senderName: this.criteria.nickname,
                  ts: Date.now(),
                },
                aadFor(this.transport.identity.publicKey)
              );
              void this.transport.publish(NOSTR_KIND_ROOM, [['t', material.roomTag]], ackEnv);

              this.completeMatch({
                matchId,
                material,
                peerName: msg.senderName,
                peerPubkey,
              });
            }
          } catch {
            // ignore non-matching ciphertext
          }
        })();
      }
    );

    // Send encrypted HANDSHAKE_ACK on the newly derived private 1-1 channel
    const ackEnvelope = await encryptJson(
      material.encKey,
      {
        type: 'handshake_ack',
        matchId,
        senderName: this.criteria.nickname,
        ts: Date.now(),
      },
      aadFor(this.transport.identity.publicKey)
    );
    await this.transport.publish(NOSTR_KIND_ROOM, [['t', material.roomTag]], ackEnvelope);
  }

  private completeMatch(result: MatchResult): void {
    this.cleanupSubscriptions();
    this.state = 'matched';
    this.statusKey = 'matched';
    this.statusText = 'Matched!';
    this.emit();
    this.onMatched(result);
  }

  private cleanupSubscriptions(): void {
    if (this.seekTimer) {
      clearInterval(this.seekTimer);
      this.seekTimer = null;
    }
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.handshakeTimer) {
      clearTimeout(this.handshakeTimer);
      this.handshakeTimer = null;
    }
    if (this.unsubLobby) {
      this.unsubLobby();
      this.unsubLobby = null;
    }
    if (this.unsubDirect) {
      this.unsubDirect();
      this.unsubDirect = null;
    }
    if (this.unsubHandshake) {
      this.unsubHandshake();
      this.unsubHandshake = null;
    }
  }

  stop(): void {
    this.cleanupSubscriptions();
    this.ecdhPair = null;
    this.pendingMatchId = null;
    this.pendingPeerPubkey = null;
    this.startedAt = 0;
    this.state = 'idle';
    this.statusKey = 'idle';
    this.statusText = 'Ready';
    this.emit();
  }
}
