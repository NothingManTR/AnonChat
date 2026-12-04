import { useEffect, useRef, useState } from 'preact/hooks';
import type { Locale, Translations } from '../i18n/translations';
import type { ChatMessage, RoomSnapshot } from '../network/roomEngine';
import type { VoiceSnapshot } from '../network/voiceEngine';
import { prepareOutgoingFile } from '../protocol/media';
import {
  MAX_FILE_BYTES,
  MAX_MESSAGE_LENGTH,
  PUBLIC_ROOM_FIXED_TTL,
  TTL_OPTIONS,
  type TtlOption,
} from '../protocol/types';

interface ChatViewProps {
  locale: Locale;
  t: Translations;
  snapshot: RoomSnapshot;
  voice: VoiceSnapshot;
  connectedRelayCount: number;
  totalRelayCount: number;
  onSendText: (text: string, ttl: TtlOption) => Promise<void>;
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
  const [now, setNow] = useState(Date.now());
  const [isSendingFile, setIsSendingFile] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTtl(snapshot.mode === 'public' ? PUBLIC_ROOM_FIXED_TTL : 0);
  }, [snapshot.mode]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [snapshot.messages.length, snapshot.incomingTransfers.length]);

  const handleSubmit = async (e?: Event) => {
    e?.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setText('');
    props.onTyping(false);
    await props.onSendText(trimmed, ttl);
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handlePickedFile = async (file: File | null | undefined) => {
    if (!file) return;
    setIsSendingFile(true);
    try {
      if (!file.type.startsWith('image/') && file.size > MAX_FILE_BYTES) {
        throw new Error(t.fileLimitError(Math.round(MAX_FILE_BYTES / 1024)));
      }
      await props.onSendFile(file, ttl);
    } catch (err) {
      props.onToast(err instanceof Error ? err.message : t.fileSendError, true);
    } finally {
      setIsSendingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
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
      <div key={msg.id} class={`msg-row ${msg.isSelf ? 'self' : 'other'}`}>
        <div class="msg-meta">
          <strong>{msg.isSelf ? `${msg.senderName} ${t.youSuffix}` : msg.senderName}</strong>
          <span>{formatTime(msg.ts, locale)}</span>
        </div>

        <div class="msg-bubble">
          {msg.kind === 'text' && <div>{msg.text}</div>}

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
                    style={{
                      fontWeight: 600,
                      fontSize: '13px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {msg.attachment.isImage ? '🖼️ ' : '📎 '}
                    {msg.attachment.name}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-2)', marginTop: '2px' }}>
                    {formatBytes(msg.attachment.size)}
                    {msg.attachment.exifStripped ? t.exifStrippedBadge : t.ramE2eeBadge}
                  </div>
                </div>
                {msg.attachment.objectUrl && (
                  <a
                    class="btn btn-sm"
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
              <span>
                🔥 {Math.ceil(remainingMs / 1000)} {t.secondsShort}
              </span>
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
          {snapshot.mode === 'private' && <span class="pill pill-green">{t.modePrivatePill}</span>}
          {snapshot.mode === 'random' && <span class="pill pill-blue">{t.modeRandomPill}</span>}
          {snapshot.mode === 'public' && <span class="pill pill-amber">{t.modePublicPill}</span>}

          <h2 class="chat-room-title">{snapshot.label}</h2>

          <span class="pill" title={t.peopleTooltip}>
            <span class={`dot ${onlineCount > 1 ? 'dot-green' : 'dot-amber'}`} />
            {t.peopleCount(onlineCount)}
          </span>

          <button type="button" class="sas-chip" onClick={props.onOpenSas} title={t.sasTooltip}>
            {snapshot.sasDisplay}
          </button>
        </div>

        <div class="chat-header-actions">
          <button
            type="button"
            class={`btn btn-sm ${voice.joined ? 'btn-primary' : snapshot.voicePeers.length > 0 ? 'btn-blue' : ''}`}
            onClick={() => setVoiceBarOpen((open) => !open)}
            title={t.voiceBtnTitle}
          >
            {voice.joined
              ? t.voiceBtnCount(voice.participants.length)
              : snapshot.voicePeers.length > 0
                ? t.voiceBtnCount(snapshot.voicePeers.length)
                : t.voiceBtn}
          </button>

          {props.onOpenInvite && (
            <button type="button" class="btn btn-sm btn-primary" onClick={props.onOpenInvite}>
              {t.inviteQrBtn}
            </button>
          )}

          {props.onNextRandomMatch && (
            <button type="button" class="btn btn-sm btn-blue" onClick={props.onNextRandomMatch}>
              {t.nextMatchBtn}
            </button>
          )}

          <button type="button" class="btn btn-sm" onClick={props.onLeave}>
            {t.leaveBtn}
          </button>
        </div>
      </header>

      {snapshot.mode === 'public' && (
        <div class="open-room-banner">
          ⚠️ <strong>{t.publicBannerStrong}</strong> {t.publicBannerBody}{' '}
          <strong>⏱️ {t.publicBannerExpiryStrong}</strong> {t.publicBannerExpiryBody}
        </div>
      )}

      {(voiceBarOpen || voice.joined || snapshot.voicePeers.length > 0) && (
        <div class={`voice-bar ${voice.joined ? 'voice-active' : ''}`}>
          <div class="voice-bar-top">
            {voice.joined ? (
              <>
                <div class="voice-participants">
                  <span class="pill pill-green">{t.voiceActivePill}</span>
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
                      {p.isSelf ? `${p.name} ${t.youSuffix}` : p.name}
                      {p.muted ? ' 🔇' : p.speaking ? ' 🔊' : ''}
                    </span>
                  ))}
                </div>
                <div class="row">
                  <button
                    type="button"
                    class={`btn btn-sm ${voice.muted ? 'btn-danger' : ''}`}
                    onClick={props.onToggleMute}
                  >
                    {voice.muted ? t.voiceMutedBtn : t.voiceMuteBtn}
                  </button>
                  <button
                    type="button"
                    class={`btn btn-sm ${voice.deafened ? 'btn-danger' : ''}`}
                    onClick={props.onToggleDeafen}
                  >
                    {voice.deafened ? t.voiceDeafenedBtn : t.voiceDeafenBtn}
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-danger"
                    onClick={() => void props.onLeaveVoice()}
                  >
                    {t.voiceLeaveBtn}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div class="voice-participants">
                  <strong style={{ fontSize: '13px' }}>{t.voiceIdleTitle}</strong>
                  {snapshot.voicePeers.length > 0 ? (
                    snapshot.voicePeers.map((vp) => (
                      <span key={vp.pubkey} class="voice-chip">
                        <span class="dot dot-green" />
                        {vp.name} {vp.muted ? '🔇' : '🎙️'}
                      </span>
                    ))
                  ) : (
                    <span style={{ fontSize: '12.5px', color: 'var(--text-1)' }}>
                      {t.voiceIdleSub}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  class="btn btn-sm btn-primary"
                  disabled={voice.joining}
                  onClick={() => void props.onJoinVoice()}
                >
                  {voice.joining ? t.voiceJoiningBtn : t.voiceJoinBtn}
                </button>
              </>
            )}
          </div>

          <div class="voice-note">
            {t.voiceNotePrefix}
            <strong>AES-256-GCM</strong>
            {t.voiceNoteSuffix}
          </div>

          {voice.error && (
            <div style={{ fontSize: '12px', color: '#fca5a5' }}>⚠️ {voice.error}</div>
          )}
        </div>
      )}

      {props.connectedRelayCount === 0 && (
        <div
          class="open-room-banner"
          style={{ background: 'var(--danger-soft)', color: '#fecaca' }}
        >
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
            <div style={{ fontSize: '28px', marginBottom: '8px' }}>
              {snapshot.mode === 'private' ? '🔐' : snapshot.mode === 'random' ? '⚡' : '🌐'}
            </div>
            <strong>{t.emptyChatTitle}</strong>
            <p style={{ marginTop: '8px' }}>
              {snapshot.mode === 'private'
                ? t.emptyChatPrivate
                : snapshot.mode === 'random'
                  ? t.emptyChatRandom
                  : t.emptyChatPublic}
            </p>
          </div>
        ) : (
          snapshot.messages.map(renderMessage)
        )}

        {snapshot.incomingTransfers.map((tr) => (
          <div key={tr.fileId} class="msg-row other">
            <div class="msg-bubble" style={{ fontSize: '12.5px', color: 'var(--text-1)' }}>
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
              disabled={isSendingFile}
              onClick={() => fileInputRef.current?.click()}
              title={t.attachTitle}
            >
              {isSendingFile ? t.attachEncrypting : t.attachBtn}
            </button>

            {isPublic ? (
              <span class="pill pill-amber" title={t.fixed5mTitle}>
                {t.fixed5mPill}
              </span>
            ) : (
              <select
                class="select"
                style={{ width: 'auto', padding: '5px 8px', fontSize: '12px' }}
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

          <span style={{ fontSize: '11.5px', color: 'var(--text-2)' }}>{t.composerHint}</span>
        </div>

        <div class="composer-input-row">
          <textarea
            class="composer-textarea"
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            value={text}
            placeholder={snapshot.peerLeft ? t.composerPlaceholderLeft : t.composerPlaceholder}
            onInput={(e) => {
              const val = (e.target as HTMLTextAreaElement).value;
              setText(val);
              props.onTyping(val.trim().length > 0);
            }}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
          />
          <button
            type="submit"
            class="btn btn-primary"
            style={{ height: '42px', padding: '0 18px' }}
            disabled={!text.trim()}
          >
            {t.sendBtn}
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
