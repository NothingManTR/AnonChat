import { generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { wipeBytes } from '../crypto/encoding';

export const DEFAULT_RELAYS: readonly string[] = [
  'wss://nos.lol',
  'wss://nostr.mom',
  'wss://relay.primal.net',
  'wss://relay.snort.social',
  'wss://offchain.pub',
] as const;

export interface SignedNostrEvent {
  id: string;
  pubkey: string;
  created_at: number;
  kind: number;
  tags: string[][];
  content: string;
  sig: string;
}

export interface NostrFilter {
  kinds?: number[];
  '#t'?: string[];
  '#p'?: string[];
  since?: number;
}

export type RelayConnectionState = 'connecting' | 'connected' | 'disconnected' | 'error';

export interface RelayStatus {
  url: string;
  state: RelayConnectionState;
  latencyMs: number | null;
  custom: boolean;
  lastError?: string;
}

export interface EphemeralIdentity {
  secretKey: Uint8Array;
  publicKey: string;
  wipe(): void;
}

export function createEphemeralIdentity(): EphemeralIdentity {
  const secretKey = generateSecretKey();
  const publicKey = getPublicKey(secretKey);
  return {
    secretKey,
    publicKey,
    wipe() {
      wipeBytes(secretKey);
    },
  };
}

export interface RelayTransport {
  readonly identity: EphemeralIdentity;
  rotateIdentity(): EphemeralIdentity;
  connect(): void;
  getStatuses(): RelayStatus[];
  onStatusChange(listener: (statuses: RelayStatus[]) => void): () => void;
  addRelay(url: string): void;
  removeRelay(url: string): void;
  subscribe(filter: NostrFilter, onEvent: (ev: SignedNostrEvent) => void): () => void;
  publish(kind: number, tags: string[][], content: string): Promise<SignedNostrEvent>;
  prepareSignedEvent(kind: number, tags: string[][], content: string): SignedNostrEvent;
  publishPreparedSync(signed: SignedNostrEvent): void;
  disconnectAll(): void;
}
