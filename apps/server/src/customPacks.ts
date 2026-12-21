import fs from 'node:fs';
import path from 'node:path';
import type {
  CustomGamePackDef,
  CustomGamePackLocalizedText,
  DeckPreset,
  GameCategory,
  SupportedLocale,
  TableZoneDef,
  TableZoneKind,
} from '@zark/shared';

const CUSTOM_ID_RE = /^custom:[a-z0-9][a-z0-9-]{1,40}$/;

const VALID_CATEGORIES = new Set<GameCategory>([
  'board',
  'dice',
  'party',
  'action',
  'casino',
  'classic',
  'trick-taking',
  'sandbox',
]);

const VALID_DECK_PRESETS = new Set<DeckPreset>([
  'standard-52',
  'skat-32',
  'doppelkopf-40',
  'rummy-110',
  'canasta-108',
  'color-match-108',
  'wizard-60',
]);

const VALID_ZONE_KINDS = new Set<TableZoneKind>([
  'draw',
  'discard',
  'flop',
  'turn',
  'river',
  'pot',
  'blind',
  'trump',
  'trick',
  'melds',
]);

const VALID_LOCALES: readonly SupportedLocale[] = ['en', 'de', 'es', 'fr'];

function isUnitNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

function validateZone(raw: unknown): TableZoneDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  if (typeof obj.kind !== 'string' || !VALID_ZONE_KINDS.has(obj.kind as TableZoneKind)) return null;
  if (!isUnitNumber(obj.x) || !isUnitNumber(obj.y) || !isUnitNumber(obj.w) || !isUnitNumber(obj.h)) {
    return null;
  }
  return {
    id: obj.id.trim().slice(0, 32),
    kind: obj.kind as TableZoneKind,
    x: obj.x,
    y: obj.y,
    w: obj.w,
    h: obj.h,
  };
}

