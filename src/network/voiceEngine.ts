import { MAX_VOICE_PEERS, type VoiceSignalWireMessage } from '../protocol/types';
import type { RoomEngine } from './roomEngine';

export type VoicePeerConnectionState = 'connecting' | 'connected' | 'disconnected' | 'failed';

export interface VoiceParticipant {
  pubkey: string;
  name: string;
  isSelf: boolean;
  muted: boolean;
  speaking: boolean;
  state: VoicePeerConnectionState;
}

export interface VoiceSnapshot {
  joined: boolean;
  joining: boolean;
  muted: boolean;
  deafened: boolean;
  localSpeaking: boolean;
  participants: VoiceParticipant[];
  error: string | null;
}

export interface VoiceRtcConfig {
  iceServers: RTCIceServer[];
}

export interface VoiceEngineDeps {
  getUserMedia?: () => Promise<MediaStream>;
  createPeerConnection?: (config: RTCConfiguration) => RTCPeerConnection;
  attachAudioElement?: (stream: MediaStream, deafened: boolean) => HTMLAudioElement | null;
}

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

interface PeerRtcEntry {
  pubkey: string;
  name: string;
  muted: boolean;
  speaking: boolean;
  pc: RTCPeerConnection;
  remoteDescSet: boolean;
  pendingIce: RTCIceCandidateInit[];
  audioEl: HTMLAudioElement | null;
  analyser: AnalyserNode | null;
  analyserData: Uint8Array<ArrayBuffer> | null;
  state: VoicePeerConnectionState;
}

function defaultGetUserMedia(): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return Promise.reject(
      new Error('Tarayıcı mikrofon erişimini desteklemiyor veya güvenli bağlam (HTTPS) gerekli.')
    );
  }
  return navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    video: false,
  });
}

function defaultAttachAudio(stream: MediaStream, deafened: boolean): HTMLAudioElement | null {
  if (typeof document === 'undefined') return null;
  const el = document.createElement('audio');
  el.autoplay = true;
  el.setAttribute('playsinline', 'true');
  el.muted = deafened;
  el.srcObject = stream;
  el.style.display = 'none';
  document.body.appendChild(el);
  void el.play().catch(() => {
    // Autoplay may require user gesture; already inside user click flow
  });
  return el;
}

function computeRms(analyser: AnalyserNode, buf: Uint8Array<ArrayBuffer>): number {
  analyser.getByteTimeDomainData(buf);
  let sumSq = 0;
  for (let i = 0; i < buf.length; i++) {
    const norm = (buf[i] - 128) / 128;
    sumSq += norm * norm;
  }
  return Math.sqrt(sumSq / buf.length);
}

export class VoiceEngine {
  private readonly room: RoomEngine;
  private readonly getUserMedia: () => Promise<MediaStream>;
  private readonly createPeerConnection: (config: RTCConfiguration) => RTCPeerConnection;
  private readonly attachAudioElement: (stream: MediaStream, deafened: boolean) => HTMLAudioElement | null;

  private readonly peers = new Map<string, PeerRtcEntry>();
  private readonly listeners = new Set<(snap: VoiceSnapshot) => void>();

  private joined = false;
  private joining = false;
  private muted = false;
  private deafened = false;
  private localSpeaking = false;
  private error: string | null = null;

  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localAnalyserData: Uint8Array<ArrayBuffer> | null = null;
  private meterTimer: ReturnType<typeof setInterval> | null = null;

  constructor(room: RoomEngine, deps: VoiceEngineDeps = {}) {
    this.room = room;
    this.getUserMedia = deps.getUserMedia ?? defaultGetUserMedia;
    this.createPeerConnection =
      deps.createPeerConnection ??
      ((config) => {
        if (typeof RTCPeerConnection === 'undefined') {
          throw new Error('Bu tarayıcı WebRTC sesli sohbeti desteklemiyor.');
        }
        return new RTCPeerConnection(config);
      });
    this.attachAudioElement = deps.attachAudioElement ?? defaultAttachAudio;

    this.room.registerVoiceHandlers({
      onVoiceState: (pubkey, name, active, muted) => {
        void this.handleRemoteVoiceState(pubkey, name, active, muted);
      },
      onVoiceSignal: (fromPubkey, signal) => {
        void this.handleRemoteVoiceSignal(fromPubkey, signal);
      },
    });
  }

