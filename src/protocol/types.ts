import { isValidPublicEcdhJwk, type PublicEcdhJwk } from '../crypto/ecdh';

export const NOSTR_KIND_LOBBY = 21420;
export const NOSTR_KIND_ROOM = 21421;

export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_NICKNAME_LENGTH = 28;
export const MAX_FILE_BYTES = 512 * 1024; // 512 KB max for reliable chunked ephemeral relay transport
export const MAX_IMAGE_BYTES = 256 * 1024; // 256 KB after EXIF stripping + canvas compression
export const CHUNK_SIZE_BYTES = 24 * 1024; // 24 KB raw -> ~32 KB base64 -> well below 64 KB relay frame limits
export const EVENT_TIME_SKEW_SEC = 120;

export type RoomMode = 'private' | 'public' | 'random';
export type TtlOption = 0 | 30 | 120 | 600;

export const TTL_OPTIONS: readonly TtlOption[] = [0, 30, 120, 600] as const;

export interface ChatWireMessage {
  type: 'chat';
  id: string;
  text: string;
  senderName: string;
  ttl: TtlOption;
  ts: number;
}

export interface TypingWireMessage {
  type: 'typing';
  senderName: string;
  isTyping: boolean;
  ts: number;
}

export interface PresenceWireMessage {
  type: 'presence';
  senderName: string;
  ts: number;
}

export interface LeaveWireMessage {
  type: 'leave';
  senderName: string;
  ts: number;
}

export interface HandshakeAckWireMessage {
  type: 'handshake_ack';
  matchId: string;
  senderName: string;
  ts: number;
}

export interface FileMetaWireMessage {
  type: 'file_meta';
  id: string;
  fileId: string;
  name: string;
  mime: string;
  totalSize: number;
  totalChunks: number;
  sha256: string;
  exifStripped: boolean;
  senderName: string;
  ttl: TtlOption;
  ts: number;
}

export interface FileChunkWireMessage {
  type: 'file_chunk';
  fileId: string;
  index: number;
  data: string;
  ts: number;
}

export type WireMessage =
  | ChatWireMessage
  | TypingWireMessage
  | PresenceWireMessage
  | LeaveWireMessage
  | HandshakeAckWireMessage
  | FileMetaWireMessage
  | FileChunkWireMessage;

export interface LobbySeekPacket {
  type: 'seek';
  peerId: string;
  ecdhPub: PublicEcdhJwk;
  lang: string;
  topic: string;
  ts: number;
}

export interface LobbyOfferPacket {
  type: 'offer';
  matchId: string;
  fromPeerId: string;
  toPeerId: string;
  ecdhPub: PublicEcdhJwk;
  ts: number;
}

export interface LobbyAcceptPacket {
  type: 'accept';
  matchId: string;
  fromPeerId: string;
  toPeerId: string;
  ecdhPub: PublicEcdhJwk;
  ts: number;
}

export type LobbyPacket = LobbySeekPacket | LobbyOfferPacket | LobbyAcceptPacket;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown, maxLen: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLen;
}

function isValidTtl(value: unknown): value is TtlOption {
  return value === 0 || value === 30 || value === 120 || value === 600;
}

function isFiniteTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function sanitizeNickname(raw: string): string {
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, MAX_NICKNAME_LENGTH);
  return cleaned || 'Anonim';
}

