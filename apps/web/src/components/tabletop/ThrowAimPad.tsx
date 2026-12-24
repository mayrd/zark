import {
  getSeatAccent,
  type PublicCommunityCard,
  type RoomPlayer,
  type TableEdge,
  type TableZoneDef,
} from '@zark/shared';
import { useI18n } from '../../i18n';
import type { ResolvedAim } from './throwAiming';

export interface ThrowAimPadProps {
  zones: readonly TableZoneDef[];
  communityCards: readonly PublicCommunityCard[];
  seatedPlayers: readonly RoomPlayer[];
  currentPlayerId: string | null;
  accentId: string;
  aim: ResolvedAim;
  ready: boolean;
  cardCount: number;
}

const EDGE_MARKER_POS: Record<TableEdge, string> = {
  north: 'top-1 left-1/2 -translate-x-1/2',
  south: 'bottom-1 left-1/2 -translate-x-1/2',
  west: 'left-1 top-1/2 -translate-y-1/2',
  east: 'right-1 top-1/2 -translate-y-1/2',
};

export function ThrowAimPad({
  zones,
  communityCards,
  seatedPlayers,
  currentPlayerId,
  accentId,
  aim,
  ready,
  cardCount,
}: ThrowAimPadProps) {
  const { t } = useI18n();
  const accent = getSeatAccent(accentId);
  const drawZone = zones.find((z) => z.kind === 'draw');
  const drawX = drawZone?.x ?? 0.24;
  const drawY = drawZone?.y ?? 0.5;

  // Compact mini-card silhouettes: collapse draw pile stack into 1 marker + up to 24 others
  let drawStackAdded = false;
  const miniCards: { id: string; x: number; y: number; faceUp: boolean; isStack: boolean }[] = [];
  for (let i = communityCards.length - 1; i >= 0; i--) {
    const card = communityCards[i]!;
    const inDrawStack = !card.faceUp && Math.hypot(card.x - drawX, card.y - drawY) <= 0.06;
    if (inDrawStack) {
      if (!drawStackAdded) {
        drawStackAdded = true;
        miniCards.push({ id: card.id, x: card.x, y: card.y, faceUp: false, isStack: true });
      }
      continue;
    }
    if (miniCards.length < 25) {
      miniCards.push({ id: card.id, x: card.x, y: card.y, faceUp: card.faceUp, isStack: false });
    }
  }

  const targetText = ready
    ? aim.zone
      ? aim.zone.ownerName
        ? `${t.ux.aimDropOn}: ${aim.zone.ownerName} · ${t.zones[aim.zone.kind]}`
        : `${t.ux.aimDropOn}: ${t.zones[aim.zone.kind]}`
      : t.ux.aimDropTable
    : t.ux.aimPullDownCancel;

  return (
    <div
      data-throw-aim-pad="true"
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-3 top-[62px] z-[65] mx-auto max-w-[380px] select-none"
    >
      <div
        className="zark-wood-frame overflow-hidden rounded-2xl border-[3px] p-1.5 shadow-2xl"
        style={{
          borderColor: ready ? accent.hex : undefined,
          boxShadow: ready ? `0 16px 40px rgba(0,0,0,0.45), 0 0 24px ${accent.glow}` : undefined,
        }}
      >
        {/* Top Target Status Header */}
        <div className="mb-1 flex items-center justify-between gap-2 px-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/80"
              style={{ backgroundColor: ready ? accent.hex : 'var(--zark-text-muted)' }}
            />
            <span
              className={`truncate text-xs font-extrabold leading-tight ${
                ready ? 'text-[var(--zark-text)]' : 'text-[var(--zark-text-muted)]'
              }`}
            >
              {targetText}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {cardCount > 1 && (
              <span className="rounded-full border border-white/80 bg-[#f59e0b] px-1.5 py-0.5 font-mono text-[10px] font-black leading-none text-[#1f1408]">
                ×{cardCount}
              </span>
            )}
            <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--zark-text-muted)]">
              {t.ux.aimDragToAim}
            </span>
          </div>
        </div>

        {/* Scaled Interactive Mini-Table Felt Radar */}
        <div
          data-throw-aim-felt="true"
          className="zark-felt-mat relative aspect-[16/10] max-h-[34dvh] w-full overflow-hidden rounded-xl border-2 border-[var(--zark-felt-ring)]"
        >
          <div className="absolute inset-1.5 rounded-lg border border-dashed border-[var(--zark-felt-ring)]" />

          {/* Pack Zones (including per-player edge meld zones) */}
          {zones.map((zone) => {
            const isHovered = ready && aim.zone?.id === zone.id;
            const isPot = zone.kind === 'pot';
            const isPlayerMeld = Boolean(zone.ownerPlayerId);
            const ownerAccent = isPlayerMeld ? getSeatAccent(zone.ownerAccentId ?? 'sky') : null;
            return (
              <div
                key={zone.id}
                className={`absolute flex items-start justify-center rounded-lg border border-dashed pt-0.5 transition-all duration-100 ${
                  isHovered
                    ? 'border-2 border-amber-300 bg-amber-300/25 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                    : isPot
                      ? 'items-center border-amber-300/60 bg-amber-400/10'
                      : isPlayerMeld
                        ? 'justify-start px-0.5'
                        : 'border-white/30 bg-black/20'
                }`}
                style={{
                  left: `${zone.x * 100}%`,
                  top: `${zone.y * 100}%`,
                  width: `${zone.w * 100}%`,
                  height: `${zone.h * 100}%`,
                  transform: 'translate(-50%, -50%)',
                  ...(ownerAccent && !isHovered
                    ? {
                        borderColor: `${ownerAccent.hex}aa`,
                        backgroundColor: `${ownerAccent.hex}1c`,
                      }
                    : {}),
                }}
              >
                <span
                  className={`max-w-full truncate rounded px-0.5 py-[1px] text-[8px] font-extrabold uppercase tracking-tight ${
                    isHovered
                      ? 'bg-amber-300 text-[#1f1408]'
                      : 'bg-black/45 text-white/95'
                  }`}
                >
                  {isPlayerMeld && zone.ownerName ? zone.ownerName : t.zones[zone.kind]}
                </span>
              </div>
            );
          })}

          {/* Existing Community Cards Silhouettes */}
          {miniCards.map((card) => (
            <div
              key={card.id}
              className={`absolute h-[20px] w-[14px] rounded-[3px] border shadow-xs ${
                card.faceUp
                  ? 'border-slate-300 bg-white/80'
                  : card.isStack
                    ? 'border-amber-200/80 bg-slate-800/90 shadow-md'
                    : 'border-white/40 bg-slate-900/75'
              }`}
              style={{
                left: `${card.x * 100}%`,
                top: `${card.y * 100}%`,
                transform: 'translate(-50%, -50%)',
              }}
            />
          ))}

          {/* Seated Player Edge Dots (grouped per edge so multi-player edges stay crisp) */}
          {(['north', 'south', 'west', 'east'] as const).map((edge) => {
            const playersOnEdge = seatedPlayers.filter((p) => p.seat?.edge === edge);
            if (playersOnEdge.length === 0) return null;
            const isHorizontal = edge === 'north' || edge === 'south';
            return (
              <div
                key={edge}
                className={`absolute ${EDGE_MARKER_POS[edge]} flex items-center gap-1 ${
                  isHorizontal ? 'flex-row' : 'flex-col'
                }`}
              >
                {playersOnEdge.map((player) => {
                  const pAccent = getSeatAccent(player.accentId);
                  const isMe = player.id === currentPlayerId;
                  return (
                    <span
                      key={player.id}
                      className={`rounded-full border border-white/90 shadow-sm ${
                        isMe ? 'h-3 w-3 ring-2 ring-amber-300/80' : 'h-2 w-2 opacity-85'
                      }`}
                      style={{ backgroundColor: pAccent.hex }}
                    />
                  );
                })}
              </div>
            );
          })}

          {/* Live Landing Reticle */}
          <div
            data-throw-aim-reticle="true"
            className={`absolute flex flex-col items-center justify-center rounded-md border-2 border-dashed transition-[left,top,opacity] duration-75 ease-linear ${
              ready ? 'opacity-100' : 'opacity-40'
            }`}
            style={{
              left: `${aim.x * 100}%`,
              top: `${aim.y * 100}%`,
              width: '32px',
              height: '44px',
              transform: 'translate(-50%, -50%)',
              borderColor: accent.hex,
              backgroundColor: `${accent.hex}28`,
              boxShadow: ready ? `0 0 18px ${accent.hex}, inset 0 0 10px ${accent.glow}` : undefined,
            }}
          >
            <span
              className="h-2.5 w-2.5 rounded-full border border-white shadow"
              style={{ backgroundColor: accent.hex }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