  onChange(listener: (snap: VoiceSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): VoiceSnapshot {
    const participants: VoiceParticipant[] = [];
    if (this.joined) {
      participants.push({
        pubkey: this.room.selfPubkey,
        name: this.room.currentNickname,
        isSelf: true,
        muted: this.muted,
        speaking: !this.muted && this.localSpeaking,
        state: 'connected',
      });
    }
    for (const p of this.peers.values()) {
      participants.push({
        pubkey: p.pubkey,
        name: p.name,
        isSelf: false,
        muted: p.muted,
        speaking: !p.muted && p.speaking,
        state: p.state,
      });
    }
    return {
      joined: this.joined,
      joining: this.joining,
      muted: this.muted,
      deafened: this.deafened,
      localSpeaking: !this.muted && this.localSpeaking,
      participants,
      error: this.error,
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

  async join(): Promise<void> {
    if (this.joined || this.joining) return;

    const currentVoicePeers = this.room.getSnapshot().voicePeers;
    if (currentVoicePeers.length >= MAX_VOICE_PEERS) {
      this.error = `Sesli oda kapasitesi dolu (en fazla ${MAX_VOICE_PEERS} kişi).`;
      this.emit();
      return;
    }

    this.joining = true;
    this.error = null;
    this.emit();

    try {
      const stream = await this.getUserMedia();
      this.localStream = stream;
      this.joined = true;
      this.joining = false;
      this.muted = false;
      this.setupLocalAudioMeter(stream);
      this.emit();

      // Broadcast encrypted voice_state so room peers know we joined voice
      await this.room.sendVoiceState(true, false);

      // Connect to peers who were already in voice
      for (const vp of this.room.getSnapshot().voicePeers) {
        if (vp.pubkey === this.room.selfPubkey) continue;
        await this.handleRemoteVoiceState(vp.pubkey, vp.name, true, vp.muted);
      }
    } catch (err) {
      this.joining = false;
      this.joined = false;
      this.error =
        err instanceof Error
          ? err.message
          : 'Mikrofon izni reddedildi veya ses cihazı bulunamadı.';
      this.emit();
      throw err;
    }
  }

  private setupLocalAudioMeter(stream: MediaStream): void {
    if (typeof AudioContext === 'undefined') return;
    try {
      this.audioCtx = new AudioContext();
      const src = this.audioCtx.createMediaStreamSource(stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      this.localAnalyser = analyser;
      this.localAnalyserData = new Uint8Array(new ArrayBuffer(analyser.fftSize));

      this.meterTimer = setInterval(() => {
        if (!this.joined) return;
        let changed = false;

        if (this.localAnalyser && this.localAnalyserData) {
          const speaking = !this.muted && computeRms(this.localAnalyser, this.localAnalyserData) > 0.03;
          if (speaking !== this.localSpeaking) {
            this.localSpeaking = speaking;
            changed = true;
          }
        }

        for (const p of this.peers.values()) {
          if (p.analyser && p.analyserData) {
            const sp = !p.muted && computeRms(p.analyser, p.analyserData) > 0.03;
            if (sp !== p.speaking) {
              p.speaking = sp;
              changed = true;
            }
          }
        }

        if (changed) this.emit();
      }, 140);
    } catch {
      // Speaking meter is purely visual enhancement; ignore if AudioContext unavailable
    }
  }

  private attachRemoteAnalyser(entry: PeerRtcEntry, stream: MediaStream): void {
    if (!this.audioCtx) return;
    try {
      const src = this.audioCtx.createMediaStreamSource(stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      entry.analyser = analyser;
      entry.analyserData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    } catch {
      // ignore
    }
  }

  private ensurePeerEntry(pubkey: string, name: string, muted: boolean): PeerRtcEntry {
    const existing = this.peers.get(pubkey);
    if (existing) {
      existing.name = name;
      existing.muted = muted;
      return existing;
    }

    const pc = this.createPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });
    const entry: PeerRtcEntry = {
      pubkey,
      name,
      muted,
      speaking: false,
      pc,
      remoteDescSet: false,
      pendingIce: [],
      audioEl: null,
      analyser: null,
      analyserData: null,
      state: 'connecting',
    };

    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (ev) => {
      if (!ev.candidate || !this.joined) return;
      const c = typeof ev.candidate.toJSON === 'function' ? ev.candidate.toJSON() : ev.candidate;
      void this.room.sendVoiceSignal(pubkey, 'ice', {
        candidate: {
          candidate: c.candidate,
          sdpMid: c.sdpMid ?? null,
          sdpMLineIndex: c.sdpMLineIndex ?? null,
          usernameFragment: c.usernameFragment ?? null,
        },
      });
    };

    pc.ontrack = (ev) => {
      const remoteStream = ev.streams?.[0] ?? (typeof MediaStream !== 'undefined' ? new MediaStream([ev.track]) : null);
      if (!remoteStream) return;
      if (entry.audioEl) {
        entry.audioEl.srcObject = remoteStream;
        entry.audioEl.muted = this.deafened;
      } else {
        entry.audioEl = this.attachAudioElement(remoteStream, this.deafened);
      }
      this.attachRemoteAnalyser(entry, remoteStream);
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === 'connected') {
        entry.state = 'connected';
        this.emit();
      } else if (st === 'failed' || st === 'closed') {
        this.closePeer(pubkey);
        this.room.evictVoicePeer(pubkey);
      } else if (st === 'disconnected') {
        entry.state = 'disconnected';
        this.emit();
        setTimeout(() => {
          const cur = this.peers.get(pubkey);
          if (cur && cur.pc === pc && (pc.connectionState === 'disconnected' || pc.connectionState === 'failed')) {
            this.closePeer(pubkey);
            this.room.evictVoicePeer(pubkey);
          }
        }, 5000);
      } else {
        entry.state = 'connecting';
        this.emit();
      }
    };

    this.peers.set(pubkey, entry);
    this.emit();
    return entry;
  }

  private async handleRemoteVoiceState(
    pubkey: string,
    name: string,
    active: boolean,
    muted: boolean
  ): Promise<void> {
    if (pubkey === this.room.selfPubkey) return;

    if (!active) {
      this.closePeer(pubkey);
      return;
    }

    if (!this.joined) return;

    if (!this.peers.has(pubkey) && this.peers.size >= MAX_VOICE_PEERS - 1) {
      return;
    }

    const existed = this.peers.has(pubkey);
    const entry = this.ensurePeerEntry(pubkey, name, muted);
    this.emit();

    // Deterministic glare-free offerer rule: lexicographically smaller pubkey sends the WebRTC offer
    if (!existed && this.room.selfPubkey < pubkey) {
      try {
        const offer = await entry.pc.createOffer({ offerToReceiveAudio: true });
        await entry.pc.setLocalDescription(offer);
        if (offer.sdp) {
          await this.room.sendVoiceSignal(pubkey, 'offer', { sdp: offer.sdp });
        }
      } catch {
        this.closePeer(pubkey);
      }
    }
  }

  private async handleRemoteVoiceSignal(
    fromPubkey: string,
    signal: VoiceSignalWireMessage
  ): Promise<void> {
    if (!this.joined) return;

    const voicePeer = this.room.getSnapshot().voicePeers.find((p) => p.pubkey === fromPubkey);
    const roomPeer = this.room.getSnapshot().peers.find((p) => p.pubkey === fromPubkey);
    const name = voicePeer?.name ?? roomPeer?.name ?? 'Anonim';
    const muted = voicePeer?.muted ?? false;

    const entry = this.ensurePeerEntry(fromPubkey, name, muted);

    try {
      if (signal.signalType === 'offer' && signal.sdp) {
        await entry.pc.setRemoteDescription({ type: 'offer', sdp: signal.sdp });
        entry.remoteDescSet = true;
        await this.flushPendingIce(entry);

        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        if (answer.sdp) {
          await this.room.sendVoiceSignal(fromPubkey, 'answer', { sdp: answer.sdp });
        }
      } else if (signal.signalType === 'answer' && signal.sdp) {
        await entry.pc.setRemoteDescription({ type: 'answer', sdp: signal.sdp });
        entry.remoteDescSet = true;
        await this.flushPendingIce(entry);
      } else if (signal.signalType === 'ice' && signal.candidate) {
        if (entry.remoteDescSet) {
          await entry.pc.addIceCandidate(signal.candidate);
        } else {
          entry.pendingIce.push(signal.candidate);
        }
      }
    } catch {
      // Ignore stale/out-of-order signaling frames
    }
  }

  private async flushPendingIce(entry: PeerRtcEntry): Promise<void> {
    while (entry.pendingIce.length > 0) {
      const c = entry.pendingIce.shift()!;
      try {
        await entry.pc.addIceCandidate(c);
      } catch {
        // ignore invalid candidate
      }
    }
  }

  private closePeer(pubkey: string): void {
    const entry = this.peers.get(pubkey);
    if (!entry) return;
    try {
      entry.pc.onicecandidate = null;
      entry.pc.ontrack = null;
      entry.pc.onconnectionstatechange = null;
      entry.pc.close();
    } catch {
      // ignore
    }
    if (entry.audioEl) {
      entry.audioEl.srcObject = null;
      entry.audioEl.remove();
      entry.audioEl = null;
    }
    this.peers.delete(pubkey);
    this.emit();
  }

  setMuted(nextMuted: boolean): void {
    if (!this.joined) return;
    this.muted = nextMuted;
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !nextMuted;
      }
    }
    if (nextMuted) this.localSpeaking = false;
    void this.room.sendVoiceState(true, nextMuted);
    this.emit();
  }

