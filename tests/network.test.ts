import { describe, it, expect } from 'vitest';
import { finalizeEvent, verifyEvent } from 'nostr-tools/pure';
import { deriveRoomMaterial, generateRoomSecret } from '../src/crypto/e2ee';
import { bytesToHex, randomBytes } from '../src/crypto/encoding';
import { prepareRawBytesForTransfer } from '../src/protocol/media';
import { RoomEngine } from '../src/network/roomEngine';
import { VoiceEngine } from '../src/network/voiceEngine';
import { RandomMatchmaker, type MatchResult } from '../src/network/matchmaker';
import { PUBLIC_ROOM_FIXED_TTL } from '../src/protocol/types';
import {
  createEphemeralIdentity,
  type EphemeralIdentity,
  type NostrFilter,
  type RelayStatus,
  type RelayTransport,
  type SignedNostrEvent,
} from '../src/network/transport';

interface MockSub {
  filter: NostrFilter;
  onEvent: (ev: SignedNostrEvent) => void;
}

class MockRelayHub {
  readonly publishedEvents: SignedNostrEvent[] = [];
  private readonly subs = new Set<MockSub>();

  subscribe(filter: NostrFilter, onEvent: (ev: SignedNostrEvent) => void): () => void {
    const sub: MockSub = { filter, onEvent };
    this.subs.add(sub);

    // Replay stored regular (non-ephemeral) events matching filter.since (mimics NIP-01 + NIP-40)
    const nowSec = Math.floor(Date.now() / 1000);
    for (const ev of this.publishedEvents) {
      const isEphemeral = ev.kind >= 20000 && ev.kind < 30000;
      if (isEphemeral) continue;
      const expTag = ev.tags.find((t) => t[0] === 'expiration')?.[1];
      if (expTag && Number(expTag) <= nowSec) continue;
      if (this.matches(ev, filter)) {
        queueMicrotask(() => onEvent(ev));
      }
    }

    return () => this.subs.delete(sub);
  }

  broadcast(ev: SignedNostrEvent): void {
    expect(verifyEvent(ev)).toBe(true);
    this.publishedEvents.push(ev);

    for (const sub of Array.from(this.subs)) {
      if (this.matches(ev, sub.filter)) {
        queueMicrotask(() => sub.onEvent(ev));
      }
    }
  }

  private matches(ev: SignedNostrEvent, filter: NostrFilter): boolean {
    if (filter.kinds && !filter.kinds.includes(ev.kind)) return false;
    if (filter.since !== undefined && ev.created_at < filter.since) return false;
    if (filter['#t']) {
      const tTags = ev.tags.filter((t) => t[0] === 't').map((t) => t[1]);
      if (!filter['#t'].some((wanted) => tTags.includes(wanted))) return false;
    }
    if (filter['#p']) {
      const pTags = ev.tags.filter((t) => t[0] === 'p').map((t) => t[1]);
      if (!filter['#p'].some((wanted) => pTags.includes(wanted))) return false;
    }
    return true;
  }
}

class MockRelayClient implements RelayTransport {
  private _identity: EphemeralIdentity = createEphemeralIdentity();
  private readonly hub: MockRelayHub;

  constructor(hub: MockRelayHub) {
    this.hub = hub;
  }

  get identity(): EphemeralIdentity {
    return this._identity;
  }

  rotateIdentity(): EphemeralIdentity {
    this._identity.wipe();
    this._identity = createEphemeralIdentity();
    return this._identity;
  }

  connect(): void {}
  getStatuses(): RelayStatus[] {
    return [{ url: 'wss://mock.local', state: 'connected', latencyMs: 5, custom: false }];
  }
  onStatusChange(listener: (statuses: RelayStatus[]) => void): () => void {
    listener(this.getStatuses());
    return () => {};
  }
  addRelay(): void {}
  removeRelay(): void {}
  subscribe(filter: NostrFilter, onEvent: (ev: SignedNostrEvent) => void): () => void {
    return this.hub.subscribe(filter, onEvent);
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
  publishPreparedSync(signed: SignedNostrEvent): void {
    this.hub.broadcast(signed);
  }
  async publish(kind: number, tags: string[][], content: string): Promise<SignedNostrEvent> {
    const ev = this.prepareSignedEvent(kind, tags, content);
    this.hub.broadcast(ev);
    return ev;
  }
  disconnectAll(): void {}
}

async function waitFor(predicate: () => boolean, timeoutMs = 1500): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) {
      throw new Error('waitFor timed out');
    }
    await new Promise((r) => setTimeout(r, 15));
  }
}

