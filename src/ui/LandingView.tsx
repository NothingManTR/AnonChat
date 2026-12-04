import { useEffect, useState } from 'preact/hooks';
import type { Locale, Translations } from '../i18n/translations';
import { IconArrowRight, IconGlobe, IconLock, IconShuffle } from './Icons';

type ModeTab = 'private' | 'random' | 'public';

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
  const [activeTab, setActiveTab] = useState<ModeTab>('private');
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
      <div class="landing-grid">
        {/* Left Column: Editorial Manifesto, Handle, Specs Ledger */}
        <section class="landing-left">
          <div>
            <div class="hero-kicker">{t.heroKicker}</div>
            <h1 class="hero-title">{t.heroTitle}</h1>
            <p class="hero-desc">
              {t.heroDescPrefix}
              <code>AES-256-GCM</code>
              {t.heroDescSuffix}
            </p>
          </div>

          <div class="identity-box" aria-label={t.nickTitle}>
            <div class="identity-head">
              <strong>{t.nickTitle}</strong>
              <span>{t.nickSub}</span>
            </div>
            <div class="row">
              <input
                class="input mono"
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
                <IconShuffle size={14} />
                {t.nickRefresh}
              </button>
            </div>
          </div>

          <div class="spec-ledger">
            <div class="spec-row">
              <span class="spec-key">{t.specStorageLabel}</span>
              <span class="spec-val">{t.specStorageVal}</span>
            </div>
            <div class="spec-row">
              <span class="spec-key">{t.specCipherLabel}</span>
              <span class="spec-val">{t.specCipherVal}</span>
            </div>
            <div class="spec-row">
              <span class="spec-key">{t.specPublicLabel}</span>
              <span class="spec-val">{t.specPublicVal}</span>
            </div>
            <div class="spec-row">
              <span class="spec-key">{t.specTransportLabel}</span>
              <span class="spec-val">{t.specTransportVal}</span>
            </div>
          </div>

          <div class="trust-inline">
            <strong>{t.trustPrefix}</strong> {t.trustBody}{' '}
            <a
              href="https://github.com/NothingManTR/AnonChat/pulls"
              target="_blank"
              rel="noopener noreferrer"
            >
              {t.trustPrLink}
            </a>{' '}
            ·{' '}
            <button
              type="button"
              onClick={props.onOpenSecurityModal}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                color: 'var(--ink-muted)',
                textDecoration: 'underline',
                textUnderlineOffset: '3px',
                fontSize: 'inherit',
              }}
            >
              {t.trustSecurityBtn}
            </button>
          </div>
        </section>

        {/* Right Column: Sharp Segmented Command Console */}
        <section class="console-panel" aria-label="Session launcher">
          <div class="mode-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'private'}
              class={`mode-tab ${activeTab === 'private' ? 'active' : ''}`}
              onClick={() => setActiveTab('private')}
            >
              <span class="mode-tab-num">{t.tabPrivateNum}</span>
              <IconLock size={14} />
              <span>{t.tabPrivateLabel}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'random'}
              class={`mode-tab ${activeTab === 'random' ? 'active' : ''}`}
              onClick={() => setActiveTab('random')}
            >
              <span class="mode-tab-num">{t.tabRandomNum}</span>
              <IconShuffle size={14} />
              <span>{t.tabRandomLabel}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'public'}
              class={`mode-tab ${activeTab === 'public' ? 'active' : ''}`}
              onClick={() => setActiveTab('public')}
            >
              <span class="mode-tab-num">{t.tabPublicNum}</span>
              <IconGlobe size={14} />
              <span>{t.tabPublicLabel}</span>
            </button>
          </div>

          {activeTab === 'private' && (
            <div class="console-body">
              <div>
                <div class="console-title-row">
                  <h2 class="console-title">{t.privateTitle}</h2>
                  <span class="tag tag-live">E2EE</span>
                </div>
                <p class="console-desc">
                  {t.privateDescPrefix}
                  <code>#hash</code>
                  {t.privateDescSuffix}
                </p>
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
                <IconLock size={14} />
                {t.privateCreateBtn}
              </button>

              <div class="divider" />

              <form class="field-group" onSubmit={handleJoinInvite}>
                <label class="field-label" htmlFor="invite-url">
                  {t.privateJoinLabel}
                </label>
                <input
                  id="invite-url"
                  class="input mono"
                  type="text"
                  autocomplete="off"
                  value={inviteInput}
                  onInput={(e) => setInviteInput((e.target as HTMLInputElement).value)}
                  placeholder={t.privateJoinPlaceholder}
                />
                <div class="row">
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
                </div>
              </form>
            </div>
          )}

          {activeTab === 'random' && (
            <div class="console-body">
              <div>
                <div class="console-title-row">
                  <h2 class="console-title">{t.randomTitle}</h2>
                  <span class="tag">ECDH P-256</span>
                </div>
                <p class="console-desc">
                  {t.randomDescPrefix}
                  <code>ECDH P-256</code>
                  {t.randomDescSuffix}
                </p>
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
                class="btn btn-primary"
                onClick={() => props.onStartRandomMatch(matchLang, matchTopic)}
              >
                <IconShuffle size={14} />
                {t.matchStartBtn}
              </button>
            </div>
          )}

          {activeTab === 'public' && (
            <div class="console-body">
              <div>
                <div class="console-title-row">
                  <h2 class="console-title">{t.publicTitle}</h2>
                  <span class="tag tag-amber">{t.publicBadge}</span>
                </div>
                <p class="console-desc">{t.publicDesc}</p>
              </div>

              <div class="directory-list">
                {t.publicRooms.map((room) => (
                  <button
                    key={room.slug}
                    type="button"
                    class="directory-row"
                    onClick={() => props.onJoinPublicRoom(room.slug)}
                  >
                    <div>
                      <div class="directory-slug">{room.title}</div>
                      <div class="directory-desc">{room.desc}</div>
                    </div>
                    <IconArrowRight size={14} />
                  </button>
                ))}
              </div>

              <form class="row" onSubmit={handleJoinCustomPublic}>
                <input
                  class="input mono"
                  type="text"
                  maxLength={40}
                  value={customPublicSlug}
                  onInput={(e) => setCustomPublicSlug((e.target as HTMLInputElement).value)}
                  placeholder={t.publicCustomPlaceholder}
                />
                <button type="submit" class="btn btn-primary" disabled={!customPublicSlug.trim()}>
                  {t.publicJoinBtn}
                </button>
              </form>
            </div>
          )}

          {/* Always-visible 1-click quick channel bar */}
          <div class="quick-strip">
            <span class="spec-key">PUBLIC</span>
            <div class="quick-links">
              {t.publicRooms.map((room) => (
                <button
                  key={room.slug}
                  type="button"
                  class="quick-link"
                  onClick={() => props.onJoinPublicRoom(room.slug)}
                >
                  {room.title}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
