import { describe, it, expect } from 'vitest';
import {
  anonymizeFileName,
  FileReassembler,
  prepareRawBytesForTransfer,
} from '../src/protocol/media';
import { CHUNK_SIZE_BYTES, MAX_FILE_BYTES, parseWireMessage } from '../src/protocol/types';
import { bytesToHex, randomBytes } from '../src/crypto/encoding';

describe('RAM-Only Chunked Media Transfer & Integrity Verification', () => {
  it('chunks and reassembles multi-chunk binary files even when chunks arrive out of order', async () => {
    const payload = randomBytes(CHUNK_SIZE_BYTES * 2 + 1337);
    const prepared = await prepareRawBytesForTransfer(payload, 'rapor/../test?.png', 'image/png', true);

    expect(prepared.chunks).toHaveLength(3);
    expect(prepared.name).toBe('rapor_.._test_.png');

    const reassembler = new FileReassembler();
    const sender = 'peer_pubkey_a';
    const fileId = 'file-001';

    // Deliver chunk 2 BEFORE meta and chunk 0
    const r1 = await reassembler.addChunk(sender, {
      type: 'file_chunk',
      fileId,
      index: 2,
      data: prepared.chunks[2],
      ts: Date.now(),
    });
    expect(r1.completed).toBeNull();

    const r2 = await reassembler.addMeta(sender, {
      type: 'file_meta',
      id: 'msg-1',
      fileId,
      name: prepared.name,
      mime: prepared.mime,
      totalSize: payload.byteLength,
      totalChunks: prepared.chunks.length,
      sha256: prepared.sha256,
      exifStripped: true,
      senderName: 'Gezgin',
      ttl: 120,
      ts: Date.now(),
    });
    expect(r2.completed).toBeNull();

    const r3 = await reassembler.addChunk(sender, {
      type: 'file_chunk',
      fileId,
      index: 0,
      data: prepared.chunks[0],
      ts: Date.now(),
    });
    expect(r3.completed).toBeNull();

    const r4 = await reassembler.addChunk(sender, {
      type: 'file_chunk',
      fileId,
      index: 1,
      data: prepared.chunks[1],
      ts: Date.now(),
    });

    expect(r4.progress).toBe(1);
    expect(r4.completed).not.toBeNull();
    expect(bytesToHex(r4.completed!.bytes)).toBe(bytesToHex(payload));
    expect(reassembler.pendingCount).toBe(0);
  });

  it('rejects files exceeding MAX_FILE_BYTES and rejects tampered SHA-256', async () => {
    const tooLarge = new Uint8Array(MAX_FILE_BYTES + 1);
    await expect(prepareRawBytesForTransfer(tooLarge, 'big.bin', 'application/octet-stream')).rejects.toThrow();

    const payload = randomBytes(1024);
    const prepared = await prepareRawBytesForTransfer(payload, 'doc.txt', 'text/plain', false);
    const reassembler = new FileReassembler();

    await reassembler.addMeta('alice', {
      type: 'file_meta',
      id: 'm1',
      fileId: 'f1',
      name: prepared.name,
      mime: prepared.mime,
      totalSize: payload.byteLength,
      totalChunks: 1,
      sha256: '0'.repeat(64), // wrong hash
      exifStripped: false,
      senderName: 'Alice',
      ttl: 0,
      ts: Date.now(),
    });

    await expect(
      reassembler.addChunk('alice', {
        type: 'file_chunk',
        fileId: 'f1',
        index: 0,
        data: prepared.chunks[0],
        ts: Date.now(),
      })
    ).rejects.toThrow(/SHA-256/);
    expect(reassembler.pendingCount).toBe(0);
  });

  it('validates wire messages strictly and rejects malformed payloads', () => {
    const valid = parseWireMessage({
      type: 'chat',
      id: 'abc',
      text: 'Selam',
      senderName: 'Kuzgun',
      ttl: 30,
      ts: Date.now(),
    });
    expect(valid?.type).toBe('chat');

    expect(parseWireMessage({ type: 'chat', id: 'abc', text: '', senderName: 'X', ttl: 30, ts: Date.now() })).toBeNull();
    expect(parseWireMessage({ type: 'chat', id: 'abc', text: 'hi', senderName: 'X', ttl: 999, ts: Date.now() })).toBeNull();
    expect(parseWireMessage({ type: 'unknown', ts: Date.now() })).toBeNull();
  });

  it('anonymizes sensitive original filenames while preserving safe extensions', () => {
    const pdf = anonymizeFileName('Taha_Can_CV_2026.PDF', false);
    expect(pdf).toMatch(/^file_[0-9a-f]{6}\.pdf$/);
    expect(pdf).not.toContain('Taha');

    const img = anonymizeFileName('IMG_20261204_194210.jpeg', true);
    expect(img).toMatch(/^img_[0-9a-f]{6}\.jpeg$/);
    expect(img).not.toContain('2026');
  });
});
