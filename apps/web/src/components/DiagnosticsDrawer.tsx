import { Activity, Database, Globe, Radio, RefreshCw, ShieldCheck, X, Zap } from 'lucide-react';
import type { HealthResponse } from '@zark/shared';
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="zark-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border-2 p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b-2 border-[var(--zark-border)] pb-4">
          <div>
            <h2 className="font-display flex items-center gap-2 text-lg font-bold text-[var(--zark-text)]">
              <Activity className="h-5 w-5 text-[var(--zark-accent)]" />
              {t.diagnostics.title}
            </h2>
            <p className="mt-1 text-sm text-[var(--zark-text-muted)]">{t.diagnostics.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile btn-tactile-surface flex h-12 w-12 items-center justify-center rounded-2xl"
            aria-label={t.diagnostics.close}
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Controls & transport */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                isWebsocket
                  ? 'border-cyan-400/30 bg-cyan-500/10 text-cyan-300'
                  : 'border-rose-400/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              {t.diagnostics.transport}: {transport}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onPing}
                disabled={connState !== 'connected'}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 disabled:opacity-40"
              >
                <Zap className="h-3.5 w-3.5 text-cyan-400" />
                {t.diagnostics.ping}
              </button>
              <button
                type="button"
                onClick={onBurst}
                disabled={connState !== 'connected' || isBursting}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-40"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isBursting ? 'animate-spin' : ''}`} />
                {isBursting ? t.diagnostics.testing : t.diagnostics.burst}
              </button>
            </div>
          </div>

          {!isWebsocket && connState === 'connected' && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              {t.diagnostics.wsWarning}
            </div>
          )}

          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <span className="text-[11px] text-slate-400">{t.diagnostics.latestRtt}</span>
              <p className="mt-1 font-mono text-lg font-semibold text-cyan-300">
                {latestRtt !== null ? `${latestRtt} ms` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <span className="text-[11px] text-slate-400">{t.diagnostics.averageRtt}</span>
              <p className="mt-1 font-mono text-lg font-semibold text-violet-300">
                {avgRtt !== null ? `${avgRtt} ms` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <span className="text-[11px] text-slate-400">{t.diagnostics.liveDevices}</span>
              <p className="mt-1 font-mono text-lg font-semibold text-emerald-300">
                {connectedClients}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <span className="text-[11px] text-slate-400">{t.diagnostics.activeRooms}</span>
              <p className="mt-1 font-mono text-lg font-semibold text-amber-300">
                {health?.activeRooms ?? 0}
              </p>
            </div>
          </div>

          {/* Sparkline */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5">
            <div className="mb-2 flex items-center justify-between text-[11px] text-slate-500">
              <span>{samples.length}/20</span>
              <span className="font-mono">{socketId ? socketId.slice(0, 12) : '—'}</span>
            </div>
            <div className="flex h-16 items-end gap-1.5">
              {samples.length === 0 ? (
                <div className="flex h-full w-full items-center justify-center text-xs text-slate-500">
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
                        className="w-full rounded-t bg-gradient-to-t from-cyan-500/40 to-cyan-300"
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Proxy & DB */}
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-medium text-slate-300">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Server & Proxy
              </span>
              <button
                type="button"
                onClick={onRefreshHealth}
                className="rounded-lg border border-slate-800 bg-slate-900 p-1 text-slate-400 hover:text-white"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2">
                <span className="flex items-center gap-1.5 text-slate-400">
                  <Database className="h-3.5 w-3.5 text-violet-400" />
                  {t.diagnostics.sqliteStatus}
                </span>
                <span className="font-mono text-emerald-300">
                  {health ? `v${health.db.schemaVersion}` : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2">
                <span className="text-slate-400">{t.diagnostics.trustProxy}</span>
                <span className="font-mono text-slate-200">
                  {health ? String(health.proxy.trustProxy) : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2">
                <span className="flex items-center gap-1.5 text-slate-400">
                  <Globe className="h-3.5 w-3.5 text-cyan-400" />
                  {t.diagnostics.publicUrl}
                </span>
                <span className="max-w-[150px] truncate font-mono text-slate-200">
                  {health?.proxy.publicUrl ?? '—'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-3 py-2">
                <span className="text-slate-400">{t.diagnostics.detectedOrigin}</span>
                <span className="max-w-[150px] truncate font-mono text-cyan-300">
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
