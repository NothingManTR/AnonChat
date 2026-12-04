import { useEffect, useState } from 'preact/hooks';
import QRCode from 'qrcode';
import type { Translations } from '../i18n/translations';
import type { RelayStatus } from '../network/transport';
import { runPrivacyAudit } from '../privacy/audit';
import { IconCopy, IconExternal, IconEye, IconEyeOff, IconX } from './Icons';

interface InviteModalProps {
  t: Translations;
  inviteUrl: string;
  isPublic: boolean;
  hasPassphrase: boolean;
  hashHidden: boolean;
  onToggleHideHash: () => void;
  onCopy: () => void;
  onClose: () => void;
}

export function InviteModal(props: InviteModalProps) {
  const { t } = props;
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(props.inviteUrl, {
      width: 210,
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
          <h2>{props.isPublic ? t.inviteModalPublicTitle : t.inviteModalPrivateTitle}</h2>
          <button type="button" class="btn btn-sm btn-ghost btn-icon" onClick={props.onClose}>
            <IconX size={15} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: '13px', color: 'var(--ink-muted)', lineHeight: 1.5 }}>
          {props.isPublic ? t.inviteModalPublicDesc : t.inviteModalPrivateDesc}
        </p>

        {props.hasPassphrase && <div class="callout callout-warn">{t.inviteModalPassWarn}</div>}

        {qrDataUrl && (
          <div class="qr-frame">
            <img src={qrDataUrl} alt="Room Invite QR Code" />
          </div>
        )}

        <div class="mono-box">{props.inviteUrl}</div>

        <div class="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <button type="button" class="btn btn-primary" onClick={props.onCopy}>
            <IconCopy size={14} />
            {t.copyInviteBtn}
          </button>

          {!props.isPublic && (
            <button type="button" class="btn btn-sm" onClick={props.onToggleHideHash}>
              {props.hashHidden ? <IconEye size={13} /> : <IconEyeOff size={13} />}
              {props.hashHidden ? t.showHashBtn : t.hideHashBtn}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface SasModalProps {
  t: Translations;
  emojis: string[];
  hex: string;
  roomTagShort: string;
  onClose: () => void;
}

export function SasModal(props: SasModalProps) {
  const { t } = props;
  return (
    <div class="modal-backdrop" onClick={props.onClose}>
      <div class="modal-box" onClick={(e) => e.stopPropagation()}>
        <div class="modal-head">
          <h2>{t.sasModalTitle}</h2>
          <button type="button" class="btn btn-sm btn-ghost btn-icon" onClick={props.onClose}>
            <IconX size={15} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: '13px', color: 'var(--ink-muted)', lineHeight: 1.5 }}>
          {t.sasModalDesc}
        </p>

        <div class="sas-big">
          <div class="sas-big-emojis">{props.emojis.join(' ')}</div>
          <div class="sas-big-hex">{props.hex}</div>
          <div style={{ fontSize: '11.5px', color: 'var(--ink-subtle)', marginTop: '8px' }}>
            {t.sasOpaqueTag} <code>{props.roomTagShort}…</code>
          </div>
        </div>
      </div>
    </div>
  );
}

interface RelayAuditModalProps {
  t: Translations;
  relays: RelayStatus[];
  onAddRelay: (url: string) => void;
  onRemoveRelay: (url: string) => void;
  onClose: () => void;
}

export function RelayAuditModal(props: RelayAuditModalProps) {
  const { t } = props;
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
      setError(err instanceof Error ? err.message : t.addRelayError);
    }
  };

  return (
    <div class="modal-backdrop" onClick={props.onClose}>
      <div class="modal-box" onClick={(e) => e.stopPropagation()}>
        <div class="modal-head">
          <h2>{t.relayModalTitle}</h2>
          <button type="button" class="btn btn-sm btn-ghost btn-icon" onClick={props.onClose}>
            <IconX size={15} />
          </button>
        </div>

        <div>
          <div class="field-label" style={{ marginBottom: '8px' }}>
            {t.auditHeading}
          </div>
          <div class="audit-grid">
            <div class="audit-stat">
              <span>localStorage</span>
              <strong>{t.auditItems(audit.localStorageItems)}</strong>
            </div>
            <div class="audit-stat">
              <span>sessionStorage</span>
              <strong>{t.auditItems(audit.sessionStorageItems)}</strong>
            </div>
            <div class="audit-stat">
              <span>{t.auditCookies}</span>
              <strong>{t.auditBytes(audit.cookieBytes)}</strong>
            </div>
            <div class="audit-stat">
              <span>{t.auditReferrer}</span>
              <strong>{audit.referrerPolicy}</strong>
            </div>
          </div>
        </div>

        <div>
          <div class="field-label" style={{ marginBottom: '8px' }}>
            {t.relaysHeading}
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
                    class="mono"
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {r.url}
                  </span>
                </div>
                <div class="row">
                  <span class="mono" style={{ color: 'var(--ink-subtle)' }}>
                    {r.state === 'connected' && r.latencyMs !== null
                      ? `${r.latencyMs}ms`
                      : r.state}
                  </span>
                  {props.relays.length > 1 && (
                    <button
                      type="button"
                      class="btn btn-sm btn-ghost btn-icon"
                      onClick={() => props.onRemoveRelay(r.url)}
                      title={t.removeRelayTitle}
                    >
                      <IconX size={13} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <form class="field-group" onSubmit={handleAdd}>
          <label class="field-label" htmlFor="custom-relay">
            {t.addRelayLabel}
          </label>
          <div class="row">
            <input
              id="custom-relay"
              class="input mono"
              type="url"
              value={customUrl}
              onInput={(e) => setCustomUrl((e.target as HTMLInputElement).value)}
              placeholder={t.addRelayPlaceholder}
            />
            <button type="submit" class="btn" disabled={!customUrl.trim()}>
              {t.addRelayBtn}
            </button>
          </div>
          {error && <span style={{ fontSize: '12px', color: '#fca5a5' }}>{error}</span>}
        </form>
      </div>
    </div>
  );
}

interface SecurityModelModalProps {
  t: Translations;
  onClose: () => void;
}

export function SecurityModelModal(props: SecurityModelModalProps) {
  const { t } = props;
  return (
    <div class="modal-backdrop" onClick={props.onClose}>
      <div class="modal-box" onClick={(e) => e.stopPropagation()}>
        <div class="modal-head">
          <h2>{t.secModalTitle}</h2>
          <button type="button" class="btn btn-sm btn-ghost btn-icon" onClick={props.onClose}>
            <IconX size={15} />
          </button>
        </div>

        <div>
          <div class="field-label" style={{ marginBottom: '6px' }}>
            {t.secGuaranteesHeading}
          </div>
          <ul class="ok-list">
            <li>
              <strong>{t.secBullet1Title}</strong> {t.secBullet1Body}
            </li>
            <li>
              <strong>{t.secBullet2Title}</strong> {t.secBullet2Body}
            </li>
            <li>
              <strong>{t.secBullet3Title}</strong> {t.secBullet3Body}
            </li>
            <li>
              <strong>{t.secBullet4Title}</strong> {t.secBullet4Body}
            </li>
          </ul>
        </div>

        <div class="callout callout-warn">
          <strong>{t.secLimitsTitle}</strong>
          <div>
            {t.secLimit1}
            <br />
            {t.secLimit2}
          </div>
        </div>

        <div class="callout">
          <strong>{t.secPrTitle}</strong>
          <span>{t.secPrBody}</span>
          <div>
            <a
              class="btn btn-sm btn-primary"
              style={{ textDecoration: 'none' }}
              href="https://github.com/NothingManTR/AnonChat/pulls"
              target="_blank"
              rel="noopener noreferrer"
            >
              <IconExternal size={13} />
              {t.secPrBtn}
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
