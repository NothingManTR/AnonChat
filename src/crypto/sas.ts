import { bytesToHex } from './encoding';

// 64 visually distinct, single-codepoint-friendly symbols (no skin tone / ZWJ variants)
const SAS_EMOJIS = [
  '🦊', '🦉', '🐺', '🐙', '🦋', '🐢', '🐬', '🦅',
  '🌵', '🌲', '🍄', '🌻', '🌙', '⭐', '🔥', '💧',
  '⚡', '❄️', '🌈', '🌊', '🌋', '🧭', '⚓', '🔑',
  '🛡️', '🔮', '💎', '🧩', '🎯', '🎸', '🎺', '🚀',
  '🛸', '⛵', '🚲', '🚂', '🏛️', '🏔️', '🏝️', '🪐',
  '🍎', '🍋', '🍉', '🍇', '🥑', '🌶️', '🍯', '🥨',
  '☕', '🍵', '🎲', '♟️', '🎭', '🎨', '📚', '🔬',
  '🔭', '🧲', '⚙️', '💡', '🕯️', '🔔', '📯', '🪁',
] as const;

export interface SasCode {
  emojis: string[];
  hex: string;
  display: string;
}

/**
 * Formats 16 derived SAS bytes into 4 emojis (24 bits) + 6 uppercase hex chars (24 bits) = 48 bits.
 */
export function formatSas(sasBytes: Uint8Array): SasCode {
  if (sasBytes.length < 7) {
    throw new Error('SAS requires at least 7 bytes');
  }
  const emojis = [
    SAS_EMOJIS[sasBytes[0] & 63],
    SAS_EMOJIS[sasBytes[1] & 63],
    SAS_EMOJIS[sasBytes[2] & 63],
    SAS_EMOJIS[sasBytes[3] & 63],
  ];
  const hex = bytesToHex(sasBytes.subarray(4, 7)).toUpperCase();
  return {
    emojis,
    hex,
    display: `${emojis.join(' ')} · ${hex}`,
  };
}
