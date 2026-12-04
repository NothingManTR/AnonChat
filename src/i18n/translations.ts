export type Locale = 'en' | 'tr';

export const DEFAULT_LOCALE: Locale = 'en';

export interface PublicRoomPreset {
  slug: string;
  title: string;
  desc: string;
}

const en = {
  htmlLang: 'en',
  pageTitle: 'AnonChat — Zero-Data Encrypted Chat',
  brandSub: 'RAM-only · E2EE',
  relaysLabel: 'relays',
  relaysBtnTitle: 'Relay pool and live zero-storage audit',
  soundOn: 'Sound',
  soundOff: 'Muted',
  soundTitle: 'Toggle Web Audio alert chimes for 1:1 match & private room joins',
  soundOnToast: 'Alert chimes enabled (1:1 match & private room join).',
  soundOffToast: 'Alert chimes muted.',
  tabTitleMatched: '[Match] AnonChat',
  tabTitlePeerJoined: '[+1] AnonChat',
  veilOn: 'Veil: On',
  veilOff: 'Veil',
  veilTitle: 'Blur screen automatically when switching tabs',
  veilEnabledToast: 'Privacy Veil enabled — screen blurs when focus leaves this tab.',
  veilDisabledToast: 'Privacy Veil disabled.',
  veilHeading: 'Privacy Veil',
  veilSub: 'Click anywhere to reveal your session.',
  veilReveal: 'Reveal',
  securityBtn: 'Security',
  securityBtnTitle: 'Threat model & open-source contributions',
  burnBtn: 'Burn',
  burnTitle: 'Wipe RAM state, keys, media, mic & sockets immediately (Esc ×2)',
  burnToast: 'Session burned. RAM messages, keys, media, and sockets wiped.',

  // Landing (Editorial / Cryptographic Terminal)
  heroKicker: 'CLIENT-SIDE CRYPTOGRAPHY · STATIC GITHUB PAGES',
  heroTitle: 'Zero-trace messaging.',
  heroDescPrefix: 'End-to-end encrypted with ',
  heroDescSuffix:
    ' directly in your browser. No backend, no database, no cookies. Close the tab and the session ceases to exist.',
  specStorageLabel: 'STORAGE',
  specStorageVal: '0 B (RAM only)',
  specCipherLabel: 'CIPHER',
  specCipherVal: 'AES-256-GCM · ECDH P-256',
  specPublicLabel: 'PUBLIC TTL',
  specPublicVal: '5 min fixed (NIP-40)',
  specTransportLabel: 'TRANSPORT',
  specTransportVal: 'Nostr WSS · Opt-in WebRTC',

  nickTitle: 'Session handle',
  nickSub: 'Memory only. Never persisted.',
  nickPlaceholder: 'Enter handle...',
  nickRefresh: 'Shuffle',
  nickRefreshTitle: 'Generate random handle',

  // Mode Tabs
  tabPrivateNum: '01',
  tabPrivateLabel: 'Private Room',
  tabRandomNum: '02',
  tabRandomLabel: 'Random 1:1',
  tabPublicNum: '03',
  tabPublicLabel: 'Public Rooms',

  privateTitle: 'Private encrypted room',
  privateDescPrefix: '256-bit key lives solely in the URL ',
  privateDescSuffix: ' fragment and never leaves your browser in HTTP requests.',
  privatePassLabel: 'Optional passphrase (PBKDF2 · 600k)',
  privatePassPlaceholder: 'Optional extra secret',
  privateCreateBtn: 'Create private room',
  privateJoinLabel: 'Or join an existing invite link / hash',
  privateJoinPlaceholder: 'https://.../#r=... or #r=...',
  privateJoinPassPlaceholder: 'Passphrase (if required)',
  privateJoinBtn: 'Join room',

  randomTitle: 'Random 1-on-1 match',
  randomDescPrefix: 'Serverless lobby with a fresh ',
  randomDescSuffix: ' shared secret per session. Skip anytime to rotate identity.',
  matchLangLabel: 'Language pool',
  matchLangAny: 'Global / Any',
  matchLangEn: 'English (EN)',
  matchLangTr: 'Türkçe (TR)',
  matchTopicLabel: 'Interest tag (optional)',
  matchTopicPlaceholder: 'e.g. music, rust (blank = anyone)',
  matchStartBtn: 'Start matching',

  publicTitle: 'Public topic rooms',
  publicBadge: '5m rolling',
  publicDesc:
    'Open lounges accessible by room name. All messages auto-delete after a fixed 5 minutes for everyone.',
  publicCustomPlaceholder: 'custom-room-name',
  publicJoinBtn: 'Enter',

  trustPrefix: 'Network transparency:',
  trustBody:
    'Relays cannot read private messages, but can observe your IP at the TCP/WebSocket layer. Use VPN or Tor for network anonymity — have a better solution?',
  trustPrLink: 'Open a Pull Request',
  trustSecurityBtn: 'Threat model',

  publicRooms: [
    { slug: 'general', title: '#general', desc: 'Open global lounge' },
    { slug: 'tech', title: '#tech', desc: 'Software, privacy & FOSS' },
    { slug: 'night-owl', title: '#night-owl', desc: 'Late-night chat' },
    { slug: 'genel', title: '#genel', desc: 'Turkish community' },
  ] as readonly PublicRoomPreset[],

  // Passphrase Gate
  passGateTitle: 'Passphrase required',
  passGateDesc:
    'This invite link is reinforced with a room passphrase. Enter it to derive the encryption key strictly in RAM.',
  passGatePlaceholder: 'Room passphrase...',
  cancel: 'Cancel',
  unlockRoom: 'Unlock',

  // Searching 1-1
  searchingTitle: 'Searching for a match',
  searchingCancel: 'Cancel',
  matchStatus: {
    idle: 'Ready',
    searching: 'Scanning ephemeral lobby...',
    locking: 'Peer found — initiating ECDH offer...',
    accepting: 'Accepting offer — deriving shared secret...',
    handshaking: 'Verifying encrypted channel...',
    timeout: 'Handshake timed out — retrying...',
    matched: 'Connected',
  },

  // Room labels & system notices
  privateRoomLabel: 'Private Room',
  privateRoomPassLabel: 'Private Room (Passphrase)',
  welcomePrivate:
    'Private E2EE room ready. Key was scrubbed from the URL bar and lives strictly in RAM (use Invite to share).',
  welcomePublic: (slug: string) =>
    `Connected to #${slug}. Rolling 5-minute window is synced and auto-deleted for everyone.`,
  welcomeRandom: (peerName: string) =>
    `Matched 1-on-1 with ${peerName} over a fresh ECDH P-256 encrypted channel.`,
  peerJoinedRoom: (name: string) => `${name} joined the room.`,
  peerLeftRandom: (name: string) => `${name} disconnected. Skip to match with someone new.`,
  peerLeftRoom: (name: string) => `${name} left the room.`,
  replyBtn: 'Reply',
  replyingTo: (name: string) => `Replying to ${name}`,
  copyCode: 'Copy',
  copiedCode: 'Copied',

  // Chat View
  modePrivatePill: 'E2EE',
  modeRandomPill: '1:1 ECDH',
  modePublicPill: 'PUBLIC',
  peopleCount: (n: number) => `${n}`,
  peopleTooltip: 'Active participants (15s ephemeral heartbeat)',
  sasTooltip: 'Verify Security Code (SAS)',
  voiceBtn: 'Voice',
  voiceBtnCount: (n: number) => `Voice (${n})`,
  voiceBtnTitle: 'Opt-in WebRTC voice chat (zero recording)',
  inviteQrBtn: 'Invite',
  nextMatchBtn: 'Next match',
  leaveBtn: 'Leave',
  publicBannerStrong: 'Public room',
  publicBannerBody:
    'Anyone with this slug can read messages. Fixed 5-minute auto-expiry applies to everyone.',
  noRelayBanner: (total: number) =>
    `Connecting to relays (0/${total}) — waiting for an active socket...`,

  // Voice Bar
  voiceActivePill: 'LIVE',
  voiceIdleTitle: 'Ephemeral Voice',
  voiceIdleSub: 'DTLS-SRTP WebRTC audio · zero recording',
  voiceJoinBtn: 'Join voice',
  voiceJoiningBtn: 'Connecting...',
  voiceMuteBtn: 'Mute',
  voiceMutedBtn: 'Muted',
  voiceDeafenBtn: 'Speaker',
  voiceDeafenedBtn: 'Deafened',
  voiceLeaveBtn: 'Leave',
  voiceNotePrefix: 'Signaling is encrypted with the room’s ',
  voiceNoteSuffix:
    ' key. WebRTC audio is P2P, so voice participants can see each other’s IP addresses (VPN recommended).',
  voiceConfirmTitle: 'Direct P2P IP Disclosure Warning',
  voiceConfirmBody:
    'Voice chat connects peers directly via WebRTC and contacts public STUN servers. Participants in this voice call will see your IP address unless you use a VPN.',
  voiceConfirmProceed: 'I understand, join voice',
  voiceJoinedToast: 'Joined ephemeral voice channel.',
  voiceLeftToast: 'Left voice channel and released microphone.',
  voiceJoinError: 'Could not join voice channel.',

  // Messages & Composer
  emptyChatTitle: 'No messages yet',
  emptyChatPrivate:
    'Share the room via Invite. The #r= key stays in the URL fragment and never reaches any server.',
  emptyChatRandom: 'Fresh ECDH P-256 session active. Say hello.',
  emptyChatPublic: 'Messages stay visible for 5 minutes across rejoins, then auto-delete.',
  youSuffix: 'you',
  exifStrippedBadge: 'EXIF stripped',
  ramE2eeBadge: 'RAM E2EE',
  downloadBtn: 'Save',
  incomingTransfer: (sender: string, name: string, pct: number) =>
    `Receiving ${name} from ${sender} (${pct}%)`,
  typingOne: (names: string) => `${names} typing...`,
  attachBtn: 'Attach',
  attachEncrypting: 'Encrypting...',
  attachTitle: 'Share image (EXIF stripped, filename randomized) or file up to 512 KB',
  typingToggleOn: 'Typing: On',
  typingToggleOff: 'Typing: Off',
  typingToggleTitle: 'Toggle outgoing typing indicator packets (Off reduces traffic metadata)',
  fileMetaWarnTitle: 'Non-image file metadata notice',
  fileMetaWarnBody: (kb: number) =>
    `Filename will be randomized and payload encrypted (${kb} KB), but internal document metadata (PDF/DOCX author, timestamps) is not automatically stripped.`,
  fileMetaProceed: 'Send anyway',
  fixed5mPill: '5m fixed',
  fixed5mTitle: 'All public room messages auto-delete after 5 minutes for everyone',
  ttlSession: 'TTL: Session',
  ttl30s: 'TTL: 30s',
  ttl2m: 'TTL: 2m',
  ttl5m: 'TTL: 5m',
  ttl10m: 'TTL: 10m',
  composerHint: 'Paste or drop image · max 512 KB · EXIF stripped',
  composerPlaceholder: 'Message...',
  composerPlaceholderLeft: 'Partner disconnected...',
  sendBtn: 'Send',
  secondsShort: 's',
  spamOnlyYouTag: 'ONLY VISIBLE TO YOU',
  spamTitle: 'Spam protection triggered',
  spamReasons: {
    burst: 'You are sending messages too quickly. Please wait before sending again.',
    sustained: 'Message rate limit reached. Take a short pause before continuing.',
    duplicate: 'Repeated identical messages were blocked locally.',
    file_flood: 'Too many file uploads in a short period. Please wait a moment.',
  },
  spamWaitBtn: (sec: number) => `Wait ${sec}s`,
  exifSentToast: 'Image EXIF stripped and sent encrypted.',
  fileLimitError: (kb: number) => `File exceeds ${kb} KB limit.`,
  fileSendError: 'Could not send file.',
  invalidInviteToast: 'Invalid invite link or #r= key.',
  copiedInviteToast: 'Invite link copied.',
  copyFailedToast: 'Copy failed — select manually.',
  hashHiddenToast: 'Key hidden from address bar (active in RAM).',
  customRelayToast: 'Custom relay added to RAM for this session.',

  // Modals
  inviteModalPublicTitle: 'Public Room Link',
  inviteModalPrivateTitle: 'Encrypted Room Invite',
  inviteModalPublicDesc: 'Share this URL to invite others into the same public room.',
  inviteModalPrivateDesc:
    'The 256-bit secret key is kept strictly in RAM and automatically scrubbed from your address bar & browser history. Share via link or QR below.',
  inviteModalScrubbedNote: 'Zero-history active: #r= key is never written to browser history.',
  inviteModalPassWarn: 'Passphrase enabled. Share the room passphrase through a separate channel.',
  copyInviteBtn: 'Copy link',

  sasModalTitle: 'Security Fingerprint (SAS)',
  sasModalDesc:
    'Deterministically derived from your active AES-256-GCM room key. Match these 4 symbols and 6 hex characters out-of-band to rule out MITM tampering.',
  sasOpaqueTag: 'Routing tag:',

  relayModalTitle: 'Relays & Storage Audit',
  auditHeading: 'Live zero-storage audit',
  auditItems: (n: number) => `${n} items`,
  auditCookies: 'Cookies',
  auditBytes: (n: number) => `${n} B`,
  auditReferrer: 'Referrer',
  relaysHeading: 'Nostr relay pool (Ephemeral 21420/21421 · Public 5m 1421)',
  removeRelayTitle: 'Remove relay',
  addRelayLabel: 'Add custom relay (RAM only)',
  addRelayPlaceholder: 'wss://relay.example.com',
  addRelayBtn: 'Add',
  addRelayError: 'Invalid relay URL',

  secModalTitle: 'Security Model & Contributions',
  secGuaranteesHeading: 'Guarantees',
  secBullet1Title: 'RAM-Only Zero Storage:',
  secBullet1Body:
    'No database, no custom server, zero localStorage, sessionStorage, IndexedDB, or cookies. Closing the tab or pressing Burn (Esc×2) immediately zeroes RAM buffers and stops active mic tracks.',
  secBullet2Title: 'Web Crypto E2EE:',
  secBullet2Body:
    'Private rooms and 1-on-1 matches use AES-256-GCM + HKDF + ECDH P-256 over NIP-01 ephemeral events (zero relay storage). Public rooms use NIP-40 5-minute expiring events so returning users keep the active 5-minute window.',
  secBullet3Title: 'Peer IP Isolation (Text):',
  secBullet3Body:
    'Text messages flow through public Nostr relays rather than direct P2P sockets, preventing chat partners from seeing your IP.',
  secBullet4Title: 'EXIF Stripping & Opt-In Voice:',
  secBullet4Body:
    'Images are re-encoded via Canvas to strip EXIF/GPS metadata. Voice chat is strictly opt-in, DTLS-SRTP encrypted, never recorded, and signaled over your encrypted room channel.',
  secLimitsTitle: 'Known network limitations',
  secLimit1:
    '1. Public Nostr relays cannot read private encrypted messages, but can observe your IP address at the TCP/WebSocket layer.',
  secLimit2:
    '2. Opt-in WebRTC Voice connects peers directly (P2P), so participants in the same voice call can see each other’s IP addresses. Use a VPN or Tor Browser for network anonymity.',
  secPrTitle: 'Have a solution for network-layer IP anonymity?',
  secPrBody:
    'Contributions addressing browser-to-relay IP privacy on a 100% static GitHub Pages host (Tor/Onion bridges, Nym mixnet, oblivious relay proxies, etc.) are genuinely welcome via Pull Request.',
  secPrBtn: 'Open a Pull Request on GitHub',
};

