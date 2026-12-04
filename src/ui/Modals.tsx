import { useEffect, useState } from 'preact/hooks';
import QRCode from 'qrcode';
import type { RelayStatus } from '../network/transport';
import { runPrivacyAudit } from '../privacy/audit';

interface InviteModalProps {
  inviteUrl: string;
  isPublic: boolean;
  hasPassphrase: boolean;
  hashHidden: boolean;
  onToggleHideHash: () => void;
  onCopy: () => void;
  onClose: () => void;
}

export function InviteModal(props: InviteModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(props.inviteUrl, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [props.inviteUrl]);

  return (
    <div class="modal-backdrop" onClick={props.onClose}>
      <div class="modal-box" onClick={(e) => e.stopPropagation()}>
        <div class="modal-head">
          <h2>{props.isPublic ? '🌐 Açık Oda Linki & QR' : '🔗 Şifreli Oda Daveti & QR'}</h2>
          <button type="button" class="btn btn-sm btn-ghost" onClick={props.onClose}>
            ✕
          </button>
        </div>

        <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-1)', lineHeight: 1.5 }}>
          {props.isPublic
            ? 'Bu linki paylaşarak diğerlerini aynı açık odaya davet edebilirsin.'
            : 'Odanın 256-bit gizli anahtarı yalnızca URL\'nin #hash bölümünde taşınır; GitHub Pages veya ara sunuculara HTTP isteğiyle asla gönderilmez.'}
        </p>

        {props.hasPassphrase && (
          <div class="warn-callout">
            🔑 Bu oda ek bir <strong>parola</strong> ile korunuyor. Katılacak kişiye parolayı ayrı
            bir kanaldan iletmeyi unutma.
          </div>
        )}

        {qrDataUrl && (
          <div class="qr-frame">
            <img src={qrDataUrl} alt="Oda davet QR kodu" />
          </div>
        )}

        <div class="mono-box">{props.inviteUrl}</div>

        <div class="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <button type="button" class="btn btn-primary" onClick={props.onCopy}>
            📋 Davet Linkini Kopyala
          </button>

          {!props.isPublic && (
            <button type="button" class="btn btn-sm" onClick={props.onToggleHideHash}>
              {props.hashHidden
                ? '👁️ Adres Çubuğunda Göster'
                : '🙈 Adres Çubuğundan Anahtarı Gizle'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface SasModalProps {
  emojis: string[];
  hex: string;
  roomTagShort: string;
  onClose: () => void;
}

export function SasModal(props: SasModalProps) {
  return (
    <div class="modal-backdrop" onClick={props.onClose}>
      <div class="modal-box" onClick={(e) => e.stopPropagation()}>
        <div class="modal-head">
          <h2>🛡️ Güvenlik Kodu Doğrulaması (SAS)</h2>
          <button type="button" class="btn btn-sm btn-ghost" onClick={props.onClose}>
            ✕
          </button>
        </div>

        <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-1)', lineHeight: 1.5 }}>
          Bu kod, odanızın aktif <strong>AES-256-GCM</strong> anahtarından deterministik olarak
          türetilmiştir. Karşı tarafla aşağıdaki 4 emoji ve 6 karakterlik kod birebir aynıysa,
          aranızda aracı saldırısı (MITM) olmadığını doğrulamış olursunuz.
        </p>

        <div class="sas-big">
          <div class="sas-big-emojis">{props.emojis.join(' ')}</div>
          <div class="sas-big-hex">{props.hex}</div>
          <div style={{ fontSize: '11.5px', color: 'var(--text-2)', marginTop: '8px' }}>
            Opak Yönlendirme Etiketi: <code>{props.roomTagShort}…</code>
          </div>
        </div>
      </div>
    </div>
  );
}

interface RelayAuditModalProps {
  relays: RelayStatus[];
  onAddRelay: (url: string) => void;
  onRemoveRelay: (url: string) => void;
  onClose: () => void;
}

export function RelayAuditModal(props: RelayAuditModalProps) {
  const [customUrl, setCustomUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const audit = runPrivacyAudit();

  const handleAdd = (e: Event) => {
    e.preventDefault();
    setError(null);
    try {
      props.onAddRelay(customUrl);
      setCustomUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Relay eklenemedi');
    }
  };

  return (
    <div class="modal-backdrop" onClick={props.onClose}>
      <div class="modal-box" onClick={(e) => e.stopPropagation()}>
        <div class="modal-head">
          <h2>📡 Relay Havuzu &amp; Canlı Gizlilik Denetimi</h2>
          <button type="button" class="btn btn-sm btn-ghost" onClick={props.onClose}>
            ✕
          </button>
        </div>

        <div>
          <div class="field-label" style={{ marginBottom: '8px' }}>
            Canlı Tarayıcı Sıfır Depolama Denetimi
          </div>
          <div class="audit-grid">
            <div class="audit-stat">
              <span>localStorage</span>
              <strong>{audit.localStorageItems} kayıt (0 Byte)</strong>
            </div>
            <div class="audit-stat">
              <span>sessionStorage</span>
              <strong>{audit.sessionStorageItems} kayıt (0 Byte)</strong>
            </div>
            <div class="audit-stat">
              <span>Çerezler (Cookies)</span>
              <strong>{audit.cookieBytes} Byte</strong>
            </div>
            <div class="audit-stat">
              <span>Referrer Politikası</span>
              <strong>{audit.referrerPolicy}</strong>
            </div>
          </div>
        </div>

        <div>
          <div class="field-label" style={{ marginBottom: '8px' }}>
            Nostr Ephemeral Relay Durumları (NIP-01 Kind 21420 / 21421)
          </div>
          <div class="relay-list">
            {props.relays.map((r) => (
              <div key={r.url} class="relay-row">
                <div class="row" style={{ minWidth: 0, overflow: 'hidden' }}>
                  <span
                    class={`dot ${
                      r.state === 'connected'
                        ? 'dot-green'
                        : r.state === 'connecting'
                          ? 'dot-amber'
                          : 'dot-red'
                    }`}
                  />
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {r.url}
                  </span>
                </div>
                <div class="row">
                  <span style={{ color: 'var(--text-2)', fontFamily: 'var(--font-mono)' }}>
                    {r.state === 'connected' && r.latencyMs !== null
                      ? `${r.latencyMs}ms`
                      : r.state}
                  </span>
                  {props.relays.length > 1 && (
                    <button
                      type="button"
                      class="btn btn-sm btn-ghost"
                      onClick={() => props.onRemoveRelay(r.url)}
                      title="Bu relay'i bu oturumdan çıkar"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <form class="field-group" onSubmit={handleAdd}>
          <label class="field-label" htmlFor="custom-relay">
            Özel Relay Ekle (Sadece RAM — sekme kapanınca silinir)
          </label>
          <div class="row">
            <input
              id="custom-relay"
              class="input"
              type="url"
              value={customUrl}
              onInput={(e) => setCustomUrl((e.target as HTMLInputElement).value)}
              placeholder="wss://senin-relayin.example"
            />
            <button type="submit" class="btn" disabled={!customUrl.trim()}>
              Ekle
            </button>
          </div>
          {error && <span style={{ fontSize: '12px', color: '#fca5a5' }}>{error}</span>}
        </form>
      </div>
    </div>
  );
}

interface SecurityModelModalProps {
  onClose: () => void;
}

export function SecurityModelModal(props: SecurityModelModalProps) {
  return (
    <div class="modal-backdrop" onClick={props.onClose}>
      <div class="modal-box" onClick={(e) => e.stopPropagation()}>
        <div class="modal-head">
          <h2>🛡️ Güvenlik Modeli ve Açık Kaynak Katkı</h2>
          <button type="button" class="btn btn-sm btn-ghost" onClick={props.onClose}>
            ✕
          </button>
        </div>

        <div>
          <div class="field-label" style={{ marginBottom: '6px', color: '#6ee7b7' }}>
            ✅ AnonChat Neleri Garanti Eder?
          </div>
          <ul class="ok-list">
            <li>
              <strong>Sıfır Depolama (Sadece RAM):</strong> Veritabanı, özel sunucu,{' '}
              <code>localStorage</code>, <code>sessionStorage</code>, <code>IndexedDB</code> ve
              çerez kullanılmaz. Sekme kapanınca veya <strong>Yak (Esc×2)</strong> basılınca tüm
              mesajlar ve bellek içi görsel tamponları sıfırlanır.
            </li>
            <li>
              <strong>Uçtan Uca Şifreleme (AES-256-GCM + HKDF + ECDH P-256):</strong> Özel odalar ve
              1-1 rastgele eşleşmeler tamamen tarayıcı içindeki Web Crypto API ile şifrelenir.
              Relay&apos;ler yalnızca opak şifreli veri görür ve NIP-01 ephemeral kuralları gereği
              diskte saklamaz.
            </li>
            <li>
              <strong>Eşler Arası IP Gizliliği (Metin Sohbeti):</strong> Metin sohbetinde doğrudan
              WebRTC P2P yerine relay katmanı kullanıldığı için sohbet ettiğin diğer kullanıcılar
              senin IP adresini göremez.
            </li>
            <li>
              <strong>Genel Odalarda Otomatik Geçmiş Silme &amp; Kayıtsız Sesli Sohbet:</strong>{' '}
              Açık konu odalarındaki tüm mesajlar en fazla 10 dk (varsayılan 5 dk) içinde otomatik
              silinir. İsteğe bağlı sesli sohbet DTLS-SRTP şifreli WebRTC ses akışı kullanır ve
              sinyallemesi odanın AES-256-GCM anahtarıyla şifrelenir.
            </li>
            <li>
              <strong>Otomatik EXIF Temizliği &amp; URL #Hash Koruması:</strong> Paylaşılan
              görsellerin GPS/kamera EXIF verileri gönderimden önce temizlenir. Oda anahtarı URL{' '}
              <code>#fragment</code> içinde taşınır ve HTTP sunucularına gitmez.
            </li>
          </ul>
        </div>

        <div class="warn-callout">
          <strong>⚠️ Bilinen Ağ Sınırları (Şeffaf Bilgilendirme):</strong>
          <div style={{ marginTop: '6px' }}>
            1) Genel Nostr relay&apos;leri mesaj içeriklerini <strong>asla okuyamaz</strong> ve
            saklamaz; ancak ağ (TCP/WebSocket) düzeyinde bağlantı kuran cihazın{' '}
            <strong>IP adresini görebilir</strong>.
            <br />
            2) İsteğe bağlı <strong>Sesli Sohbet</strong> WebRTC P2P üzerinden doğrudan aktığı için
            yalnızca sesli aramaya katılan eşler birbirinin IP adresini görebilir. Ağ düzeyinde de
            tam anonimlik için <strong>VPN</strong> veya <strong>Tor Browser</strong> önerilir.
          </div>
        </div>

        <div class="pr-callout">
          <strong>🤝 Bu Sınır İçin Çözümün mü Var? Pull Request Bekliyoruz!</strong>
          <span>
            Tamamen statik GitHub Pages ortamında tarayıcıdan relay&apos;lere karşı ağ düzeyi IP
            anonimliğini iyileştirecek fikirlerin veya teknik çözümlerin varsa (ör. Tor/Onion
            köprüleri, Nym mixnet entegrasyonu, oblivious proxy/relay yönlendirme vb.), projeye{' '}
            <strong>Pull Request</strong> açarak katkıda bulunman gerçekten harika olur!
          </span>
          <div>
            <a
              class="btn btn-sm btn-blue"
              href="https://github.com/NothingManTR/AnonChat/pulls"
              target="_blank"
              rel="noopener noreferrer"
            >
              🚀 GitHub&apos;da Pull Request Aç (NothingManTR/AnonChat)
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
