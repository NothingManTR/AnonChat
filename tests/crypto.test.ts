import { describe, it, expect } from 'vitest';
import {
  buildInviteHash,
  decryptJson,
  derivePublicRoomSecret,
  deriveRoomMaterial,
  encryptJson,
  generateRoomSecret,
  normalizePublicSlug,
  parseInviteHash,
  parsePublicHash,
  strengthenSecretWithPassphrase,
} from '../src/crypto/e2ee';
import { deriveSharedSecret, generateEcdhKeyPair } from '../src/crypto/ecdh';
import { bytesToHex } from '../src/crypto/encoding';

describe('E2EE Room Cryptography (AES-256-GCM + HKDF + PBKDF2)', () => {
  it('encrypts and decrypts payloads with matching key and AAD', async () => {
    const secret = generateRoomSecret();
    const material = await deriveRoomMaterial(secret);
    const aad = `${material.roomTag}:pubkey123:21421`;
    const original = { type: 'chat', text: 'Merhaba özgür dünya! 🔒', ts: 1733333333000 };

    const envelope = await encryptJson(material.encKey, original, aad);
    expect(envelope.startsWith('v2.')).toBe(true);
    expect(envelope).not.toContain('Merhaba');

    const decoded = await decryptJson<typeof original>(material.encKey, envelope, aad);
    expect(decoded).toEqual(original);
  });

  it('pads ciphertexts into uniform power-of-2 buckets to hide short message lengths', async () => {
    const material = await deriveRoomMaterial(generateRoomSecret());
    const aad = `${material.roomTag}:sender:21421`;

    const shortEnv = await encryptJson(material.encKey, { type: 'chat', text: 'ok' }, aad);
    const mediumEnv = await encryptJson(
      material.encKey,
      { type: 'chat', text: 'This is a much longer message of around one hundred characters to test uniform bucket padding.' },
      aad
    );

    // Both fit under the 256-byte bucket, so their encrypted wire lengths must be identical!
    expect(shortEnv.length).toBe(mediumEnv.length);
  });

  it('produces unique ciphertexts for identical plaintexts (fresh 96-bit IV)', async () => {
    const material = await deriveRoomMaterial(generateRoomSecret());
    const aad = `${material.roomTag}:sender:21421`;
    const e1 = await encryptJson(material.encKey, { msg: 'same' }, aad);
    const e2 = await encryptJson(material.encKey, { msg: 'same' }, aad);
    expect(e1).not.toBe(e2);
  });

  it('rejects decryption when AAD (roomTag/sender/kind) or key mismatches', async () => {
    const m1 = await deriveRoomMaterial(generateRoomSecret());
    const m2 = await deriveRoomMaterial(generateRoomSecret());
    const aad1 = `${m1.roomTag}:alice:21421`;
    const aadTampered = `${m1.roomTag}:bob:21421`;

    const envelope = await encryptJson(m1.encKey, { secret: 42 }, aad1);

    await expect(decryptJson(m1.encKey, envelope, aadTampered)).rejects.toThrow();
    await expect(decryptJson(m2.encKey, envelope, aad1)).rejects.toThrow();
  });

  it('derives deterministic roomTag & SAS for identical secrets and changes with passphrase', async () => {
    const secret = generateRoomSecret();
    const a = await deriveRoomMaterial(secret);
    const b = await deriveRoomMaterial(secret);

    expect(a.roomTag).toBe(b.roomTag);
    expect(a.roomTag).toMatch(/^[0-9a-f]{32}$/);
    expect(a.sas.display).toBe(b.sas.display);
    expect(a.sas.emojis).toHaveLength(4);
    expect(a.sas.hex).toMatch(/^[0-9A-F]{6}$/);

    // Fast iteration count for unit tests only
    const withPass = await strengthenSecretWithPassphrase(secret, 'gizli-parola', 1000);
    const c = await deriveRoomMaterial(withPass);
    expect(c.roomTag).not.toBe(a.roomTag);
    expect(c.sas.display).not.toBe(a.sas.display);
  });

  it('encodes and parses URL #fragment invite hashes safely', () => {
    const secret = generateRoomSecret();
    const hash = buildInviteHash(secret, true);
    expect(hash.startsWith('#r=')).toBe(true);
    expect(hash.endsWith('&p=1')).toBe(true);

    const parsed = parseInviteHash(hash);
    expect(parsed).not.toBeNull();
    expect(parsed!.hasPassphrase).toBe(true);
    expect(bytesToHex(parsed!.roomSecret)).toBe(bytesToHex(secret));

    expect(parseInviteHash('#r=invalid-short')).toBeNull();
    expect(parsePublicHash('#pub=Teknoloji!')).toBe('teknoloji');
    expect(normalizePublicSlug('###Gece Sohbeti')).toBe('gece-sohbeti');
  });

  it('derives identical secrets for normalized public room slugs', async () => {
    const s1 = await derivePublicRoomSecret('#Genel');
    const s2 = await derivePublicRoomSecret('genel');
    expect(bytesToHex(s1)).toBe(bytesToHex(s2));
  });
});

describe('Ephemeral ECDH P-256 Handshake (1-1 Matchmaking)', () => {
  it('derives identical 256-bit shared secret and SAS for both peers', async () => {
    const alice = await generateEcdhKeyPair();
    const bob = await generateEcdhKeyPair();

    const aliceShared = await deriveSharedSecret(alice.privateKey, bob.publicJwk);
    const bobShared = await deriveSharedSecret(bob.privateKey, alice.publicJwk);

    expect(aliceShared.byteLength).toBe(32);
    expect(bytesToHex(aliceShared)).toBe(bytesToHex(bobShared));

    const matA = await deriveRoomMaterial(aliceShared);
    const matB = await deriveRoomMaterial(bobShared);
    expect(matA.roomTag).toBe(matB.roomTag);
    expect(matA.sas.display).toBe(matB.sas.display);
  });
});
