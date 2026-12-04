# AnonChat

**Hiçbir veri saklamayan, uçtan uca şifreli (AES-256-GCM), tamamen statik ve GitHub Pages üzerinde çalışan anonim sohbet platformu.**

🌐 **Canlı Demo:** `https://nothingmantr.github.io/AnonChat/`

---

## Temel Özellikler

- **🧠 Sıfır Veri & Yalnızca RAM:** Veritabanı yok, özel backend yok, hesap/kayıt yok. `localStorage`, `sessionStorage`, `IndexedDB` ve çerez (`Cookie`) hiç kullanılmaz — CI hattındaki `tests/zero-storage.test.ts` statik denetimi bunu her commit'te otomatik doğrular. Sekme kapandığında veya **🔥 Yak (`Esc`×2)** tetiklendiğinde her şey RAM'den imha edilir.
- **🔒 Özel Şifreli Odalar (E2EE):** 256-bit rastgele anahtar tarayıcıda üretilir ve URL `#hash` (`#r=...`) içinde paylaşılır (`#fragment` HTTP isteğine ve GitHub Pages'e asla gönderilmez). Opsiyonel **PBKDF2-SHA256 (600.000 iterasyon)** oda parolası, çevrimdışı QR kod ve adres çubuğundan anahtarı gizleme desteği içerir.
- **🎲 Rastgele 1-1 Eşleşme (Omegle Tarzı):** Sunucusuz lobi protokolü ve her eşleşmede taze **ECDH P-256** anahtar değişimi ile tanımadığın anonim kullanıcılarla uçtan uca şifreli 1-1 sohbet. Her "Geç / Yeni Eşleşme" işleminde geçici Nostr kimliği sıfırlanır (ilişkilendirilemez oturumlar).
- **🌐 Açık Konu Odaları (Otomatik Geçmiş Temizliği):** `#genel`, `#teknoloji`, `#gece-sohbeti`, `#ingilizce` veya kendi belirlediğin herhangi bir `#oda-adi` ile arşivsiz topluluk sohbetleri. Genel odalarda tüm mesajlar ve dosyalar **en fazla 10 dk (varsayılan 5 dk)** içinde otomatik silinir.
- **🎙️ Geçici Sesli Sohbet (WebRTC Audio — Kayıt Yok):** Özel odalarda, 1-1 eşleşmelerde ve açık odalarda isteğe bağlı sesli sohbet. WebRTC SDP/ICE sinyallemesi odanın **AES-256-GCM** anahtarıyla şifrelenerek Nostr üzerinden geçer; ses akışı DTLS-SRTP ile şifrelenir, canlı konuşma göstergesi ve tek tıkla mikrofon/hoparlör susturma sunar.
- **⏱️ Kendini İmha Eden Mesajlar (TTL):** Mesaj bazlı `30 sn`, `2 dk`, `5 dk` veya `10 dk` geri sayım; süre bitince hem DOM'dan hem RAM'den (varsa görsel `blob:` belleğiyle birlikte) otomatik silinir.
- **🖼️ EXIF Temizlemeli Geçici Görsel / Dosya Paylaşımı:** Görseller gönderilmeden önce offscreen `<canvas>` üzerinden yeniden kodlanarak tüm EXIF/GPS/kamera metadata'sı yok edilir, `24 KB` şifreli parçalara bölünür ve alıcıda `SHA-256` bütünlük kontrolüyle yalnızca RAM'de birleştirilir.
- **🛡️ SAS Güvenlik Kodu & Gizlilik Perdesi:** Ortak anahtardan türetilen 4 Emoji + 6 Hex doğrulama kodu (MITM kontrolü), sekme odağı kaybolunca otomatik ekran bulanıklaştırma perdesi ve RAM içi özel `wss://` relay ekleme.

---

## Mimari Genel Bakış

```mermaid
flowchart LR
    GHP["GitHub Pages (Statik HTML/JS/CSS)"] --> A["Tarayıcı A (Sadece RAM + Web Crypto)"]
    GHP --> B["Tarayıcı B (Sadece RAM + Web Crypto)"]
    A <-->|"WSS NIP-01 Ephemeral Event (Opak AES-256-GCM)"| R["Genel Nostr Ephemeral Relay Havuzu"]
    B <-->|"WSS NIP-01 Ephemeral Event (Opak AES-256-GCM)"| R
```

1. **Kriptografi (`src/crypto/`):** Yalnızca tarayıcının yerleşik Web Crypto API'si (`AES-256-GCM` + AAD, `HKDF-SHA256`, `PBKDF2-SHA256`, `ECDH P-256`).
2. **İletişim (`src/network/`):** NIP-01 ephemeral event türleri (`kind: 21420` lobi, `kind: 21421` oda) üzerinden çoklu genel Nostr relay havuzu. Relay'ler bu event türlerini diskte saklamaz ve içerikleri şifreli olduğu için okuyamaz.

---

## Güvenlik Modeli ve Bilinen Sınırlar

### Neleri Korur?
- **Sıfır Sunucu & Sıfır Arşiv:** Mesajlar hiçbir veritabanında veya tarayıcı deposunda saklanmaz.
- **İçerik Gizliliği:** Özel odalarda ve 1-1 eşleşmelerde mesajlar, yazıyor bilgisi ve medya parçaları uçtan uca `AES-256-GCM` (AAD bağlı) ile şifrelidir.
- **Eşler Arası IP Gizliliği:** Doğrudan WebRTC P2P bağlantısı kurulmadığı için sohbet ettiğin kişiler senin IP adresini göremez.

### ⚠️ Bilinen Ağ Sınırları & Katkı Çağrısı (Pull Request)
- Genel Nostr relay'leri mesaj içeriklerini **kesinlikle okuyamaz ve saklamaz**; ancak ağ (TCP/WebSocket) düzeyinde bağlantı kuran istemcinin **IP adresini görebilir**.
- İsteğe bağlı **Sesli Sohbet (WebRTC Audio)** doğrudan P2P aktığı için yalnızca aynı sesli aramaya katılan eşler ağ düzeyinde birbirinin IP adresini görebilir.
- Ağ düzeyinde de tam anonimlik gereken senaryolarda **VPN** veya **Tor Browser** kullanılması önerilir.
- **🤝 Çözümün mü var? Pull Request aç!** Tamamen statik GitHub Pages kısıtı altında tarayıcıdan relay'lere karşı ağ düzeyi IP anonimliğini geliştirecek yaklaşımlar (ör. Tor/Onion WebSocket köprüleri, Nym mixnet entegrasyonu, oblivious relay proxy mimarileri vb.) için [`NothingManTR/AnonChat/pulls`](https://github.com/NothingManTR/AnonChat/pulls) üzerinden **Pull Request** göndermen gerçekten harika olur!

---

## Yerel Geliştirme

```bash
npm install
npm run dev        # Geliştirme sunucusu
npm run typecheck  # Katı TypeScript kontrolü
npm test           # Kripto, medya, protokol, 1-1 eşleşme ve sıfır-depolama testleri
npm run build      # GitHub Pages için üretim derlemesi (dist/)
```

## Lisans

MIT
