import { useEffect, useRef, useState } from 'preact/hooks';
import type { Locale, Translations } from '../i18n/translations';
import type { ChatMessage, RoomSnapshot } from '../network/roomEngine';
import type { VoiceSnapshot } from '../network/voiceEngine';
import { isExifStrippableImageMime, prepareOutgoingFile } from '../protocol/media';
import { SpamGuard, type SpamReason } from '../protocol/spamGuard';
import {
  MAX_FILE_BYTES,
  MAX_MESSAGE_LENGTH,
  PUBLIC_ROOM_FIXED_TTL,
  TTL_OPTIONS,
  sanitizeExcerpt,
  type ReplyPreview,
  type TtlOption,
} from '../protocol/types';
import {
  IconArrowLeft,
  IconClock,
  IconGlobe,
  IconLink,
  IconLock,
  IconMic,
  IconMicOff,
  IconPaperclip,
  IconPhoneOff,
  IconReply,
  IconSend,
  IconShield,
  IconShuffle,
  IconSkip,
  IconUsers,
  IconVolume,
  IconVolumeOff,
  IconX,
} from './Icons';
import { MarkdownBody } from './MarkdownBody';

interface ChatViewProps {
  locale: Locale;
  t: Translations;
  snapshot: RoomSnapshot;
  voice: VoiceSnapshot;
  connectedRelayCount: number;
  totalRelayCount: number;
  onSendText: (text: string, ttl: TtlOption, replyTo?: ReplyPreview) => Promise<void>;
  onSendFile: (file: File, ttl: TtlOption) => Promise<void>;
  onTyping: (isTyping: boolean) => void;
  onJoinVoice: () => Promise<void>;
  onLeaveVoice: () => Promise<void>;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onOpenInvite?: () => void;
  onOpenSas: () => void;
  onNextRandomMatch?: () => void;
  onLeave: () => void;
  onToast: (message: string, isDanger?: boolean) => void;
}

