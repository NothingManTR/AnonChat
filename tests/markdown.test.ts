import { describe, it, expect } from 'vitest';
import { parseInlineTokens, parseMarkdownBlocks } from '../src/protocol/markdown';

describe('XSS-Safe Markdown & Code Block Parser', () => {
  it('parses fenced code blocks, blockquotes, and paragraphs cleanly', () => {
    const input = [
      'Here is **bold** and `inline()` code:',
      '```ts',
      'const key = await crypto.subtle.generateKey(...);',
      '```',
      '> quoted line 1',
      '> quoted line 2',
    ].join('\n');

    const blocks = parseMarkdownBlocks(input);
    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toEqual({ type: 'paragraph', text: 'Here is **bold** and `inline()` code:' });
    expect(blocks[1]).toEqual({
      type: 'code',
      lang: 'ts',
      content: 'const key = await crypto.subtle.generateKey(...);',
    });
    expect(blocks[2]).toEqual({ type: 'quote', lines: ['quoted line 1', 'quoted line 2'] });
  });

  it('tokenizes inline bold, italic, strike, code, and safe https links', () => {
    const tokens = parseInlineTokens('Use **AES** *now* ~~old~~ `iv` at https://example.com/a.');
    expect(tokens).toEqual([
      { type: 'text', value: 'Use ' },
      { type: 'bold', value: 'AES' },
      { type: 'text', value: ' ' },
      { type: 'italic', value: 'now' },
      { type: 'text', value: ' ' },
      { type: 'strike', value: 'old' },
      { type: 'text', value: ' ' },
      { type: 'code', value: 'iv' },
      { type: 'text', value: ' at ' },
      { type: 'link', href: 'https://example.com/a', label: 'https://example.com/a' },
      { type: 'text', value: '.' },
    ]);
  });

  it('never turns HTML tags, javascript: URLs, or external markdown images into executable tokens', () => {
    const malicious = '<script>alert(1)</script> javascript:alert(2) ![track](https://evil.test/px.png)';
    const tokens = parseInlineTokens(malicious);
    // No HTML execution — <script> and javascript: stay literal text
    expect(tokens.some((t) => t.type === 'text' && t.value.includes('<script>alert(1)</script>'))).toBe(true);
    expect(tokens.some((t) => t.type === 'link' && t.href.startsWith('javascript:'))).toBe(false);
    // No image token type exists at all
    expect(tokens.every((t) => (t.type as string) !== 'image')).toBe(true);
  });
});
