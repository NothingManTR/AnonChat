# AnonChat

**English** | [Türkçe](README.tr.md)

Zero-data, RAM-only, end-to-end encrypted (`AES-256-GCM`) anonymous chat running 100% statically on GitHub Pages.

**Live:** https://nothingmantr.github.io/AnonChat/

---

## Capabilities

- **RAM-Only Zero Storage:** No database, no custom backend, no sign-ups, and zero `localStorage`, `sessionStorage`, `IndexedDB`, or cookies — enforced on every commit by [`tests/zero-storage.test.ts`](tests/zero-storage.test.ts). Closing the tab or pressing **Burn (`Esc`×2)** zeroes RAM buffers immediately.
- **Private Encrypted Rooms (E2EE):** 256-bit random secret generated client-side and shared solely via the URL `#hash` fragment (`#r=...`), which is never sent to GitHub Pages in HTTP requests. Supports optional **PBKDF2-SHA256 (600,000 iterations)** room passphrases, offline QR codes, and hiding the key from the address bar.
- **Serverless Random 1:1 Matchmaking:** Ephemeral Nostr lobby protocol with fresh **ECDH P-256** key derivation per match and automatic ephemeral identity rotation on every skip.
- **Public Topic Rooms (Fixed 5-Minute Rolling History):** Community lounges (`#general`, `#tech`, `#night-owl`, `#genel`, or any custom `#room-name`). Public text messages use **NIP-40 5-minute expiration (`kind: 1421`)** so newcomers and returning users see the active 5-minute conversation window before messages auto-delete for everyone.
- **Opt-In Ephemeral Voice Chat (WebRTC Audio):** DTLS-SRTP encrypted voice across all room modes with zero recording. All WebRTC SDP/ICE signaling travels encrypted inside the room's `AES-256-GCM` channel, and microphone tracks stop immediately on Leave, Skip, or Burn.
- **EXIF-Stripped Temporary Media Sharing:** Images are re-encoded via offscreen `<canvas>` to remove GPS/camera EXIF metadata before encryption, split into `24 KB` chunks (up to 512 KB), verified via `SHA-256`, and reassembled strictly in RAM.
- **SAS Verification, Privacy Veil & Bilingual UI:** 4-symbol + 6-hex Short Authentication String for out-of-band MITM checks, automatic blur veil on tab blur, and instant RAM-only **English (default) / Turkish** switching.

---

## Architecture

```mermaid
flowchart LR
    GHP["GitHub Pages (Static HTML/JS/CSS)"] --> A["Browser A (RAM-Only + Web Crypto)"]
    GHP --> B["Browser B (RAM-Only + Web Crypto)"]
    A <-->|"WSS Nostr Relays (Opaque AES-256-GCM)"| R["Public Nostr Relay Pool"]
    B <-->|"WSS Nostr Relays (Opaque AES-256-GCM)"| R
    A <-.->|"Opt-In Voice Only: DTLS-SRTP WebRTC Audio"| B
```

1. **Cryptography (`src/crypto/`):** Native Web Crypto API only (`AES-256-GCM` with AAD, `HKDF-SHA256`, `PBKDF2-SHA256`, `ECDH P-256`).
2. **Transport (`src/network/`):**
   - Private rooms, 1:1 matches, typing, presence, voice signaling, and media chunks use **NIP-01 ephemeral events** (`kind: 21420` / `21421` — zero relay storage).
   - Public room text messages use **NIP-40 expiring events** (`kind: 1421` + `["expiration", +300s]`) for a rolling 5-minute window.

---

## Security Model & Known Limitations

### Guarantees
- **Zero Permanent Archive:** No server database, no browser disk persistence (`0 B` across `localStorage`, `sessionStorage`, `IndexedDB`, and cookies).
- **Content Confidentiality:** Private rooms and 1:1 matches are end-to-end encrypted (`AES-256-GCM` with AAD bound to room tag, sender pubkey, and event kind).
- **Peer-to-Peer IP Isolation (Text):** Text traffic routes through public Nostr relays rather than direct P2P sockets, preventing chat partners from seeing your IP.

### Known Network Limitations & Pull Requests
- **Relay Network IP Visibility:** Public Nostr relays cannot read private encrypted messages, but at the TCP/WebSocket layer they can observe the connecting client's IP address.
- **Opt-In Voice Chat (WebRTC P2P):** Joining a voice call establishes direct P2P audio connections, so participants in the same voice call can see each other's IP addresses.
- For full network-layer anonymity, use a **VPN** or **Tor Browser**.
- **Contributions welcome:** If you have a practical approach to improve browser-to-relay IP anonymity on a 100% static GitHub Pages host (e.g., Tor/Onion WebSocket bridges, Nym mixnet, oblivious relay proxies), please open a Pull Request at [`NothingManTR/AnonChat/pulls`](https://github.com/NothingManTR/AnonChat/pulls).

---

## Local Development

```bash
npm install
npm run dev        # Start local dev server
npm run typecheck  # Strict TypeScript check
npm test           # Crypto, media, protocol, matchmaking, voice & zero-storage tests
npm run build      # Production static bundle (dist/)
```

## License

MIT
