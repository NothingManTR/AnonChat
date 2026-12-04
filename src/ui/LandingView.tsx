import { useState } from 'preact/hooks';
import { PUBLIC_ROOMS } from './nicknames';

interface LandingViewProps {
  nickname: string;
  onNicknameChange: (value: string) => void;
  onRandomizeNickname: () => void;
  onCreatePrivateRoom: (passphrase: string) => void;
  onJoinInviteInput: (rawInput: string, passphrase: string) => void;
  onJoinPublicRoom: (slug: string) => void;
  onStartRandomMatch: (lang: 'tr' | 'en' | 'any', topic: string) => void;
  onOpenSecurityModal: () => void;
}

export function LandingView(props: LandingViewProps) {
  const [createPassphrase, setCreatePassphrase] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [joinPassphrase, setJoinPassphrase] = useState('');
  const [matchLang, setMatchLang] = useState<'tr' | 'en' | 'any'>('tr');
  const [matchTopic, setMatchTopic] = useState('');
  const [customPublicSlug, setCustomPublicSlug] = useState('');

  const handleJoinInvite = (e: Event) => {
    e.preventDefault();
    if (!inviteInput.trim()) return;
    props.onJoinInviteInput(inviteInput.trim(), joinPassphrase);
  };

  const handleJoinCustomPublic = (e: Event) => {
    e.preventDefault();
    if (!customPublicSlug.trim()) return;
    props.onJoinPublicRoom(customPublicSlug.trim());
  };

  return (
    <main class="landing-wrap">
      <div class="landing-inner">
        <section class="hero">
          <h1>İz Bırakmadan, Özgürce Sohbet Et.</h1>
          <p>
            AnonChat tamamen tarayıcı RAM&apos;inde çalışan, veritabanı ve özel sunucusu olmayan,
            uçtan uca şifreli (<strong>AES-256-GCM</strong>) anonim sohbet platformudur. Sekmeyi
            kapattığında her şey yok olur.
          </p>
          <div class="hero-badges">
            <span class="pill pill-green">🔐 Uçtan Uca Şifreli (AES-256-GCM)</span>
            <span class="pill pill-green">🧠 Sıfır Veri · Sadece RAM</span>
            <span class="pill pill-blue">🛡️ Eşler Arası IP Gizliliği</span>
            <span class="pill">📄 %100 Statik GitHub Pages</span>
          </div>
        </section>

        <section class="nick-bar" aria-label="Geçici Rumuz">
          <div>
            <strong style={{ fontSize: '14px' }}>Geçici Rumuzun</strong>
            <div style={{ fontSize: '12px', color: 'var(--text-2)', marginTop: '2px' }}>
              Kayıt yok, çerez yok. Yalnızca bu sekmede bellekte tutulur.
            </div>
          </div>
          <div class="nick-controls">
            <input
              class="input"
              type="text"
              maxLength={28}
              value={props.nickname}
              onInput={(e) => props.onNicknameChange((e.target as HTMLInputElement).value)}
              placeholder="Rumuzun..."
              aria-label="Geçici Rumuz"
            />
            <button
              type="button"
              class="btn"
              onClick={props.onRandomizeNickname}
              title="Yeni rastgele rumuz üret"
            >
              🎲 Yenile
            </button>
          </div>
        </section>

        <section class="modes-grid">
          {/* Mode 1: Private E2EE Room */}
          <article class="card card-highlight">
            <div class="card-header">
              <div>
                <h2 class="card-title">🔒 Özel Şifreli Oda</h2>
                <p class="card-desc">
                  256-bit rastgele anahtar URL <code>#hash</code> kısmında üretilir; sunucuya asla
                  gitmez. Davet linki veya QR kod ile paylaş.
                </p>
              </div>
              <span class="pill pill-green">E2EE</span>
            </div>

            <div class="field-group">
              <label class="field-label" htmlFor="create-pass">
                Opsiyonel Ek Oda Parolası (PBKDF2)
              </label>
              <input
                id="create-pass"
                class="input"
                type="password"
                autocomplete="off"
                value={createPassphrase}
                onInput={(e) => setCreatePassphrase((e.target as HTMLInputElement).value)}
                placeholder="Boş bırakılabilir (isteğe bağlı)"
              />
            </div>

            <button
              type="button"
              class="btn btn-primary"
              onClick={() => props.onCreatePrivateRoom(createPassphrase)}
            >
              + Yeni Özel Oda Oluştur
            </button>

            <div class="divider" />

            <form class="field-group" onSubmit={handleJoinInvite}>
              <label class="field-label" htmlFor="invite-url">
                Davet Linki veya Oda Kodu ile Katıl
              </label>
              <input
                id="invite-url"
                class="input"
                type="text"
                autocomplete="off"
                value={inviteInput}
                onInput={(e) => setInviteInput((e.target as HTMLInputElement).value)}
                placeholder="https://.../#r=... veya #r=..."
              />
              <input
                class="input"
                type="password"
                autocomplete="off"
                value={joinPassphrase}
                onInput={(e) => setJoinPassphrase((e.target as HTMLInputElement).value)}
                placeholder="Oda parolası (varsa)"
              />
              <button type="submit" class="btn" disabled={!inviteInput.trim()}>
                Özel Odaya Katıl
              </button>
            </form>
          </article>

          {/* Mode 2: Random 1-1 Match */}
          <article class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">🎲 Rastgele 1-1 Eşleşme</h2>
                <p class="card-desc">
                  Tanımadığın bir anonim kullanıcıyla sunucusuz eşleş. Her eşleşmede taze{' '}
                  <strong>ECDH P-256</strong> anahtarı kurulur; beğenmezsen tek tıkla geç.
                </p>
              </div>
              <span class="pill pill-blue">1-1 ECDH</span>
            </div>

            <div class="field-group">
              <label class="field-label" htmlFor="match-lang">
                Dil Tercihi
              </label>
              <select
                id="match-lang"
                class="select"
                value={matchLang}
                onChange={(e) =>
                  setMatchLang((e.target as HTMLSelectElement).value as 'tr' | 'en' | 'any')
                }
              >
                <option value="tr">Türkçe (TR)</option>
                <option value="en">English (EN)</option>
                <option value="any">Global / Farketmez</option>
              </select>
            </div>

            <div class="field-group">
              <label class="field-label" htmlFor="match-topic">
                Ortak İlgi Etiketi (Opsiyonel)
              </label>
              <input
                id="match-topic"
                class="input"
                type="text"
                maxLength={24}
                value={matchTopic}
                onInput={(e) => setMatchTopic((e.target as HTMLInputElement).value)}
                placeholder="Örn: muzik, yazilim (boş = herkes)"
              />
            </div>

            <button
              type="button"
              class="btn btn-blue"
              style={{ marginTop: 'auto' }}
              onClick={() => props.onStartRandomMatch(matchLang, matchTopic)}
            >
              ⚡ Rastgele Eşleşmeye Başla
            </button>
          </article>

          {/* Mode 3: Public Rooms */}
          <article class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">🌐 Açık Konu Odaları</h2>
                <p class="card-desc">
                  Ortak oda adını bilen herkesin katılabileceği geçici topluluk odaları. Mesajlar
                  hiçbir yerde arşivlenmez.
                </p>
              </div>
              <span class="pill pill-amber">Açık</span>
            </div>

            <div class="public-list">
              {PUBLIC_ROOMS.map((room) => (
                <button
                  key={room.slug}
                  type="button"
                  class="public-item"
                  onClick={() => props.onJoinPublicRoom(room.slug)}
                >
                  <strong>{room.title}</strong>
                  <span>{room.desc}</span>
                </button>
              ))}
            </div>

            <form class="row" style={{ marginTop: 'auto' }} onSubmit={handleJoinCustomPublic}>
              <input
                class="input"
                type="text"
                maxLength={40}
                value={customPublicSlug}
                onInput={(e) => setCustomPublicSlug((e.target as HTMLInputElement).value)}
                placeholder="#oda-adi gir..."
              />
              <button type="submit" class="btn" disabled={!customPublicSlug.trim()}>
                Gir
              </button>
            </form>
          </article>
        </section>

        <footer class="trust-footer">
          <div>
            <strong>Şeffaf Gizlilik Taahhüdü:</strong> Mesajlar E2EE şifrelidir ve saklanmaz; ancak
            ağ düzeyinde genel Nostr relay&apos;leri bağlantı IP&apos;ni görebilir. Tam ağ
            anonimliği için VPN/Tor önerilir — bu konuda çözümün varsa{' '}
            <a
              href="https://github.com/NothingManTR/AnonChat/pulls"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub&apos;da Pull Request
            </a>{' '}
            açabilirsin!
          </div>
          <button type="button" class="btn btn-sm" onClick={props.onOpenSecurityModal}>
            🛡️ Güvenlik Modeli &amp; PR
          </button>
        </footer>
      </div>
    </main>
  );
}