function validateLocalized(
  raw: unknown,
): Partial<Record<SupportedLocale, CustomGamePackLocalizedText>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const src = raw as Record<string, unknown>;
  const out: Partial<Record<SupportedLocale, CustomGamePackLocalizedText>> = {};
  for (const loc of VALID_LOCALES) {
    const entry = src[loc];
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const clean: CustomGamePackLocalizedText = {};
    if (typeof e.title === 'string' && e.title.trim()) clean.title = e.title.trim().slice(0, 60);
    if (typeof e.description === 'string' && e.description.trim()) {
      clean.description = e.description.trim().slice(0, 200);
    }
    if (typeof e.rulesSummary === 'string' && e.rulesSummary.trim()) {
      clean.rulesSummary = e.rulesSummary.trim().slice(0, 400);
    }
    if (Array.isArray(e.rulesSteps)) {
      clean.rulesSteps = e.rulesSteps
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 8)
        .map((s) => s.trim().slice(0, 240));
    }
    if (Object.keys(clean).length > 0) {
      out[loc] = clean;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function validateCustomPack(raw: unknown): CustomGamePackDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.id !== 'string' || !CUSTOM_ID_RE.test(obj.id.trim())) return null;
  if (typeof obj.title !== 'string' || !obj.title.trim()) return null;
  if (typeof obj.description !== 'string' || !obj.description.trim()) return null;

  const category = obj.category as GameCategory;
  if (!VALID_CATEGORIES.has(category)) return null;

  const deckPreset = obj.deckPreset as DeckPreset;
  if (!VALID_DECK_PRESETS.has(deckPreset)) return null;

  const minPlayers = Number(obj.minPlayers);
  const maxPlayers = Number(obj.maxPlayers);
  if (
    !Number.isInteger(minPlayers) ||
    !Number.isInteger(maxPlayers) ||
    minPlayers < 1 ||
    minPlayers > 8 ||
    maxPlayers < minPlayers ||
    maxPlayers > 8
  ) {
    return null;
  }

  const initialDealCount = Number(obj.initialDealCount ?? 0);
  if (!Number.isInteger(initialDealCount) || initialDealCount < -1 || initialDealCount > 20) {
    return null;
  }

  const rawZones = Array.isArray(obj.zones) ? obj.zones : [];
  const zones: TableZoneDef[] = [];
  for (const z of rawZones) {
    const validZone = validateZone(z);
    if (!validZone) return null;
    zones.push(validZone);
  }

  const rawModules =
    obj.modules && typeof obj.modules === 'object' ? (obj.modules as Record<string, unknown>) : {};
  const scoreSheet =
    rawModules.scoreSheet === 'standard' || rawModules.scoreSheet === 'wizard-bids'
      ? rawModules.scoreSheet
      : undefined;

  const pack: CustomGamePackDef = {
    isCustom: true,
    id: obj.id.trim(),
    title: obj.title.trim().slice(0, 60),
    description: obj.description.trim().slice(0, 200),
    category,
    accentId: typeof obj.accentId === 'string' && obj.accentId.trim() ? obj.accentId.trim() : 'amber',
    minPlayers,
    maxPlayers,
    durationMinutes:
      typeof obj.durationMinutes === 'string' && obj.durationMinutes.trim()
        ? obj.durationMinutes.trim().slice(0, 16)
        : '15–30',
    deckPreset,
    initialDealCount,
    flipStarterToDiscard: Boolean(rawModules.flipStarterToDiscard ?? obj.flipStarterToDiscard),
    dealSkatBlind: Boolean(obj.dealSkatBlind),
    flipTrumpCard: Boolean(obj.flipTrumpCard),
    startingChips:
      typeof obj.startingChips === 'number' && Number.isFinite(obj.startingChips) && obj.startingChips >= 50
        ? Math.floor(obj.startingChips)
        : undefined,
    zones,
    modules: {
      mode: 'cards',
      turnTracker: Boolean(rawModules.turnTracker),
      reverseDirection: Boolean(rawModules.reverseDirection),
      chipsPot: Boolean(rawModules.chipsPot),
      holdemBoard: Boolean(rawModules.holdemBoard),
      trickSweeper: Boolean(rawModules.trickSweeper),
      diceTray: Boolean(rawModules.diceTray),
      disablePlayerDraw: Boolean(rawModules.disablePlayerDraw),
      scoreSheet,
    },
    localized: validateLocalized(obj.localized),
    rulesSummary:
      typeof obj.rulesSummary === 'string' && obj.rulesSummary.trim()
        ? obj.rulesSummary.trim().slice(0, 400)
        : undefined,
    rulesSteps: Array.isArray(obj.rulesSteps)
      ? obj.rulesSteps
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .slice(0, 8)
          .map((s) => s.trim().slice(0, 240))
      : undefined,
  };

  return pack;
}

export function loadCustomGamePacks(dataDir: string): CustomGamePackDef[] {
  if (dataDir === ':memory:') return [];
  const packsDir = path.join(dataDir, 'packs');
  if (!fs.existsSync(packsDir)) return [];

  let entries: string[];
  try {
    entries = fs
      .readdirSync(packsDir)
      .filter((name) => name.toLowerCase().endsWith('.json'))
      .sort();
  } catch {
    return [];
  }

  const loaded: CustomGamePackDef[] = [];
  const seenIds = new Set<string>();

  for (const filename of entries) {
    const filePath = path.join(packsDir, filename);
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(content) as unknown;
      const validated = validateCustomPack(parsed);
      if (!validated) {
        console.warn(`[customPacks] Skipping invalid game pack file: ${filename}`);
        continue;
      }
      if (seenIds.has(validated.id)) {
        console.warn(`[customPacks] Skipping duplicate pack id "${validated.id}" in ${filename}`);
        continue;
      }
      seenIds.add(validated.id);
      loaded.push(validated);
    } catch (err) {
      console.warn(
        `[customPacks] Failed to parse custom pack "${filename}":`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  return loaded;
}