export function sanitizeFileName(raw: string): string {
  const base = raw
    .replace(/[/\\:*?"<>|\u0000-\u001F\u007F]/g, '_')
    .trim()
    .slice(0, 96);
  return base || 'dosya.bin';
}

export function parseWireMessage(raw: unknown): WireMessage | null {
  if (!isRecord(raw) || typeof raw.type !== 'string' || !isFiniteTimestamp(raw.ts)) {
    return null;
  }

  switch (raw.type) {
    case 'chat': {
      if (
        !isNonEmptyString(raw.id, 64) ||
        !isNonEmptyString(raw.text, MAX_MESSAGE_LENGTH) ||
        !isNonEmptyString(raw.senderName, MAX_NICKNAME_LENGTH) ||
        !isValidTtl(raw.ttl)
      ) {
        return null;
      }
      return {
        type: 'chat',
        id: raw.id,
        text: raw.text,
        senderName: sanitizeNickname(raw.senderName),
        ttl: raw.ttl,
        ts: raw.ts,
      };
    }

    case 'typing': {
      if (!isNonEmptyString(raw.senderName, MAX_NICKNAME_LENGTH) || typeof raw.isTyping !== 'boolean') {
        return null;
      }
      return {
        type: 'typing',
        senderName: sanitizeNickname(raw.senderName),
        isTyping: raw.isTyping,
        ts: raw.ts,
      };
    }

    case 'presence': {
      if (!isNonEmptyString(raw.senderName, MAX_NICKNAME_LENGTH)) return null;
      return {
        type: 'presence',
        senderName: sanitizeNickname(raw.senderName),
        ts: raw.ts,
      };
    }

    case 'leave': {
      if (!isNonEmptyString(raw.senderName, MAX_NICKNAME_LENGTH)) return null;
      return {
        type: 'leave',
        senderName: sanitizeNickname(raw.senderName),
        ts: raw.ts,
      };
    }

    case 'handshake_ack': {
      if (!isNonEmptyString(raw.matchId, 64) || !isNonEmptyString(raw.senderName, MAX_NICKNAME_LENGTH)) {
        return null;
      }
      return {
        type: 'handshake_ack',
        matchId: raw.matchId,
        senderName: sanitizeNickname(raw.senderName),
        ts: raw.ts,
      };
    }

    case 'file_meta': {
      const maxChunks = Math.ceil(MAX_FILE_BYTES / CHUNK_SIZE_BYTES);
      if (
        !isNonEmptyString(raw.id, 64) ||
        !isNonEmptyString(raw.fileId, 64) ||
        !isNonEmptyString(raw.name, 128) ||
        !isNonEmptyString(raw.mime, 128) ||
        typeof raw.totalSize !== 'number' ||
        !Number.isInteger(raw.totalSize) ||
        raw.totalSize <= 0 ||
        raw.totalSize > MAX_FILE_BYTES ||
        typeof raw.totalChunks !== 'number' ||
        !Number.isInteger(raw.totalChunks) ||
        raw.totalChunks <= 0 ||
        raw.totalChunks > maxChunks ||
        !isNonEmptyString(raw.sha256, 64) ||
        !/^[0-9a-f]{64}$/.test(raw.sha256) ||
        typeof raw.exifStripped !== 'boolean' ||
        !isNonEmptyString(raw.senderName, MAX_NICKNAME_LENGTH) ||
        !isValidTtl(raw.ttl)
      ) {
        return null;
      }
      return {
        type: 'file_meta',
        id: raw.id,
        fileId: raw.fileId,
        name: sanitizeFileName(raw.name),
        mime: raw.mime,
        totalSize: raw.totalSize,
        totalChunks: raw.totalChunks,
        sha256: raw.sha256,
        exifStripped: raw.exifStripped,
        senderName: sanitizeNickname(raw.senderName),
        ttl: raw.ttl,
        ts: raw.ts,
      };
    }

    case 'file_chunk': {
      const maxChunks = Math.ceil(MAX_FILE_BYTES / CHUNK_SIZE_BYTES);
      if (
        !isNonEmptyString(raw.fileId, 64) ||
        typeof raw.index !== 'number' ||
        !Number.isInteger(raw.index) ||
        raw.index < 0 ||
        raw.index >= maxChunks ||
        !isNonEmptyString(raw.data, Math.ceil((CHUNK_SIZE_BYTES * 4) / 3) + 16)
      ) {
        return null;
      }
      return {
        type: 'file_chunk',
        fileId: raw.fileId,
        index: raw.index,
        data: raw.data,
        ts: raw.ts,
      };
    }

    default:
      return null;
  }
}

export function parseLobbyPacket(raw: unknown): LobbyPacket | null {
  if (!isRecord(raw) || typeof raw.type !== 'string' || !isFiniteTimestamp(raw.ts)) {
    return null;
  }

  switch (raw.type) {
    case 'seek': {
      if (
        !isNonEmptyString(raw.peerId, 64) ||
        !isValidPublicEcdhJwk(raw.ecdhPub) ||
        typeof raw.lang !== 'string' ||
        raw.lang.length > 16 ||
        typeof raw.topic !== 'string' ||
        raw.topic.length > 32
      ) {
        return null;
      }
      return {
        type: 'seek',
        peerId: raw.peerId,
        ecdhPub: raw.ecdhPub,
        lang: raw.lang.toLowerCase(),
        topic: raw.topic.toLowerCase(),
        ts: raw.ts,
      };
    }

    case 'offer': {
      if (
        !isNonEmptyString(raw.matchId, 64) ||
        !isNonEmptyString(raw.fromPeerId, 64) ||
        !isNonEmptyString(raw.toPeerId, 64) ||
        !isValidPublicEcdhJwk(raw.ecdhPub)
      ) {
        return null;
      }
      return {
        type: 'offer',
        matchId: raw.matchId,
        fromPeerId: raw.fromPeerId,
        toPeerId: raw.toPeerId,
        ecdhPub: raw.ecdhPub,
        ts: raw.ts,
      };
    }

    case 'accept': {
      if (
        !isNonEmptyString(raw.matchId, 64) ||
        !isNonEmptyString(raw.fromPeerId, 64) ||
        !isNonEmptyString(raw.toPeerId, 64) ||
        !isValidPublicEcdhJwk(raw.ecdhPub)
      ) {
        return null;
      }
      return {
        type: 'accept',
        matchId: raw.matchId,
        fromPeerId: raw.fromPeerId,
        toPeerId: raw.toPeerId,
        ecdhPub: raw.ecdhPub,
        ts: raw.ts,
      };
    }

    default:
      return null;
  }
}