describe('RoomEngine End-to-End Integration (Mock Ephemeral Relay)', () => {
  it('delivers E2EE messages, hides plaintext on wire, tracks presence, and blocks eavesdroppers', async () => {
    const hub = new MockRelayHub();
    const secret = generateRoomSecret();
    const matA = await deriveRoomMaterial(secret);
    const matB = await deriveRoomMaterial(secret);
    const matEve = await deriveRoomMaterial(generateRoomSecret());

    const joinedEvents: string[] = [];
    const alice = new RoomEngine({
      transport: new MockRelayClient(hub),
      material: matA,
      mode: 'private',
      label: 'Özel Oda',
      nickname: 'Alice',
      presenceIntervalMs: 60_000,
      ttlSweepIntervalMs: 60_000,
      onPeerJoined: (name) => joinedEvents.push(name),
    });
    const bob = new RoomEngine({
      transport: new MockRelayClient(hub),
      material: matB,
      mode: 'private',
      label: 'Özel Oda',
      nickname: 'Bob',
      presenceIntervalMs: 60_000,
      ttlSweepIntervalMs: 60_000,
    });
    const eve = new RoomEngine({
      transport: new MockRelayClient(hub),
      material: matEve,
      mode: 'private',
      label: 'Başka Oda',
      nickname: 'Eve',
      presenceIntervalMs: 60_000,
      ttlSweepIntervalMs: 60_000,
    });

    await alice.sendText('Çok gizli mesaj 12345', 30);
    await waitFor(
      () =>
        bob.getSnapshot().messages.some((m) => m.text === 'Çok gizli mesaj 12345' && m.senderName === 'Alice') &&
        bob.getSnapshot().peers.length >= 1 &&
        joinedEvents.includes('Bob')
    );

    // Join chime callback fires strictly ONCE per peer in private rooms
    expect(joinedEvents).toEqual(['Bob']);
    expect(alice.getSnapshot().messages.some((m) => m.kind === 'system' && m.text.includes('Bob joined'))).toBe(true);

    // Reply / Quote E2EE roundtrip
    const origMsg = bob.getSnapshot().messages.find((m) => m.text === 'Çok gizli mesaj 12345')!;
    await bob.sendText('Alintili yanit!', 0, {
      id: origMsg.id,
      senderName: origMsg.senderName,
      excerpt: origMsg.text,
    });
    await waitFor(() =>
      alice.getSnapshot().messages.some(
        (m) => m.text === 'Alintili yanit!' && m.replyTo?.id === origMsg.id && m.replyTo.senderName === 'Alice'
      )
    );

    // Wire events must never contain plaintext
    for (const ev of hub.publishedEvents) {
      expect(ev.content).not.toContain('Çok gizli mesaj');
      expect(ev.content.startsWith('v2.')).toBe(true);
    }

    const bobSnap = bob.getSnapshot();
    expect(bobSnap.messages.some((m) => m.text === 'Çok gizli mesaj 12345' && m.senderName === 'Alice')).toBe(true);
    expect(bobSnap.peers.length).toBeGreaterThanOrEqual(1);
    expect(eve.getSnapshot().messages).toHaveLength(0);

    // TTL purge check
    const msg = bobSnap.messages.find((m) => m.text === 'Çok gizli mesaj 12345')!;
    expect(msg.expiresAt).not.toBeNull();
    bob.sweepTimers(msg.expiresAt! + 1);
    expect(bob.getSnapshot().messages.some((m) => m.id === msg.id)).toBe(false);

    // Synchronous pre-signed leave (simulating browser Back / pagehide / tab close)
    alice.sendLeaveSync();
    await waitFor(() =>
      bob.getSnapshot().messages.some((m) => m.kind === 'system' && m.text.includes('Alice left'))
    );
    expect(bob.getSnapshot().peers.some((p) => p.name === 'Alice')).toBe(false);

    alice.destroy();
    bob.destroy();
    eve.destroy();
  });

  it('transfers chunked binary attachments E2EE and wipes RAM on destroy/burn', async () => {
    const hub = new MockRelayHub();
    const secret = generateRoomSecret();
    const matA = await deriveRoomMaterial(secret);
    const matB = await deriveRoomMaterial(secret);

    const alice = new RoomEngine({
      transport: new MockRelayClient(hub),
      material: matA,
      mode: 'private',
      label: 'Dosya Odası',
      nickname: 'Alice',
      chunkDelayMs: 0,
      presenceIntervalMs: 60_000,
      ttlSweepIntervalMs: 60_000,
    });
    const bob = new RoomEngine({
      transport: new MockRelayClient(hub),
      material: matB,
      mode: 'private',
      label: 'Dosya Odası',
      nickname: 'Bob',
      chunkDelayMs: 0,
      presenceIntervalMs: 60_000,
      ttlSweepIntervalMs: 60_000,
    });

    const rawBytes = randomBytes(52_000); // 3 chunks
    const prepared = await prepareRawBytesForTransfer(rawBytes, 'gizli.png', 'image/png', true);
    await alice.sendFile(prepared, 120);
    await waitFor(() => bob.getSnapshot().messages.some((m) => m.kind === 'file'));

    const received = bob.getSnapshot().messages.find((m) => m.kind === 'file');
    expect(received).toBeDefined();
    expect(received!.attachment!.name).toBe('gizli.png');
    expect(received!.attachment!.exifStripped).toBe(true);
    expect(bytesToHex(received!.attachment!.bytes)).toBe(bytesToHex(rawBytes));

    // Burn/destroy zeroes out in-RAM attachment bytes
    const bytesRef = received!.attachment!.bytes;
    bob.destroy();
    expect(bytesRef.every((b) => b === 0)).toBe(true);
    expect(bob.getSnapshot().messages).toHaveLength(0);
    alice.destroy();
  });
});

