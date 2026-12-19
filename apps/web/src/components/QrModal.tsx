import { useEffect, useId, useRef, useState } from 'react';
import { Check, Copy, Hash, QrCode, Share2, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useModalFocusAndEscape } from '../hooks/useModalFocusAndEscape';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { copyTextWithFallback, shareRoomInvite } from '../utils/shareInvite';

interface QrModalProps {
  open: boolean;
  code: string;
  joinUrl: string;
  onClose: () => void;
  readOnlyTv?: boolean;
}

type FeedbackKind = 'link' | 'code' | 'failed' | null;

export function QrModal({ open, code, joinUrl, onClose, readOnlyTv = false }: QrModalProps) {
  const { t } = useI18n();
  const { play } = useSound();
  const [feedback, setFeedback] = useState<FeedbackKind>(null);
  const timerRef = useRef<number | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();

  const clearFeedbackTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useModalFocusAndEscape(open, dialogRef, onClose);

  useEffect(() => {
    if (!open) {
      clearFeedbackTimer();
      setFeedback(null);
      return;
    }
    return () => {
      clearFeedbackTimer();
    };
  }, [open]);

  if (!open) return null;

  const showTemporaryFeedback = (kind: FeedbackKind) => {
    clearFeedbackTimer();
    setFeedback(kind);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setFeedback(null);
    }, 2400);
  };

  const handleShareInvite = async () => {
    const result = await shareRoomInvite({
      title: t.ux.shareRoomTitle,
      text: `${t.ux.shareRoomText} ${code}`,
      url: joinUrl,
    });
    if (result === 'shared') {
      play('tap');
    } else if (result === 'copied') {
      play('tap');
      showTemporaryFeedback('link');
    } else if (result === 'failed') {
      showTemporaryFeedback('failed');
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyTextWithFallback(joinUrl);
    if (ok) {
      play('tap');
      showTemporaryFeedback('link');
    } else {
      showTemporaryFeedback('failed');
    }
  };

  const handleCopyCode = async () => {
    const ok = await copyTextWithFallback(code);
    if (ok) {
      play('tap');
      showTemporaryFeedback('code');
    } else {
      showTemporaryFeedback('failed');
    }
  };

  const feedbackText =
    feedback === 'link'
      ? t.ux.linkCopied
      : feedback === 'code'
        ? t.ux.codeCopied
        : feedback === 'failed'
          ? t.ux.copyFailed
          : '';

  return (
    <div
      data-tv-overlay={readOnlyTv ? 'qr' : undefined}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md zark-safe-all"
      onClick={readOnlyTv ? undefined : onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`zark-panel max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-3xl border-2 p-4 text-center outline-none sm:p-6 zark-landscape-modal ${
          readOnlyTv ? 'max-w-2xl' : 'max-w-md sm:max-w-lg lg:max-w-xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id={titleId}
            className={`font-display flex min-w-0 items-center gap-2 text-left font-bold leading-snug text-[var(--zark-text)] ${
              readOnlyTv ? 'text-2xl' : 'text-lg'
            }`}
          >
            <QrCode className="h-6 w-6 shrink-0 text-[var(--zark-accent)]" />
            <span className="min-w-0">{t.qrModal.title}</span>
          </h2>
          {!readOnlyTv && (
            <button
              type="button"
              onClick={onClose}
              className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl"
              aria-label={t.qrModal.close}
            >
              <X className="h-6 w-6" />
            </button>
          )}
        </div>

        <p className="mt-2 text-left text-sm font-medium text-[var(--zark-text-muted)] zark-landscape-compact-hide">
          {t.qrModal.subtitle}
        </p>

        <div className="mt-4 flex flex-col items-center gap-4 zark-landscape-row">
          <div className="inline-flex shrink-0 rounded-3xl border-4 border-[var(--zark-accent)] bg-white p-3 shadow-xl sm:p-4">
            <QRCodeSVG
              value={joinUrl}
              size={320}
              level="M"
              bgColor="#ffffff"
              fgColor="#1c140f"
              className="h-[208px] w-[208px] max-w-full sm:h-[260px] sm:w-[260px] lg:h-[320px] lg:w-[320px] zark-landscape-qr"
              role="img"
              aria-label={code}
            />
          </div>

          <div className="w-full min-w-0 flex-1">
            <div className="rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-4 py-3.5">
              <div className="text-xs font-extrabold uppercase tracking-widest text-[var(--zark-text-muted)]">
                {t.lobby.roomCodeLabel}
              </div>
              <div
                className={`font-display mt-1 select-all break-words font-bold leading-tight tracking-[0.08em] text-[var(--zark-accent)] sm:tracking-[0.12em] ${
                  readOnlyTv ? 'text-[clamp(2rem,4vw,3rem)]' : 'text-[clamp(1.35rem,5.5vw,2.25rem)]'
                }`}
              >
                {code}
              </div>
              <div className="mt-2 select-all break-all rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-3 py-2 font-mono text-sm font-semibold text-[var(--zark-text)]">
                {joinUrl}
              </div>
            </div>

            {readOnlyTv ? (
              <p className="mt-4 rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/70 px-4 py-2.5 text-sm font-bold text-[var(--zark-text-muted)]">
                {t.ux.tvCloseFromPhoneHint}
              </p>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleShareInvite()}
                  className="btn-tactile btn-tactile-gold mt-3.5 inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-base font-extrabold"
                >
                  <Share2 className="h-5 w-5 shrink-0" />
                  <span>{t.ux.shareInvite}</span>
                </button>

                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl px-3 py-2 text-sm font-extrabold"
                  >
                    {feedback === 'link' ? (
                      <Check className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]" />
                    ) : (
                      <Copy className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" />
                    )}
                    <span className="truncate">
                      {feedback === 'link' ? t.ux.linkCopied : t.qrModal.copyLink}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl px-3 py-2 text-sm font-extrabold"
                  >
                    {feedback === 'code' ? (
                      <Check className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]" />
                    ) : (
                      <Hash className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" />
                    )}
                    <span className="truncate">
                      {feedback === 'code' ? t.ux.codeCopied : t.ux.copyCode}
                    </span>
                  </button>
                </div>

                <div
                  aria-live="polite"
                  className={`mt-2 min-h-[1.25rem] text-xs font-bold ${
                    feedback === 'failed'
                      ? 'text-[var(--zark-danger)]'
                      : 'text-[var(--zark-secondary)]'
                  }`}
                >
                  {feedbackText}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
