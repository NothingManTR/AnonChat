# AnonChat

🌐 [English](README.md) | **Türkçe**

**Hiçbir veri saklamayan, yalnızca RAM'de çalışan, uçtan uca şifreli (`AES-256-GCM`) ve %100 statik olarak GitHub Pages üzerinde çalışan anonim sohbet platformu.**

🔗 **Canlı Demo:** https://nothingmantr.github.io/AnonChat/

---

## Temel Özellikler

- **🧠 Sıfır Tarayıcı Depolaması (Sadece RAM):** Veritabanı yok, özel backend yok, hesap/kayıt yok. `localStorage`, `sessionStorage`, `IndexedDB` ve çerez hiç kullanılmaz — CI hattındaki [`tests/zero-storage.test.ts`](tests/zero-storage.test.ts) bunu her commit'te otomatik doğrular. Sekme kapandığında veya **🔥 Yak (`Esc`×2)** tetiklendiğinde her şey RAM'den anında silinir.
- **🔒 Özel Şifreli Odalar (E2EE):** 256-bit rastgele anahtar tarayıcıda üretilir ve yalnızca URL `#hash` (`#r=...`) içinde paylaşılır; GitHub Pages sunucularına HTTP isteğiyle asla gönderilmez. Opsiyonel **PBKDF2-SHA256 (600.000 iterasyon)** oda parolası, çevrimdışı QR kod ve adres çubuğundan anahtarı gizleme desteği içerir.
- **🎲 Sunucusuz Rastgele 1-1 Eşleşme:** Ephemeral Nostr lobileri üzerinden Omegle tarzı anonim 1-1 eşleşme, her eşleşmede taze **ECDH P-256** anahtar türetimi ve her "Geç / Yeni Eşleşme" işleminde ilişkilendirilemez kimlik rotasyonu.
- **🌐 Açık Konu Odaları (Sabit 5 Dakikalık Kayan Geçmiş):** `#general`, `#tech`, `#night-owl`, `#genel` veya kendi belirlediğin herhangi bir `#oda-adi` ile topluluk sohbetleri. Genel oda mesajları **NIP-40 5 dakikalık otomatik silinme (`kind: 1421`)** etiketi kullanır; 5 dakika içinde odaya katılan veya çıkıp geri giren herkes süresi dolmamış sohbeti görür ve her mesaj tam 5. dakikada herkes için otomatik silinir.
- **🎙️ İsteğe Bağlı Geçici Sesli Sohbet (WebRTC Audio — Kayıt Yok):** Özel odalarda, 1-1 eşleşmelerde ve açık odalarda çalışır. Tüm WebRTC SDP/ICE sinyallemesi odanın `AES-256-GCM` şifreli kanalından geçer; ses akışı DTLS-SRTP şifrelidir, canlı konuşma göstergesi ve mikrofon/hoparlör susturma sunar; Çık, Geç veya Yak anında mikrofon derhal kapatılır.
- **🖼️ EXIF Temizlemeli Geçici Görsel ve Dosya Paylaşımı:** Görseller gönderim öncesi offscreen `<canvas>` ile yeniden kodlanarak GPS/kamera EXIF verileri yok edilir, `24 KB` parçalara bölünür (maks. 512 KB), `SHA-256` ile doğrulanır ve yalnızca RAM'de birleştirilir.
- **🛡️ SAS Doğrulaması, Gizlilik Perdesi ve Çift Dil (`EN` / `TR`):** 4 Emoji + 6 Hex Kısa Doğrulama Kodu (MITM kontrolü), sekme değiştirince ekran bulanıklaştırma ve RAM içi anlık **İngilizce (varsayılan) / Türkçe** dil geçişi.

---

## Mimari Genel Bakış

```mermaid
flowchart LR
    GHP["GitHub Pages (Statik HTML/JS/CSS)"] --> A["Tarayıcı A (Sadece RAM + Web Crypto)"]
    GHP --> B["Tarayıcı B (Sadece RAM + Web Crypto)"]
    A <-->|"WSS Nostr Relay Havuzu (Opak AES-256-GCM)"| R["Genel Nostr Relay Havuzu"]
    B <-->|"WSS Nostr Relay Havuzu (Opak AES-256-GCM)"| R
    A <-.->|"Yalnızca İsteğe Bağlı Ses: DTLS-SRTP WebRTC"| B
```

1. **Kriptografi (`src/crypto/`):** Yalnızca tarayıcının yerleşik Web Crypto API'si (`AES-256-GCM` + AAD, `HKDF-SHA256`, `PBKDF2-SHA256`, `ECDH P-256`).
2. **İletişim Katmanı (`src/network/`):**
   - Özel E2EE odalar, 1-1 eşleşmeler, yazıyor bilgisi, varlık, ses sinyallemesi ve dosya parçaları **NIP-01 ephemeral event** (`kind: 21420` / `21421` — sıfır relay kaydı) kullanır.
   - Genel oda metin mesajları **NIP-40 süreli event** (`kind: 1421` + `["expiration", +300 sn]`) kullanır; böylece 5 dakika içinde odaya geri dönenler aktif sohbeti kaybetmez.

---

## Güvenlik Modeli ve Bilinen Sınırlar

### Neleri Korur?
- **Sıfır Kalıcı Arşiv:** Veritabanı yok, tarayıcı disk depolaması yok (`localStorage`, `sessionStorage`, `IndexedDB` ve çerezler `0 Byte`).
- **İçerik Gizliliği:** Özel odalar ve 1-1 sohbetler uçtan uca `AES-256-GCM` (oda etiketi, gönderici pubkey ve event türüne AAD ile bağlı) şifrelidir.
- **Eşler Arası IP Gizliliği (Metin Sohbeti):** Metin mesajları doğrudan P2P yerine Nostr relay'leri üzerinden aktığı için sohbet ettiğin kişiler IP adresini göremez.

### ⚠️ Bilinen Ağ Sınırları & Katkı Çağrısı (Pull Request)
- **Relay Ağ Düzeyi IP Görünürlüğü:** Genel Nostr relay'leri özel şifreli mesajları **asla okuyamaz**; ancak TCP/WebSocket ağ düzeyinde bağlantı kuran cihazın **IP adresini görebilir**.
- **İsteğe Bağlı Sesli Sohbet (WebRTC P2P):** Sesli sohbete katılındığında doğrudan P2P ses bağlantısı kurulur; dolayısıyla yalnızca aynı sesli aramaya katılan eşler birbirinin IP adresini görebilir.
- Tam ağ düzeyi anonimlik için **VPN** veya **Tor Browser** kullanılması önerilir.
- **🤝 Çözümün mü var? Pull Request aç!** Tamamen statik GitHub Pages kısıtı altında tarayıcıdan relay'lere karşı ağ düzeyi IP anonimliğini geliştirecek yaklaşımlar (ör. Tor/Onion WebSocket köprüleri, Nym mixnet entegrasyonu, oblivious relay proxy mimarileri vb.) için [`NothingManTR/AnonChat/pulls`](https://github.com/NothingManTR/AnonChat/pulls) üzerinden **Pull Request** göndermen gerçekten harika olur!

---

## Yerel Geliştirme

```bash
npm install
npm run dev        # Geliştirme sunucusu
npm run typecheck  # Katı TypeScript kontrolü
npm test           # Kripto, medya, protokol, 1-1 eşleşme, ses ve sıfır-depolama testleri
npm run build      # GitHub Pages için üretim derlemesi (dist/)
```

## Lisans

MIT
