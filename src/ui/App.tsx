import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { SoundEngine } from '../audio/chimes';
import {
  buildInviteHash,
  derivePublicRoomSecret,
  deriveRoomMaterial,
  generateRoomSecret,
  normalizePublicSlug,
  parseInviteHash,
  parsePublicHash,
  strengthenSecretWithPassphrase,
  type RoomKeyMaterial,
} from '../crypto/e2ee';
import { wipeBytes } from '../crypto/encoding';
import { DEFAULT_LOCALE, getTranslations, type Locale } from '../i18n/translations';
import {
  RandomMatchmaker,
  type MatchmakerSnapshot,
  type MatchResult,
} from '../network/matchmaker';
import { NostrRelayPool } from '../network/relayPool';
import { RoomEngine, type RoomSnapshot } from '../network/roomEngine';
import type { RelayStatus } from '../network/transport';
import { VoiceEngine, type VoiceSnapshot } from '../network/voiceEngine';
import { prepareOutgoingFile } from '../protocol/media';
import { sanitizeNickname, type RoomMode } from '../protocol/types';
import { ChatView } from './ChatView';
import {
  IconBell,
  IconBellOff,
  IconEye,
  IconEyeOff,
  IconFlame,
  IconLock,
  IconMore,
  IconRadio,
  IconShield,
} from './Icons';
import { LandingView } from './LandingView';
import { InviteModal, RelayAuditModal, SasModal, SecurityModelModal } from './Modals';
import { generateRandomNickname } from './nicknames';

type ActiveView = 'landing' | 'passphrase' | 'searching' | 'chat';
type ActiveModal = null | 'invite' | 'sas' | 'relays' | 'security';

interface PendingPassphraseJoin {
  roomSecret: Uint8Array;
}

interface ActiveSessionMeta {
  mode: RoomMode;
  inviteUrl: string | null;
  hasPassphrase: boolean;
  roomSecretRef: Uint8Array | null;
  matchCriteria?: { lang: 'tr' | 'en' | 'any'; topic: string };
  matchedPeerPubkey?: string;
}

