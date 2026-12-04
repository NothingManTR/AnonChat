import { utf8ToBytes } from './encoding';

export interface PublicEcdhJwk {
  kty: 'EC';
  crv: 'P-256';
  x: string;
  y: string;
}

export interface EphemeralEcdhPair {
  privateKey: CryptoKey;
  publicJwk: PublicEcdhJwk;
}

export function isValidPublicEcdhJwk(value: unknown): value is PublicEcdhJwk {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return (
    obj.kty === 'EC' &&
    obj.crv === 'P-256' &&
    typeof obj.x === 'string' &&
    typeof obj.y === 'string' &&
    obj.x.length > 20 &&
    obj.x.length < 128 &&
    obj.y.length > 20 &&
    obj.y.length < 128
  );
}

export async function generateEcdhKeyPair(): Promise<EphemeralEcdhPair> {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );

  // Re-import private key as non-extractable or keep reference strictly in RAM
  const exportedPub = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  if (!isValidPublicEcdhJwk(exportedPub)) {
    throw new Error('Failed to export ECDH public JWK');
  }

  return {
    privateKey: keyPair.privateKey,
    publicJwk: {
      kty: 'EC',
      crv: 'P-256',
      x: exportedPub.x,
      y: exportedPub.y,
    },
  };
}

export async function deriveSharedSecret(
  myPrivateKey: CryptoKey,
  peerPublicJwk: PublicEcdhJwk
): Promise<Uint8Array<ArrayBuffer>> {
  if (!isValidPublicEcdhJwk(peerPublicJwk)) {
    throw new Error('Invalid peer ECDH public key');
  }

  const peerPublicKey = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x: peerPublicJwk.x,
      y: peerPublicJwk.y,
    },
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const sharedBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: peerPublicKey },
    myPrivateKey,
    256
  );

  const prefix = utf8ToBytes('anonchat:v1:ecdh:');
  const sharedBytes = new Uint8Array(sharedBits);
  const combined = new Uint8Array(new ArrayBuffer(prefix.byteLength + sharedBytes.byteLength));
  combined.set(prefix, 0);
  combined.set(sharedBytes, prefix.byteLength);

  const digest = await crypto.subtle.digest('SHA-256', combined);
  sharedBytes.fill(0);
  combined.fill(0);
  return new Uint8Array(digest);
}
