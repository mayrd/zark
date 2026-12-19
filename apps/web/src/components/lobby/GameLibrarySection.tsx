import { Clock, Gamepad2, HelpCircle, Play, Users } from 'lucide-react';
import {
  type CustomGamePackDef,
  type DeviceRole,
  type GameCategory,
  type GamePackDef,
  type GamePackId,
} from '@zark/shared';
import { useOptionalAppActions } from '../../hooks/useAppActions';
import type { SoundEffectName } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { getGameMeta } from '../../i18n/gameMeta';
import { GameCoverArt } from '../art/GameCoverArt';

type ReadinessKind = 'ready' | 'solo' | 'needs';

function getPackReadiness(pack: GamePackDef, seatedCount: number): ReadinessKind {
  if (seatedCount >= pack.minPlayers) return 'ready';
  if ((seatedCount === 0 && pack.minPlayers === 1) || (seatedCount === 1 && pack.minPlayers > 1)) {
    return 'solo';
  }
  return 'needs';
}

export interface GameLibrarySectionProps {
  role: DeviceRole;
  categories: readonly GameCategory[];
  selectedCategory: 'all' | GameCategory;
  onSelectCategory: (cat: 'all' | GameCategory) => void;
  filteredPacks: readonly GamePackDef[];
  customPacks?: readonly CustomGamePackDef[];
  seatedCount: number;
  onLaunchGame: (gameId: GamePackId) => void;
  play: (effect: SoundEffectName) => void;
}

