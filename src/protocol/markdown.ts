export type MarkdownBlock =
  | { type: 'code'; lang: string; content: string }
  | { type: 'quote'; lines: string[] }
  | { type: 'paragraph'; text: string };

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'strike'; value: string }
  | { type: 'link'; href: string; label: string };

/**
 * Splits a message into safe structured blocks (fenced code, blockquotes, paragraphs).
 * Never parses HTML tags or external image embeds.
 */
export function parseMarkdownBlocks(raw: string): MarkdownBlock[] {
  const normalized = raw.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];

  let i = 0;
  let paragraphBuf: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuf.length === 0) return;
    blocks.push({ type: 'paragraph', text: paragraphBuf.join('\n') });
    paragraphBuf = [];
  };

  while (i < lines.length) {
    const line = lines[i];
    const fenceMatch = line.match(/^```([a-zA-Z0-9_+#.-]{0,20})\s*$/);
    if (fenceMatch) {
      // Look ahead for closing fence; if none exists, treat as plain text
      let closeIdx = -1;
      for (let j = i + 1; j < lines.length; j++) {
        if (/^```\s*$/.test(lines[j])) {
          closeIdx = j;
          break;
        }
      }
      if (closeIdx !== -1) {
        flushParagraph();
        blocks.push({
          type: 'code',
          lang: fenceMatch[1].toLowerCase(),
          content: lines.slice(i + 1, closeIdx).join('\n'),
        });
        i = closeIdx + 1;
        continue;
      }
    }

    if (/^>\s?/.test(line)) {
      flushParagraph();
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'quote', lines: quoteLines });
      continue;
    }

    paragraphBuf.push(line);
    i++;
  }

  flushParagraph();
  return blocks;
}

const INLINE_REGEX =
  /(`[^`\n]+`|\*\*[^*\n]+?\*\*|~~[^~\n]+?~~|\*(?!\s)[^*\n]+?(?<!\s)\*|https?:\/\/[^\s<>()[\]"']+)/g;

const TRAILING_PUNCT = /[.,;:!?)]+$/;

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Tokenizes inline Markdown (`code`, **bold**, *italic*, ~~strike~~, http(s) links).
 * Strictly rejects javascript:, data:, vbscript:, or HTML tags — everything else stays plain text.
 */
export function parseInlineTokens(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let lastIndex = 0;

  INLINE_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INLINE_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }

    const raw = match[0];
    if (raw.startsWith('`') && raw.endsWith('`') && raw.length >= 2) {
      tokens.push({ type: 'code', value: raw.slice(1, -1) });
    } else if (raw.startsWith('**') && raw.endsWith('**') && raw.length > 4) {
      tokens.push({ type: 'bold', value: raw.slice(2, -2) });
    } else if (raw.startsWith('~~') && raw.endsWith('~~') && raw.length > 4) {
      tokens.push({ type: 'strike', value: raw.slice(2, -2) });
    } else if (raw.startsWith('*') && raw.endsWith('*') && raw.length > 2) {
      tokens.push({ type: 'italic', value: raw.slice(1, -1) });
    } else if (raw.startsWith('http://') || raw.startsWith('https://')) {
      const cleaned = raw.replace(TRAILING_PUNCT, '');
      const trailing = raw.slice(cleaned.length);
      if (isSafeHttpUrl(cleaned)) {
        tokens.push({ type: 'link', href: cleaned, label: cleaned });
      } else {
        tokens.push({ type: 'text', value: cleaned });
      }
      if (trailing) {
        tokens.push({ type: 'text', value: trailing });
      }
    } else {
      tokens.push({ type: 'text', value: raw });
    }

    lastIndex = match.index + raw.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return tokens;
}
