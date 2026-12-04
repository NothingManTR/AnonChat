import { base64ToBytes, bytesToBase64, bytesToHex, randomBytes, toArrayBufferBytes } from '../crypto/encoding';
import {
  CHUNK_SIZE_BYTES,
  MAX_FILE_BYTES,
  MAX_IMAGE_BYTES,
  sanitizeFileName,
  type FileChunkWireMessage,
  type FileMetaWireMessage,
} from './types';

export function anonymizeFileName(originalName: string, isImage: boolean): string {
  const clean = sanitizeFileName(originalName);
  const dotIdx = clean.lastIndexOf('.');
  let ext = '';
  if (dotIdx > 0 && dotIdx < clean.length - 1) {
    const rawExt = clean.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 6);
    if (rawExt) ext = `.${rawExt}`;
  }
  const rand = bytesToHex(randomBytes(3));
  if (isImage) {
    return `img_${rand}${ext || '.jpg'}`;
  }
  return `file_${rand}${ext || '.bin'}`;
}

export function isExifStrippableImageMime(mime: string): boolean {
  return SAFE_EXIF_STRIP_IMAGE_MIMES.has(mime);
}

export interface PreparedFile {
  name: string;
  mime: string;
  bytes: Uint8Array<ArrayBuffer>;
  sha256: string;
  chunks: string[];
  exifStripped: boolean;
}

export interface AssembledFile {
  meta: FileMetaWireMessage;
  senderPubkey: string;
  bytes: Uint8Array<ArrayBuffer>;
}

interface PendingTransfer {
  meta?: FileMetaWireMessage;
  senderPubkey: string;
  chunks: Map<number, Uint8Array<ArrayBuffer>>;
  updatedAt: number;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', toArrayBufferBytes(bytes));
  return bytesToHex(new Uint8Array(digest));
}

export function chunkBytes(bytes: Uint8Array, chunkSize = CHUNK_SIZE_BYTES): string[] {
  if (bytes.byteLength === 0) {
    throw new Error('Cannot chunk empty file');
  }
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new Error(`Dosya boyutu limiti aşıldı (maks. ${Math.round(MAX_FILE_BYTES / 1024)} KB)`);
  }
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.byteLength; offset += chunkSize) {
    const end = Math.min(offset + chunkSize, bytes.byteLength);
    chunks.push(bytesToBase64(bytes.subarray(offset, end)));
  }
  return chunks;
}

export async function prepareRawBytesForTransfer(
  bytes: Uint8Array,
  name: string,
  mime: string,
  exifStripped = false
): Promise<PreparedFile> {
  if (bytes.byteLength === 0) {
    throw new Error('Boş dosya gönderilemez');
  }
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new Error(`Dosya çok büyük (maksimum ${Math.round(MAX_FILE_BYTES / 1024)} KB)`);
  }
  const owned = toArrayBufferBytes(bytes);
  const sha256 = await sha256Hex(owned);
  const chunks = chunkBytes(owned);
  return {
    name: sanitizeFileName(name),
    mime: mime || 'application/octet-stream',
    bytes: owned,
    sha256,
    chunks,
    exifStripped,
  };
}

/**
 * Re-encodes raster images through an offscreen Canvas to guarantee 100% EXIF / GPS / camera metadata removal
 * and downscales to stay within MAX_IMAGE_BYTES for reliable ephemeral relay transfer.
 */
export async function stripImageExifAndCompress(file: File): Promise<{
  bytes: Uint8Array<ArrayBuffer>;
  mime: string;
  name: string;
}> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Görsel okunamadı'));
      el.src = bitmapUrl;
    });

    const maxDim = 1280;
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (width <= 0 || height <= 0) {
      throw new Error('Geçersiz görsel boyutları');
    }

    if (width > maxDim || height > maxDim) {
      const scale = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas bağlamı oluşturulamadı');
    }

    const mime = 'image/jpeg';
    let scaleStep = 1;
    for (let attempt = 0; attempt < 5; attempt++) {
      canvas.width = Math.max(1, Math.round(width * scaleStep));
      canvas.height = Math.max(1, Math.round(height * scaleStep));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0b0e14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.85, 0.72, 0.58, 0.45]) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), mime, quality)
        );
        if (blob && blob.size <= MAX_IMAGE_BYTES) {
          const buf = await blob.arrayBuffer();
          return {
            bytes: new Uint8Array(buf),
            mime,
            name: anonymizeFileName('image.jpg', true),
          };
        }
      }
      scaleStep *= 0.75;
    }

    throw new Error('Görsel 256 KB sınırına sıkıştırılamadı');
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

const SAFE_EXIF_STRIP_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/bmp',
  'image/avif',
]);