describe('RandomMatchmaker 1-1 ECDH Protocol Integration', () => {
  it('matches two simultaneous seekers without deadlock and derives identical E2EE room & SAS', async () => {
    const hub = new MockRelayHub();
    let resultA: MatchResult | null = null;
    let resultB: MatchResult | null = null;

    const matcherA = new RandomMatchmaker(new MockRelayClient(hub), {
      seekIntervalMs: 120,
      handshakeTimeoutMs: 3000,
      onMatched: (r) => {
        resultA = r;
      },
    });
    const matcherB = new RandomMatchmaker(new MockRelayClient(hub), {
      seekIntervalMs: 120,
      handshakeTimeoutMs: 3000,
      onMatched: (r) => {
        resultB = r;
      },
    });

    await Promise.all([
      matcherA.startSearch({ lang: 'tr', topic: 'muzik', nickname: 'Kuzgun' }),
      matcherB.startSearch({ lang: 'tr', topic: 'muzik', nickname: 'Baykus' }),
    ]);

    // Wait for seek -> offer -> accept -> ECDH -> handshake_ack
    await waitFor(() => resultA !== null && resultB !== null, 2500);

    expect(resultA).not.toBeNull();
    expect(resultB).not.toBeNull();
    expect(resultA!.matchId).toBe(resultB!.matchId);
    expect(resultA!.material.roomTag).toBe(resultB!.material.roomTag);
    expect(resultA!.material.sas.display).toBe(resultB!.material.sas.display);
    expect(resultA!.peerName).toBe('Baykus');
    expect(resultB!.peerName).toBe('Kuzgun');

    matcherA.stop();
    matcherB.stop();
  });
});

