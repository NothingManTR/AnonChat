import { useState } from 'preact/hooks';
import {
  parseInlineTokens,
  parseMarkdownBlocks,
  type InlineToken,
  type MarkdownBlock,
} from '../protocol/markdown';
import { IconCopy } from './Icons';

interface MarkdownBodyProps {
  text: string;
  copyLabel: string;
  copiedLabel: string;
}

function renderInline(tokens: InlineToken[]) {
  return tokens.map((tok, i) => {
    switch (tok.type) {
      case 'code':
        return (
          <code key={i} class="md-inline-code">
            {tok.value}
          </code>
        );
      case 'bold':
        return <strong key={i}>{tok.value}</strong>;
      case 'italic':
        return <em key={i}>{tok.value}</em>;
      case 'strike':
        return <del key={i}>{tok.value}</del>;
      case 'link':
        return (
          <a key={i} href={tok.href} target="_blank" rel="noopener noreferrer">
            {tok.label}
          </a>
        );
      default:
        return tok.value;
    }
  });
}

function CodeBlock({
  lang,
  content,
  copyLabel,
  copiedLabel,
}: {
  lang: string;
  content: string;
  copyLabel: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(content).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div class="md-code-block">
      <div class="md-code-head">
        <span class="mono">{lang || 'code'}</span>
        <button type="button" class="md-copy-btn" onClick={handleCopy}>
          <IconCopy size={11} />
          {copied ? copiedLabel : copyLabel}
        </button>
      </div>
      <pre class="md-code-pre">
        <code>{content}</code>
      </pre>
    </div>
  );
}

export function MarkdownBody({ text, copyLabel, copiedLabel }: MarkdownBodyProps) {
  const blocks: MarkdownBlock[] = parseMarkdownBlocks(text);

  return (
    <div class="md-body">
      {blocks.map((block, idx) => {
        if (block.type === 'code') {
          return (
            <CodeBlock
              key={idx}
              lang={block.lang}
              content={block.content}
              copyLabel={copyLabel}
              copiedLabel={copiedLabel}
            />
          );
        }
        if (block.type === 'quote') {
          return (
            <blockquote key={idx} class="md-quote">
              {block.lines.map((line, lineIdx) => (
                <div key={lineIdx}>{renderInline(parseInlineTokens(line))}</div>
              ))}
            </blockquote>
          );
        }
        return (
          <div key={idx} class="md-paragraph">
            {renderInline(parseInlineTokens(block.text))}
          </div>
        );
      })}
    </div>
  );
}