export function GameLibrarySection({
  role,
  categories,
  selectedCategory,
  onSelectCategory,
  filteredPacks,
  customPacks = [],
  seatedCount,
  onLaunchGame,
  play,
}: GameLibrarySectionProps) {
  const { t, locale } = useI18n();
  const appActions = useOptionalAppActions();

  const formatDuration = (durationMinutes: string): string =>
    durationMinutes === '∞' ? '∞' : `${durationMinutes} ${t.library.minutesUnit}`;

  return (
    <div className="zark-panel flex min-w-0 flex-col gap-2.5 rounded-2xl border-2 p-3 backdrop-blur-md sm:gap-5 sm:rounded-3xl sm:p-5">
      <div className="flex min-w-0 flex-col gap-2 sm:gap-3">
        <div>
          <h2 className="font-display flex items-center gap-2 text-xl font-bold text-[var(--zark-text)] sm:gap-2.5 sm:text-2xl">
            <Gamepad2 className="h-6 w-6 shrink-0 text-[var(--zark-accent)] sm:h-7 sm:w-7" aria-hidden="true" />
            <span>{t.library.title}</span>
          </h2>
          <p className="zark-landscape-compact-hide mt-1 hidden text-sm text-[var(--zark-text-muted)] sm:block sm:text-base">
            {t.library.subtitle}
          </p>
        </div>

        {/* Horizontal Scrollable Category Rail (min-w-0 prevents page overflow) */}
        <div
          className="w-full min-w-0 overflow-x-auto pb-1 sm:pb-1.5"
          role="group"
          aria-label={t.library.title}
        >
          <div className="flex w-max min-w-full flex-nowrap gap-2 lg:w-full lg:flex-wrap">
            <button
              type="button"
              aria-pressed={selectedCategory === 'all'}
              onClick={() => {
                play('tap');
                onSelectCategory('all');
              }}
              className={`btn-tactile min-h-[48px] min-w-[48px] shrink-0 whitespace-nowrap rounded-2xl px-4 py-2 text-sm font-extrabold ${
                selectedCategory === 'all' ? 'btn-tactile-gold' : 'btn-tactile-surface'
              }`}
            >
              {t.library.filterAll}
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={selectedCategory === cat}
                onClick={() => {
                  play('tap');
                  onSelectCategory(cat);
                }}
                className={`btn-tactile min-h-[48px] min-w-[48px] shrink-0 whitespace-nowrap rounded-2xl px-4 py-2 text-sm font-extrabold ${
                  selectedCategory === cat ? 'btn-tactile-gold' : 'btn-tactile-surface'
                }`}
              >
                {t.library.categories[cat]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Illustrated Game Box Cards Grid (3 cols on xl for Center Screen) */}
      <div
        className={`grid gap-4 sm:grid-cols-2 ${
          role === 'table' ? 'xl:grid-cols-3' : ''
        }`}
      >
        {filteredPacks.map((pack) => {
          const copy = getGameMeta(t, locale, pack.id, customPacks);
          const readiness = getPackReadiness(pack, seatedCount);
          const readinessLabel =
            readiness === 'ready'
              ? t.ux.readyToPlay
              : readiness === 'solo'
                ? t.ux.soloDemo
                : `${t.ux.needsPlayers} ${pack.minPlayers}`;
          const readinessClasses =
            readiness === 'ready'
              ? 'border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] text-[var(--zark-text)]'
              : readiness === 'solo'
                ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] text-[var(--zark-text)]'
                : 'border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] text-[var(--zark-text-muted)]';

          return (
            <div
              key={pack.id}
              data-game-pack-id={pack.id}
              className="group relative flex min-w-0 flex-col"
            >
              <button
                type="button"
                data-launch-game={pack.id}
                onClick={() => {
                  play('card');
                  onLaunchGame(pack.id);
                }}
                className="btn-tactile flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-3xl border-2 border-b-[5px] border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-left shadow-lg hover:border-[var(--zark-accent)]"
              >
                {/* Handcrafted Box Cover Illustration */}
                <div className="relative h-24 w-full overflow-hidden border-b-2 border-[var(--zark-border)] sm:h-32">
                  <GameCoverArt
                    gameId={pack.id}
                    className="h-full w-full transition duration-300 group-hover:scale-105"
                  />
                  <div className="absolute left-3 top-3 flex max-w-[calc(100%-76px)] flex-wrap items-center gap-1.5">
                    <span className="rounded-xl border border-white/40 bg-black/70 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-white backdrop-blur-sm">
                      {t.library.categories[pack.category]}
                    </span>
                    {copy.isCustom && (
                      <span className="rounded-xl border border-amber-300/80 bg-amber-500/90 px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide text-[#1f1408] shadow-sm">
                        {t.ux.customPackBadge}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex min-w-0 flex-1 flex-col justify-between p-3.5 sm:p-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-display min-w-0 text-xl font-bold leading-tight text-[var(--zark-text)]">
                        {copy.title}
                      </h3>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-xl border px-2.5 py-1 text-xs font-extrabold ${readinessClasses}`}
                      >
                        {readinessLabel}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-medium leading-relaxed text-[var(--zark-text-muted)]">
                      {copy.description}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--zark-border)] pt-3">
                    <span className="inline-flex flex-wrap items-center gap-3 text-sm font-bold text-[var(--zark-text-muted)]">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Users
                          className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
                          aria-hidden="true"
                        />
                        {pack.minPlayers}–{pack.maxPlayers}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock
                          className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]"
                          aria-hidden="true"
                        />
                        {formatDuration(pack.durationMinutes)}
                      </span>
                    </span>

                    <span className="btn-tactile-gold inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold">
                      <Play className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
                      <span>{t.library.launchGame}</span>
                    </span>
                  </div>
                </div>
              </button>

              {appActions && (
                <button
                  type="button"
                  data-rules-game={pack.id}
                  aria-label={`${t.rulesUi.howToPlay}: ${copy.title}`}
                  title={t.rulesUi.howToPlay}
                  onClick={(e) => {
                    e.stopPropagation();
                    play('tap');
                    appActions.openRules(pack.id);
                  }}
                  className="btn-tactile absolute right-2.5 top-2.5 z-10 flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl border-2 border-white/60 bg-black/75 text-white shadow-lg backdrop-blur-sm hover:border-[var(--zark-accent)] hover:bg-black/90"
                >
                  <HelpCircle className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
