import { useEffect, useRef, useState } from 'preact/hooks';
import type { ChatMessage, RoomSnapshot } from '../network/roomEngine';
import { prepareOutgoingFile } from '../protocol/media';
import { MAX_FILE_BYTES, MAX_MESSAGE_LENGTH, TTL_OPTIONS, type TtlOption } from '../protocol/types';

interface ChatViewProps {
  snapshot: RoomSnapshot;
  connectedRelayCount: number;
  totalRelayCount: number;
  onSendText: (text: string, ttl: TtlOption) => Promise<void>;
  onSendFile: (file: File, ttl: TtlOption) => Promise<void>;
  onTyping: (isTyping: boolean) => void;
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
  return '⏱ 10 dk';
}

export function ChatView(props: ChatViewProps) {
  const { snapshot } = props;
  const [text, setText] = useState('');
  const [ttl, setTtl] = useState<TtlOption>(0);
  const [now, setNow] = useState(Date.now());
  const [isSendingFile, setIsSendingFile] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
          ⚠️ <strong>Açık Oda:</strong> Bu oda adını bilen herkes mesajları okuyabilir. Özel ve
          gizli görüşmeler için <strong>Özel Şifreli Oda</strong> oluşturun.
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
