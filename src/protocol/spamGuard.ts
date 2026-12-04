export type SpamReason = 'burst' | 'sustained' | 'duplicate' | 'file_flood';

export interface SpamCheckResult {
  allowed: boolean;
  reason?: SpamReason;
  retryAfterMs?: number;
  strikes: number;
}

export interface SpamGuardOptions {
  burstWindowMs?: number;
  burstMax?: number;
  sustainedWindowMs?: number;
  sustainedMax?: number;
  duplicateWindowMs?: number;
  duplicateMax?: number;
  fileWindowMs?: number;
  fileMax?: number;
  baseCooldownMs?: number;
  maxCooldownMs?: number;
  strikeResetMs?: number;
}

/**
 * Strictly RAM-only outgoing spam detector.
 * Blocks abusive bursts/duplicates locally before encryption/publish and triggers a private cooldown warning.
 */
export class SpamGuard {
  private readonly burstWindowMs: number;
  private readonly burstMax: number;
  private readonly sustainedWindowMs: number;
  private readonly sustainedMax: number;
  private readonly duplicateWindowMs: number;
  private readonly duplicateMax: number;
  private readonly fileWindowMs: number;
  private readonly fileMax: number;
  private readonly baseCooldownMs: number;
  private readonly maxCooldownMs: number;
  private readonly strikeResetMs: number;

  private readonly msgTimestamps: number[] = [];
  private readonly fileTimestamps: number[] = [];
  private readonly recentTexts: Array<{ text: string; ts: number }> = [];

  private cooldownUntil = 0;
  private lastReason: SpamReason = 'burst';
  private strikes = 0;
  private lastStrikeAt = 0;

  constructor(opts: SpamGuardOptions = {}) {
    this.burstWindowMs = opts.burstWindowMs ?? 8_000;
    this.burstMax = opts.burstMax ?? 5;
    this.sustainedWindowMs = opts.sustainedWindowMs ?? 30_000;
    this.sustainedMax = opts.sustainedMax ?? 12;
    this.duplicateWindowMs = opts.duplicateWindowMs ?? 20_000;
    this.duplicateMax = opts.duplicateMax ?? 2; // 3rd identical message within 20s triggers duplicate guard
    this.fileWindowMs = opts.fileWindowMs ?? 20_000;
    this.fileMax = opts.fileMax ?? 2;
    this.baseCooldownMs = opts.baseCooldownMs ?? 10_000;
    this.maxCooldownMs = opts.maxCooldownMs ?? 30_000;
    this.strikeResetMs = opts.strikeResetMs ?? 60_000;
  }

  private prune(now: number): void {
    while (this.msgTimestamps.length > 0 && now - this.msgTimestamps[0] > this.sustainedWindowMs) {
      this.msgTimestamps.shift();
    }
    while (this.fileTimestamps.length > 0 && now - this.fileTimestamps[0] > this.fileWindowMs) {
      this.fileTimestamps.shift();
    }
    while (this.recentTexts.length > 0 && now - this.recentTexts[0].ts > this.duplicateWindowMs) {
      this.recentTexts.shift();
    }
    if (this.strikes > 0 && now - this.lastStrikeAt > this.strikeResetMs && now >= this.cooldownUntil) {
      this.strikes = 0;
    }
  }

  private triggerCooldown(reason: SpamReason, now: number): SpamCheckResult {
    this.strikes = Math.min(this.strikes + 1, 5);
    this.lastStrikeAt = now;
    this.lastReason = reason;
    const duration = Math.min(this.maxCooldownMs, this.baseCooldownMs * this.strikes);
    this.cooldownUntil = now + duration;
    return {
      allowed: false,
      reason,
      retryAfterMs: duration,
      strikes: this.strikes,
    };
  }

  getRemainingCooldownMs(now = Date.now()): number {
    return Math.max(0, this.cooldownUntil - now);
  }

  getActiveReason(now = Date.now()): SpamReason | null {
    return now < this.cooldownUntil ? this.lastReason : null;
  }

  checkAndRecordText(rawText: string, now = Date.now()): SpamCheckResult {
    this.prune(now);

    if (now < this.cooldownUntil) {
      return {
        allowed: false,
        reason: this.lastReason,
        retryAfterMs: this.cooldownUntil - now,
        strikes: this.strikes,
      };
    }

    const normalized = rawText.trim().toLowerCase().replace(/\s+/g, ' ');

    // 1. Burst check (> 5 messages in 8s)
    const burstCount = this.msgTimestamps.filter((ts) => now - ts <= this.burstWindowMs).length;
    if (burstCount >= this.burstMax) {
      return this.triggerCooldown('burst', now);
    }

    // 2. Sustained rate check (> 12 messages in 30s)
    if (this.msgTimestamps.length >= this.sustainedMax) {
      return this.triggerCooldown('sustained', now);
    }

    // 3. Duplicate repetition check (3rd identical text within 20s)
    const sameCount = this.recentTexts.filter((entry) => entry.text === normalized).length;
    if (normalized.length > 0 && sameCount >= this.duplicateMax) {
      return this.triggerCooldown('duplicate', now);
    }

    this.msgTimestamps.push(now);
    this.recentTexts.push({ text: normalized, ts: now });
    return { allowed: true, strikes: this.strikes };
  }

  checkAndRecordFile(now = Date.now()): SpamCheckResult {
    this.prune(now);

    if (now < this.cooldownUntil) {
      return {
        allowed: false,
        reason: this.lastReason,
        retryAfterMs: this.cooldownUntil - now,
        strikes: this.strikes,
      };
    }

    if (this.fileTimestamps.length >= this.fileMax) {
      return this.triggerCooldown('file_flood', now);
    }

    this.fileTimestamps.push(now);
    return { allowed: true, strikes: this.strikes };
  }

  reset(): void {
    this.msgTimestamps.length = 0;
    this.fileTimestamps.length = 0;
    this.recentTexts.length = 0;
    this.cooldownUntil = 0;
    this.strikes = 0;
    this.lastStrikeAt = 0;
  }
}

/**
 * Defensive incoming rate limiter per remote sender pubkey so modified clients cannot flood honest users.
 */
export class IncomingRateLimiter {
  private readonly windows = new Map<string, number[]>();
  private readonly windowMs: number;
  private readonly maxPerWindow: number;

  constructor(windowMs = 10_000, maxPerWindow = 8) {
    this.windowMs = windowMs;
    this.maxPerWindow = maxPerWindow;
  }

  allow(senderPubkey: string, now = Date.now()): boolean {
    let list = this.windows.get(senderPubkey);
    if (!list) {
      list = [];
      this.windows.set(senderPubkey, list);
    }
    while (list.length > 0 && now - list[0] > this.windowMs) {
      list.shift();
    }
    if (list.length >= this.maxPerWindow) {
      return false;
    }
    list.push(now);
    if (this.windows.size > 200) {
      const oldest = this.windows.keys().next().value;
      if (oldest) this.windows.delete(oldest);
    }
    return true;
  }

  clear(): void {
    this.windows.clear();
  }
}
