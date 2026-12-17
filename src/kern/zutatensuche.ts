/**
 * Die eine Zutatensuche für Mixer, Generator und eigene Zutaten: ähnliche Schreibweisen,
 * „Meintest du …?“ bei Tippfehlern und die Prüfung eines neuen Namens gegen alle Zutaten.
 * Der Allergenfilter blendet Treffer aus und zählt sie; er wird hier nie gelockert.
 */
import synonyme from '../inhalte/synonyme.json';
import { isBlocked } from './allergenfilter';
import type { EuGroup, Food } from './lebensmittel';
import { searchRanked, TYPO_RANK } from './suche';

const SYNONYMS: Record<string, string[] | undefined> = synonyme;

const texts = (food: Food) => ({ name: food.name.de, synonyms: SYNONYMS[food.id] ?? [] });

/** Alle Treffer samt Rang; der Filter wird hier noch nicht angewandt. */
const ranked = (foods: readonly Food[], query: string) => searchRanked(foods, query, texts);

export function searchFoods(
  foods: readonly Food[],
  query: string,
  filter: readonly EuGroup[] = [],
): { hits: Food[]; hidden: number } {
  const all = ranked(foods, query).map(({ entry }) => entry);
  const hits = all.filter((food) => !isBlocked(food, filter));
  return { hits, hidden: all.length - hits.length };
}

/** Vorschläge beim Tippen: ab 2 Buchstaben, höchstens 5. */
export const SUGGEST_MIN = 2;
export const SUGGEST_MAX = 5;

/** Echte Treffer (kein Tippfehler-Treffer) für die Vorschlagsliste; der Allergenfilter blendet aus. */
export function suggestFoods(foods: readonly Food[], query: string, filter: readonly EuGroup[] = []): Food[] {
  if (query.trim().length < SUGGEST_MIN) return [];
  return ranked(foods, query)
    .filter(({ entry, rank }) => rank < TYPO_RANK && !isBlocked(entry, filter))
    .slice(0, SUGGEST_MAX)
    .map(({ entry }) => entry);
}

/** Höchstens so viele Vorschläge bei „Meintest du …?“. */
export const SUGGESTION_MAX = 3;

export type FoodLookup =
  /** Treffer; `hits` kann leer sein, wenn der Filter alle ausblendet (`hidden`). */
  | { status: 'treffer'; hits: Food[]; hidden: number }
  /** Nur ähnliche Schreibweisen gefunden: „Meintest du …?“ */
  | { status: 'meintest'; suggestions: Food[]; hidden: number }
  /** Nichts Passendes, auch nichts Ähnliches. */
  | { status: 'unbekannt' };

/** Suche mit Unterscheidung zwischen echten Treffern und Tippfehler-Treffern. Leere Suche: alles. */
export function lookupFood(foods: readonly Food[], query: string, filter: readonly EuGroup[] = []): FoodLookup {
  const all = ranked(foods, query);
  if (all.length === 0) return { status: 'unbekannt' };
  const shown = all.filter(({ entry }) => !isBlocked(entry, filter));
  const hidden = all.length - shown.length;
  const real = shown.filter(({ rank }) => rank < TYPO_RANK);
  if (real.length > 0 || shown.length === 0) {
    // Ähnliches kommt hinter den echten Treffern, wie in der bisherigen Mixer-Suche.
    return { status: 'treffer', hits: shown.map(({ entry }) => entry), hidden };
  }
  return { status: 'meintest', suggestions: shown.slice(0, SUGGESTION_MAX).map(({ entry }) => entry), hidden };
}

export type TokenResolution =
  | { status: 'gefunden'; food: Food }
  /** Mehrere gleich gute Treffer: Die Person soll wählen. */
  | { status: 'mehrere'; candidates: Food[] }
  | { status: 'meintest'; suggestions: Food[] }
  /** Nur vom Allergenfilter ausgeblendete Treffer. */
  | { status: 'ausgeblendet'; hidden: number }
  | { status: 'unbekannt' };

/** Ein getippter Begriff, zum Beispiel aus „Banane, Erdbeere“. Nie wird still etwas Neues angelegt. */
export function resolveToken(foods: readonly Food[], token: string, filter: readonly EuGroup[] = []): TokenResolution {
  const query = token.trim();
  const all = ranked(foods, query);
  if (query === '' || all.length === 0) return { status: 'unbekannt' };
  const shown = all.filter(({ entry }) => !isBlocked(entry, filter));
  if (shown.length === 0) return { status: 'ausgeblendet', hidden: all.length };
  const best = shown[0]!.rank;
  if (best >= TYPO_RANK) return { status: 'meintest', suggestions: shown.slice(0, SUGGESTION_MAX).map(({ entry }) => entry) };
  const real = shown.filter(({ rank }) => rank < TYPO_RANK);
  // Rang 0 und 1: genau der Name oder ein Synonym; dann ist die Zutat eindeutig, auch wenn Längeres mitgefunden wird.
  const exact = real.filter(({ rank }) => rank <= 1);
  if (exact.length === 1) return { status: 'gefunden', food: exact[0]!.entry };
  // Sonst nie raten (zum Beispiel „Joghurt“ mit verschiedenen Fettstufen): Die Person wählt.
  if (exact.length === 0 && real.length === 1) return { status: 'gefunden', food: real[0]!.entry };
  return { status: 'mehrere', candidates: (exact.length > 1 ? exact : real).slice(0, CANDIDATES_MAX).map(({ entry }) => entry) };
}

/** Höchstens so viele Möglichkeiten bei „mehrere“. */
export const CANDIDATES_MAX = 8;

/** Teilt „Banane, Erdbeere,Honig“ in einzelne Begriffe; Leeres und Doppeltes fällt weg. */
export function splitTokens(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split(/[,;\n]/)
    .map((part) => part.trim())
    .filter((part) => {
      const key = part.toLowerCase();
      if (part === '' || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export type NameCheck =
  | { status: 'frei' }
  /**
   * Es gibt schon etwas Gleiches oder Ähnliches. `gleich`: derselbe Name oder dasselbe Wortanfangs-Wort,
   * sonst nur eine ähnliche Schreibweise oder ein Teilwort.
   */
  | { status: 'vorhanden'; matches: Food[]; gleich: boolean };

/** Höchstens so viele vorhandene Zutaten werden bei einem Treffer genannt. */
export const NAME_MATCHES_MAX = 5;

/**
 * Prüft einen neuen oder geänderten Namen gegen alle vorhandenen Zutaten (die 134 und die eigenen).
 * `ignoreId`: die Zutat, die gerade umbenannt wird. Der Allergenfilter spielt hier keine Rolle.
 */
export function checkIngredientName(foods: readonly Food[], name: string, ignoreId?: string): NameCheck {
  const query = name.trim();
  if (query === '') return { status: 'frei' };
  const found = ranked(
    foods.filter((food) => food.id !== ignoreId),
    query,
  );
  if (found.length === 0) return { status: 'frei' };
  return {
    status: 'vorhanden',
    matches: found.slice(0, NAME_MATCHES_MAX).map(({ entry }) => entry),
    // Rang 0 bis 3: genau, Wortanfang (Name oder Synonym).
    gleich: found[0]!.rank <= 3,
  };
}
