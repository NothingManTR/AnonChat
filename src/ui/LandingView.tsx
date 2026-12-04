import { useEffect, useState } from 'preact/hooks';
import type { Locale, Translations } from '../i18n/translations';

interface LandingViewProps {
  locale: Locale;
  t: Translations;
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
  const { t, locale } = props;
  const [createPassphrase, setCreatePassphrase] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [joinPassphrase, setJoinPassphrase] = useState('');
  const [matchLang, setMatchLang] = useState<'tr' | 'en' | 'any'>(() =>
    locale === 'tr' ? 'tr' : 'en'
  );
  const [matchTopic, setMatchTopic] = useState('');
  const [customPublicSlug, setCustomPublicSlug] = useState('');

  useEffect(() => {
    setMatchLang(locale === 'tr' ? 'tr' : 'en');
  }, [locale]);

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
          <h1>{t.heroTitle}</h1>
          <p>
            {t.heroDescPrefix}
            <strong>AES-256-GCM</strong>
            {t.heroDescSuffix}
          </p>
          <div class="hero-badges">
            <span class="pill pill-green">{t.badgeE2ee}</span>
            <span class="pill pill-green">{t.badgeZeroData}</span>
            <span class="pill pill-blue">{t.badgeIp}</span>
            <span class="pill">{t.badgeStatic}</span>
          </div>
        </section>

        <section class="nick-bar" aria-label={t.nickTitle}>
          <div>
            <strong style={{ fontSize: '14px' }}>{t.nickTitle}</strong>
            <div style={{ fontSize: '12px', color: 'var(--text-2)', marginTop: '2px' }}>
              {t.nickSub}
            </div>
          </div>
          <div class="nick-controls">
            <input
              class="input"
              type="text"
              maxLength={28}
              value={props.nickname}
              onInput={(e) => props.onNicknameChange((e.target as HTMLInputElement).value)}
              placeholder={t.nickPlaceholder}
              aria-label={t.nickTitle}
            />
            <button
              type="button"
              class="btn"
              onClick={props.onRandomizeNickname}
              title={t.nickRefreshTitle}
            >
              {t.nickRefresh}
            </button>
          </div>
        </section>

        <section class="modes-grid">
          {/* Mode 1: Private E2EE Room */}
          <article class="card card-highlight">
            <div class="card-header">
              <div>
                <h2 class="card-title">{t.privateTitle}</h2>
                <p class="card-desc">
                  {t.privateDescPrefix}
                  <code>#hash</code>
                  {t.privateDescSuffix}
                </p>
              </div>
              <span class="pill pill-green">E2EE</span>
            </div>

            <div class="field-group">
              <label class="field-label" htmlFor="create-pass">
                {t.privatePassLabel}
              </label>
              <input
                id="create-pass"
                class="input"
                type="password"
                autocomplete="off"
                value={createPassphrase}
                onInput={(e) => setCreatePassphrase((e.target as HTMLInputElement).value)}
                placeholder={t.privatePassPlaceholder}
              />
            </div>

            <button
              type="button"
              class="btn btn-primary"
              onClick={() => props.onCreatePrivateRoom(createPassphrase)}
            >
              {t.privateCreateBtn}
            </button>

            <div class="divider" />

            <form class="field-group" onSubmit={handleJoinInvite}>
              <label class="field-label" htmlFor="invite-url">
                {t.privateJoinLabel}
              </label>
              <input
                id="invite-url"
                class="input"
                type="text"
                autocomplete="off"
                value={inviteInput}
                onInput={(e) => setInviteInput((e.target as HTMLInputElement).value)}
                placeholder={t.privateJoinPlaceholder}
              />
              <input
                class="input"
                type="password"
                autocomplete="off"
                value={joinPassphrase}
                onInput={(e) => setJoinPassphrase((e.target as HTMLInputElement).value)}
                placeholder={t.privateJoinPassPlaceholder}
              />
              <button type="submit" class="btn" disabled={!inviteInput.trim()}>
                {t.privateJoinBtn}
              </button>
            </form>
          </article>

          {/* Mode 2: Random 1-1 Match */}
          <article class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">{t.randomTitle}</h2>
                <p class="card-desc">
                  {t.randomDescPrefix}
                  <strong>ECDH P-256</strong>
                  {t.randomDescSuffix}
                </p>
              </div>
              <span class="pill pill-blue">1-1 ECDH</span>
            </div>

            <div class="field-group">
              <label class="field-label" htmlFor="match-lang">
                {t.matchLangLabel}
              </label>
              <select
                id="match-lang"
                class="select"
                value={matchLang}
                onChange={(e) =>
                  setMatchLang((e.target as HTMLSelectElement).value as 'tr' | 'en' | 'any')
                }
              >
                <option value="en">{t.matchLangEn}</option>
                <option value="tr">{t.matchLangTr}</option>
                <option value="any">{t.matchLangAny}</option>
              </select>
            </div>

            <div class="field-group">
              <label class="field-label" htmlFor="match-topic">
                {t.matchTopicLabel}
              </label>
              <input
                id="match-topic"
                class="input"
                type="text"
                maxLength={24}
                value={matchTopic}
                onInput={(e) => setMatchTopic((e.target as HTMLInputElement).value)}
                placeholder={t.matchTopicPlaceholder}
              />
            </div>

            <button
              type="button"
              class="btn btn-blue"
              style={{ marginTop: 'auto' }}
              onClick={() => props.onStartRandomMatch(matchLang, matchTopic)}
            >
              {t.matchStartBtn}
            </button>
          </article>

          {/* Mode 3: Public Rooms */}
          <article class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">{t.publicTitle}</h2>
                <p class="card-desc">{t.publicDesc}</p>
              </div>
              <span class="pill pill-amber">{t.publicBadge}</span>
            </div>

            <div class="public-list">
              {t.publicRooms.map((room) => (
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
                placeholder={t.publicCustomPlaceholder}
              />
              <button type="submit" class="btn" disabled={!customPublicSlug.trim()}>
                {t.publicJoinBtn}
              </button>
            </form>
          </article>
        </section>

        <footer class="trust-footer">
          <div>
            <strong>{t.trustPrefix}</strong> {t.trustBody}{' '}
            <a
              href="https://github.com/NothingManTR/AnonChat/pulls"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.trustPrLink}
            </a>
            !
          </div>
          <button type="button" class="btn btn-sm" onClick={props.onOpenSecurityModal}>
            {t.trustSecurityBtn}
          </button>
        </footer>
      </div>
    </main>
  );
}