function getBaseShareUrl(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

export function App() {
  const poolRef = useRef<NostrRelayPool | null>(null);
  if (!poolRef.current) {
    poolRef.current = new NostrRelayPool();
  }
  const soundRef = useRef<SoundEngine | null>(null);
  if (!soundRef.current) {
    soundRef.current = new SoundEngine();
  }

  const engineRef = useRef<RoomEngine | null>(null);
  const unsubEngineRef = useRef<(() => void) | null>(null);
  const voiceRef = useRef<VoiceEngine | null>(null);
  const unsubVoiceRef = useRef<(() => void) | null>(null);
  const matchmakerRef = useRef<RandomMatchmaker | null>(null);
  const unsubMatchmakerRef = useRef<(() => void) | null>(null);
  const sessionMetaRef = useRef<ActiveSessionMeta | null>(null);
  const lastEscRef = useRef<number>(0);

  const [locale, setLocale] = useState<Locale>(DEFAULT_LOCALE);
  const t = getTranslations(locale);
  const tRef = useRef(t);
  tRef.current = t;

  const [view, setView] = useState<ActiveView>('landing');
  const viewRef = useRef<ActiveView>('landing');
  viewRef.current = view;
  const pushedHistoryRef = useRef<boolean>(false);
  const [modal, setModal] = useState<ActiveModal>(null);
  const [nickname, setNickname] = useState<string>(() => generateRandomNickname(DEFAULT_LOCALE));
  const [relayStatuses, setRelayStatuses] = useState<RelayStatus[]>(() =>
    poolRef.current!.getStatuses()
  );
  const [roomSnapshot, setRoomSnapshot] = useState<RoomSnapshot | null>(null);
  const [voiceSnapshot, setVoiceSnapshot] = useState<VoiceSnapshot>({
    joined: false,
    joining: false,
    muted: false,
    deafened: false,
    localSpeaking: false,
    participants: [],
    error: null,
  });
  const [matchSnapshot, setMatchSnapshot] = useState<MatchmakerSnapshot | null>(null);
  const [pendingPassJoin, setPendingPassJoin] = useState<PendingPassphraseJoin | null>(null);
  const [unlockPassInput, setUnlockPassInput] = useState('');
  const [autoVeil, setAutoVeil] = useState(false);
  const [isVeiled, setIsVeiled] = useState(false);
  const [soundMuted, setSoundMuted] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; danger: boolean } | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = t.htmlLang;
      document.title = t.pageTitle;
    }
  }, [t]);

  // Unlock Web Audio on first user interaction & clear background tab title alert on focus
  useEffect(() => {
    const unlockAudio = () => soundRef.current?.unlock();
    const restoreTitle = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        document.title = tRef.current.pageTitle;
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    window.addEventListener('focus', restoreTitle);
    document.addEventListener('visibilitychange', restoreTitle);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      window.removeEventListener('focus', restoreTitle);
      document.removeEventListener('visibilitychange', restoreTitle);
    };
  }, []);

  const showToast = useCallback((msg: string, danger = false) => {
    setToast({ msg, danger });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const teardownRoom = useCallback(async (notifyPeers: boolean) => {
    if (unsubVoiceRef.current) {
      unsubVoiceRef.current();
      unsubVoiceRef.current = null;
    }
    if (voiceRef.current) {
      if (notifyPeers) {
        await voiceRef.current.leave(true);
      }
      voiceRef.current.destroy();
      voiceRef.current = null;
    }
    setVoiceSnapshot({
      joined: false,
      joining: false,
      muted: false,
      deafened: false,
      localSpeaking: false,
      participants: [],
      error: null,
    });

    if (unsubEngineRef.current) {
      unsubEngineRef.current();
      unsubEngineRef.current = null;
    }
    if (engineRef.current) {
      if (notifyPeers) {
        await engineRef.current.leave(true);
      } else {
        engineRef.current.destroy();
      }
      engineRef.current = null;
    }
    if (sessionMetaRef.current?.roomSecretRef) {
      wipeBytes(sessionMetaRef.current.roomSecretRef);
      sessionMetaRef.current.roomSecretRef = null;
    }
    setRoomSnapshot(null);
  }, []);

  const teardownMatchmaker = useCallback(() => {
    if (unsubMatchmakerRef.current) {
      unsubMatchmakerRef.current();
      unsubMatchmakerRef.current = null;
    }
    if (matchmakerRef.current) {
      matchmakerRef.current.stop();
      matchmakerRef.current = null;
    }
    setMatchSnapshot(null);
  }, []);

  const mountRoom = useCallback(
    async (
      material: RoomKeyMaterial,
      mode: RoomMode,
      label: string,
      meta: ActiveSessionMeta,
      welcomeNotice?: string
    ) => {
      await teardownRoom(false);
      teardownMatchmaker();

      const pool = poolRef.current!;
      pool.connect();

      sessionMetaRef.current = meta;
      const engine = new RoomEngine({
        transport: pool,
        material,
        mode,
        label,
        nickname,
        formatJoinNotice: (senderName) => tRef.current.peerJoinedRoom(senderName),
        formatLeaveNotice: (isRandom, senderName) =>
          isRandom
            ? tRef.current.peerLeftRandom(senderName)
            : tRef.current.peerLeftRoom(senderName),
        onPeerJoined: () => {
          if (mode !== 'private') return;
          soundRef.current?.playPeerJoined();
          if (typeof document !== 'undefined' && document.hidden) {
            document.title = tRef.current.tabTitlePeerJoined;
          }
        },
      });

      if (welcomeNotice) {
        engine.addSystemNotice(welcomeNotice);
      }

      engineRef.current = engine;
      unsubEngineRef.current = engine.onChange((snap) => setRoomSnapshot(snap));

      const voice = new VoiceEngine(engine);
      voiceRef.current = voice;
      unsubVoiceRef.current = voice.onChange((vSnap) => setVoiceSnapshot(vSnap));

      setView('chat');
    },
    [nickname, teardownMatchmaker, teardownRoom]
  );

  const openPrivateRoomWithSecret = useCallback(
    async (rawSecret: Uint8Array, passphrase: string, pushNewHistory = true) => {
      const pool = poolRef.current!;
      pool.rotateIdentity();

      const hasPass = passphrase.trim().length > 0;
      const effective = hasPass
        ? await strengthenSecretWithPassphrase(rawSecret, passphrase)
        : rawSecret;
      const material = await deriveRoomMaterial(effective);
      if (effective !== rawSecret) wipeBytes(effective);

      // Zero-History URL hardening: keep the 256-bit #r= secret strictly in RAM (Invite modal only),
      // and immediately scrub it from the address bar & browser history so Ctrl+H never leaks the key.
      const hash = buildInviteHash(rawSecret, hasPass);
      const inviteUrl = `${getBaseShareUrl()}${hash}`;
      if (typeof window !== 'undefined') {
        if (pushNewHistory && viewRef.current === 'landing') {
          window.history.pushState({ anonchatSession: true }, '', `${window.location.pathname}#private`);
          pushedHistoryRef.current = true;
        } else {
          window.history.replaceState({ anonchatSession: true }, '', `${window.location.pathname}#private`);
        }
      }

      await mountRoom(
        material,
        'private',
        hasPass ? tRef.current.privateRoomPassLabel : tRef.current.privateRoomLabel,
        {
          mode: 'private',
          inviteUrl,
          hasPassphrase: hasPass,
          roomSecretRef: rawSecret,
        },
        tRef.current.welcomePrivate
      );
    },
    [mountRoom]
  );

  const handleCreatePrivateRoom = useCallback(
    async (passphrase: string) => {
      try {
        const secret = generateRoomSecret();
        await openPrivateRoomWithSecret(secret, passphrase, true);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to create room', true);
      }
    },
    [openPrivateRoomWithSecret, showToast]
  );

  const handleJoinInviteInput = useCallback(
    async (rawInput: string, passphrase: string) => {
      const hashIdx = rawInput.indexOf('#');
      const fragment = hashIdx >= 0 ? rawInput.slice(hashIdx) : `#${rawInput.replace(/^#/, '')}`;
      const parsed = parseInviteHash(fragment);
      if (!parsed) {
        showToast(tRef.current.invalidInviteToast, true);
        return;
      }
      if (parsed.hasPassphrase && !passphrase.trim()) {
        setPendingPassJoin({ roomSecret: parsed.roomSecret });
        setUnlockPassInput('');
        setView('passphrase');
        return;
      }
      await openPrivateRoomWithSecret(parsed.roomSecret, passphrase, true);
    },
    [openPrivateRoomWithSecret, showToast]
  );

  const handleJoinPublicRoom = useCallback(
    async (rawSlug: string) => {
      const pool = poolRef.current!;
      pool.rotateIdentity();
      const slug = normalizePublicSlug(rawSlug);
      const secret = await derivePublicRoomSecret(slug);
      const material = await deriveRoomMaterial(secret);
      wipeBytes(secret);

      const hash = `#pub=${encodeURIComponent(slug)}`;
      const inviteUrl = `${getBaseShareUrl()}${hash}`;
      if (typeof window !== 'undefined') {
        if (viewRef.current === 'landing') {
          window.history.pushState({ anonchatSession: true }, '', `${window.location.pathname}${hash}`);
          pushedHistoryRef.current = true;
        } else {
          window.history.replaceState({ anonchatSession: true }, '', `${window.location.pathname}${hash}`);
        }
      }

      await mountRoom(
        material,
        'public',
        `#${slug}`,
        {
          mode: 'public',
          inviteUrl,
          hasPassphrase: false,
          roomSecretRef: null,
        },
        tRef.current.welcomePublic(slug)
      );
    },
    [mountRoom]
  );

  const handleStartRandomMatch = useCallback(
    async (lang: 'tr' | 'en' | 'any', topic: string, skipPeerPubkey?: string) => {
      await teardownRoom(true);
      teardownMatchmaker();

      if (typeof window !== 'undefined') {
        if (viewRef.current === 'landing') {
          window.history.pushState({ anonchatSession: true }, '', `${window.location.pathname}#match`);
          pushedHistoryRef.current = true;
        } else {
          window.history.replaceState({ anonchatSession: true }, '', `${window.location.pathname}#match`);
        }
      }

      const pool = poolRef.current!;
      const criteria = { lang, topic, nickname };
      const matcher = new RandomMatchmaker(pool, {
        onMatched: (result: MatchResult) => {
          soundRef.current?.playMatchFound();
          if (typeof document !== 'undefined' && document.hidden) {
            document.title = tRef.current.tabTitleMatched;
          }
          void mountRoom(
            result.material,
            'random',
            `1:1 · ${result.peerName}`,
            {
              mode: 'random',
              inviteUrl: null,
              hasPassphrase: false,
              roomSecretRef: null,
              matchCriteria: { lang, topic },
              matchedPeerPubkey: result.peerPubkey,
            },
            tRef.current.welcomeRandom(result.peerName)
          );
        },
      });

      matchmakerRef.current = matcher;
      unsubMatchmakerRef.current = matcher.onChange((snap) => setMatchSnapshot(snap));
      setView('searching');
      await matcher.startSearch(criteria, skipPeerPubkey);
    },
    [mountRoom, nickname, teardownMatchmaker, teardownRoom]
  );

  const handleLeaveRoom = useCallback(
    async (fromPopstate = false) => {
      engineRef.current?.sendLeaveSync();
      await teardownRoom(true);
      teardownMatchmaker();
      poolRef.current?.rotateIdentity();
      sessionMetaRef.current = null;
      if (!fromPopstate && typeof window !== 'undefined') {
        if (pushedHistoryRef.current) {
          pushedHistoryRef.current = false;
          window.history.replaceState(null, '', window.location.pathname);
        } else if (window.location.hash) {
          window.history.replaceState(null, '', window.location.pathname);
        }
      } else {
        pushedHistoryRef.current = false;
      }
      setModal(null);
      setView('landing');
    },
    [teardownMatchmaker, teardownRoom]
  );

  const handlePanicBurn = useCallback(() => {
    void teardownRoom(false);
    teardownMatchmaker();
    if (pendingPassJoin) {
      wipeBytes(pendingPassJoin.roomSecret);
      setPendingPassJoin(null);
    }
    sessionMetaRef.current = null;
    poolRef.current?.disconnectAll();
    poolRef.current?.rotateIdentity();

    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', window.location.pathname);
    }

    setNickname(generateRandomNickname(locale));
    setModal(null);
    setView('landing');
    showToast(tRef.current.burnToast);
  }, [locale, pendingPassJoin, showToast, teardownMatchmaker, teardownRoom]);

  useEffect(() => {
    const pool = poolRef.current!;
    const unsubStatus = pool.onStatusChange((statuses) => setRelayStatuses(statuses));

    if (typeof window !== 'undefined' && window.location.hash) {
      const invite = parseInviteHash(window.location.hash);
      if (invite) {
        // Immediately scrub secret #r= key from address bar even while waiting for passphrase entry
        window.history.replaceState(null, '', `${window.location.pathname}#private`);
        if (invite.hasPassphrase) {
          setPendingPassJoin({ roomSecret: invite.roomSecret });
          setView('passphrase');
        } else {
          void openPrivateRoomWithSecret(invite.roomSecret, '', false);
        }
      } else {
        const pubSlug = parsePublicHash(window.location.hash);
        if (pubSlug) {
          void handleJoinPublicRoom(pubSlug);
        }
      }
    }

    const onUnload = () => {
      // Synchronously broadcast pre-signed encrypted leave event before browser tears down sockets
      engineRef.current?.sendLeaveSync();
      voiceRef.current?.destroy();
      engineRef.current?.destroy();
      matchmakerRef.current?.stop();
      pool.disconnectAll();
    };
    const onPopState = () => {
      if (viewRef.current === 'chat' || viewRef.current === 'searching') {
        void handleLeaveRoom(true);
      }
    };
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('popstate', onPopState);

    return () => {
      unsubStatus();
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('popstate', onPopState);
      onUnload();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (modal) {
        setModal(null);
        return;
      }
      const now = Date.now();
      if (now - lastEscRef.current < 550) {
        lastEscRef.current = 0;
        handlePanicBurn();
      } else {
        lastEscRef.current = now;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePanicBurn, modal]);

  useEffect(() => {
    if (!autoVeil) {
      setIsVeiled(false);
      return;
    }
    const onBlur = () => setIsVeiled(true);
    const onVis = () => {
      if (document.hidden) setIsVeiled(true);
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [autoVeil]);

  const connectedRelays = relayStatuses.filter((r) => r.state === 'connected').length;

  const handleCopyInvite = async () => {
    const url = sessionMetaRef.current?.inviteUrl;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      showToast(t.copiedInviteToast);
    } catch {
      showToast(t.copyFailedToast, true);
    }
  };

  const handleLocaleSwitch = (next: Locale) => {
    if (next === locale) return;
    setLocale(next);
    if (view === 'landing') {
      setNickname(generateRandomNickname(next));
    }
  };

  return (
    <>
      <div class={`app-shell ${isVeiled ? 'veiled' : ''}`}>
        <header class="topbar">
          <div class="topbar-left">
            <button
              type="button"
              class="brand"
              onClick={() => {
                if (view === 'landing') return;
                void handleLeaveRoom();
              }}
            >
              <div class="brand-mark">A</div>
              <span class="brand-title">ANONCHAT</span>
            </button>

            <span class="topbar-sep" />

            <button
              type="button"
              class="btn btn-sm btn-ghost mono"
              onClick={() => setModal('relays')}
              title={t.relaysBtnTitle}
            >
              <span
                class={`dot ${
                  connectedRelays > 0 ? 'dot-green' : view === 'landing' ? 'dot-amber' : 'dot-red'
                }`}
              />
              <span>
                {connectedRelays}/{relayStatuses.length}
              </span>
              <span class="hide-mobile">{t.relaysLabel}</span>
            </button>
          </div>

          <div class="topbar-actions">
            <div class="lang-switch" role="group" aria-label="Language">
              <button
                type="button"
                class={`lang-btn ${locale === 'en' ? 'active' : ''}`}
                onClick={() => handleLocaleSwitch('en')}
              >
                EN
              </button>
              <button
                type="button"
                class={`lang-btn ${locale === 'tr' ? 'active' : ''}`}
                onClick={() => handleLocaleSwitch('tr')}
              >
                TR
              </button>
            </div>

            <button
              type="button"
              class={`btn btn-sm hide-mobile ${soundMuted ? '' : 'btn-ghost'}`}
              onClick={() => {
                soundRef.current?.unlock();
                const muted = soundRef.current?.toggleMute() ?? !soundMuted;
                setSoundMuted(muted);
                showToast(muted ? t.soundOffToast : t.soundOnToast);
              }}
              title={t.soundTitle}
            >
              {soundMuted ? <IconBellOff size={13} /> : <IconBell size={13} />}
              {soundMuted ? t.soundOff : t.soundOn}
            </button>

            <button
              type="button"
              class={`btn btn-sm hide-mobile ${autoVeil ? '' : 'btn-ghost'}`}
              onClick={() => {
                const next = !autoVeil;
                setAutoVeil(next);
                showToast(next ? t.veilEnabledToast : t.veilDisabledToast);
              }}
              title={t.veilTitle}
            >
              {autoVeil ? <IconEyeOff size={13} /> : <IconEye size={13} />}
              {autoVeil ? t.veilOn : t.veilOff}
            </button>

            <button
              type="button"
              class="btn btn-sm btn-ghost hide-mobile"
              onClick={() => setModal('security')}
              title={t.securityBtnTitle}
            >
              <IconShield size={13} />
              {t.securityBtn}
            </button>

            <button
              type="button"
              class="btn btn-sm btn-ghost btn-icon show-mobile-only"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menu"
            >
              <IconMore size={16} />
            </button>

            <button
              type="button"
              class="btn btn-sm btn-danger"
              onClick={handlePanicBurn}
              title={t.burnTitle}
            >
              <IconFlame size={13} />
              <span class="hide-xs">{t.burnBtn}</span>
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <div class="mobile-menu-bar show-mobile-only" onClick={() => setMobileMenuOpen(false)}>
            <button
              type="button"
              class={`btn btn-sm ${soundMuted ? '' : 'btn-ghost'}`}
              onClick={() => {
                soundRef.current?.unlock();
                const muted = soundRef.current?.toggleMute() ?? !soundMuted;
                setSoundMuted(muted);
                showToast(muted ? t.soundOffToast : t.soundOnToast);
              }}
            >
              {soundMuted ? <IconBellOff size={13} /> : <IconBell size={13} />}
              {soundMuted ? t.soundOff : t.soundOn}
            </button>

            <button
              type="button"
              class={`btn btn-sm ${autoVeil ? '' : 'btn-ghost'}`}
              onClick={() => {
                const next = !autoVeil;
                setAutoVeil(next);
                showToast(next ? t.veilEnabledToast : t.veilDisabledToast);
              }}
            >
              {autoVeil ? <IconEyeOff size={13} /> : <IconEye size={13} />}
              {autoVeil ? t.veilOn : t.veilOff}
            </button>

            <button
              type="button"
              class="btn btn-sm btn-ghost"
              onClick={() => setModal('security')}
            >
              <IconShield size={13} />
              {t.securityBtn}
            </button>

            <button
              type="button"
              class="btn btn-sm btn-ghost"
              onClick={() => setModal('relays')}
            >
              <span class={`dot ${connectedRelays > 0 ? 'dot-green' : 'dot-amber'}`} />
              {connectedRelays}/{relayStatuses.length} {t.relaysLabel}
            </button>
          </div>
        )}

        {view === 'landing' && (
          <LandingView
            locale={locale}
            t={t}
            nickname={nickname}
            onNicknameChange={(v) => setNickname(v)}
            onRandomizeNickname={() => setNickname(generateRandomNickname(locale))}
            onCreatePrivateRoom={(p) => void handleCreatePrivateRoom(p)}
            onJoinInviteInput={(raw, p) => void handleJoinInviteInput(raw, p)}
            onJoinPublicRoom={(slug) => void handleJoinPublicRoom(slug)}
            onStartRandomMatch={(lang, topic) => void handleStartRandomMatch(lang, topic)}
            onOpenSecurityModal={() => setModal('security')}
          />
        )}

        {view === 'passphrase' && pendingPassJoin && (
          <main class="center-panel">
            <form
              class="gate-card"
              onSubmit={(e) => {
                e.preventDefault();
                if (!unlockPassInput.trim()) return;
                const secret = pendingPassJoin.roomSecret;
                setPendingPassJoin(null);
                void openPrivateRoomWithSecret(secret, unlockPassInput, true);
                setUnlockPassInput('');
              }}
            >
              <div class="row">
                <IconLock size={16} />
                <h2 style={{ margin: 0, fontSize: '16px' }}>{t.passGateTitle}</h2>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: '13px',
                  color: 'var(--ink-muted)',
                  lineHeight: 1.5,
                }}
              >
                {t.passGateDesc}
              </p>
              <input
                class="input"
                type="password"
                autocomplete="off"
                autoFocus
                value={unlockPassInput}
                onInput={(e) => setUnlockPassInput((e.target as HTMLInputElement).value)}
                placeholder={t.passGatePlaceholder}
              />
              <div class="row" style={{ width: '100%' }}>
                <button
                  type="button"
                  class="btn"
                  style={{ flex: 1 }}
                  onClick={() => {
                    wipeBytes(pendingPassJoin.roomSecret);
                    setPendingPassJoin(null);
                    setView('landing');
                    window.history.replaceState(null, '', window.location.pathname);
                  }}
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  class="btn btn-primary"
                  style={{ flex: 1 }}
                  disabled={!unlockPassInput.trim()}
                >
                  {t.unlockRoom}
                </button>
              </div>
            </form>
          </main>
        )}

        {view === 'searching' && (
          <main class="center-panel">
            <div class="gate-card centered">
              <div class="radar-dot">
                <IconRadio size={20} />
              </div>
              <h2 style={{ margin: 0, fontSize: '16px' }}>{t.searchingTitle}</h2>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--ink-muted)' }}>
                {matchSnapshot
                  ? t.matchStatus[matchSnapshot.statusKey]
                  : t.matchStatus.searching}
              </p>
              <div class="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
                <span class="tag mono">
                  {matchSnapshot?.elapsedSec ?? 0} {t.secondsShort}
                </span>
                <span class="tag mono">
                  {connectedRelays}/{relayStatuses.length} {t.relaysLabel}
                </span>
              </div>
              <div class="mono" style={{ fontSize: '11px', color: 'var(--ink-subtle)' }}>
                {matchSnapshot?.lobbyTag}
              </div>
              <button
                type="button"
                class="btn"
                onClick={() => {
                  teardownMatchmaker();
                  setView('landing');
                }}
              >
                {t.searchingCancel}
              </button>
            </div>
          </main>
        )}

        {view === 'chat' && roomSnapshot && (
          <ChatView
            locale={locale}
            t={t}
            snapshot={roomSnapshot}
            voice={voiceSnapshot}
            connectedRelayCount={connectedRelays}
            totalRelayCount={relayStatuses.length}
            onSendText={async (txt, ttl, replyTo) => {
              await engineRef.current?.sendText(txt, ttl, replyTo);
            }}
            onSendFile={async (file, ttl) => {
              const prepared = await prepareOutgoingFile(file);
              await engineRef.current?.sendFile(prepared, ttl);
              if (prepared.exifStripped) {
                showToast(t.exifSentToast);
              }
            }}
            onTyping={(isTyping) => engineRef.current?.sendTyping(isTyping)}
            onJoinVoice={async () => {
              try {
                await voiceRef.current?.join();
                showToast(t.voiceJoinedToast);
              } catch (err) {
                showToast(err instanceof Error ? err.message : t.voiceJoinError, true);
              }
            }}
            onLeaveVoice={async () => {
              await voiceRef.current?.leave(true);
              showToast(t.voiceLeftToast);
            }}
            onToggleMute={() => voiceRef.current?.toggleMute()}
            onToggleDeafen={() => voiceRef.current?.toggleDeafen()}
            onOpenInvite={
              sessionMetaRef.current?.inviteUrl ? () => setModal('invite') : undefined
            }
            onOpenSas={() => setModal('sas')}
            onNextRandomMatch={
              roomSnapshot.mode === 'random'
                ? () => {
                    const criteria = sessionMetaRef.current?.matchCriteria ?? {
                      lang: locale === 'tr' ? ('tr' as const) : ('en' as const),
                      topic: '',
                    };
                    const prevPeer = sessionMetaRef.current?.matchedPeerPubkey;
                    void handleStartRandomMatch(criteria.lang, criteria.topic, prevPeer);
                  }
                : undefined
            }
            onLeave={() => void handleLeaveRoom()}
            onToast={showToast}
          />
        )}
      </div>

      {isVeiled && (
        <div class="veil-overlay" onClick={() => setIsVeiled(false)}>
          <IconEyeOff size={28} />
          <h2 style={{ margin: 0, fontSize: '18px' }}>{t.veilHeading}</h2>
          <p style={{ margin: 0, color: 'var(--ink-muted)', fontSize: '13px' }}>{t.veilSub}</p>
          <button type="button" class="btn btn-primary" onClick={() => setIsVeiled(false)}>
            {t.veilReveal}
          </button>
        </div>
      )}

      {modal === 'invite' && sessionMetaRef.current?.inviteUrl && (
        <InviteModal
          t={t}
          inviteUrl={sessionMetaRef.current.inviteUrl}
          isPublic={sessionMetaRef.current.mode === 'public'}
          hasPassphrase={sessionMetaRef.current.hasPassphrase}
          onCopy={() => void handleCopyInvite()}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'sas' && roomSnapshot && (
        <SasModal
          t={t}
          emojis={roomSnapshot.sasEmojis}
          hex={roomSnapshot.sasHex}
          roomTagShort={roomSnapshot.roomTagShort}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'relays' && (
        <RelayAuditModal
          t={t}
          relays={relayStatuses}
          onAddRelay={(url) => {
            poolRef.current?.addRelay(url);
            showToast(t.customRelayToast);
          }}
          onRemoveRelay={(url) => poolRef.current?.removeRelay(url)}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'security' && <SecurityModelModal t={t} onClose={() => setModal(null)} />}

      {toast && <div class={`toast ${toast.danger ? 'toast-danger' : ''}`}>{toast.msg}</div>}
    </>
  );
}

export { sanitizeNickname };
