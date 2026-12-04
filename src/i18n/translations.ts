export type Locale = 'en' | 'tr';

export const DEFAULT_LOCALE: Locale = 'en';

export interface PublicRoomPreset {
  slug: string;
  title: string;
  desc: string;
}

const en = {
  htmlLang: 'en',
  pageTitle: 'AnonChat — Zero-Data, End-to-End Encrypted Anonymous Chat',
  brandSub: 'Zero-Data · E2EE · GitHub Pages',
  relaysLabel: 'Relays',
  relaysBtnTitle: 'Relay pool and live zero-storage audit',
  veilOn: '🙈 Veil: On',
  veilOff: '👁️ Veil',
  veilTitle: 'Automatically blur chat when tab loses focus',
  veilEnabledToast: '👁️ Privacy Veil enabled: Screen blurs automatically when you switch windows.',
  veilDisabledToast: 'Privacy Veil disabled.',
  veilHeading: 'Privacy Veil Active',
  veilSub: 'Click or tap anywhere to return to your chat.',
  veilReveal: 'Lift Veil',
  securityBtn: '🛡️ Security',
  securityBtnTitle: 'Security model and open-source PR contributions',
  burnBtn: '🔥 Burn',
  burnTitle: 'Instantly wipe all RAM messages, images, keys, and connections (Shortcut: Esc ×2)',
  burnToast: '🔥 Panic Burn complete: All RAM messages, keys, media, and connections wiped.',

  // Landing
  heroTitle: 'Chat Freely, Leave Zero Trace.',
  heroDescPrefix:
    'AnonChat runs strictly in browser RAM with no database or custom backend, protected by end-to-end ',
  heroDescSuffix: ' encryption. Close the tab and everything vanishes.',
  badgeE2ee: '🔐 End-to-End Encrypted (AES-256-GCM)',
  badgeZeroData: '🧠 Zero Data · RAM-Only',
  badgeIp: '🛡️ Peer-to-Peer IP Isolation',
  badgeStatic: '📄 100% Static GitHub Pages',

  nickTitle: 'Ephemeral Nickname',
  nickSub: 'No sign-up, no cookies. Lives only in this tab’s memory.',
  nickPlaceholder: 'Your nickname...',
  nickRefresh: '🎲 Shuffle',
  nickRefreshTitle: 'Generate a new random nickname',

  privateTitle: '🔒 Private Encrypted Room',
  privateDescPrefix: 'A 256-bit random key lives only in the URL ',
  privateDescSuffix: ' fragment and never touches any server. Share via invite link or QR.',
  privatePassLabel: 'Optional Extra Room Passphrase (PBKDF2)',
  privatePassPlaceholder: 'Leave empty if not needed',
  privateCreateBtn: '+ Create Private Room',
  privateJoinLabel: 'Join via Invite Link or Room Code',
  privateJoinPlaceholder: 'https://.../#r=... or #r=...',
  privateJoinPassPlaceholder: 'Room passphrase (if set)',
  privateJoinBtn: 'Join Private Room',

  randomTitle: '🎲 Random 1-on-1 Match',
  randomDescPrefix: 'Match serverlessly with a random anonymous stranger. Every match derives a fresh ',
  randomDescSuffix: ' key — skip anytime with one click.',
  matchLangLabel: 'Language Preference',
  matchLangAny: 'Global / Any',
  matchLangEn: 'English (EN)',
  matchLangTr: 'Türkçe (TR)',
  matchTopicLabel: 'Optional Interest Tag',
  matchTopicPlaceholder: 'e.g. music, code (empty = anyone)',
  matchStartBtn: '⚡ Start Random Match',

  publicTitle: '🌐 Public Topic Rooms',
  publicBadge: 'Public',
  publicDesc:
    'Temporary community lounges anyone with the room name can join. Messages auto-delete after 5 minutes for everyone.',
  publicCustomPlaceholder: '#room-name...',
  publicJoinBtn: 'Join',

  trustPrefix: 'Transparent Privacy Notice:',
  trustBody:
    'Messages are encrypted and never archived permanently, but public Nostr relays can observe your connection IP at the network layer. Use a VPN or Tor for full network anonymity — have a solution? Open a',
  trustPrLink: 'Pull Request on GitHub',
  trustSecurityBtn: '🛡️ Security Model & PR',

  publicRooms: [
    { slug: 'general', title: '#general', desc: 'Open global anonymous chat' },
    { slug: 'tech', title: '#tech', desc: 'Software, privacy & open source' },
    { slug: 'night-owl', title: '#night-owl', desc: 'Late-night conversations' },
    { slug: 'genel', title: '#genel', desc: 'Turkish community lounge' },
  ] as readonly PublicRoomPreset[],

  // Passphrase Gate
  passGateTitle: 'Passphrase-Protected Room',
  passGateDesc:
    'This invite link is reinforced with an extra room passphrase. Enter the correct passphrase to derive the room key strictly in RAM.',
  passGatePlaceholder: 'Enter room passphrase...',
  cancel: 'Cancel',
  unlockRoom: 'Unlock Room',

  // Searching 1-1
  searchingTitle: 'Searching for an Anonymous Match',
  searchingCancel: 'Cancel Search',
  matchStatus: {
    idle: 'Ready',
    searching: 'Searching for an anonymous peer...',
    locking: 'Match found, initiating key exchange...',
    accepting: 'Accepting match, establishing E2EE channel...',
    handshaking: 'Verifying ECDH P-256 end-to-end encrypted channel...',
    timeout: 'Handshake timed out, resuming search...',
    matched: 'Matched!',
  },

  // Room labels & system notices
  privateRoomLabel: 'Private E2EE Room',
  privateRoomPassLabel: 'Private E2EE Room (Passphrase)',
  welcomePrivate:
    'Private E2EE room created. The 256-bit key lives strictly in your browser RAM and the URL #hash fragment.',
  welcomePublic: (slug: string) =>
    `Joined #${slug}. Rolling 5-minute history is synced and auto-deleted for everyone after 5 minutes.`,
  welcomeRandom: (peerName: string) =>
    `Connected 1-on-1 with ${peerName} over a fresh ECDH P-256 encrypted channel!`,
  peerLeftRandom: (name: string) => `${name} left the chat. You can match with someone new.`,
  peerLeftRoom: (name: string) => `${name} left the room.`,

  // Chat View
  modePrivatePill: '🔒 Private E2EE',
  modeRandomPill: '🎲 1-on-1 ECDH',
  modePublicPill: '🌐 Public Room',
  peopleCount: (n: number) => `${n} online`,
  peopleTooltip: 'Active participants (15s ephemeral heartbeat)',
  sasTooltip: 'Open Security Code (SAS) verification',
  voiceBtn: '🎙️ Voice',
  voiceBtnCount: (n: number) => `🎙️ Voice (${n})`,
  voiceBtnTitle: 'Ephemeral voice chat (WebRTC Audio — zero recording)',
  inviteQrBtn: '🔗 Invite & QR',
  nextMatchBtn: '⏭ Skip / Next Match',
  leaveBtn: '← Leave',
  publicBannerStrong: 'Public Room:',
  publicBannerBody: 'Anyone who knows this room name can read messages.',
  publicBannerExpiryStrong: 'Auto-Expiring History:',
  publicBannerExpiryBody:
    'All messages and files in public rooms automatically disappear for everyone after a fixed 5 minutes (rejoining within 5 min restores unexpired chat).',
  noRelayBanner: (total: number) =>
    `📡 Connecting to relays (0/${total})... Waiting for at least 1 relay to deliver messages.`,

  // Voice Bar
  voiceActivePill: '🎙️ Voice Chat Active',
  voiceIdleTitle: '🎙️ Ephemeral Voice Chat',
  voiceIdleSub: 'Zero recording · DTLS-SRTP encrypted WebRTC audio',
  voiceJoinBtn: '🎙️ Join Voice',
  voiceJoiningBtn: '⏳ Opening mic...',
  voiceMuteBtn: '🎙️ Mute',
  voiceMutedBtn: '🔇 Mic Muted',
  voiceDeafenBtn: '🔊 Speaker',
  voiceDeafenedBtn: '🔇 Deafened',
  voiceLeaveBtn: '📞 Leave',
  voiceNotePrefix: 'ℹ️ Voice signaling is encrypted with the room’s ',
  voiceNoteSuffix:
    ' key with zero recording. Because WebRTC audio connects peers directly (P2P), participants in the voice call can see each other’s IP addresses (VPN recommended).',
  voiceJoinedToast: '🎙️ Joined ephemeral voice chat (zero recording).',
  voiceLeftToast: '📞 Left voice chat and released microphone.',
  voiceJoinError: 'Could not join voice chat.',

  // Messages & Composer
  emptyChatTitle: 'Chat is ready — zero permanent storage.',
  emptyChatPrivate:
    'Share the room using Invite & QR. The #r= key in the URL fragment is never sent to any server.',
  emptyChatRandom:
    'A fresh ECDH P-256 key was established with your anonymous match. Say hello!',
  emptyChatPublic:
    'Chat freely with anyone in this room. Messages remain visible for 5 minutes and then auto-delete.',
  youSuffix: '(You)',
  exifStrippedBadge: ' · EXIF stripped',
  ramE2eeBadge: ' · RAM-only E2EE',
  downloadBtn: 'Download',
  incomingTransfer: (sender: string, name: string, pct: number) =>
    `📥 ${sender} is sending: ${name} (${pct}%)`,
  typingOne: (names: string) => `✍️ ${names} is typing...`,
  attachBtn: '📎 Image / File',
  attachEncrypting: '⏳ Encrypting...',
  attachTitle: 'Share an image (EXIF auto-stripped) or temporary file up to 512 KB',
  fixed5mPill: '⏱️ Fixed: 5 min',
  fixed5mTitle: 'All messages and files in public rooms auto-delete for everyone after 5 minutes',
  ttlSession: 'TTL: Session',
  ttl30s: '⏱ 30s',
  ttl2m: '⏱ 2m',
  ttl5m: '⏱ 5m',
  ttl10m: '⏱ 10m',
  composerHint: 'Paste (Ctrl+V) or drop image · Max 512 KB · EXIF stripped',
  composerPlaceholder: 'Write an encrypted message... (Enter to send)',
  composerPlaceholderLeft: 'Partner disconnected. Click Skip / Next Match...',
  sendBtn: 'Send',
  secondsShort: 's',
  exifSentToast: '🖼️ Image EXIF metadata stripped and sent encrypted.',
  fileLimitError: (kb: number) => `File exceeds the ${kb} KB limit.`,
  fileSendError: 'Could not send file.',
  invalidInviteToast: 'Invalid invite link or room code (#r=... not found).',
  copiedInviteToast: '📋 Invite link copied to clipboard.',
  copyFailedToast: 'Could not copy automatically — select the link manually.',
  hashHiddenToast: 'Room key hidden from the address bar (still active in RAM).',
  customRelayToast: 'Custom relay added to RAM for this session only.',

  // Modals
  inviteModalPublicTitle: '🌐 Public Room Link & QR',
  inviteModalPrivateTitle: '🔗 Encrypted Room Invite & QR',
  inviteModalPublicDesc: 'Share this link to invite others into the same public room.',
  inviteModalPrivateDesc:
    'The 256-bit secret key lives solely inside the URL #hash fragment and is never sent to GitHub Pages or any proxy server.',
  inviteModalPassWarn:
    '🔑 This room is protected by an extra passphrase. Share the passphrase separately.',
  copyInviteBtn: '📋 Copy Invite Link',
  showHashBtn: '👁️ Show Key in Address Bar',
  hideHashBtn: '🙈 Hide Key from Address Bar',

  sasModalTitle: '🛡️ Security Code Verification (SAS)',
  sasModalDesc:
    'This fingerprint is deterministically derived from your active AES-256-GCM room key. If both sides see the exact same 4 emojis and 6-character code, no MITM tampering has occurred.',
  sasOpaqueTag: 'Opaque Routing Tag:',

  relayModalTitle: '📡 Relay Pool & Live Privacy Audit',
  auditHeading: 'Live Browser Zero-Storage Audit',
  auditItems: (n: number) => `${n} items (0 Bytes)`,
  auditCookies: 'Cookies',
  auditBytes: (n: number) => `${n} Bytes`,
  auditReferrer: 'Referrer Policy',
  relaysHeading: 'Nostr Relay Pool Status (Ephemeral 21420/21421 · Public 5m 1421)',
  removeRelayTitle: 'Remove this relay for this session',
  addRelayLabel: 'Add Custom Relay (RAM-only — cleared when tab closes)',
  addRelayPlaceholder: 'wss://your-relay.example',
  addRelayBtn: 'Add',
  addRelayError: 'Could not add relay',

  secModalTitle: '🛡️ Security Model & Open-Source Contributions',
  secGuaranteesHeading: '✅ What AnonChat Guarantees',
  secBullet1Title: 'Zero Browser Storage (RAM-Only):',
  secBullet1Body:
    'No database, no custom backend, zero localStorage, sessionStorage, IndexedDB, or cookies. Closing the tab or pressing Burn (Esc×2) immediately wipes all messages, keys, media blobs, and microphone tracks.',
  secBullet2Title: 'End-to-End Encryption (AES-256-GCM + HKDF + ECDH P-256):',
  secBullet2Body:
    'Private rooms and 1-on-1 matches are encrypted client-side via Web Crypto API and use NIP-01 ephemeral events (zero relay storage). Public rooms use NIP-40 5-minute expiring events so returning users see the rolling 5-minute window before auto-deletion.',
  secBullet3Title: 'Peer-to-Peer IP Isolation (Text Chat):',
  secBullet3Body:
    'Text messages flow through public Nostr relays rather than direct P2P sockets, so chat partners never see your IP address.',
  secBullet4Title: 'Auto EXIF Stripping & Opt-In Voice Chat:',
  secBullet4Body:
    'Shared images are re-encoded in Canvas to strip GPS/camera EXIF metadata. Voice chat is strictly opt-in, DTLS-SRTP encrypted, never recorded, and uses your encrypted room channel for signaling.',
  secLimitsTitle: '⚠️ Known Network Limitations (Full Transparency):',
  secLimit1:
    '1) Public Nostr relays can never read private encrypted messages, but at the TCP/WebSocket network layer they can observe the connecting client’s IP address.',
  secLimit2:
    '2) Opt-in Voice Chat uses direct WebRTC P2P audio, meaning participants in the same voice call can see each other’s IP addresses. For network-level anonymity, use a VPN or Tor Browser.',
  secPrTitle: '🤝 Have a Solution for Network-Level IP Anonymity? Pull Requests Welcome!',
  secPrBody:
    'If you have ideas or implementations to improve browser-to-relay IP anonymity on a 100% static GitHub Pages host (e.g., Tor/Onion WebSocket bridges, Nym mixnet integration, oblivious relay proxies, etc.), opening a Pull Request would be awesome!',
  secPrBtn: '🚀 Open a Pull Request on GitHub (NothingManTR/AnonChat)',
};

