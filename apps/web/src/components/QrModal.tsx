import { useState } from 'react';
import { Check, Copy, QrCode, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';

interface QrModalProps {
  open: boolean;
  code: string;
  joinUrl: string;
  onClose: () => void;
}

export function QrModal({ open, code, joinUrl, onClose }: QrModalProps) {
  const { t } = useI18n();
  const { play } = useSound();
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      play('tap');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="zark-panel w-full max-w-md rounded-3xl border-2 p-6 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="font-display flex items-center gap-2 text-lg font-bold text-[var(--zark-text)]">
            <QrCode className="h-5 w-5 text-[var(--zark-accent)]" />
            {t.qrModal.title}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile btn-tactile-surface flex h-12 w-12 items-center justify-center rounded-2xl"
            aria-label={t.qrModal.close}
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <p className="mt-2 text-left text-sm font-medium text-[var(--zark-text-muted)]">
          {t.qrModal.subtitle}
        </p>

        <div className="mx-auto mt-5 inline-flex rounded-3xl border-4 border-[var(--zark-accent)] bg-white p-4 shadow-xl">
          <QRCodeSVG value={joinUrl} size={220} level="M" bgColor="#ffffff" fgColor="#1c140f" />
        </div>

        <div className="mt-5 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-4 py-3.5">
          <div className="text-xs font-extrabold uppercase tracking-widest text-[var(--zark-text-muted)]">
            {t.lobby.roomCodeLabel}
          </div>
          <div className="font-display mt-1 text-3xl font-bold tracking-[0.14em] text-[var(--zark-accent)]">
            {code}
          </div>
          <div className="mt-1 truncate font-mono text-xs text-[var(--zark-text-muted)]">
            {joinUrl}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="btn-tactile btn-tactile-gold mt-4 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-base font-extrabold"
        >
          {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
          {copied ? t.qrModal.copied : t.qrModal.copyLink}
        </button>
      </div>
    </div>
  );
}
