import { useState } from 'react';
import { Check, Copy, QrCode, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useI18n } from '../i18n';

interface QrModalProps {
  open: boolean;
  code: string;
  joinUrl: string;
  onClose: () => void;
}

export function QrModal({ open, code, joinUrl, onClose }: QrModalProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-950 p-6 text-center shadow-[0_0_60px_rgba(34,211,238,0.14)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <QrCode className="h-4 w-4 text-cyan-400" />
            {t.qrModal.title}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:text-white"
            aria-label={t.qrModal.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-left text-xs text-slate-400">{t.qrModal.subtitle}</p>

        <div className="mx-auto mt-5 inline-flex rounded-2xl border border-cyan-400/30 bg-white p-4 shadow-[0_0_32px_rgba(34,211,238,0.2)]">
          <QRCodeSVG value={joinUrl} size={210} level="M" bgColor="#ffffff" fgColor="#080b12" />
        </div>

        <div className="mt-5 rounded-2xl border border-slate-800 bg-slate-900/80 px-4 py-3">
          <div className="text-[11px] uppercase tracking-widest text-slate-400">
            {t.lobby.roomCodeLabel}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tracking-[0.16em] text-cyan-300">
            {code}
          </div>
          <div className="mt-1 truncate font-mono text-[11px] text-slate-500">{joinUrl}</div>
        </div>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2.5 text-sm font-medium text-cyan-200 transition hover:bg-cyan-500/25"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
          {copied ? t.qrModal.copied : t.qrModal.copyLink}
        </button>
      </div>
    </div>
  );
}
