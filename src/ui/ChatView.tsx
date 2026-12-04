import { useEffect, useRef, useState } from 'preact/hooks';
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

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`;
  return `${(size / 1024).toFixed(1)} KB`;
}

function ttlLabel(ttl: TtlOption): string {
  if (ttl === 0) return 'Süre: Oturum';
  if (ttl === 30) return '⏱ 30 sn';
  if (ttl === 120) return '⏱ 2 dk';
  if (ttl === 300) return '⏱ 5 dk';
  return '⏱ 10 dk';
}

export function ChatView(props: ChatViewProps) {
  const { snapshot, voice } = props;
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

  // Sync default TTL when switching room mode
  useEffect(() => {
    setTtl(snapshot.mode === 'public' ? PUBLIC_ROOM_FIXED_TTL : 0);
  }, [snapshot.mode]);

  // Tick every second to smoothly update TTL countdowns
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Auto-scroll to bottom on new messages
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
      // Quick pre-validation before handing off
      if (!file.type.startsWith('image/') && file.size > MAX_FILE_BYTES) {
        throw new Error(`Dosya boyutu ${Math.round(MAX_FILE_BYTES / 1024)} KB sınırını aşıyor.`);
      }
      await props.onSendFile(file, ttl);
    } catch (err) {
      props.onToast(err instanceof Error ? err.message : 'Dosya gönderilemedi', true);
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
          <strong>{msg.isSelf ? `${msg.senderName} (Sen)` : msg.senderName}</strong>
          <span>{formatTime(msg.ts)}</span>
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
                    {msg.attachment.exifStripped ? ' · EXIF temizlendi' : ' · RAM içi E2EE'}
                  </div>
                </div>
                {msg.attachment.objectUrl && (
                  <a
                    class="btn btn-sm"
                    href={msg.attachment.objectUrl}
                    download={msg.attachment.name}
                  >
                    İndir
                  </a>
                )}
              </div>
            </div>
          )}

          {remainingMs !== null && (
            <div class="ttl-bar-wrap">
              <span>🔥 {Math.ceil(remainingMs / 1000)} sn</span>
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
          {snapshot.mode === 'private' && <span class="pill pill-green">🔒 Özel E2EE</span>}
          {snapshot.mode === 'random' && <span class="pill pill-blue">🎲 1-1 ECDH</span>}
          {snapshot.mode === 'public' && <span class="pill pill-amber">🌐 Açık Oda</span>}

          <h2 class="chat-room-title">{snapshot.label}</h2>

          <span class="pill" title="Aktif katılımcı sayısı (15 sn geçici nabız)">
            <span class={`dot ${onlineCount > 1 ? 'dot-green' : 'dot-amber'}`} />
            {onlineCount} kişi
          </span>

          <button
            type="button"
            class="sas-chip"
            onClick={props.onOpenSas}
            title="Güvenlik Kodu (SAS) doğrulamasını aç"
          >
            {snapshot.sasDisplay}
          </button>
        </div>

        <div class="chat-header-actions">
          <button
            type="button"
            class={`btn btn-sm ${voice.joined ? 'btn-primary' : snapshot.voicePeers.length > 0 ? 'btn-blue' : ''}`}
            onClick={() => setVoiceBarOpen((open) => !open)}
            title="Geçici sesli sohbet (WebRTC Audio — kayıt yok)"
          >
            {voice.joined
              ? `🎙️ Sesli (${voice.participants.length})`
              : snapshot.voicePeers.length > 0
                ? `🎙️ Sesli (${snapshot.voicePeers.length})`
                : '🎙️ Sesli'}
          </button>

          {props.onOpenInvite && (
            <button type="button" class="btn btn-sm btn-primary" onClick={props.onOpenInvite}>
              🔗 Davet &amp; QR
            </button>
          )}

          {props.onNextRandomMatch && (
            <button type="button" class="btn btn-sm btn-blue" onClick={props.onNextRandomMatch}>
              ⏭ Geç / Yeni Eşleşme
            </button>
          )}

          <button type="button" class="btn btn-sm" onClick={props.onLeave}>
            ← Çık
          </button>
        </div>
      </header>

      {snapshot.mode === 'public' && (
        <div class="open-room-banner">
          ⚠️ <strong>Açık Oda:</strong> Bu oda adını bilen herkes mesajları okuyabilir.{' '}
          <strong>⏱️ Otomatik Geçmiş Temizliği:</strong> Genel odalardaki tüm mesajlar ve dosyalar
          herkes için sabit <strong>5 dk</strong> sonunda bellekten otomatik silinir.
        </div>
      )}

      {(voiceBarOpen || voice.joined || snapshot.voicePeers.length > 0) && (
        <div class={`voice-bar ${voice.joined ? 'voice-active' : ''}`}>
          <div class="voice-bar-top">
            {voice.joined ? (
              <>
                <div class="voice-participants">
                  <span class="pill pill-green">🎙️ Sesli Sohbet Aktif</span>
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
                      {p.isSelf ? `${p.name} (Sen)` : p.name}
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
                    {voice.muted ? '🔇 Mikrofon Kapalı' : '🎙️ Sustur'}
                  </button>
                  <button
                    type="button"
                    class={`btn btn-sm ${voice.deafened ? 'btn-danger' : ''}`}
                    onClick={props.onToggleDeafen}
                  >
                    {voice.deafened ? '🔇 Ses Kapalı' : '🔊 Hoparlör'}
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-danger"
                    onClick={() => void props.onLeaveVoice()}
                  >
                    📞 Ayrıl
                  </button>
                </div>
              </>
            ) : (
              <>
                <div class="voice-participants">
                  <strong style={{ fontSize: '13px' }}>🎙️ Geçici Sesli Sohbet</strong>
                  {snapshot.voicePeers.length > 0 ? (
                    snapshot.voicePeers.map((vp) => (
                      <span key={vp.pubkey} class="voice-chip">
                        <span class="dot dot-green" />
                        {vp.name} {vp.muted ? '🔇' : '🎙️'}
                      </span>
                    ))
                  ) : (
                    <span style={{ fontSize: '12.5px', color: 'var(--text-1)' }}>
                      Kayıtsız · DTLS-SRTP şifreli WebRTC ses kanalı
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  class="btn btn-sm btn-primary"
                  disabled={voice.joining}
                  onClick={() => void props.onJoinVoice()}
                >
                  {voice.joining ? '⏳ Mikrofon açılıyor...' : '🎙️ Sesliye Katıl'}
                </button>
              </>
            )}
          </div>

          <div class="voice-note">
            ℹ️ Sesli sinyalleme odanın <strong>AES-256-GCM</strong> anahtarıyla şifrelenir ve kayıt
            tutulmaz. WebRTC P2P doğası gereği yalnızca sesli aramaya katılan eşler ağ düzeyinde
            birbirinin IP adresini görebilir (VPN önerilir).
          </div>

          {voice.error && (
            <div style={{ fontSize: '12px', color: '#fca5a5' }}>⚠️ {voice.error}</div>
          )}
        </div>
      )}

      {props.connectedRelayCount === 0 && (
        <div class="open-room-banner" style={{ background: 'var(--danger-soft)', color: '#fecaca' }}>
          📡 Relay bağlantısı kuruluyor (0/{props.totalRelayCount})... Mesajların iletilmesi için
          en az 1 relay&apos;in bağlanması bekleniyor.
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
            <strong>Sohbet hazır — hiçbir mesaj kaydedilmez.</strong>
            <p style={{ marginTop: '8px' }}>
              {snapshot.mode === 'private'
                ? 'Davet & QR butonundan linki paylaş. Linkteki #r= anahtarı sunucuya asla gönderilmez.'
                : snapshot.mode === 'random'
                  ? 'Karşındaki anonim kullanıcıyla taze ECDH P-256 anahtarı kuruldu. İlk mesajı yazabilirsin!'
                  : 'Bu odada aktif olan herkesle gerçek zamanlı ve iz bırakmadan sohbet edebilirsin.'}
            </p>
          </div>
        ) : (
          snapshot.messages.map(renderMessage)
        )}

        {snapshot.incomingTransfers.map((tr) => (
          <div key={tr.fileId} class="msg-row other">
            <div class="msg-bubble" style={{ fontSize: '12.5px', color: 'var(--text-1)' }}>
              📥 <strong>{tr.senderName}</strong> gönderiyor: {tr.name} (%
              {Math.round(tr.progress * 100)})
            </div>
          </div>
        ))}
      </div>

      <div class="typing-bar">
        {snapshot.typingNames.length > 0 && (
          <span>✍️ {snapshot.typingNames.join(', ')} yazıyor...</span>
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
              title="Görsel (EXIF otomatik silinir) veya 512 KB'a kadar geçici dosya paylaş"
            >
              {isSendingFile ? '⏳ Şifreleniyor...' : '📎 Görsel / Dosya'}
            </button>

            {isPublic ? (
              <span
                class="pill pill-amber"
                title="Genel odalarda tüm mesajlar ve dosyalar herkes için sabit 5 dakika sonunda otomatik silinir"
              >
                ⏱️ Sabit: 5 dk
              </span>
            ) : (
              <select
                class="select"
                style={{ width: 'auto', padding: '5px 8px', fontSize: '12px' }}
                value={ttl}
                onChange={(e) => setTtl(Number((e.target as HTMLSelectElement).value) as TtlOption)}
                aria-label="Mesaj kendi kendini imha süresi"
              >
                {TTL_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {ttlLabel(opt)}
                  </option>
                ))}
              </select>
            )}
          </div>

          <span style={{ fontSize: '11.5px', color: 'var(--text-2)' }}>
            Görsel yapıştır (Ctrl+V) veya sürükle · Maks. 512 KB · EXIF temizlenir
          </span>
        </div>

        <div class="composer-input-row">
          <textarea
            class="composer-textarea"
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            value={text}
            placeholder={
              snapshot.peerLeft
                ? 'Karşı taraf ayrıldı. Yeni biriyle eşleşebilirsin...'
                : 'Şifreli mesaj yaz... (Enter gönderir)'
            }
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
            Gönder
          </button>
        </div>
      </form>

      {lightboxUrl && (
        <div class="modal-backdrop" onClick={() => setLightboxUrl(null)}>
          <img class="lightbox-img" src={lightboxUrl} alt="Tam ekran görsel" />
        </div>
      )}
    </section>
  );
}

export { prepareOutgoingFile };