function formatTime(ts: number, locale: Locale): string {
  const d = new Date(ts);
  return d.toLocaleTimeString(locale === 'tr' ? 'tr-TR' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  return `${(size / 1024).toFixed(1)} KB`;
}

function ttlLabel(ttl: TtlOption, t: Translations): string {
  if (ttl === 0) return t.ttlSession;
  if (ttl === 30) return t.ttl30s;
  if (ttl === 120) return t.ttl2m;
  if (ttl === 300) return t.ttl5m;
  return t.ttl10m;
}

export function ChatView(props: ChatViewProps) {
  const { snapshot, voice, t, locale } = props;
  const isPublic = snapshot.mode === 'public';
  const [text, setText] = useState('');
  const [ttl, setTtl] = useState<TtlOption>(() => (isPublic ? PUBLIC_ROOM_FIXED_TTL : 0));
  const [voiceBarOpen, setVoiceBarOpen] = useState(false);
  const [voiceConfirmOpen, setVoiceConfirmOpen] = useState(false);
  const [publicBannerDismissed, setPublicBannerDismissed] = useState(false);
  const [typingEnabled, setTypingEnabled] = useState(false);
  const [pendingNonImageFile, setPendingNonImageFile] = useState<File | null>(null);
  const [now, setNow] = useState(Date.now());
  const [isSendingFile, setIsSendingFile] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [spamNotice, setSpamNotice] = useState<{ reason: SpamReason; until: number } | null>(null);
  const [replyTarget, setReplyTarget] = useState<ReplyPreview | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const spamGuardRef = useRef<SpamGuard>(new SpamGuard());

  useEffect(() => {
    setTtl(snapshot.mode === 'public' ? PUBLIC_ROOM_FIXED_TTL : 0);
    spamGuardRef.current.reset();
    setSpamNotice(null);
    setVoiceConfirmOpen(false);
    setPublicBannerDismissed(false);
    setPendingNonImageFile(null);
    setReplyTarget(null);
  }, [snapshot.mode, snapshot.roomTagShort]);

  useEffect(() => {
    const id = setInterval(() => {
      const ts = Date.now();
      setNow(ts);
      setSpamNotice((prev) => (prev && ts >= prev.until ? null : prev));
    }, 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [snapshot.messages.length, snapshot.incomingTransfers.length]);

  const spamRemainingMs = spamNotice ? Math.max(0, spamNotice.until - now) : 0;
  const spamCooldownActive = spamRemainingMs > 0;
  const spamRemainingSec = Math.ceil(spamRemainingMs / 1000);

  const handleSubmit = async (e?: Event) => {
    e?.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;

    const check = spamGuardRef.current.checkAndRecordText(trimmed);
    if (!check.allowed && check.reason && check.retryAfterMs) {
      setSpamNotice({ reason: check.reason, until: Date.now() + check.retryAfterMs });
      return;
    }

    const activeReply = replyTarget ?? undefined;
    setText('');
    setReplyTarget(null);
    props.onTyping(false);
    await props.onSendText(trimmed, ttl, activeReply);
  };

  const handleSelectReply = (msg: ChatMessage) => {
    const excerptSource = msg.kind === 'file' && msg.attachment ? msg.attachment.name : msg.text;
    setReplyTarget({
      id: msg.id,
      senderName: msg.senderName,
      excerpt: sanitizeExcerpt(excerptSource) || '…',
    });
    textareaRef.current?.focus();
  };

  const scrollToMessage = (msgId: string) => {
    const el = listRef.current?.querySelector(`[data-msg-id="${CSS.escape(msgId)}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(msgId);
      setTimeout(() => {
        setHighlightedMsgId((cur) => (cur === msgId ? null : cur));
      }, 1500);
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const sendVerifiedFile = async (file: File) => {
    const check = spamGuardRef.current.checkAndRecordFile();
    if (!check.allowed && check.reason && check.retryAfterMs) {
      setSpamNotice({ reason: check.reason, until: Date.now() + check.retryAfterMs });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setIsSendingFile(true);
    try {
      await props.onSendFile(file, ttl);
    } catch (err) {
      props.onToast(err instanceof Error ? err.message : t.fileSendError, true);
    } finally {
      setIsSendingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePickedFile = async (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/') && file.size > MAX_FILE_BYTES) {
      props.onToast(t.fileLimitError(Math.round(MAX_FILE_BYTES / 1024)), true);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    // Non-image files (PDF/DOCX/ZIP/etc.) cannot have internal author metadata stripped -> explicit consent
    if (!isExifStrippableImageMime(file.type)) {
      setPendingNonImageFile(file);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    await sendVerifiedFile(file);
  };

  const handlePaste = (e: ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void handlePickedFile(file);
          return;
        }
      }
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      void handlePickedFile(file);
    }
  };

  const onlineCount = snapshot.peers.length + 1;

  const renderMessage = (msg: ChatMessage) => {
    if (msg.kind === 'system') {
      return (
        <div key={msg.id} class="msg-row system">
          <div class="system-pill">{msg.text}</div>
        </div>
      );
    }

    const remainingMs = msg.expiresAt !== null ? Math.max(0, msg.expiresAt - now) : null;
    const totalMs = msg.ttl > 0 ? msg.ttl * 1000 : 1;
    const pct = remainingMs !== null ? Math.max(0, Math.min(100, (remainingMs / totalMs) * 100)) : 0;

    return (
      <div
        key={msg.id}
        data-msg-id={msg.id}
        class={`msg-row ${msg.isSelf ? 'self' : 'other'} ${highlightedMsgId === msg.id ? 'msg-highlight' : ''}`}
      >
        <div class="msg-meta">
          <strong>{msg.isSelf ? `${msg.senderName} (${t.youSuffix})` : msg.senderName}</strong>
          <span class="mono">{formatTime(msg.ts, locale)}</span>
          <button
            type="button"
            class="msg-reply-btn"
            onClick={() => handleSelectReply(msg)}
            title={t.replyBtn}
          >
            <IconReply size={11} />
            {t.replyBtn}
          </button>
        </div>

        <div class="msg-bubble">
          {msg.replyTo && (
            <button
              type="button"
              class="reply-quote"
              onClick={() => scrollToMessage(msg.replyTo!.id)}
            >
              <span class="reply-quote-author">{msg.replyTo.senderName}</span>
              <span class="reply-quote-text">{msg.replyTo.excerpt}</span>
            </button>
          )}

          {msg.kind === 'text' && (
            <MarkdownBody text={msg.text} copyLabel={t.copyCode} copiedLabel={t.copiedCode} />
          )}

          {msg.kind === 'file' && msg.attachment && (
            <div>
              {msg.attachment.isImage && msg.attachment.objectUrl ? (
                <img
                  class="msg-attachment-img"
                  src={msg.attachment.objectUrl}
                  alt={msg.attachment.name}
                  onClick={() => setLightboxUrl(msg.attachment!.objectUrl)}
                />
              ) : null}

              <div class="file-card">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    class="mono"
                    style={{
                      fontWeight: 600,
                      fontSize: '12px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {msg.attachment.name}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--ink-subtle)', marginTop: '2px' }}>
                    {formatBytes(msg.attachment.size)} ·{' '}
                    {msg.attachment.exifStripped ? t.exifStrippedBadge : t.ramE2eeBadge}
                  </div>
                </div>
                {msg.attachment.objectUrl && (
                  <a
                    class="btn btn-sm"
                    style={{ textDecoration: 'none' }}
                    href={msg.attachment.objectUrl}
                    download={msg.attachment.name}
                  >
                    {t.downloadBtn}
                  </a>
                )}
              </div>
            </div>
          )}

          {remainingMs !== null && (
            <div class="ttl-bar-wrap">
              <IconClock size={11} />
              <span>{formatCountdown(remainingMs)}</span>
              <div class="ttl-track">
                <div class="ttl-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <section class="chat-layout">
      <header class="chat-header">
        <div class="chat-header-left">
          <button
            type="button"
            class="btn btn-sm btn-ghost btn-icon show-mobile-only"
            onClick={props.onLeave}
            aria-label={t.leaveBtn}
          >
            <IconArrowLeft size={15} />
          </button>

          {snapshot.mode === 'private' && (
            <span class="tag tag-live hide-mobile">
              <IconLock size={11} />
              {t.modePrivatePill}
            </span>
          )}
          {snapshot.mode === 'random' && (
            <span class="tag hide-mobile">
              <IconShuffle size={11} />
              {t.modeRandomPill}
            </span>
          )}
          {snapshot.mode === 'public' && (
            <span class="tag tag-amber hide-mobile">
              <IconGlobe size={11} />
              {t.modePublicPill}
            </span>
          )}

          <h2 class="chat-room-title">{snapshot.label}</h2>

          <span class="tag" title={t.peopleTooltip}>
            <IconUsers size={11} />
            <span class="mono">{t.peopleCount(onlineCount)}</span>
          </span>

          <button type="button" class="sas-chip" onClick={props.onOpenSas} title={t.sasTooltip}>
            <IconShield size={12} />
            <span class="hide-mobile">{snapshot.sasHex}</span>
          </button>
        </div>

        <div class="chat-header-actions">
          <button
            type="button"
            class={`btn btn-sm ${voice.joined || snapshot.voicePeers.length > 0 ? 'btn-live' : ''}`}
            onClick={() => setVoiceBarOpen((open) => !open)}
            title={t.voiceBtnTitle}
          >
            <IconMic size={13} />
            <span class="hide-mobile">
              {voice.joined
                ? t.voiceBtnCount(voice.participants.length)
                : snapshot.voicePeers.length > 0
                  ? t.voiceBtnCount(snapshot.voicePeers.length)
                  : t.voiceBtn}
            </span>
            {(voice.joined || snapshot.voicePeers.length > 0) && (
              <span class="show-mobile-only mono">
                {voice.joined ? voice.participants.length : snapshot.voicePeers.length}
              </span>
            )}
          </button>

          {props.onOpenInvite && (
            <button
              type="button"
              class="btn btn-sm btn-primary"
              onClick={props.onOpenInvite}
              title={t.inviteQrBtn}
            >
              <IconLink size={13} />
              <span class="hide-mobile">{t.inviteQrBtn}</span>
            </button>
          )}

          {props.onNextRandomMatch && (
            <button type="button" class="btn btn-sm btn-primary" onClick={props.onNextRandomMatch}>
              <IconSkip size={13} />
              <span class="hide-xs">{t.nextMatchBtn}</span>
            </button>
          )}

          <button type="button" class="btn btn-sm btn-ghost hide-mobile" onClick={props.onLeave}>
            <IconArrowLeft size={13} />
            {t.leaveBtn}
          </button>
        </div>
      </header>

      {snapshot.mode === 'public' && !publicBannerDismissed && (
        <div class="notice-strip notice-strip-row">
          <span>
            <strong>{t.publicBannerStrong}:</strong> {t.publicBannerBody}
          </span>
          <button
            type="button"
            class="btn btn-sm btn-ghost btn-icon"
            style={{ width: '24px', height: '24px' }}
            onClick={() => setPublicBannerDismissed(true)}
            aria-label={t.cancel}
          >
            <IconX size={12} />
          </button>
        </div>
      )}

      {(voiceBarOpen || voice.joined) && (
        <div class={`voice-bar ${voice.joined ? 'voice-active' : ''}`}>
          <div class="voice-bar-top">
            {voice.joined ? (
              <>
                <div class="voice-participants">
                  <span class="tag tag-live hide-mobile">{t.voiceActivePill}</span>
                  {voice.participants.map((p) => (
                    <span
                      key={p.pubkey}
                      class={`voice-chip ${p.speaking ? 'speaking' : ''} ${p.muted ? 'muted' : ''}`}
                    >
                      <span
                        class={`dot ${
                          p.state === 'connected'
                            ? 'dot-green'
                            : p.state === 'failed'
                              ? 'dot-red'
                              : 'dot-amber'
                        }`}
                      />
                      <span>{p.isSelf ? `${p.name} (${t.youSuffix})` : p.name}</span>
                      {p.muted ? <IconMicOff size={12} /> : <IconMic size={12} />}
                    </span>
                  ))}
                </div>
                <div class="row voice-controls">
                  <button
                    type="button"
                    class={`btn btn-sm ${voice.muted ? 'btn-danger' : ''}`}
                    onClick={props.onToggleMute}
                    title={voice.muted ? t.voiceMutedBtn : t.voiceMuteBtn}
                    aria-label={voice.muted ? t.voiceMutedBtn : t.voiceMuteBtn}
                  >
                    {voice.muted ? <IconMicOff size={13} /> : <IconMic size={13} />}
                    <span class="hide-mobile">
                      {voice.muted ? t.voiceMutedBtn : t.voiceMuteBtn}
                    </span>
                  </button>
                  <button
                    type="button"
                    class={`btn btn-sm ${voice.deafened ? 'btn-danger' : ''}`}
                    onClick={props.onToggleDeafen}
                    title={voice.deafened ? t.voiceDeafenedBtn : t.voiceDeafenBtn}
                    aria-label={voice.deafened ? t.voiceDeafenedBtn : t.voiceDeafenBtn}
                  >
                    {voice.deafened ? <IconVolumeOff size={13} /> : <IconVolume size={13} />}
                    <span class="hide-mobile">
                      {voice.deafened ? t.voiceDeafenedBtn : t.voiceDeafenBtn}
                    </span>
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-danger"
                    onClick={() => {
                      setVoiceBarOpen(false);
                      void props.onLeaveVoice();
                    }}
                    title={t.voiceLeaveBtn}
                    aria-label={t.voiceLeaveBtn}
                  >
                    <IconPhoneOff size={13} />
                    <span class="hide-mobile">{t.voiceLeaveBtn}</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div class="voice-participants">
                  <IconMic size={14} />
                  <strong style={{ fontSize: '13px' }}>{t.voiceIdleTitle}</strong>
                  {snapshot.voicePeers.length > 0 ? (
                    snapshot.voicePeers.map((vp) => (
                      <span key={vp.pubkey} class="voice-chip">
                        <span class="dot dot-green" />
                        <span>{vp.name}</span>
                        {vp.muted ? <IconMicOff size={12} /> : <IconMic size={12} />}
                      </span>
                    ))
                  ) : (
                    <span class="hide-mobile" style={{ fontSize: '12px', color: 'var(--ink-subtle)' }}>
                      {t.voiceIdleSub}
                    </span>
                  )}
                </div>
                <div class="row voice-controls">
                  <button
                    type="button"
                    class="btn btn-sm btn-primary"
                    disabled={voice.joining}
                    onClick={() => setVoiceConfirmOpen((v) => !v)}
                  >
                    <IconMic size={13} />
                    {voice.joining ? t.voiceJoiningBtn : t.voiceJoinBtn}
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-ghost btn-icon"
                    style={{ width: '28px', height: '28px' }}
                    onClick={() => {
                      setVoiceConfirmOpen(false);
                      setVoiceBarOpen(false);
                    }}
                    aria-label={t.cancel}
                  >
                    <IconX size={13} />
                  </button>
                </div>
              </>
            )}
          </div>

          {!voice.joined && voiceConfirmOpen && (
            <div class="callout callout-warn" style={{ marginTop: '4px' }}>
              <strong>{t.voiceConfirmTitle}</strong>
              <span>{t.voiceConfirmBody}</span>
              <div class="row">
                <button
                  type="button"
                  class="btn btn-sm btn-primary"
                  disabled={voice.joining}
                  onClick={() => {
                    setVoiceConfirmOpen(false);
                    void props.onJoinVoice();
                  }}
                >
                  <IconMic size={13} />
                  {t.voiceConfirmProceed}
                </button>
                <button
                  type="button"
                  class="btn btn-sm btn-ghost"
                  onClick={() => setVoiceConfirmOpen(false)}
                >
                  {t.cancel}
                </button>
              </div>
            </div>
          )}

          {voice.error && (
            <div style={{ fontSize: '12px', color: '#fca5a5' }}>{voice.error}</div>
          )}
        </div>
      )}

      {props.connectedRelayCount === 0 && (
        <div class="notice-strip notice-strip-danger">
          {t.noRelayBanner(props.totalRelayCount)}
        </div>
      )}

      <div
        ref={listRef}
        class={`chat-messages ${isDragOver ? 'drag-over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
      >
        {snapshot.messages.length === 0 ? (
          <div class="empty-chat">
            <strong>{t.emptyChatTitle}</strong>
            <div>
              {snapshot.mode === 'private'
                ? t.emptyChatPrivate
                : snapshot.mode === 'random'
                  ? t.emptyChatRandom
                  : t.emptyChatPublic}
            </div>
          </div>
        ) : (
          snapshot.messages.map(renderMessage)
        )}

        {snapshot.incomingTransfers.map((tr) => (
          <div key={tr.fileId} class="msg-row other">
            <div class="msg-bubble mono" style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
              {t.incomingTransfer(tr.senderName, tr.name, Math.round(tr.progress * 100))}
            </div>
          </div>
        ))}
      </div>

      <div class="typing-bar">
        {snapshot.typingNames.length > 0 && (
          <span>{t.typingOne(snapshot.typingNames.join(', '))}</span>
        )}
      </div>

      {spamCooldownActive && spamNotice && (
        <div class="spam-banner" role="alert">
          <div class="spam-banner-body">
            <div class="spam-banner-head">
              <span>{t.spamTitle}</span>
              <span class="spam-only-tag">{t.spamOnlyYouTag}</span>
            </div>
            <div class="spam-banner-msg">{t.spamReasons[spamNotice.reason]}</div>
          </div>
          <span class="spam-countdown">{formatCountdown(spamRemainingMs)}</span>
        </div>
      )}

      {pendingNonImageFile && (
        <div class="callout callout-warn" style={{ margin: '0 16px 8px' }}>
          <strong>{t.fileMetaWarnTitle}</strong>
          <span>{t.fileMetaWarnBody(Math.max(1, Math.round(pendingNonImageFile.size / 1024)))}</span>
          <div class="row">
            <button
              type="button"
              class="btn btn-sm btn-primary"
              onClick={() => {
                const file = pendingNonImageFile;
                setPendingNonImageFile(null);
                void sendVerifiedFile(file);
              }}
            >
              {t.fileMetaProceed}
            </button>
            <button
              type="button"
              class="btn btn-sm btn-ghost"
              onClick={() => setPendingNonImageFile(null)}
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {replyTarget && (
        <div class="reply-compose-bar">
          <div class="reply-compose-text">
            <strong>{t.replyingTo(replyTarget.senderName)}</strong>
            <span>{replyTarget.excerpt}</span>
          </div>
          <button
            type="button"
            class="btn btn-sm btn-ghost btn-icon"
            onClick={() => setReplyTarget(null)}
            aria-label={t.cancel}
          >
            <IconX size={13} />
          </button>
        </div>
      )}

      <form class="composer" onSubmit={handleSubmit}>
        <div class="composer-toolbar">
          <div class="row">
            <input
              ref={fileInputRef}
              type="file"
              style={{ display: 'none' }}
              onChange={(e) => void handlePickedFile((e.target as HTMLInputElement).files?.[0])}
            />
            <button
              type="button"
              class="btn btn-sm"
              disabled={isSendingFile || spamCooldownActive}
              onClick={() => fileInputRef.current?.click()}
              title={t.attachTitle}
            >
              <IconPaperclip size={13} />
              {isSendingFile ? t.attachEncrypting : t.attachBtn}
            </button>

            <button
              type="button"
              class={`btn btn-sm ${typingEnabled ? '' : 'btn-ghost'}`}
              onClick={() => {
                const next = !typingEnabled;
                setTypingEnabled(next);
                if (!next) props.onTyping(false);
              }}
              title={t.typingToggleTitle}
            >
              {typingEnabled ? t.typingToggleOn : t.typingToggleOff}
            </button>

            {isPublic ? (
              <span class="tag tag-amber" title={t.fixed5mTitle}>
                <IconClock size={11} />
                {t.fixed5mPill}
              </span>
            ) : (
              <select
                class="select mono"
                style={{ width: 'auto', height: '30px', padding: '0 8px', fontSize: '11.5px' }}
                value={ttl}
                onChange={(e) =>
                  setTtl(Number((e.target as HTMLSelectElement).value) as TtlOption)
                }
                aria-label="Message TTL"
              >
                {TTL_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {ttlLabel(opt, t)}
                  </option>
                ))}
              </select>
            )}
          </div>

          <span class="composer-hint hide-mobile" style={{ fontSize: '11.5px', color: 'var(--ink-subtle)' }}>
            {t.composerHint}
          </span>
        </div>

        <div class="composer-input-row">
          <textarea
            ref={textareaRef}
            class="composer-textarea"
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            value={text}
            placeholder={snapshot.peerLeft ? t.composerPlaceholderLeft : t.composerPlaceholder}
            onInput={(e) => {
              const val = (e.target as HTMLTextAreaElement).value;
              setText(val);
              if (typingEnabled) {
                props.onTyping(val.trim().length > 0);
              }
            }}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
          />
          <button
            type="submit"
            class="btn btn-primary composer-send-btn"
            disabled={!text.trim() || spamCooldownActive}
            aria-label={t.sendBtn}
          >
            <IconSend size={14} />
            <span class="hide-mobile">
              {spamCooldownActive ? t.spamWaitBtn(spamRemainingSec) : t.sendBtn}
            </span>
          </button>
        </div>
      </form>

      {lightboxUrl && (
        <div class="modal-backdrop" onClick={() => setLightboxUrl(null)}>
          <img class="lightbox-img" src={lightboxUrl} alt="Preview" />
        </div>
      )}
    </section>
  );
}

export { prepareOutgoingFile };
