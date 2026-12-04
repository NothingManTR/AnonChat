import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC_DIR = join(process.cwd(), 'src');

function collectSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (full.endsWith('.ts') || full.endsWith('.tsx')) {
      files.push(full);
    }
  }
  return files;
}

const FORBIDDEN_PATTERNS: Array<{ name: string; regex: RegExp; allowInAudit?: boolean }> = [
  { name: 'localStorage access', regex: /\b(window\.|globalThis\.)?localStorage\s*[.[]/, allowInAudit: true },
  { name: 'sessionStorage access', regex: /\b(window\.|globalThis\.)?sessionStorage\s*[.[]/, allowInAudit: true },
  { name: 'indexedDB access', regex: /\b(window\.|globalThis\.)?indexedDB\s*[.[]/, allowInAudit: true },
  { name: 'document.cookie access', regex: /\bdocument\.cookie\b/, allowInAudit: true },
  { name: 'storage write', regex: /\.(setItem|removeItem)\s*\(/, allowInAudit: false },
  { name: 'cookie write', regex: /document\.cookie\s*=/, allowInAudit: false },
  { name: 'Cache API open', regex: /\bcaches\.open\b/, allowInAudit: false },
  { name: 'External CDN/Tracker URL', regex: /https?:\/\/(fonts\.googleapis|cdn\.|unpkg\.|cdnjs\.|google-analytics|googletagmanager)/i, allowInAudit: false },
];

describe('Zero-Storage & Zero-Tracker Static Audit', () => {
  it('contains zero persistent browser storage or external tracker calls across src/', () => {
    const files = collectSourceFiles(SRC_DIR);
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const rel = relative(SRC_DIR, file);
      const isAuditModule = rel === join('privacy', 'audit.ts');
      const content = readFileSync(file, 'utf-8');

      for (const rule of FORBIDDEN_PATTERNS) {
        if (rule.allowInAudit && isAuditModule) continue;
        if (rule.regex.test(content)) {
          violations.push(`${rel}: forbidden pattern "${rule.name}" matched`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