describe('Public Room Auto-Expiring History & Encrypted Voice Signaling', () => {
  it('enforces fixed 5-minute TTL for everyone in public rooms regardless of requested TTL', async () => {
    const hub = new MockRelayHub();
    const secret = generateRoomSecret();
    const matA = await deriveRoomMaterial(secret);
    const matB = await deriveRoomMaterial(secret);

    const alice = new RoomEngine({
      transport: new MockRelayClient(hub),
      material: matA,
      mode: 'public',
      label: '#genel',
      nickname: 'Alice',
      presenceIntervalMs: 60_000,
      ttlSweepIntervalMs: 60_000,
    });
    const bob = new RoomEngine({
      transport: new MockRelayClient(hub),
      material: matB,
      mode: 'public',
      label: '#genel',
      nickname: 'Bob',
      presenceIntervalMs: 60_000,
      ttlSweepIntervalMs: 60_000,
    });

    await alice.sendText('Genel oda gecici mesaji', 0);
    await alice.sendText('Kisa sure denemesi', 30);
    await waitFor(
      () =>
        bob.getSnapshot().messages.some((m) => m.text === 'Genel oda gecici mesaji') &&
        bob.getSnapshot().messages.some((m) => m.text === 'Kisa sure denemesi')
    );

    for (const msg of [...alice.getSnapshot().messages, ...bob.getSnapshot().messages]) {
      expect(msg.ttl).toBe(PUBLIC_ROOM_FIXED_TTL);
      expect(msg.expiresAt).not.toBeNull();
    }

    const bobMsg = bob.getSnapshot().messages.find((m) => m.text === 'Genel oda gecici mesaji')!;
    bob.sweepTimers(bobMsg.expiresAt! + 1);
    expect(bob.getSnapshot().messages.some((m) => m.id === bobMsg.id)).toBe(false);

    // Leaving and re-entering the public room within 5 minutes restores unexpired messages!
    alice.destroy();
    const aliceRejoined = new RoomEngine({
      transport: new MockRelayClient(hub),
      material: matA,
      mode: 'public',
      label: '#genel',
      nickname: 'Alice',
      presenceIntervalMs: 60_000,
      ttlSweepIntervalMs: 60_000,
    });
    await waitFor(() =>
      aliceRejoined.getSnapshot().messages.some((m) => m.text === 'Genel oda gecici mesaji')
    );
    expect(aliceRejoined.getSnapshot().messages.map((m) => m.text)).toContain('Kisa sure denemesi');
    // Replayed public history from departed old Alice must NEVER resurrect old Alice as a live peer
    await waitFor(() => aliceRejoined.getSnapshot().peers.some((p) => p.name === 'Bob'));
    expect(aliceRejoined.getSnapshot().peers.map((p) => p.name)).toEqual(['Bob']);

    aliceRejoined.destroy();
    bob.destroy();
  });

  it('exchanges WebRTC voice offer/answer/ICE strictly encrypted over RoomEngine and stops mic on leave', async () => {
    const hub = new MockRelayHub();
    const secret = generateRoomSecret();
    const matA = await deriveRoomMaterial(secret);
    const matB = await deriveRoomMaterial(secret);

    const roomA = new RoomEngine({
      transport: new MockRelayClient(hub),
      material: matA,
      mode: 'private',
      label: 'Sesli Oda',
      nickname: 'Alice',
      presenceIntervalMs: 60_000,
      ttlSweepIntervalMs: 60_000,
    });
    const roomB = new RoomEngine({
      transport: new MockRelayClient(hub),
      material: matB,
      mode: 'private',
      label: 'Sesli Oda',
      nickname: 'Bob',
      presenceIntervalMs: 60_000,
      ttlSweepIntervalMs: 60_000,
    });

    class FakeAudioTrack {
      enabled = true;
      stopped = false;
      stop() {
        this.stopped = true;
      }
    }

    const tracksA: FakeAudioTrack[] = [];
    const tracksB: FakeAudioTrack[] = [];
    const createdPcs: FakePeerConnection[] = [];

    class FakePeerConnection {
      connectionState: RTCPeerConnectionState = 'new';
      localDesc: RTCSessionDescriptionInit | null = null;
      remoteDesc: RTCSessionDescriptionInit | null = null;
      iceCandidates: RTCIceCandidateInit[] = [];
      closed = false;
      onicecandidate: ((ev: { candidate: RTCIceCandidateInit | null }) => void) | null = null;
      ontrack: ((ev: unknown) => void) | null = null;
      onconnectionstatechange: (() => void) | null = null;

      constructor() {
        createdPcs.push(this);
      }

      addTrack() {}
      async createOffer(): Promise<RTCSessionDescriptionInit> {
        return { type: 'offer', sdp: 'v=0\r\nfake-offer-sdp' };
      }
      async createAnswer(): Promise<RTCSessionDescriptionInit> {
        return { type: 'answer', sdp: 'v=0\r\nfake-answer-sdp' };
      }
      async setLocalDescription(desc: RTCSessionDescriptionInit) {
        this.localDesc = desc;
        queueMicrotask(() => {
          this.onicecandidate?.({
            candidate: { candidate: 'candidate:1 1 udp 2122260223 10.0.0.1 50000 typ host', sdpMid: '0', sdpMLineIndex: 0 },
          });
        });
      }
      async setRemoteDescription(desc: RTCSessionDescriptionInit) {
        this.remoteDesc = desc;
        this.connectionState = 'connected';
        this.onconnectionstatechange?.();
      }
      async addIceCandidate(c: RTCIceCandidateInit) {
        this.iceCandidates.push(c);
      }
      close() {
        this.closed = true;
        this.connectionState = 'closed';
      }
    }

    const voiceA = new VoiceEngine(roomA, {
      getUserMedia: async () => {
        const t = new FakeAudioTrack();
        tracksA.push(t);
        return { getAudioTracks: () => [t], getTracks: () => [t] } as unknown as MediaStream;
      },
      createPeerConnection: () => new FakePeerConnection() as unknown as RTCPeerConnection,
      attachAudioElement: () => null,
    });

    const voiceB = new VoiceEngine(roomB, {
      getUserMedia: async () => {
        const t = new FakeAudioTrack();
        tracksB.push(t);
        return { getAudioTracks: () => [t], getTracks: () => [t] } as unknown as MediaStream;
      },
      createPeerConnection: () => new FakePeerConnection() as unknown as RTCPeerConnection,
      attachAudioElement: () => null,
    });

    await voiceA.join();
    await voiceB.join();

    await waitFor(
      () =>
        voiceA.getSnapshot().participants.some((p) => !p.isSelf && p.state === 'connected') &&
        voiceB.getSnapshot().participants.some((p) => !p.isSelf && p.state === 'connected') &&
        createdPcs.every((pc) => pc.iceCandidates.length >= 1),
      2000
    );

    // Verify wire events NEVER leak SDP or ICE candidates in plaintext
    for (const ev of hub.publishedEvents) {
      expect(ev.content.startsWith('v2.')).toBe(true);
      expect(ev.content).not.toContain('fake-offer-sdp');
      expect(ev.content).not.toContain('candidate:1');
    }

    // Mute propagation check
    voiceA.toggleMute();
    expect(tracksA[0].enabled).toBe(false);
    await waitFor(() =>
      voiceB.getSnapshot().participants.some((p) => !p.isSelf && p.muted === true)
    );

    // Leave stops mic tracks & closes RTCPeerConnection
    await voiceA.leave(true);
    expect(tracksA[0].stopped).toBe(true);
    await waitFor(() => voiceB.getSnapshot().participants.filter((p) => !p.isSelf).length === 0);

    // Ghost voice peer eviction: if voiceB disappears silently without sending leave, sweepTimers evicts after 15s
    expect(roomA.getSnapshot().voicePeers).toHaveLength(1);
    const vpLastSeen = roomA.getSnapshot().voicePeers[0].lastSeen;
    roomA.sweepTimers(vpLastSeen + 16_000);
    expect(roomA.getSnapshot().voicePeers).toHaveLength(0);

    voiceB.destroy();
    expect(tracksB[0].stopped).toBe(true);
    roomA.destroy();
    roomB.destroy();
  });
});