export type Translations = typeof en;

const tr: Translations = {
  htmlLang: 'tr',
  pageTitle: 'AnonChat — Sıfır Veri, Uçtan Uca Şifreli Anonim Sohbet',
  brandSub: 'Sıfır Veri · E2EE · GitHub Pages',
  relaysLabel: 'Relay',
  relaysBtnTitle: 'Relay havuzu ve canlı sıfır depolama denetimi',
  veilOn: '🙈 Perde: Açık',
  veilOff: '👁️ Perde',
  veilTitle: 'Sekme odağını kaybedince sohbeti otomatik bulanıklaştır',
  veilEnabledToast: '👁️ Gizlilik Perdesi açıldı: Başka pencereye geçince ekran bulanıklaşır.',
  veilDisabledToast: 'Gizlilik Perdesi kapatıldı.',
  veilHeading: 'Gizlilik Perdesi Aktif',
  veilSub: 'Sohbete dönmek için ekrana dokun veya tıkla.',
  veilReveal: 'Perdeyi Kaldır',
  securityBtn: '🛡️ Güvenlik',
  securityBtnTitle: 'Güvenlik modeli ve açık kaynak PR katkısı',
  burnBtn: '🔥 Yak',
  burnTitle: 'Anında tüm RAM verilerini, görselleri ve bağlantıları imha et (Kısayol: Esc ×2)',
  burnToast:
    '🔥 Panik / Yak tamamlandı: Tüm RAM mesajları, anahtarlar, görseller ve bağlantılar imha edildi.',

  // Landing
  heroTitle: 'İz Bırakmadan, Özgürce Sohbet Et.',
  heroDescPrefix:
    'AnonChat tamamen tarayıcı RAM’inde çalışan, veritabanı ve özel sunucusu olmayan, uçtan uca ',
  heroDescSuffix: ' şifreli anonim sohbet platformudur. Sekmeyi kapattığında her şey yok olur.',
  badgeE2ee: '🔐 Uçtan Uca Şifreli (AES-256-GCM)',
  badgeZeroData: '🧠 Sıfır Veri · Sadece RAM',
  badgeIp: '🛡️ Eşler Arası IP Gizliliği',
  badgeStatic: '📄 %100 Statik GitHub Pages',

  nickTitle: 'Geçici Rumuzun',
  nickSub: 'Kayıt yok, çerez yok. Yalnızca bu sekmede bellekte tutulur.',
  nickPlaceholder: 'Rumuzun...',
  nickRefresh: '🎲 Yenile',
  nickRefreshTitle: 'Yeni rastgele rumuz üret',

  privateTitle: '🔒 Özel Şifreli Oda',
  privateDescPrefix: '256-bit rastgele anahtar yalnızca URL ',
  privateDescSuffix: ' kısmında üretilir; sunucuya asla gitmez. Davet linki veya QR kod ile paylaş.',
  privatePassLabel: 'Opsiyonel Ek Oda Parolası (PBKDF2)',
  privatePassPlaceholder: 'Boş bırakılabilir (isteğe bağlı)',
  privateCreateBtn: '+ Yeni Özel Oda Oluştur',
  privateJoinLabel: 'Davet Linki veya Oda Kodu ile Katıl',
  privateJoinPlaceholder: 'https://.../#r=... veya #r=...',
  privateJoinPassPlaceholder: 'Oda parolası (varsa)',
  privateJoinBtn: 'Özel Odaya Katıl',

  randomTitle: '🎲 Rastgele 1-1 Eşleşme',
  randomDescPrefix: 'Tanımadığın bir anonim kullanıcıyla sunucusuz eşleş. Her eşleşmede taze ',
  randomDescSuffix: ' anahtarı kurulur; beğenmezsen tek tıkla geç.',
  matchLangLabel: 'Dil Tercihi',
  matchLangAny: 'Global / Farketmez',
  matchLangEn: 'English (EN)',
  matchLangTr: 'Türkçe (TR)',
  matchTopicLabel: 'Ortak İlgi Etiketi (Opsiyonel)',
  matchTopicPlaceholder: 'Örn: muzik, yazilim (boş = herkes)',
  matchStartBtn: '⚡ Rastgele Eşleşmeye Başla',

  publicTitle: '🌐 Açık Konu Odaları',
  publicBadge: 'Açık',
  publicDesc:
    'Ortak oda adını bilen herkesin katılabileceği geçici topluluk odaları. Mesajlar herkes için sabit 5 dakika sonunda otomatik silinir.',
  publicCustomPlaceholder: '#oda-adi gir...',
  publicJoinBtn: 'Gir',

  trustPrefix: 'Şeffaf Gizlilik Taahhüdü:',
  trustBody:
    'Mesajlar şifrelidir ve kalıcı arşivlenmez; ancak ağ düzeyinde genel Nostr relay’leri bağlantı IP’ni görebilir. Tam ağ anonimliği için VPN/Tor önerilir — bu konuda çözümün varsa',
  trustPrLink: 'GitHub’da Pull Request',
  trustSecurityBtn: '🛡️ Güvenlik Modeli & PR',

  publicRooms: [
    { slug: 'genel', title: '#genel', desc: 'Serbest Türkçe anonim sohbet' },
    { slug: 'general', title: '#general', desc: 'Global İngilizce açık sohbet' },
    { slug: 'tech', title: '#tech', desc: 'Yazılım, gizlilik ve açık kaynak' },
    { slug: 'night-owl', title: '#night-owl', desc: 'Gece kuşları ve uzun muhabbetler' },
  ] as readonly PublicRoomPreset[],

  // Passphrase Gate
  passGateTitle: 'Parola Korumalı Özel Oda',
  passGateDesc:
    'Bu davet linki ek bir oda parolası ile güçlendirilmiş. Doğru parolayı girdiğinde anahtar yalnızca tarayıcı RAM’inde türetilecektir.',
  passGatePlaceholder: 'Oda parolasını gir...',
  cancel: 'İptal',
  unlockRoom: 'Odayı Aç',

  // Searching 1-1
  searchingTitle: 'Rastgele Anonim Eş Aranıyor',
  searchingCancel: 'Aramayı İptal Et',
  matchStatus: {
    idle: 'Hazır',
    searching: 'Anonim eş aranıyor...',
    locking: 'Eşleşme bulundu, anahtar değişimi başlatılıyor...',
    accepting: 'Eşleşme kabul ediliyor, E2EE kanal kuruluyor...',
    handshaking: 'ECDH P-256 ile uçtan uca şifreli kanal doğrulanıyor...',
    timeout: 'Bağlantı zaman aşımına uğradı, yeni eş aranıyor...',
    matched: 'Eşleşme tamamlandı!',
  },

  // Room labels & system notices
  privateRoomLabel: 'Özel E2EE Oda',
  privateRoomPassLabel: 'Özel E2EE Oda (Parolalı)',
  welcomePrivate:
    'Özel E2EE oda oluşturuldu. Anahtar yalnızca bu cihazın RAM belleğinde ve davet linkinin #hash kısmında bulunur.',
  welcomePublic: (slug: string) =>
    `#${slug} açık odasına katıldın. Son 5 dakikalık sohbet eşitlenir ve 5 dakika sonunda herkes için otomatik silinir.`,
  welcomeRandom: (peerName: string) =>
    `${peerName} ile uçtan uca şifreli (ECDH P-256) 1-1 sohbet başladı!`,
  peerLeftRandom: (name: string) => `${name} sohbetten ayrıldı. Yeni biriyle eşleşebilirsin.`,
  peerLeftRoom: (name: string) => `${name} odadan ayrıldı.`,

  // Chat View
  modePrivatePill: '🔒 Özel E2EE',
  modeRandomPill: '🎲 1-1 ECDH',
  modePublicPill: '🌐 Açık Oda',
  peopleCount: (n: number) => `${n} kişi`,
  peopleTooltip: 'Aktif katılımcı sayısı (15 sn geçici nabız)',
  sasTooltip: 'Güvenlik Kodu (SAS) doğrulamasını aç',
  voiceBtn: '🎙️ Sesli',
  voiceBtnCount: (n: number) => `🎙️ Sesli (${n})`,
  voiceBtnTitle: 'Geçici sesli sohbet (WebRTC Audio — kayıt yok)',
  inviteQrBtn: '🔗 Davet & QR',
  nextMatchBtn: '⏭ Geç / Yeni Eşleşme',
  leaveBtn: '← Çık',
  publicBannerStrong: 'Açık Oda:',
  publicBannerBody: 'Bu oda adını bilen herkes mesajları okuyabilir.',
  publicBannerExpiryStrong: 'Otomatik Geçmiş Temizliği:',
  publicBannerExpiryBody:
    'Genel odalardaki tüm mesajlar ve dosyalar herkes için sabit 5 dk sonunda otomatik silinir (5 dk içinde çıkıp girerseniz süresi dolmayan mesajlar görünür).',
  noRelayBanner: (total: number) =>
    `📡 Relay bağlantısı kuruluyor (0/${total})... Mesajların iletilmesi için en az 1 relay'in bağlanması bekleniyor.`,

  // Voice Bar
  voiceActivePill: '🎙️ Sesli Sohbet Aktif',
  voiceIdleTitle: '🎙️ Geçici Sesli Sohbet',
  voiceIdleSub: 'Kayıtsız · DTLS-SRTP şifreli WebRTC ses kanalı',
  voiceJoinBtn: '🎙️ Sesliye Katıl',
  voiceJoiningBtn: '⏳ Mikrofon açılıyor...',
  voiceMuteBtn: '🎙️ Sustur',
  voiceMutedBtn: '🔇 Mikrofon Kapalı',
  voiceDeafenBtn: '🔊 Hoparlör',
  voiceDeafenedBtn: '🔇 Ses Kapalı',
  voiceLeaveBtn: '📞 Ayrıl',
  voiceNotePrefix: 'ℹ️ Sesli sinyalleme odanın ',
  voiceNoteSuffix:
    ' anahtarıyla şifrelenir ve kayıt tutulmaz. WebRTC P2P doğası gereği yalnızca sesli aramaya katılan eşler ağ düzeyinde birbirinin IP adresini görebilir (VPN önerilir).',
  voiceJoinedToast: '🎙️ Geçici sesli sohbete katıldın (kayıt yok).',
  voiceLeftToast: '📞 Sesli sohbetten ayrıldın, mikrofon kapatıldı.',
  voiceJoinError: 'Sesli sohbete bağlanılamadı.',

  // Messages & Composer
  emptyChatTitle: 'Sohbet hazır — kalıcı veri tutulmaz.',
  emptyChatPrivate:
    'Davet & QR butonundan linki paylaş. Linkteki #r= anahtarı sunucuya asla gönderilmez.',
  emptyChatRandom:
    'Karşındaki anonim kullanıcıyla taze ECDH P-256 anahtarı kuruldu. İlk mesajı yazabilirsin!',
  emptyChatPublic:
    'Bu odada aktif olan herkesle özgürce sohbet edebilirsin. Mesajlar 5 dakika boyunca görünür, ardından otomatik silinir.',
  youSuffix: '(Sen)',
  exifStrippedBadge: ' · EXIF temizlendi',
  ramE2eeBadge: ' · RAM içi E2EE',
  downloadBtn: 'İndir',
  incomingTransfer: (sender: string, name: string, pct: number) =>
    `📥 ${sender} gönderiyor: ${name} (%${pct})`,
  typingOne: (names: string) => `✍️ ${names} yazıyor...`,
  attachBtn: '📎 Görsel / Dosya',
  attachEncrypting: '⏳ Şifreleniyor...',
  attachTitle: "Görsel (EXIF otomatik silinir) veya 512 KB'a kadar geçici dosya paylaş",
  fixed5mPill: '⏱️ Sabit: 5 dk',
  fixed5mTitle: 'Genel odalarda tüm mesajlar ve dosyalar herkes için sabit 5 dakika sonunda otomatik silinir',
  ttlSession: 'Süre: Oturum',
  ttl30s: '⏱ 30 sn',
  ttl2m: '⏱ 2 dk',
  ttl5m: '⏱ 5 dk',
  ttl10m: '⏱ 10 dk',
  composerHint: 'Görsel yapıştır (Ctrl+V) veya sürükle · Maks. 512 KB · EXIF temizlenir',
  composerPlaceholder: 'Şifreli mesaj yaz... (Enter gönderir)',
  composerPlaceholderLeft: 'Karşı taraf ayrıldı. Yeni biriyle eşleşebilirsin...',
  sendBtn: 'Gönder',
  secondsShort: 'sn',
  exifSentToast: '🖼️ Görsel EXIF verileri temizlendi ve şifreli olarak gönderildi.',
  fileLimitError: (kb: number) => `Dosya boyutu ${kb} KB sınırını aşıyor.`,
  fileSendError: 'Dosya gönderilemedi.',
  invalidInviteToast: 'Geçersiz davet linki veya oda kodu (#r=... bulunamadı).',
  copiedInviteToast: '📋 Davet linki panoya kopyalandı.',
  copyFailedToast: 'Kopyalanamadı — linki kutudan manuel seçebilirsin.',
  hashHiddenToast: 'Oda anahtarı adres çubuğundan gizlendi (RAM bellekte aktif).',
  customRelayToast: 'Özel relay yalnızca bu RAM oturumuna eklendi.',

  // Modals
  inviteModalPublicTitle: '🌐 Açık Oda Linki & QR',
  inviteModalPrivateTitle: '🔗 Şifreli Oda Daveti & QR',
  inviteModalPublicDesc: 'Bu linki paylaşarak diğerlerini aynı açık odaya davet edebilirsin.',
  inviteModalPrivateDesc:
    'Odanın 256-bit gizli anahtarı yalnızca URL’nin #hash bölümünde taşınır; GitHub Pages veya ara sunuculara HTTP isteğiyle asla gönderilmez.',
  inviteModalPassWarn:
    '🔑 Bu oda ek bir parola ile korunuyor. Katılacak kişiye parolayı ayrı bir kanaldan iletmeyi unutma.',
  copyInviteBtn: '📋 Davet Linkini Kopyala',
  showHashBtn: '👁️ Adres Çubuğunda Göster',
  hideHashBtn: '🙈 Adres Çubuğundan Anahtarı Gizle',

  sasModalTitle: '🛡️ Güvenlik Kodu Doğrulaması (SAS)',
  sasModalDesc:
    'Bu kod, odanızın aktif AES-256-GCM anahtarından deterministik olarak türetilmiştir. Karşı tarafla aşağıdaki 4 emoji ve 6 karakterlik kod birebir aynıysa, aranızda aracı saldırısı (MITM) olmadığını doğrulamış olursunuz.',
  sasOpaqueTag: 'Opak Yönlendirme Etiketi:',

  relayModalTitle: '📡 Relay Havuzu & Canlı Gizlilik Denetimi',
  auditHeading: 'Canlı Tarayıcı Sıfır Depolama Denetimi',
  auditItems: (n: number) => `${n} kayıt (0 Byte)`,
  auditCookies: 'Çerezler (Cookies)',
  auditBytes: (n: number) => `${n} Byte`,
  auditReferrer: 'Referrer Politikası',
  relaysHeading: 'Nostr Relay Durumları (Ephemeral 21420/21421 · Genel 5 dk 1421)',
  removeRelayTitle: "Bu relay'i bu oturumdan çıkar",
  addRelayLabel: 'Özel Relay Ekle (Sadece RAM — sekme kapanınca silinir)',
  addRelayPlaceholder: 'wss://senin-relayin.example',
  addRelayBtn: 'Ekle',
  addRelayError: 'Relay eklenemedi',

  secModalTitle: '🛡️ Güvenlik Modeli ve Açık Kaynak Katkı',
  secGuaranteesHeading: '✅ AnonChat Neleri Garanti Eder?',
  secBullet1Title: 'Sıfır Depolama (Sadece RAM):',
  secBullet1Body:
    'Veritabanı, özel sunucu, localStorage, sessionStorage, IndexedDB ve çerez kullanılmaz. Sekme kapanınca veya Yak (Esc×2) basılınca tüm mesajlar, anahtarlar, görseller ve mikrofon erişimi anında sıfırlanır.',
  secBullet2Title: 'Uçtan Uca Şifreleme (AES-256-GCM + HKDF + ECDH P-256):',
  secBullet2Body:
    'Özel odalar ve 1-1 eşleşmeler Web Crypto API ile şifrelenir ve NIP-01 ephemeral event kullanır (sıfır relay kaydı). Genel odalarda ise son 5 dakikalık akış için NIP-40 5 dakikalık otomatik silinme etiketi kullanılır.',
  secBullet3Title: 'Eşler Arası IP Gizliliği (Metin Sohbeti):',
  secBullet3Body:
    'Metin sohbetinde doğrudan WebRTC P2P yerine relay katmanı kullanıldığı için sohbet ettiğin diğer kullanıcılar senin IP adresini göremez.',
  secBullet4Title: 'Otomatik EXIF Temizliği & İsteğe Bağlı Sesli Sohbet:',
  secBullet4Body:
    'Paylaşılan görsellerin GPS/kamera EXIF verileri gönderimden önce temizlenir. Sesli sohbet tamamen isteğe bağlıdır, DTLS-SRTP ile şifrelenir, kaydedilmez ve sinyallemesi şifreli oda kanalından geçer.',
  secLimitsTitle: '⚠️ Bilinen Ağ Sınırları (Şeffaf Bilgilendirme):',
  secLimit1:
    '1) Genel Nostr relay’leri özel şifreli mesajları asla okuyamaz; ancak ağ (TCP/WebSocket) düzeyinde bağlantı kuran cihazın IP adresini görebilir.',
  secLimit2:
    '2) İsteğe bağlı Sesli Sohbet WebRTC P2P üzerinden doğrudan aktığı için yalnızca sesli aramaya katılan eşler birbirinin IP adresini görebilir. Ağ düzeyinde de tam anonimlik için VPN veya Tor Browser önerilir.',
  secPrTitle: '🤝 Ağ Düzeyi IP Anonimliği İçin Çözümün mü Var? Pull Request Bekliyoruz!',
  secPrBody:
    'Tamamen statik GitHub Pages ortamında tarayıcıdan relay’lere karşı ağ düzeyi IP anonimliğini iyileştirecek fikirlerin veya teknik çözümlerin varsa (ör. Tor/Onion köprüleri, Nym mixnet entegrasyonu, oblivious relay proxy vb.), projeye Pull Request açarak katkıda bulunman gerçekten harika olur!',
  secPrBtn: '🚀 GitHub’da Pull Request Aç (NothingManTR/AnonChat)',
};

export const TRANSLATIONS: Record<Locale, Translations> = { en, tr };

export function getTranslations(locale: Locale): Translations {
  return TRANSLATIONS[locale];
}