export async function prepareOutgoingFile(file: File): Promise<PreparedFile> {
  if (file.size === 0) {
    throw new Error('Boş dosya gönderilemez');
  }

  if (SAFE_EXIF_STRIP_IMAGE_MIMES.has(file.type) && typeof document !== 'undefined') {
    const cleaned = await stripImageExifAndCompress(file);
    return prepareRawBytesForTransfer(cleaned.bytes, cleaned.name, cleaned.mime, true);
  }

  if (file.size > MAX_FILE_BYTES) {
    throw new Error(
      `Dosya boyutu ${Math.round(MAX_FILE_BYTES / 1024)} KB sınırını aşıyor (${Math.round(file.size / 1024)} KB)`
    );
  }

  const buffer = await file.arrayBuffer();
  return prepareRawBytesForTransfer(
    new Uint8Array(buffer),
    anonymizeFileName(file.name, file.type.startsWith('image/')),
    file.type || 'application/octet-stream',
    false
  );
}

/**
 * RAM-only chunk reassembler with bounded concurrency, staleness eviction, and SHA-256 verification.
 */
export class FileReassembler {
  private readonly transfers = new Map<string, PendingTransfer>();
  private readonly maxConcurrent: number;
  private readonly staleMs: number;

  constructor(maxConcurrent = 16, staleMs = 60_000) {
    this.maxConcurrent = maxConcurrent;
    this.staleMs = staleMs;
  }

  private key(senderPubkey: string, fileId: string): string {
    return `${senderPubkey}:${fileId}`;
  }

  private prune(now: number): void {
    for (const [k, transfer] of this.transfers) {
      if (now - transfer.updatedAt > this.staleMs) {
        for (const chunk of transfer.chunks.values()) chunk.fill(0);
        transfer.chunks.clear();
        this.transfers.delete(k);
      }
    }
    while (this.transfers.size > this.maxConcurrent) {
      const oldestKey = this.transfers.keys().next().value;
      if (!oldestKey) break;
      const old = this.transfers.get(oldestKey);
      if (old) {
        for (const chunk of old.chunks.values()) chunk.fill(0);
        old.chunks.clear();
      }
      this.transfers.delete(oldestKey);
    }
  }

  async addMeta(
    senderPubkey: string,
    meta: FileMetaWireMessage,
    now = Date.now()
  ): Promise<{ progress: number; completed: AssembledFile | null }> {
    this.prune(now);
    const k = this.key(senderPubkey, meta.fileId);
    const existing = this.transfers.get(k) ?? {
      senderPubkey,
      chunks: new Map<number, Uint8Array<ArrayBuffer>>(),
      updatedAt: now,
    };
    existing.meta = meta;
    existing.updatedAt = now;
    this.transfers.set(k, existing);
    return this.tryFinalize(k, existing);
  }

  async addChunk(
    senderPubkey: string,
    chunk: FileChunkWireMessage,
    now = Date.now()
  ): Promise<{ progress: number; completed: AssembledFile | null }> {
    this.prune(now);
    const k = this.key(senderPubkey, chunk.fileId);
    const existing = this.transfers.get(k) ?? {
      senderPubkey,
      chunks: new Map<number, Uint8Array<ArrayBuffer>>(),
      updatedAt: now,
    };

    const decoded = base64ToBytes(chunk.data);
    if (decoded.byteLength > CHUNK_SIZE_BYTES + 4) {
      throw new Error('Chunk exceeds maximum allowed size');
    }

    existing.chunks.set(chunk.index, decoded);
    existing.updatedAt = now;
    this.transfers.set(k, existing);
    return this.tryFinalize(k, existing);
  }

  private async tryFinalize(
    k: string,
    transfer: PendingTransfer
  ): Promise<{ progress: number; completed: AssembledFile | null }> {
    const meta = transfer.meta;
    if (!meta) {
      return { progress: 0, completed: null };
    }

    const received = transfer.chunks.size;
    const progress = Math.min(1, received / meta.totalChunks);

    if (received < meta.totalChunks) {
      return { progress, completed: null };
    }

    // Verify contiguous indices 0..totalChunks-1
    let totalLen = 0;
    for (let i = 0; i < meta.totalChunks; i++) {
      const part = transfer.chunks.get(i);
      if (!part) {
        return { progress, completed: null };
      }
      totalLen += part.byteLength;
    }

    if (totalLen !== meta.totalSize || totalLen > MAX_FILE_BYTES) {
      this.drop(k);
      throw new Error('Dosya boyutu metadata ile uyuşmuyor');
    }

    const assembled = new Uint8Array(new ArrayBuffer(totalLen));
    let offset = 0;
    for (let i = 0; i < meta.totalChunks; i++) {
      const part = transfer.chunks.get(i)!;
      assembled.set(part, offset);
      offset += part.byteLength;
    }

    const actualHash = await sha256Hex(assembled);
    this.drop(k);

    if (actualHash !== meta.sha256) {
      assembled.fill(0);
      throw new Error('Dosya SHA-256 bütünlük doğrulaması başarısız');
    }

    return {
      progress: 1,
      completed: {
        meta,
        senderPubkey: transfer.senderPubkey,
        bytes: assembled,
      },
    };
  }

  private drop(k: string): void {
    const entry = this.transfers.get(k);
    if (entry) {
      for (const chunk of entry.chunks.values()) chunk.fill(0);
      entry.chunks.clear();
      this.transfers.delete(k);
    }
  }

  clear(): void {
    for (const k of Array.from(this.transfers.keys())) {
      this.drop(k);
    }
  }

  get pendingCount(): number {
    return this.transfers.size;
  }
}
