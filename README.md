# AnonChat

🌐 **English** | [Türkçe](README.tr.md)

**Zero-data, RAM-only, end-to-end encrypted (`AES-256-GCM`) anonymous chat platform running 100% statically on GitHub Pages.**

🔗 **Live Demo:** https://nothingmantr.github.io/AnonChat/

---

## Key Features

- **🧠 Zero Browser Storage (RAM-Only):** No database, no custom backend, no sign-ups, and zero `localStorage`, `sessionStorage`, `IndexedDB`, or cookies — enforced automatically on every commit by [`tests/zero-storage.test.ts`](tests/zero-storage.test.ts). Closing the tab or pressing **🔥 Burn (`Esc`×2)** wipes everything from RAM instantly.
- **🔒 Private Encrypted Rooms (E2EE):** A 256-bit random secret is generated in the browser and shared solely via the URL `#hash` fragment (`#r=...`), which is never transmitted in HTTP requests to GitHub Pages. Supports optional **PBKDF2-SHA256 (600,000 iterations)** room passphrases, offline QR invites, and hiding the key from the address bar.
- **🎲 Serverless Random 1-on-1 Matchmaking:** Omegle-style anonymous 1-on-1 matching over ephemeral Nostr lobbies with fresh **ECDH P-256** forward-secret key derivation per match and automatic ephemeral identity rotation on every "Skip / Next Match".
- **🌐 Public Topic Rooms (Fixed 5-Minute Rolling History):** Community lounges (`#general`, `#tech`, `#night-owl`, `#genel`, or any custom `#room-name`). Public messages use **NIP-40 5-minute expiration (`kind: 1421`)** so newcomers and returning users see the active 5-minute conversation window before every message automatically disappears for everyone at the 5-minute mark.
- **🎙️ Opt-In Ephemeral Voice Chat (WebRTC Audio — Zero Recording):** Works across private, 1-on-1, and public rooms. All WebRTC SDP/ICE signaling travels encrypted inside the room's `AES-256-GCM` channel, audio streams are DTLS-SRTP encrypted with live speaking indicators and mute/deafen controls, and microphone tracks are immediately stopped on Leave, Skip, or Burn.
- **🖼️ EXIF-Stripped Temporary Image & File Sharing:** Images are re-encoded through an offscreen `<canvas>` to strip all GPS/camera EXIF metadata before encryption, split into `24 KB` chunks (up to 512 KB), verified with `SHA-256`, and reassembled strictly in RAM.
- **🛡️ SAS Verification & Privacy Veil:** Deterministic 4-emoji + 6-hex Short Authentication String (MITM check), automatic blur veil when switching tabs, and bilingual **English (default) / Turkish** UI switching strictly in RAM.

---

## Architecture Overview

```mermaid
flowchart LR
    GHP["GitHub Pages (Static HTML/JS/CSS)"] --> A["Browser A (RAM-Only + Web Crypto)"]
    GHP --> B["Browser B (RAM-Only + Web Crypto)"]
    A <-->|"WSS Nostr Relays (Opaque AES-256-GCM)"| R["Public Nostr Relay Pool"]
    B <-->|"WSS Nostr Relays (Opaque AES-256-GCM)"| R
    A <-.->|"Opt-In Voice Only: DTLS-SRTP WebRTC Audio"| B
```

1. **Cryptography (`src/crypto/`):** Built strictly on native Web Crypto API (`AES-256-GCM` + AAD, `HKDF-SHA256`, `PBKDF2-SHA256`, `ECDH P-256`).
2. **Messaging & Relay Pool (`src/network/`):**
   - Private E2EE rooms, 1-on-1 matches, typing, presence, voice signaling, and file transfers use **NIP-01 ephemeral events** (`kind: 21420` / `21421` — zero relay storage).
   - Public room text messages use **NIP-40 expiring events** (`kind: 1421` + `["expiration", +300s]`) so users rejoining within 5 minutes keep the active rolling window.

---

## Security Model & Known Limitations

### What AnonChat Protects Against
- **Zero Permanent Archive:** No server database, no browser disk persistence (`0 Bytes` in `localStorage`, `sessionStorage`, `IndexedDB`, and cookies).
- **Content Confidentiality:** Private rooms and 1-on-1 sessions are end-to-end encrypted (`AES-256-GCM` with AAD bound to room routing tag, sender pubkey, and event kind).
- **Peer-to-Peer IP Isolation (Text Chat):** Text messages route via public Nostr relays rather than direct P2P connections, so chat partners never see your IP address.

### ⚠️ Known Network Limitations & Pull Requests Welcome!
- **Relay Network IP Visibility:** Public Nostr relays can **never read** private encrypted payloads, but at the TCP/WebSocket network layer they can observe the connecting client's **IP address**.
- **Opt-In Voice Chat (WebRTC P2P):** Joining a voice call establishes direct WebRTC audio connections, so participants in the same voice call can see each other's IP addresses.
- For full network-layer anonymity, use a **VPN** or **Tor Browser**.
- **🤝 Have a solution? Open a Pull Request!** If you have ideas or implementations to improve network-level IP anonymity from a 100% static GitHub Pages frontend (e.g., Tor/Onion WebSocket bridges, Nym mixnet integration, oblivious relay proxies, etc.), please open a PR at [`NothingManTR/AnonChat/pulls`](https://github.com/NothingManTR/AnonChat/pulls) — contributions are genuinely welcome!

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
