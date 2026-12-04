import {
  base64UrlToBytes,
  bytesToBase64Url,
  bytesToHex,
  bytesToUtf8,
  randomBytes,
  toArrayBufferBytes,
  utf8ToBytes,
} from './encoding';
import { formatSas, type SasCode } from './sas';

export const PBKDF2_ITERATIONS = 600_000;
const HKDF_SALT_LABEL = 'anonchat:v1:hkdf-salt';
const INFO_ENC = 'anonchat:v1:enc';
const INFO_ROUTING = 'anonchat:v1:routing';
const INFO_SAS = 'anonchat:v1:sas';
const ENVELOPE_VERSION_V1 = 'v1';
const ENVELOPE_VERSION_V2 = 'v2';
const MIN_PADDED_BUCKET_BYTES = 256;

function padPlaintextToBucket(plainBytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const headerLen = 4;
  const minRequired = headerLen + plainBytes.byteLength;
  let bucketSize = MIN_PADDED_BUCKET_BYTES;
  while (bucketSize < minRequired) {
    bucketSize *= 2;
  }

  const padded = new Uint8Array(new ArrayBuffer(bucketSize));
  const view = new DataView(padded.buffer);
  view.setUint32(0, plainBytes.byteLength, false);
  padded.set(plainBytes, headerLen);

  const padLen = bucketSize - minRequired;
  if (padLen > 0) {
    const noise = randomBytes(padLen);
    padded.set(noise, minRequired);
  }
  return padded;
}

function unpadPlaintext(padded: Uint8Array): Uint8Array {
  if (padded.byteLength < 4) {
    throw new Error('Malformed padded plaintext');
  }
  const view = new DataView(padded.buffer, padded.byteOffset, padded.byteLength);
  const realLen = view.getUint32(0, false);
  if (realLen === 0 || 4 + realLen > padded.byteLength) {
    throw new Error('Invalid padded length header');
  }
  return padded.subarray(4, 4 + realLen);
}

export interface RoomKeyMaterial {
  encKey: CryptoKey;
  roomTag: string;
  sas: SasCode;
}

export function generateRoomSecret(): Uint8Array<ArrayBuffer> {
  return randomBytes(32);
}

export function normalizePublicSlug(rawSlug: string): string {
  const cleaned = rawSlug
    .trim()
    .toLowerCase()
    .replace(/^#+/, '')
    .replace(/[^a-z0-9çğıöşü_-]+/gi, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return cleaned || 'genel';
}

export async function derivePublicRoomSecret(rawSlug: string): Promise<Uint8Array<ArrayBuffer>> {
  const slug = normalizePublicSlug(rawSlug);
  const digest = await crypto.subtle.digest('SHA-256', utf8ToBytes(`anonchat:v1:public:${slug}`));
  return new Uint8Array(digest);
}

export async function strengthenSecretWithPassphrase(
  roomSecret: Uint8Array,
  passphrase: string,
  iterations = PBKDF2_ITERATIONS
): Promise<Uint8Array<ArrayBuffer>> {
  const trimmed = passphrase.trim();
  if (!trimmed) {
    return toArrayBufferBytes(roomSecret);
  }
  const baseKey = await crypto.subtle.importKey(
    'raw',
    utf8ToBytes(trimmed),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: toArrayBufferBytes(roomSecret),
      iterations,
    },
    baseKey,
    256
  );
  return new Uint8Array(derived);
}

export async function deriveRoomMaterial(effectiveSecret: Uint8Array): Promise<RoomKeyMaterial> {
  if (effectiveSecret.byteLength < 16) {
    throw new Error('Room secret must be at least 16 bytes');
  }

  const hkdfSaltBuf = await crypto.subtle.digest('SHA-256', utf8ToBytes(HKDF_SALT_LABEL));
  const hkdfSalt = new Uint8Array(hkdfSaltBuf);

  const ikmKey = await crypto.subtle.importKey(
    'raw',
    toArrayBufferBytes(effectiveSecret),
    'HKDF',
    false,
    ['deriveKey', 'deriveBits']
  );

  const encKey = await crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: hkdfSalt,
      info: utf8ToBytes(INFO_ENC),
    },
    ikmKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  const routingBits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: hkdfSalt,
      info: utf8ToBytes(INFO_ROUTING),
    },
    ikmKey,
    128
  );
  const roomTag = bytesToHex(new Uint8Array(routingBits));

  const sasBits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: hkdfSalt,
      info: utf8ToBytes(INFO_SAS),
    },
    ikmKey,
    128
  );
  const sas = formatSas(new Uint8Array(sasBits));

  return { encKey, roomTag, sas };
}

export async function encryptJson(
  encKey: CryptoKey,
  payload: unknown,
  aad: string
): Promise<string> {
  const iv = randomBytes(12);
  const rawPlaintext = utf8ToBytes(JSON.stringify(payload));
  const paddedPlaintext = padPlaintextToBucket(rawPlaintext);
  const ciphertext = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: utf8ToBytes(aad),
    },
    encKey,
    paddedPlaintext
  );
  return `${ENVELOPE_VERSION_V2}.${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(ciphertext))}`;
}

export async function decryptJson<T = unknown>(
  encKey: CryptoKey,
  envelope: string,
  aad: string
): Promise<T> {
  const parts = envelope.split('.');
  if (
    parts.length !== 3 ||
    (parts[0] !== ENVELOPE_VERSION_V2 && parts[0] !== ENVELOPE_VERSION_V1)
  ) {
    throw new Error('Malformed encrypted envelope');
  }
  const version = parts[0];
  const iv = base64UrlToBytes(parts[1]);
  if (iv.byteLength !== 12) {
    throw new Error('Invalid AES-GCM IV length');
  }
  const ciphertext = base64UrlToBytes(parts[2]);
  const plaintextBuf = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: utf8ToBytes(aad),
    },
    encKey,
    ciphertext
  );
  const plainBytes = new Uint8Array(plaintextBuf);
  const jsonBytes = version === ENVELOPE_VERSION_V2 ? unpadPlaintext(plainBytes) : plainBytes;
  return JSON.parse(bytesToUtf8(jsonBytes)) as T;
}

export function buildInviteHash(roomSecret: Uint8Array, hasPassphrase = false): string {
  const encoded = bytesToBase64Url(roomSecret);
  return hasPassphrase ? `#r=${encoded}&p=1` : `#r=${encoded}`;
}

export interface ParsedInviteHash {
  roomSecret: Uint8Array<ArrayBuffer>;
  hasPassphrase: boolean;
}

export function parseInviteHash(hash: string): ParsedInviteHash | null {
  const cleaned = hash.replace(/^#/, '').trim();
  if (!cleaned) return null;
  const params = new URLSearchParams(cleaned);
  const secretStr = params.get('r');
  if (!secretStr) return null;
  try {
    const roomSecret = base64UrlToBytes(secretStr);
    if (roomSecret.byteLength !== 32) {
      return null;
    }
    return {
      roomSecret,
      hasPassphrase: params.get('p') === '1',
    };
  } catch {
    return null;
  }
}

export function parsePublicHash(hash: string): string | null {
  const cleaned = hash.replace(/^#/, '').trim();
  if (!cleaned) return null;
  const params = new URLSearchParams(cleaned);
  const pub = params.get('pub');
  if (!pub) return null;
  return normalizePublicSlug(pub);
}
