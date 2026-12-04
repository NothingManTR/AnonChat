import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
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
import {
  RandomMatchmaker,
  type MatchmakerSnapshot,
  type MatchResult,
} from '../network/matchmaker';
import { NostrRelayPool } from '../network/relayPool';
import { RoomEngine, type RoomSnapshot } from '../network/roomEngine';
import { VoiceEngine, type VoiceSnapshot } from '../network/voiceEngine';
import type { RelayStatus } from '../network/transport';
import { prepareOutgoingFile } from '../protocol/media';
import { sanitizeNickname, type RoomMode } from '../protocol/types';
import { ChatView } from './ChatView';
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

  const engineRef = useRef<RoomEngine | null>(null);
  const unsubEngineRef = useRef<(() => void) | null>(null);
  const voiceRef = useRef<VoiceEngine | null>(null);
  const unsubVoiceRef = useRef<(() => void) | null>(null);
  const matchmakerRef = useRef<RandomMatchmaker | null>(null);
  const unsubMatchmakerRef = useRef<(() => void) | null>(null);
  const sessionMetaRef = useRef<ActiveSessionMeta | null>(null);
  const lastEscRef = useRef<number>(0);

  const [view, setView] = useState<ActiveView>('landing');
  const [modal, setModal] = useState<ActiveModal>(null);
  const [nickname, setNickname] = useState<string>(() => generateRandomNickname());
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
  const [hashHidden, setHashHidden] = useState(false);
  const [autoVeil, setAutoVeil] = useState(false);
  const [isVeiled, setIsVeiled] = useState(false);
  const [toast, setToast] = useState<{ msg: string; danger: boolean } | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      setHashHidden(false);
    },
    [nickname, teardownMatchmaker, teardownRoom]
  );

  const openPrivateRoomWithSecret = useCallback(
    async (rawSecret: Uint8Array, passphrase: string, updateUrlHash = true) => {
      const pool = poolRef.current!;
      pool.rotateIdentity();

      const hasPass = passphrase.trim().length > 0;
      const effective = hasPass
        ? await strengthenSecretWithPassphrase(rawSecret, passphrase)
        : rawSecret;
      const material = await deriveRoomMaterial(effective);
      if (effective !== rawSecret) wipeBytes(effective);

      const hash = buildInviteHash(rawSecret, hasPass);
      const inviteUrl = `${getBaseShareUrl()}${hash}`;
      if (updateUrlHash && typeof window !== 'undefined') {
        window.history.replaceState(null, '', `${window.location.pathname}${hash}`);
      }

      await mountRoom(
        material,
        'private',
        hasPass ? 'Özel E2EE Oda (Parolalı)' : 'Özel E2EE Oda',
        {
          mode: 'private',
          inviteUrl,
          hasPassphrase: hasPass,
          roomSecretRef: rawSecret,
        },
        'Özel E2EE oda oluşturuldu. Anahtar yalnızca bu cihazın RAM belleğinde ve davet linkinin #hash kısmında bulunur.'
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
        showToast(err instanceof Error ? err.message : 'Oda oluşturulamadı', true);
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
        showToast('Geçersiz davet linki veya oda kodu (#r=... bulunamadı).', true);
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
        window.history.replaceState(null, '', `${window.location.pathname}${hash}`);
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
        `#${slug} açık odasına katıldın. Mesajlar hiçbir sunucuda arşivlenmez.`
      );
    },
    [mountRoom]
  );

  const handleStartRandomMatch = useCallback(
    async (lang: 'tr' | 'en' | 'any', topic: string, skipPeerPubkey?: string) => {
      await teardownRoom(true);
      teardownMatchmaker();

      if (typeof window !== 'undefined' && window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname);
      }

      const pool = poolRef.current!;
      const criteria = { lang, topic, nickname };
      const matcher = new RandomMatchmaker(pool, {
        onMatched: (result: MatchResult) => {
          void mountRoom(
            result.material,
            'random',
            `1-1: ${result.peerName}`,
            {
              mode: 'random',
              inviteUrl: null,
              hasPassphrase: false,
              roomSecretRef: null,
              matchCriteria: { lang, topic },
              matchedPeerPubkey: result.peerPubkey,
            },
            `${result.peerName} ile uçtan uca şifreli (ECDH P-256) 1-1 sohbet başladı!`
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

  const handleLeaveRoom = useCallback(async () => {
    await teardownRoom(true);
    teardownMatchmaker();
    poolRef.current?.rotateIdentity();
    sessionMetaRef.current = null;
    if (typeof window !== 'undefined' && window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    setModal(null);
    setView('landing');
  }, [teardownMatchmaker, teardownRoom]);

  /**
   * PANIC / BURN: Immediately destroys all RAM state, revokes blob URLs, closes all relay sockets,
   * wipes URL hash, rotates ephemeral Nostr identity, and resets nickname.
   */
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

    setNickname(generateRandomNickname());
    setModal(null);
    setView('landing');
    showToast('🔥 Panik / Yak tamamlandı: Tüm RAM mesajları, anahtarlar, görseller ve bağlantılar imha edildi.');
  }, [pendingPassJoin, showToast, teardownMatchmaker, teardownRoom]);

  // Subscribe to relay statuses & parse initial URL #hash invite on mount
  useEffect(() => {
    const pool = poolRef.current!;
    const unsubStatus = pool.onStatusChange((statuses) => setRelayStatuses(statuses));

    if (typeof window !== 'undefined' && window.location.hash) {
      const invite = parseInviteHash(window.location.hash);
      if (invite) {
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
      voiceRef.current?.destroy();
      engineRef.current?.destroy();
      matchmakerRef.current?.stop();
      pool.disconnectAll();
    };
    window.addEventListener('beforeunload', onUnload);

    return () => {
      unsubStatus();
      window.removeEventListener('beforeunload', onUnload);
      onUnload();
    };
    // Run only once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Double-Esc Panic Burn shortcut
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

  // Privacy veil on tab/window blur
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

  const handleToggleHideHash = () => {
    if (typeof window === 'undefined' || !sessionMetaRef.current?.inviteUrl) return;
    if (!hashHidden) {
      window.history.replaceState(null, '', window.location.pathname);
      setHashHidden(true);
      showToast('Oda anahtarı adres çubuğundan gizlendi (RAM bellekte aktif).');
    } else {
      const idx = sessionMetaRef.current.inviteUrl.indexOf('#');
      if (idx >= 0) {
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${sessionMetaRef.current.inviteUrl.slice(idx)}`
        );
      }
      setHashHidden(false);
    }
  };

  const handleCopyInvite = async () => {
    const url = sessionMetaRef.current?.inviteUrl;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      showToast('📋 Davet linki panoya kopyalandı.');
    } catch {
      showToast('Kopyalanamadı — linki kutudan manuel seçebilirsin.', true);
    }
  };

  return (
    <>
      <div class={`app-shell ${isVeiled ? 'veiled' : ''}`}>
        <header class="topbar">
          <button
            type="button"
            class="brand"
            onClick={() => {
              if (view === 'landing') return;
              void handleLeaveRoom();
            }}
          >
            <div class="brand-mark">A</div>
            <div>
              <span class="brand-title">AnonChat</span>
              <span class="brand-sub">Sıfır Veri · E2EE · GitHub Pages</span>
            </div>
          </button>

          <div class="topbar-actions">
            <button
              type="button"
              class="btn btn-sm"
              onClick={() => setModal('relays')}
              title="Relay havuzu ve canlı sıfır depolama denetimi"
            >
              <span
                class={`dot ${
                  connectedRelays > 0 ? 'dot-green' : view === 'landing' ? 'dot-amber' : 'dot-red'
                }`}
              />
              {connectedRelays}/{relayStatuses.length} Relay
            </button>

            <button
              type="button"
              class={`btn btn-sm ${autoVeil ? 'btn-blue' : ''}`}
              onClick={() => {
                const next = !autoVeil;
                setAutoVeil(next);
                showToast(
                  next
                    ? '👁️ Gizlilik Perdesi açıldı: Başka pencereye geçince ekran bulanıklaşır.'
                    : 'Gizlilik Perdesi kapatıldı.'
                );
              }}
              title="Sekme odağını kaybedince sohbeti otomatik bulanıklaştır"
            >
              {autoVeil ? '🙈 Perde: Açık' : '👁️ Perde'}
            </button>

            <button
              type="button"
              class="btn btn-sm"
              onClick={() => setModal('security')}
              title="Güvenlik modeli ve açık kaynak PR katkısı"
            >
              🛡️ Güvenlik
            </button>

            <button
              type="button"
              class="btn btn-sm btn-danger"
              onClick={handlePanicBurn}
              title="Anında tüm RAM verilerini, görselleri ve bağlantıları imha et (Kısayol: Esc ×2)"
            >
              🔥 Yak
            </button>
          </div>
        </header>

        {view === 'landing' && (
          <LandingView
            nickname={nickname}
            onNicknameChange={(v) => setNickname(v)}
            onRandomizeNickname={() => setNickname(generateRandomNickname())}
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
              class="radar-card"
              onSubmit={(e) => {
                e.preventDefault();
                if (!unlockPassInput.trim()) return;
                const secret = pendingPassJoin.roomSecret;
                setPendingPassJoin(null);
                void openPrivateRoomWithSecret(secret, unlockPassInput, true);
                setUnlockPassInput('');
              }}
            >
              <div style={{ fontSize: '34px' }}>🔐</div>
              <h2 style={{ margin: 0 }}>Parola Korumalı Özel Oda</h2>
              <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-1)', lineHeight: 1.5 }}>
                Bu davet linki ek bir oda parolası ile güçlendirilmiş. Doğru parolayı girdiğinde
                anahtar tarayıcı RAM&apos;inde türetilecektir.
              </p>
              <input
                class="input"
                type="password"
                autocomplete="off"
                autoFocus
                value={unlockPassInput}
                onInput={(e) => setUnlockPassInput((e.target as HTMLInputElement).value)}
                placeholder="Oda parolasını gir..."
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
                  İptal
                </button>
                <button
                  type="submit"
                  class="btn btn-primary"
                  style={{ flex: 1 }}
                  disabled={!unlockPassInput.trim()}
                >
                  Odayı Aç
                </button>
              </div>
            </form>
          </main>
        )}

        {view === 'searching' && (
          <main class="center-panel">
            <div class="radar-card">
              <div class="radar-ring">📡</div>
              <h2 style={{ margin: 0 }}>Rastgele Anonim Eş Aranıyor</h2>
              <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-1)' }}>
                {matchSnapshot?.statusText ?? 'Lobiye bağlanılıyor...'}
              </p>
              <div class="row" style={{ justifyContent: 'center', flexWrap: 'wrap' }}>
                <span class="pill pill-green">⏱ {matchSnapshot?.elapsedSec ?? 0} sn</span>
                <span class="pill">
                  📡 {connectedRelays}/{relayStatuses.length} Relay
                </span>
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-2)', fontFamily: 'var(--font-mono)' }}>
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
                Aramayı İptal Et
              </button>
            </div>
          </main>
        )}

        {view === 'chat' && roomSnapshot && (
          <ChatView
            snapshot={roomSnapshot}
            voice={voiceSnapshot}
            connectedRelayCount={connectedRelays}
            totalRelayCount={relayStatuses.length}
            onSendText={async (txt, ttl) => {
              await engineRef.current?.sendText(txt, ttl);
            }}
            onSendFile={async (file, ttl) => {
              const prepared = await prepareOutgoingFile(file);
              await engineRef.current?.sendFile(prepared, ttl);
              if (prepared.exifStripped) {
                showToast('🖼️ Görsel EXIF verileri temizlendi ve şifreli olarak gönderildi.');
              }
            }}
            onTyping={(isTyping) => engineRef.current?.sendTyping(isTyping)}
            onJoinVoice={async () => {
              try {
                await voiceRef.current?.join();
                showToast('🎙️ Geçici sesli sohbete katıldın (kayıt yok).');
              } catch (err) {
                showToast(
                  err instanceof Error ? err.message : 'Sesli sohbete bağlanılamadı.',
                  true
                );
              }
            }}
            onLeaveVoice={async () => {
              await voiceRef.current?.leave(true);
              showToast('📞 Sesli sohbetten ayrıldın, mikrofon kapatıldı.');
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
                      lang: 'tr' as const,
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
          <div style={{ fontSize: '36px' }}>🙈</div>
          <h2 style={{ margin: 0 }}>Gizlilik Perdesi Aktif</h2>
          <p style={{ margin: 0, color: 'var(--text-1)', fontSize: '14px' }}>
            Sohbete dönmek için ekrana dokun veya tıkla.
          </p>
          <button type="button" class="btn btn-primary" onClick={() => setIsVeiled(false)}>
            Perdeyi Kaldır
          </button>
        </div>
      )}

      {modal === 'invite' && sessionMetaRef.current?.inviteUrl && (
        <InviteModal
          inviteUrl={sessionMetaRef.current.inviteUrl}
          isPublic={sessionMetaRef.current.mode === 'public'}
          hasPassphrase={sessionMetaRef.current.hasPassphrase}
          hashHidden={hashHidden}
          onToggleHideHash={handleToggleHideHash}
          onCopy={() => void handleCopyInvite()}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'sas' && roomSnapshot && (
        <SasModal
          emojis={roomSnapshot.sasEmojis}
          hex={roomSnapshot.sasHex}
          roomTagShort={roomSnapshot.roomTagShort}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'relays' && (
        <RelayAuditModal
          relays={relayStatuses}
          onAddRelay={(url) => {
            poolRef.current?.addRelay(url);
            showToast('Özel relay yalnızca bu RAM oturumuna eklendi.');
          }}
          onRemoveRelay={(url) => poolRef.current?.removeRelay(url)}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'security' && <SecurityModelModal onClose={() => setModal(null)} />}

      {toast && <div class={`toast ${toast.danger ? 'toast-danger' : ''}`}>{toast.msg}</div>}
    </>
  );
}

// Keep helper exported if needed by tests
export { sanitizeNickname };
