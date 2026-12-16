/**
 * Zwischenstand des noch nicht gespeicherten Shakes im Mixer, damit er Neuladen und Schließen
 * übersteht. Ein gewähltes Foto gehört nicht dazu.
 */
import { parseGroups } from './allergenfilter';
import { ALLERGENS, type Allergen, type Food } from './lebensmittel';
import { toStored, type Mix } from './mixer';
import { isObject } from './pruefen';
import { parseShakes, type SavedShake, type ShakeIngredient } from './shakes';
import { loadIntoMixer, type Gap } from './uebernehmen';

export const DRAFT_SCHEMA_VERSION = 1;

export interface DraftState {
  mix: Mix;
  frozen: ReadonlySet<string>;
  name: string;
  edit?: { original: SavedShake; loaded: Mix };
  gaps?: Gap[];
  source?: { name: string; portion: boolean };
}

/** null: Es gibt nichts aufzuheben (keine Zutat im Mixer). */
export function serializeDraft({ mix, frozen, name, edit, gaps, source }: DraftState): string | null {
  if (mix.size === 0) return null;
  return JSON.stringify({
    schemaVersion: DRAFT_SCHEMA_VERSION,
    ingredients: toStored(mix, frozen),
    name,
    ...(edit ? { edit: { original: edit.original, loaded: toStored(edit.loaded) } } : {}),
    ...(gaps?.length ? { gaps } : {}),
    ...(source ? { source } : {}),
  });
}

/** Dieselbe strenge Prüfung wie für gespeicherte Shakes. */
function parseIngredients(value: unknown): ShakeIngredient[] | null {
  if (Array.isArray(value) && value.length === 0) return [];
  const shake = { id: 'entwurf', name: 'Entwurf', created: '2026-01-01T00:00:00.000Z', ingredients: value };
  return parseShakes([shake])?.[0]?.ingredients ?? null;
}

function isGap(value: unknown): value is Gap {
  if (!isObject(value)) return false;
  const { foodId, reason, from, to, blocked } = value;
  if (typeof foodId !== 'string' || typeof from !== 'number' || typeof to !== 'number') return false;
  if (reason !== 'unbekannt' && reason !== 'hoechstmenge' && reason !== 'filter') return false;
  if (blocked === undefined) return true;
  if (!isObject(blocked)) return false;
  const kinds = (list: unknown) => Array.isArray(list) && list.every((entry) => ALLERGENS.includes(entry as Allergen));
  return kinds(blocked.contains) && kinds(blocked.traces) && parseGroups(blocked.unknown) !== null;
}

/**
 * null, wenn nichts oder nichts Lesbares gespeichert ist. Der Allergenfilter entfernt hier
 * nichts; was diese App-Version nicht mehr kennt, wird als Lücke genannt.
 */
export function parseDraft(raw: string | null, foods: readonly Food[]): DraftState | null {
  if (raw === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(value) || value.schemaVersion !== DRAFT_SCHEMA_VERSION) return null;
  const { name, edit, gaps = [], source } = value;
  const ingredients = parseIngredients(value.ingredients);
  if (!ingredients || typeof name !== 'string') return null;
  if (!Array.isArray(gaps) || !gaps.every(isGap)) return null;

  const restored = loadIntoMixer(ingredients, foods);
  const state: DraftState = { mix: restored.mix, frozen: restored.frozen, name };

  if (edit !== undefined) {
    if (!isObject(edit)) return null;
    const original = parseShakes([edit.original])?.[0];
    const loaded = parseIngredients(edit.loaded);
    if (!original || !loaded) return null;
    // Auch „loaded“ ohne Unbekanntes: Sonst gälte eine solche Zutat beim Speichern als entfernt.
    state.edit = { original, loaded: loadIntoMixer(loaded, foods).mix };
  }
  const all = [...gaps, ...restored.gaps.filter((gap) => !gaps.some((known) => known.foodId === gap.foodId))];
  if (all.length > 0) state.gaps = all;
  if (isObject(source) && typeof source.name === 'string' && typeof source.portion === 'boolean') {
    state.source = { name: source.name, portion: source.portion };
  }
  return state;
}