  toggleMute(): void {
    this.setMuted(!this.muted);
  }

  setDeafened(nextDeafened: boolean): void {
    this.deafened = nextDeafened;
    for (const p of this.peers.values()) {
      if (p.audioEl) p.audioEl.muted = nextDeafened;
    }
    this.emit();
  }

  toggleDeafen(): void {
    this.setDeafened(!this.deafened);
  }

  async leave(notifyPeers = true): Promise<void> {
    const wasJoined = this.joined;
    this.joined = false;
    this.joining = false;
    this.localSpeaking = false;

    if (this.meterTimer) {
      clearInterval(this.meterTimer);
      this.meterTimer = null;
    }

    for (const pk of Array.from(this.peers.keys())) {
      this.closePeer(pk);
    }

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
      }
      this.localStream = null;
    }

    if (this.audioCtx) {
      try {
        await this.audioCtx.close();
      } catch {
        // ignore
      }
      this.audioCtx = null;
      this.localAnalyser = null;
      this.localAnalyserData = null;
    }

    if (wasJoined && notifyPeers) {
      try {
        await this.room.sendVoiceState(false, false);
      } catch {
        // best-effort
      }
    }
    this.emit();
  }

  destroy(): void {
    this.room.registerVoiceHandlers(null);
    void this.leave(false);
    this.listeners.clear();
  }
}
