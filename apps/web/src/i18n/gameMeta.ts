import type { CustomGamePackDef, GamePackId, SupportedLocale } from '@zark/shared';
import type { TranslationDict } from './types';

export interface ResolvedGameMeta {
  title: string;
  description: string;
  isCustom: boolean;
  rulesSummary?: string;
  rulesSteps?: string[];
}

/**
 * Resolves localized title, description, and optional custom rules text for both
 * built-in games and drop-in `/data/packs/*.json` custom packs without crashing on unknown IDs.
 */
export function getGameMeta(
  t: TranslationDict,
  locale: SupportedLocale,
  gameId: GamePackId,
  customPacks: readonly CustomGamePackDef[] = [],
): ResolvedGameMeta {
  const custom = customPacks.find((p) => p.id === gameId);
  if (custom) {
    const loc = custom.localized?.[locale];
    return {
      title: loc?.title ?? custom.title,
      description: loc?.description ?? custom.description,
      isCustom: true,
      rulesSummary: loc?.rulesSummary ?? custom.rulesSummary,
      rulesSteps: loc?.rulesSteps ?? custom.rulesSteps,
    };
  }

  const builtInMap = t.games as Record<string, { title: string; description: string }>;
  if (Object.prototype.hasOwnProperty.call(builtInMap, gameId)) {
    const entry = builtInMap[gameId]!;
    return {
      title: entry.title,
      description: entry.description,
      isCustom: false,
    };
  }

  return {
    title: gameId.replace(/^custom:/, ''),
    description: t.games.sandbox.description,
    isCustom: gameId.startsWith('custom:'),
  };
}
