# AnonChat

[English](README.md) | **Türkçe**

Hiçbir veri saklamayan, yalnızca RAM'de çalışan, uçtan uca şifreli (`AES-256-GCM`) ve %100 statik olarak GitHub Pages üzerinde çalışan anonim sohbet platformu.

**Canlı:** https://nothingmantr.github.io/AnonChat/

---

## Özellikler

- **Yalnızca RAM — Sıfır Depolama:** Veritabanı yok, özel backend yok, kayıt yok; `localStorage`, `sessionStorage`, `IndexedDB` ve çerez hiç kullanılmaz — her commit'te [`tests/zero-storage.test.ts`](tests/zero-storage.test.ts) tarafından doğrulanır. Sekme kapandığında veya **Yak (`Esc`×2)** tetiklendiğinde bellek tamponları derhal sıfırlanır.
- **Özel Şifreli Odalar (E2EE):** 256-bit rastgele anahtar istemcide üretilir ve yalnızca URL `#hash` (`#r=...`) bölümünde paylaşılır; GitHub Pages'e HTTP isteğiyle asla gönderilmez. Opsiyonel **PBKDF2-SHA256 (600.000 iterasyon)** oda parolası, çevrimdışı QR kod ve URL'den anahtarı gizleme desteği içerir.
- **Sunucusuz Rastgele 1:1 Eşleşme:** Ephemeral Nostr lobileri üzerinden her eşleşmede taze **ECDH P-256** anahtar türetimi ve her geçişte otomatik kimlik rotasyonu.
- **Açık Konu Odaları (Sabit 5 Dakikalık Kayan Geçmiş):** `#general`, `#tech`, `#night-owl`, `#genel` veya kendi belirlediğin herhangi bir `#oda-adi`. Genel oda metin mesajları **NIP-40 5 dakikalık otomatik silinme (`kind: 1421`)** etiketi kullanır; 5 dakika içinde odaya katılan veya çıkıp geri giren herkes aktif sohbeti görür ve her mesaj 5. dakikada herkes için otomatik silinir.
- **İsteğe Bağlı Geçici Sesli Sohbet (WebRTC Audio):** Tüm oda modlarında kayıtsız, DTLS-SRTP şifreli ses kanalı. WebRTC SDP/ICE sinyallemesi odanın `AES-256-GCM` kanalı içinden şifreli geçer; Çık, Yeni Eşleşme veya Yak anında mikrofon derhal kesilir.
- **EXIF Temizlemeli Geçici Medya Paylaşımı:** Görseller gönderim öncesi offscreen `<canvas>` ile yeniden kodlanarak GPS/kamera EXIF verilerinden arındırılır, `24 KB` parçalara bölünür (maks. 512 KB), `SHA-256` ile doğrulanır ve yalnızca RAM'de birleştirilir.
- **SAS Doğrulaması, Gizlilik Perdesi ve Çift Dil (`EN` / `TR`):** MITM kontrolü için 4 sembol + 6 hex güvenlik parmak izi, sekme değiştirince otomatik ekran bulanıklaştırma ve RAM içi **İngilizce (varsayılan) / Türkçe** geçişi.

---

## Mimari

```mermaid
flowchart LR
    GHP["GitHub Pages (Statik HTML/JS/CSS)"] --> A["Tarayıcı A (Sadece RAM + Web Crypto)"]
    GHP --> B["Tarayıcı B (Sadece RAM + Web Crypto)"]
    A <-->|"WSS Nostr Relay Havuzu (Opak AES-256-GCM)"| R["Genel Nostr Relay Havuzu"]
    B <-->|"WSS Nostr Relay Havuzu (Opak AES-256-GCM)"| R
    A <-.->|"Yalnızca İsteğe Bağlı Ses: DTLS-SRTP WebRTC"| B
```

1. **Kriptografi (`src/crypto/`):** Yalnızca yerel Web Crypto API (`AES-256-GCM` + AAD, `HKDF-SHA256`, `PBKDF2-SHA256`, `ECDH P-256`).
2. **İletişim (`src/network/`):**
   - Özel odalar, 1:1 eşleşmeler, yazıyor bilgisi, varlık, ses sinyallemesi ve medya parçaları **NIP-01 ephemeral event** (`kind: 21420` / `21421` — sıfır relay kaydı) kullanır.
   - Genel oda metin mesajları 5 dakikalık kayan pencere için **NIP-40 süreli event** (`kind: 1421` + `["expiration", +300 sn]`) kullanır.

---

## Güvenlik Modeli ve Bilinen Sınırlar

### Garantiler
- **Sıfır Kalıcı Arşiv:** Sunucu veritabanı ve tarayıcı disk depolaması yoktur (`localStorage`, `sessionStorage`, `IndexedDB` ve çerezler `0 B`).
- **İçerik Gizliliği:** Özel odalar ve 1:1 eşleşmeler uçtan uca `AES-256-GCM` (oda etiketi, gönderici pubkey ve event türüne AAD ile bağlı) şifrelidir.
- **Eşler Arası IP İzolasyonu (Metin):** Metin trafiği doğrudan P2P yerine genel Nostr relay'lerinden geçtiği için sohbet ettiğin kişiler IP adresini göremez.

### Bilinen Ağ Sınırları ve Pull Request Çağrısı
- **Relay Ağ Düzeyi IP Görünürlüğü:** Genel Nostr relay'leri özel şifreli mesajları okuyamaz; ancak TCP/WebSocket düzeyinde bağlanan cihazın IP adresini görebilir.
- **İsteğe Bağlı Sesli Sohbet (WebRTC P2P):** Sesli aramaya katılındığında doğrudan P2P ses bağlantısı kurulduğu için aynı aramadaki eşler birbirinin IP adresini görebilir.
- Ağ düzeyinde tam anonimlik için **VPN** veya **Tor Browser** önerilir.
- **Katkıya açık:** Tamamen statik GitHub Pages ortamında tarayıcıdan relay'lere karşı IP anonimliğini geliştirecek çözümler (Tor/Onion WebSocket köprüleri, Nym mixnet, oblivious relay proxy vb.) için [`NothingManTR/AnonChat/pulls`](https://github.com/NothingManTR/AnonChat/pulls) üzerinden Pull Request açabilirsin.

---

## Yerel Geliştirme

```bash
npm install
npm run dev        # Geliştirme sunucusu
npm run typecheck  # Katı TypeScript kontrolü
npm test           # Kripto, medya, protokol, 1:1 eşleşme, ses ve sıfır-depolama testleri
npm run build      # GitHub Pages için üretim derlemesi (dist/)
```

## Lisans

MIT
