import { useId, useRef } from 'react';
import { Activity, Database, Globe, Radio, RefreshCw, ShieldCheck, X, Zap } from 'lucide-react';
import type { HealthResponse } from '@zark/shared';
import { useModalFocusAndEscape } from '../hooks/useModalFocusAndEscape';
import type { ConnectionState, PingSample } from '../hooks/useZarkRoom';
import { useI18n } from '../i18n';

interface DiagnosticsDrawerProps {
  open: boolean;
  onClose: () => void;
  connState: ConnectionState;
  transport: string;
  socketId: string | null;
  connectedClients: number;
  samples: PingSample[];
  health: HealthResponse | null;
  isBursting: boolean;
  onPing: () => void;
  onBurst: () => void;
  onRefreshHealth: () => void;
}

export function DiagnosticsDrawer({
  open,
  onClose,
  connState,
  transport,
  socketId,
  connectedClients,
  samples,
  health,
  isBursting,
  onPing,
  onBurst,
  onRefreshHealth,
}: DiagnosticsDrawerProps) {
  const { t } = useI18n();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useModalFocusAndEscape(open, dialogRef, onClose);

  if (!open) return null;

  const latestRtt = samples.length > 0 ? samples[samples.length - 1]!.rttMs : null;
  const avgRtt =
    samples.length > 0
      ? Number((samples.reduce((sum, s) => sum + s.rttMs, 0) / samples.length).toFixed(1))
      : null;
  const maxRtt = samples.length > 0 ? Math.max(...samples.map((s) => s.rttMs), 10) : 10;
  const isWebsocket = transport === 'websocket';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm zark-safe-all"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="zark-panel max-h-[90dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-3xl border-2 p-4 outline-none sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b-2 border-[var(--zark-border)] pb-4">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display flex items-center gap-2 text-lg font-bold text-[var(--zark-text)]"
            >
              <Activity className="h-5 w-5 shrink-0 text-[var(--zark-accent)]" />
              <span>{t.diagnostics.title}</span>
            </h2>
            <p className="mt-1 text-sm text-[var(--zark-text-muted)]">{t.diagnostics.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl"
            aria-label={t.diagnostics.close}
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Controls & transport */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-xs font-bold ${
                isWebsocket
                  ? 'border-[var(--zark-secondary)]/50 bg-[var(--zark-secondary-soft)] text-[var(--zark-text)]'
                  : 'border-[var(--zark-danger)]/50 bg-[var(--zark-danger-soft)] text-[var(--zark-danger)]'
              }`}
            >
              <Radio
                className={`h-3.5 w-3.5 ${
                  isWebsocket ? 'text-[var(--zark-secondary)]' : 'text-[var(--zark-danger)]'
                }`}
              />
              {t.diagnostics.transport}: {transport}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onPing}
                disabled={connState !== 'connected'}
                className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold disabled:opacity-40"
              >
                <Zap className="h-4 w-4 text-[var(--zark-accent)]" />
                {t.diagnostics.ping}
              </button>
              <button
                type="button"
                onClick={onBurst}
                disabled={connState !== 'connected' || isBursting}
                className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-extrabold disabled:opacity-40"
              >
                <RefreshCw className={`h-4 w-4 ${isBursting ? 'animate-spin' : ''}`} />
                {isBursting ? t.diagnostics.testing : t.diagnostics.burst}
              </button>
            </div>
          </div>

          {!isWebsocket && connState === 'connected' && (
            <div className="rounded-xl border-2 border-[var(--zark-danger)]/50 bg-[var(--zark-danger-soft)] p-3 text-sm font-medium text-[var(--zark-danger)]">
              {t.diagnostics.wsWarning}
            </div>
          )}

          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] p-3">
              <span className="text-xs font-semibold text-[var(--zark-text-muted)]">
                {t.diagnostics.latestRtt}
              </span>
              <p className="mt-1 font-mono text-lg font-bold text-[var(--zark-secondary)]">
                {latestRtt !== null ? `${latestRtt} ms` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] p-3">
              <span className="text-xs font-semibold text-[var(--zark-text-muted)]">
                {t.diagnostics.averageRtt}
              </span>
              <p className="mt-1 font-mono text-lg font-bold text-[var(--zark-text)]">
                {avgRtt !== null ? `${avgRtt} ms` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] p-3">
              <span className="text-xs font-semibold text-[var(--zark-text-muted)]">
                {t.diagnostics.liveDevices}
              </span>
              <p className="mt-1 font-mono text-lg font-bold text-[var(--zark-secondary)]">
                {connectedClients}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] p-3">
              <span className="text-xs font-semibold text-[var(--zark-text-muted)]">
                {t.diagnostics.activeRooms}
              </span>
              <p className="mt-1 font-mono text-lg font-bold text-[var(--zark-accent)]">
                {health?.activeRooms ?? 0}
              </p>
            </div>
          </div>

          {/* Sparkline */}
          <div className="rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/80 p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-[var(--zark-text-muted)]">
              <span>{samples.length}/20</span>
              <span className="font-mono">{socketId ? socketId.slice(0, 12) : '—'}</span>
            </div>
            <div className="flex h-16 items-end gap-1.5">
              {samples.length === 0 ? (
                <div className="flex h-full w-full items-center justify-center text-xs font-medium text-[var(--zark-text-muted)]">
                  {t.diagnostics.waitingEcho}
                </div>
              ) : (
                samples.map((s) => {
                  const pct = Math.max(15, Math.min(100, (s.rttMs / maxRtt) * 100));
                  return (
                    <div
                      key={s.seq}
                      title={`#${s.seq} · ${s.rttMs} ms (${s.transport})`}
                      className="flex flex-1 items-end"
                      style={{ height: '100%' }}
                    >
                      <div
                        className="w-full rounded-t"
                        style={{
                          height: `${pct}%`,
                          background:
                            'linear-gradient(to top, var(--zark-secondary-soft), var(--zark-secondary))',
                        }}
                      />
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Proxy & DB */}
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-sm font-bold text-[var(--zark-text)]">
                <ShieldCheck className="h-4 w-4 text-[var(--zark-secondary)]" />
                {t.ux.serverAndProxy}
              </span>
              <button
                type="button"
                onClick={onRefreshHealth}
                aria-label={t.ux.refreshDiagnostics}
                title={t.ux.refreshDiagnostics}
                className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3 py-2.5">
                <span className="flex items-center gap-1.5 text-[var(--zark-text-muted)]">
                  <Database className="h-3.5 w-3.5 shrink-0 text-[var(--zark-accent)]" />
                  {t.diagnostics.sqliteStatus}
                </span>
                <span className="font-mono font-bold text-[var(--zark-secondary)]">
                  {health ? `v${health.db.schemaVersion}` : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3 py-2.5">
                <span className="text-[var(--zark-text-muted)]">{t.diagnostics.trustProxy}</span>
                <span className="font-mono font-semibold text-[var(--zark-text)]">
                  {health ? String(health.proxy.trustProxy) : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3 py-2.5">
                <span className="flex items-center gap-1.5 text-[var(--zark-text-muted)]">
                  <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--zark-secondary)]" />
                  {t.diagnostics.publicUrl}
                </span>
                <span className="max-w-[160px] truncate font-mono font-semibold text-[var(--zark-text)]">
                  {health?.proxy.publicUrl ?? '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3 py-2.5">
                <span className="text-[var(--zark-text-muted)]">
                  {t.diagnostics.detectedOrigin}
                </span>
                <span className="max-w-[160px] truncate font-mono font-semibold text-[var(--zark-accent)]">
                  {health?.proxy.detectedOrigin ?? '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
