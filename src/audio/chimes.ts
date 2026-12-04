/**
 * Zero-dependency, RAM-only Web Audio API notification synthesizer.
 * Produces clean, subtle tones with zero external audio files or network fetches.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  /**
   * Unlocks / primes AudioContext inside a user gesture so async events (1:1 match, peer join)
   * can play chimes reliably under browser autoplay policies.
   */
  unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;
    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Audio unavailable or blocked
    }
  }

  private playSequence(notes: Array<{ freq: number; start: number; duration: number; gain: number }>): void {
    if (this.muted || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }

      const now = this.ctx.currentTime + 0.015;
      for (const n of notes) {
        const osc = this.ctx.createOscillator();
        const amp = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, now + n.start);

        amp.gain.setValueAtTime(0.0001, now + n.start);
        amp.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.018);
        amp.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.duration);

        osc.connect(amp);
        amp.connect(this.ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.duration + 0.02);
      }
    } catch {
      // Fail silently if browser blocks audio
    }
  }

  /**
   * Crisp 3-note ascending chime for 1-on-1 random match found (C5 -> E5 -> G5).
   */
  playMatchFound(): void {
    this.playSequence([
      { freq: 523.25, start: 0, duration: 0.13, gain: 0.1 },
      { freq: 659.25, start: 0.09, duration: 0.14, gain: 0.1 },
      { freq: 783.99, start: 0.18, duration: 0.22, gain: 0.11 },
    ]);
  }

  /**
   * Subtle 2-note chime when a new participant joins a private room (D5 -> A5).
   */
  playPeerJoined(): void {
    this.playSequence([
      { freq: 587.33, start: 0, duration: 0.11, gain: 0.085 },
      { freq: 880.0, start: 0.09, duration: 0.18, gain: 0.09 },
    ]);
  }

  close(): void {
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // ignore
      }
      this.ctx = null;
    }
  }
}
