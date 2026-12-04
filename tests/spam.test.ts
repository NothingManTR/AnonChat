import { describe, it, expect } from 'vitest';
import { IncomingRateLimiter, SpamGuard } from '../src/protocol/spamGuard';

describe('SpamGuard (Local Outgoing Anti-Spam)', () => {
  it('allows normal conversation and blocks rapid burst floods with escalating cooldown', () => {
    const guard = new SpamGuard({
      burstWindowMs: 8_000,
      burstMax: 5,
      baseCooldownMs: 10_000,
      maxCooldownMs: 30_000,
    });
    const t0 = 1_000_000;

    // 5 distinct messages within 4 seconds are allowed
    for (let i = 0; i < 5; i++) {
      const res = guard.checkAndRecordText(`message ${i}`, t0 + i * 500);
      expect(res.allowed).toBe(true);
    }

    // 6th message triggers burst spam cooldown (10s)
    const blocked = guard.checkAndRecordText('message 5', t0 + 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe('burst');
    expect(blocked.retryAfterMs).toBe(10_000);
    expect(blocked.strikes).toBe(1);

    // Still blocked during cooldown
    const stillBlocked = guard.checkAndRecordText('another', t0 + 8000);
    expect(stillBlocked.allowed).toBe(false);
    expect(stillBlocked.retryAfterMs).toBeGreaterThan(0);

    // Allowed again once cooldown passes
    const allowedAfter = guard.checkAndRecordText('calm again', t0 + 13_500);
    expect(allowedAfter.allowed).toBe(true);
  });

  it('blocks repeated identical messages (3rd duplicate within window)', () => {
    const guard = new SpamGuard();
    const t0 = 2_000_000;

    expect(guard.checkAndRecordText('Hello   World', t0).allowed).toBe(true);
    expect(guard.checkAndRecordText('hello world', t0 + 1000).allowed).toBe(true);

    const dup = guard.checkAndRecordText('  HELLO   world  ', t0 + 2000);
    expect(dup.allowed).toBe(false);
    expect(dup.reason).toBe('duplicate');
  });

  it('blocks rapid file upload floods', () => {
    const guard = new SpamGuard({ fileWindowMs: 20_000, fileMax: 2 });
    const t0 = 3_000_000;

    expect(guard.checkAndRecordFile(t0).allowed).toBe(true);
    expect(guard.checkAndRecordFile(t0 + 1000).allowed).toBe(true);

    const flood = guard.checkAndRecordFile(t0 + 2000);
    expect(flood.allowed).toBe(false);
    expect(flood.reason).toBe('file_flood');
  });
});

describe('IncomingRateLimiter (Remote Abuse Defense)', () => {
  it('throttles an abusive sender without affecting honest peers', () => {
    const limiter = new IncomingRateLimiter(10_000, 3);
    const t0 = 5_000_000;

    expect(limiter.allow('spammer', t0)).toBe(true);
    expect(limiter.allow('spammer', t0 + 100)).toBe(true);
    expect(limiter.allow('spammer', t0 + 200)).toBe(true);
    expect(limiter.allow('spammer', t0 + 300)).toBe(false);

    // Honest peer is completely unaffected
    expect(limiter.allow('honest', t0 + 300)).toBe(true);

    // Spammer recovers after sliding window expires
    expect(limiter.allow('spammer', t0 + 10_500)).toBe(true);
  });
});
