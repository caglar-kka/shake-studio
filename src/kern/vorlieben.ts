/**
 * Geschmacksvorlieben für die Shake-Ideen: „Mag ich besonders“ und „Nicht vorschlagen“.
 * Zwei Listen von Zutaten-IDs, nie gemeinsam: Eine Zutat steht in höchstens einer Liste.
 * Das ist keine Allergieangabe; der Allergenfilter bleibt getrennt und hat immer Vorrang.
 */
import { isObject } from './pruefen';

/** Je Liste höchstens so viele Zutaten. */
export const PREFS_MAX = 100;
const ID = /^[a-z0-9][a-z0-9:._-]{0,99}$/;

export const PREF_LISTS = ['magich', 'nichtVorschlagen'] as const;
export type PrefList = (typeof PREF_LISTS)[number];

export interface Prefs {
  /** Wird bei den Ideen bevorzugt. */
  magich: string[];
  /** Kommt in keiner Idee vor, die die App selbst zusammenstellt. */
  nichtVorschlagen: string[];
}

export const emptyPrefs = (): Prefs => ({ magich: [], nichtVorschlagen: [] });

export const isEmptyPrefs = (prefs: Prefs): boolean => prefs.magich.length === 0 && prefs.nichtVorschlagen.length === 0;

const other = (list: PrefList): PrefList => (list === 'magich' ? 'nichtVorschlagen' : 'magich');

function parseList(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > PREFS_MAX) return null;
  if (!value.every((id): id is string => typeof id === 'string' && ID.test(id))) return null;
  return new Set(value).size === value.length ? [...value] : null;
}

/** Streng: Es wird nichts repariert. null bei Fremdem, Doppeltem, zu Langem oder einer Zutat in beiden Listen. */
export function parsePrefs(value: unknown): Prefs | null {
  if (!isObject(value) || Object.keys(value).sort().join() !== 'magich,nichtVorschlagen') return null;
  const magich = parseList(value.magich);
  const nichtVorschlagen = parseList(value.nichtVorschlagen);
  if (!magich || !nichtVorschlagen) return null;
  return magich.some((id) => nichtVorschlagen.includes(id)) ? null : { magich, nichtVorschlagen };
}

export type PrefChange =
  | { ok: true; prefs: Prefs; changed: boolean }
  /** andere: Die Zutat steht schon in der anderen Liste; nichts wird still verschoben. voll: Höchstzahl erreicht. */
  | { ok: false; reason: 'andere' | 'voll' };

export function addPref(prefs: Prefs, list: PrefList, id: string): PrefChange {
  if (prefs[other(list)].includes(id)) return { ok: false, reason: 'andere' };
  if (prefs[list].includes(id)) return { ok: true, prefs, changed: false };
  if (prefs[list].length >= PREFS_MAX) return { ok: false, reason: 'voll' };
  return { ok: true, prefs: { ...prefs, [list]: [...prefs[list], id] }, changed: true };
}

export function removePref(prefs: Prefs, list: PrefList, id: string): Prefs {
  return prefs[list].includes(id) ? { ...prefs, [list]: prefs[list].filter((entry) => entry !== id) } : prefs;
}