export type Translations = typeof en;

const tr: Translations = {
  htmlLang: 'tr',
  pageTitle: 'AnonChat — Sıfır Veri, Şifreli Sohbet',
  brandSub: 'Sadece RAM · E2EE',
  relaysLabel: 'relay',
  relaysBtnTitle: 'Relay havuzu ve canlı sıfır depolama denetimi',
  soundOn: 'Ses',
  soundOff: 'Sessiz',
  soundTitle: '1-1 eşleşme ve özel odaya katılım sesli bildirimlerini aç/kapat',
  soundOnToast: 'Sesli bildirimler açıldı (1-1 eşleşme ve özel oda katılımı).',
  soundOffToast: 'Sesli bildirimler kapatıldı.',
  tabTitleMatched: '[Eşleşti] AnonChat',
  tabTitlePeerJoined: '[+1] AnonChat',
  veilOn: 'Perde: Açık',
  veilOff: 'Perde',
  veilTitle: 'Sekme odağı kaybolunca ekranı otomatik bulanıklaştır',
  veilEnabledToast: 'Gizlilik Perdesi açıldı — başka pencereye geçince ekran bulanıklaşır.',
  veilDisabledToast: 'Gizlilik Perdesi kapatıldı.',
  veilHeading: 'Gizlilik Perdesi',
  veilSub: 'Oturuma dönmek için herhangi bir yere tıkla.',
  veilReveal: 'Göster',
  securityBtn: 'Güvenlik',
  securityBtnTitle: 'Güvenlik modeli ve açık kaynak katkıları',
  burnBtn: 'Yak',
  burnTitle: 'Tüm RAM verilerini, anahtarları, medyayı, mikrofonu ve soketleri imha et (Esc ×2)',
  burnToast: 'Oturum yakıldı. Tüm RAM mesajları, anahtarlar, medya ve bağlantılar silindi.',

  // Landing
  heroKicker: 'İSTEMCİ TARAFI KRİPTOGRAFİ · STATİK GITHUB PAGES',
  heroTitle: 'İz bırakmayan sohbet.',
  heroDescPrefix: 'Doğrudan tarayıcında ',
  heroDescSuffix:
    ' ile uçtan uca şifrelenir. Backend yok, veritabanı yok, çerez yok. Sekmeyi kapattığında oturum tamamen yok olur.',
  specStorageLabel: 'DEPOLAMA',
  specStorageVal: '0 B (Yalnızca RAM)',
  specCipherLabel: 'ŞİFRELEME',
  specCipherVal: 'AES-256-GCM · ECDH P-256',
  specPublicLabel: 'GENEL ODA',
  specPublicVal: 'Sabit 5 dk (NIP-40)',
  specTransportLabel: 'TAŞIMA',
  specTransportVal: 'Nostr WSS · İsteğe Bağlı WebRTC',

  nickTitle: 'Geçici rumuz',
  nickSub: 'Yalnızca bellekte. Hiç kaydedilmez.',
  nickPlaceholder: 'Rumuz gir...',
  nickRefresh: 'Yenile',
  nickRefreshTitle: 'Rastgele rumuz üret',

  // Mode Tabs
  tabPrivateNum: '01',
  tabPrivateLabel: 'Özel Oda',
  tabRandomNum: '02',
  tabRandomLabel: 'Rastgele 1:1',
  tabPublicNum: '03',
  tabPublicLabel: 'Genel Odalar',

  privateTitle: 'Özel şifreli oda',
  privateDescPrefix: '256-bit anahtar yalnızca URL ',
  privateDescSuffix: ' bölümünde yaşar ve HTTP istekleriyle hiçbir sunucuya gitmez.',
  privatePassLabel: 'Opsiyonel oda parolası (PBKDF2 · 600k)',
  privatePassPlaceholder: 'İsteğe bağlı ek parola',
  privateCreateBtn: 'Özel oda oluştur',
  privateJoinLabel: 'Veya mevcut davet linki / kod ile katıl',
  privateJoinPlaceholder: 'https://.../#r=... veya #r=...',
  privateJoinPassPlaceholder: 'Parola (varsa)',
  privateJoinBtn: 'Odaya katıl',

  randomTitle: 'Rastgele 1-1 eşleşme',
  randomDescPrefix: 'Her eşleşmede taze ',
  randomDescSuffix: ' ortak anahtarı üreten sunucusuz lobi. Tek tıkla geç ve kimliği yenile.',
  matchLangLabel: 'Dil havuzu',
  matchLangAny: 'Global / Tümü',
  matchLangEn: 'English (EN)',
  matchLangTr: 'Türkçe (TR)',
  matchTopicLabel: 'İlgi etiketi (opsiyonel)',
  matchTopicPlaceholder: 'Örn: muzik, kod (boş = herkes)',
  matchStartBtn: 'Eşleşmeye başla',

  publicTitle: 'Açık konu odaları',
  publicBadge: 'Sabit 5 dk',
  publicDesc:
    'Oda adını bilen herkesin girebildiği geçici odalar. Tüm mesajlar herkes için sabit 5 dakika sonunda silinir.',
  publicCustomPlaceholder: 'ozel-oda-adi',
  publicJoinBtn: 'Gir',

  trustPrefix: 'Ağ şeffaflığı:',
  trustBody:
    'Relay’ler özel mesajları okuyamaz ancak TCP/WebSocket düzeyinde IP adresini görebilir. Tam ağ anonimliği için VPN veya Tor kullan — daha iyi bir çözümün mü var?',
  trustPrLink: 'Pull Request aç',
  trustSecurityBtn: 'Güvenlik modeli',

  publicRooms: [
    { slug: 'genel', title: '#genel', desc: 'Serbest Türkçe sohbet' },
    { slug: 'general', title: '#general', desc: 'Global İngilizce sohbet' },
    { slug: 'tech', title: '#tech', desc: 'Yazılım, gizlilik & FOSS' },
    { slug: 'night-owl', title: '#night-owl', desc: 'Gece sohbeti' },
  ] as readonly PublicRoomPreset[],

  // Passphrase Gate
  passGateTitle: 'Oda parolası gerekli',
  passGateDesc:
    'Bu davet linki ek bir oda parolasıyla korunuyor. Şifreleme anahtarını RAM’de türetmek için parolayı gir.',
  passGatePlaceholder: 'Oda parolası...',
  cancel: 'İptal',
  unlockRoom: 'Kilidi aç',

  // Searching 1-1
  searchingTitle: 'Anonim eş aranıyor',
  searchingCancel: 'İptal',
  matchStatus: {
    idle: 'Hazır',
    searching: 'Ephemeral lobi taranıyor...',
    locking: 'Eş bulundu — ECDH teklifi gönderiliyor...',
    accepting: 'Teklif kabul ediliyor — ortak anahtar türetiliyor...',
    handshaking: 'Şifreli kanal doğrulanıyor...',
    timeout: 'Zaman aşımı — yeniden aranıyor...',
    matched: 'Bağlandı',
  },

  // Room labels & system notices
  privateRoomLabel: 'Özel Oda',
  privateRoomPassLabel: 'Özel Oda (Parolalı)',
  welcomePrivate:
    'Özel E2EE oda hazır. Anahtar adres çubuğundan temizlendi ve yalnızca RAM’de tutuluyor (paylaşmak için Davet’i kullan).',
  welcomePublic: (slug: string) =>
    `#${slug} odasına bağlanıldı. Son 5 dakikalık akış eşitlenir ve 5 dk sonunda herkes için silinir.`,
  welcomeRandom: (peerName: string) =>
    `${peerName} ile taze ECDH P-256 şifreli 1-1 kanal kuruldu.`,
  peerJoinedRoom: (name: string) => `${name} odaya katıldı.`,
  peerLeftRandom: (name: string) => `${name} ayrıldı. Yeni biriyle eşleşmek için geçebilirsin.`,
  peerLeftRoom: (name: string) => `${name} odadan ayrıldı.`,
  replyBtn: 'Yanıtla',
  replyingTo: (name: string) => `${name} kullanıcısına yanıt`,
  copyCode: 'Kopyala',
  copiedCode: 'Kopyalandı',

  // Chat View
  modePrivatePill: 'E2EE',
  modeRandomPill: '1:1 ECDH',
  modePublicPill: 'GENEL',
  peopleCount: (n: number) => `${n}`,
  peopleTooltip: 'Aktif katılımcılar (15 sn geçici nabız)',
  sasTooltip: 'Güvenlik Parmak İzini (SAS) Doğrula',
  voiceBtn: 'Sesli',
  voiceBtnCount: (n: number) => `Sesli (${n})`,
  voiceBtnTitle: 'İsteğe bağlı WebRTC sesli sohbet (kayıt yok)',
  inviteQrBtn: 'Davet',
  nextMatchBtn: 'Yeni eşleşme',
  leaveBtn: 'Çık',
  publicBannerStrong: 'Açık oda',
  publicBannerBody:
    'Oda adını bilen herkes mesajları okuyabilir. Tüm mesajlar herkes için sabit 5 dk sonunda otomatik silinir.',
  noRelayBanner: (total: number) =>
    `Relay bağlantısı kuruluyor (0/${total}) — aktif soket bekleniyor...`,

  // Voice Bar
  voiceActivePill: 'CANLI',
  voiceIdleTitle: 'Geçici Sesli Sohbet',
  voiceIdleSub: 'DTLS-SRTP WebRTC ses · kayıt yok',
  voiceJoinBtn: 'Sesliye katıl',
  voiceJoiningBtn: 'Bağlanıyor...',
  voiceMuteBtn: 'Sustur',
  voiceMutedBtn: 'Sessiz',
  voiceDeafenBtn: 'Hoparlör',
  voiceDeafenedBtn: 'Kapalı',
  voiceLeaveBtn: 'Ayrıl',
  voiceNotePrefix: 'Sinyalleme odanın ',
  voiceNoteSuffix:
    ' anahtarıyla şifrelenir. WebRTC ses doğrudan P2P aktığı için yalnızca sesli aramadaki eşler birbirinin IP’sini görebilir (VPN önerilir).',
  voiceConfirmTitle: 'Doğrudan P2P IP Görünürlüğü Uyarısı',
  voiceConfirmBody:
    'Sesli sohbet WebRTC P2P ile doğrudan bağlanır ve genel STUN sunucularını kullanır. VPN kullanmıyorsan bu sesli aramadaki kişiler IP adresini görebilir.',
  voiceConfirmProceed: 'Anladım, sesliye katıl',
  voiceJoinedToast: 'Geçici sesli kanala katıldın.',
  voiceLeftToast: 'Sesli kanaldan ayrıldın ve mikrofon kapatıldı.',
  voiceJoinError: 'Sesli kanala bağlanılamadı.',

  // Messages & Composer
  emptyChatTitle: 'Henüz mesaj yok',
  emptyChatPrivate:
    'Davet butonuyla linki paylaş. #r= anahtarı URL fragment içinde kalır ve sunucuya gitmez.',
  emptyChatRandom: 'Taze ECDH P-256 oturumu aktif. İlk mesajı yazabilirsin.',
  emptyChatPublic: 'Mesajlar 5 dakika boyunca görünür (çıkıp girsen de korunur), sonra otomatik silinir.',
  youSuffix: 'sen',
  exifStrippedBadge: 'EXIF temizlendi',
  ramE2eeBadge: 'RAM E2EE',
  downloadBtn: 'Kaydet',
  incomingTransfer: (sender: string, name: string, pct: number) =>
    `${sender} gönderiyor: ${name} (%${pct})`,
  typingOne: (names: string) => `${names} yazıyor...`,
  attachBtn: 'Ekle',
  attachEncrypting: 'Şifreleniyor...',
  attachTitle: "Görsel (EXIF silinir, ad anonimleşir) veya 512 KB'a kadar dosya paylaş",
  typingToggleOn: 'Yazıyor: Açık',
  typingToggleOff: 'Yazıyor: Kapalı',
  typingToggleTitle: 'Giden "yazıyor..." paketlerini aç/kapat (Kapalı trafik analizini azaltır)',
  fileMetaWarnTitle: 'Görsel dışı dosya metadata uyarısı',
  fileMetaWarnBody: (kb: number) =>
    `Dosya adı rastgele anonimleştirilecek ve şifrelenecek (${kb} KB), ancak belge içi metadata (PDF/DOCX yazar adı, tarih) otomatik silinmez.`,
  fileMetaProceed: 'Yine de gönder',
  fixed5mPill: 'Sabit 5 dk',
  fixed5mTitle: 'Genel odalarda tüm mesajlar herkes için 5 dakika sonunda otomatik silinir',
  ttlSession: 'Süre: Oturum',
  ttl30s: 'Süre: 30 sn',
  ttl2m: 'Süre: 2 dk',
  ttl5m: 'Süre: 5 dk',
  ttl10m: 'Süre: 10 dk',
  composerHint: 'Görsel yapıştır veya sürükle · maks. 512 KB · EXIF temizlenir',
  composerPlaceholder: 'Mesaj yaz...',
  composerPlaceholderLeft: 'Karşı taraf ayrıldı...',
  sendBtn: 'Gönder',
  secondsShort: 'sn',
  spamOnlyYouTag: 'YALNIZCA SANA GÖRÜNÜR',
  spamTitle: 'Spam koruması devrede',
  spamReasons: {
    burst: 'Çok hızlı mesaj gönderiyorsun. Tekrar göndermeden önce kısa bir süre bekle.',
    sustained: 'Mesaj gönderim hız sınırına ulaşıldı. Devam etmeden önce biraz bekle.',
    duplicate: 'Aynı mesajın arka arkaya tekrarı yerelde engellendi.',
    file_flood: 'Kısa sürede çok fazla dosya gönderildi. Lütfen biraz bekle.',
  },
  spamWaitBtn: (sec: number) => `${sec} sn bekle`,
  exifSentToast: 'Görselin EXIF verileri temizlendi ve şifreli gönderildi.',
  fileLimitError: (kb: number) => `Dosya ${kb} KB sınırını aşıyor.`,
  fileSendError: 'Dosya gönderilemedi.',
  invalidInviteToast: 'Geçersiz davet linki veya #r= kodu.',
  copiedInviteToast: 'Davet linki kopyalandı.',
  copyFailedToast: 'Kopyalanamadı — linki elle seçebilirsin.',
  hashHiddenToast: 'Anahtar adres çubuğundan gizlendi (RAM’de aktif).',
  customRelayToast: 'Özel relay bu RAM oturumuna eklendi.',

  // Modals
  inviteModalPublicTitle: 'Açık Oda Linki',
  inviteModalPrivateTitle: 'Şifreli Oda Daveti',
  inviteModalPublicDesc: 'Diğerlerini aynı açık odaya davet etmek için bu bağlantıyı paylaş.',
  inviteModalPrivateDesc:
    '256-bit gizli anahtar yalnızca RAM’de tutulur; adres çubuğu ve tarayıcı geçmişinden otomatik temizlenir. Aşağıdaki link veya QR ile paylaşabilirsin.',
  inviteModalScrubbedNote: 'Zero-history aktif: #r= anahtarı tarayıcı geçmişine hiç yazılmaz.',
  inviteModalPassWarn: 'Parola koruması aktif. Parolayı ayrı bir kanaldan iletmeyi unutma.',
  copyInviteBtn: 'Linki kopyala',

  sasModalTitle: 'Güvenlik Parmak İzi (SAS)',
  sasModalDesc:
    'Aktif AES-256-GCM oda anahtarından deterministik olarak türetilir. MITM saldırısı olmadığını doğrulamak için bu 4 sembol ve 6 hex karakteri karşı tarafla teyit et.',
  sasOpaqueTag: 'Yönlendirme etiketi:',

  relayModalTitle: 'Relay Havuzu & Depolama Denetimi',
  auditHeading: 'Canlı sıfır depolama denetimi',
  auditItems: (n: number) => `${n} kayıt`,
  auditCookies: 'Çerezler',
  auditBytes: (n: number) => `${n} B`,
  auditReferrer: 'Referrer',
  relaysHeading: 'Nostr relay havuzu (Ephemeral 21420/21421 · Genel 5 dk 1421)',
  removeRelayTitle: "Relay'i çıkar",
  addRelayLabel: 'Özel relay ekle (sadece RAM)',
  addRelayPlaceholder: 'wss://relay.example.com',
  addRelayBtn: 'Ekle',
  addRelayError: 'Geçersiz relay adresi',

  secModalTitle: 'Güvenlik Modeli & Katkı',
  secGuaranteesHeading: 'Garantiler',
  secBullet1Title: 'Sadece RAM — Sıfır Depolama:',
  secBullet1Body:
    'Veritabanı, özel sunucu, localStorage, sessionStorage, IndexedDB ve çerez kullanılmaz. Sekme kapanınca veya Yak (Esc×2) basılınca tüm bellek tamponları sıfırlanır ve mikrofon kesilir.',
  secBullet2Title: 'Web Crypto E2EE:',
  secBullet2Body:
    'Özel odalar ve 1-1 eşleşmeler AES-256-GCM + HKDF + ECDH P-256 ile şifrelenir ve NIP-01 ephemeral event kullanır (sıfır relay kaydı). Genel odalar ise 5 dakikalık aktif akış için NIP-40 süreli event kullanır.',
  secBullet3Title: 'Eşler Arası IP İzolasyonu (Metin):',
  secBullet3Body:
    'Metin mesajları doğrudan P2P yerine genel Nostr relay’lerinden geçtiği için sohbet ettiğin kişiler IP adresini göremez.',
  secBullet4Title: 'EXIF Temizliği & İsteğe Bağlı Sesli Sohbet:',
  secBullet4Body:
    'Görseller gönderilmeden önce Canvas üzerinden EXIF/GPS verilerinden arındırılır. Sesli sohbet tamamen isteğe bağlıdır, DTLS-SRTP şifrelidir, kaydedilmez ve şifreli oda kanalı üzerinden sinyallenir.',
  secLimitsTitle: 'Bilinen ağ sınırları',
  secLimit1:
    '1. Genel Nostr relay’leri özel şifreli mesajları okuyamaz; ancak TCP/WebSocket düzeyinde bağlanan cihazın IP adresini görebilir.',
  secLimit2:
    '2. İsteğe bağlı WebRTC sesli sohbet doğrudan P2P aktığı için aynı sesli aramadaki eşler birbirinin IP adresini görebilir. Ağ anonimliği için VPN veya Tor Browser önerilir.',
  secPrTitle: 'Ağ düzeyi IP anonimliği için çözümün mü var?',
  secPrBody:
    'Tamamen statik GitHub Pages ortamında tarayıcıdan relay’lere karşı IP gizliliğini geliştirecek çözümler (Tor/Onion köprüleri, Nym mixnet, oblivious relay proxy vb.) için Pull Request açman harika olur.',
  secPrBtn: 'GitHub’da Pull Request Aç',
};

export const TRANSLATIONS: Record<Locale, Translations> = { en, tr };

export function getTranslations(locale: Locale): Translations {
  return TRANSLATIONS[locale];
}
