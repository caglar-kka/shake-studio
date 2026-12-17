/**
 * Suche auf der Startseite: in den Rezepten und in den selbst gespeicherten Shakes, nach Name
 * und Zutat. Dieselben Regeln wie bei der Zutatensuche (ähnliche Schreibweisen, Synonyme,
 * „Meintest du …?“). Der Allergenfilter blendet hier nichts aus; Markierungen setzt die Anzeige.
 */
import synonyme from '../inhalte/synonyme.json';
import type { Food } from './lebensmittel';
import type { Recipe } from './rezepte';
import type { SavedShake } from './shakes';
import { searchRank, TYPO_RANK } from './suche';
import { SUGGEST_MAX, SUGGEST_MIN, SUGGESTION_MAX } from './zutatensuche';

const SYNONYMS: Record<string, string[] | undefined> = synonyme;

export type StartSearch =
  /** Leere Eingabe: Die Seite zeigt sich wie sonst. */
  | { status: 'leer' }
  /** Treffer, die besten zuerst; Ähnliches steht hinter den genauen. */
  | { status: 'treffer'; recipes: Recipe[]; shakes: SavedShake[] }
  /** Nur ähnliche Schreibweisen gefunden: „Meintest du …?“ mit Begriffen, die es gibt. */
  | { status: 'meintest'; suggestions: string[] }
  | { status: 'keine' };

interface Candidate<T> {
  entry: T;
  /** Rang nach suche.ts; ab TYPO_RANK nur ein Tippfehler-Treffer. */
  rank: number;
  /** Name vor Zutat bei gleichem Rang. */
  order: number;
  /** Der Text, der getroffen hat: Name oder Zutat. */
  term: string;
}

function candidate<T>(entry: T, name: string, ingredients: readonly { foodId: string }[], foods: ReadonlyMap<string, Food>, query: string): Candidate<T> | null {
  let best: Candidate<T> | null = null;
  const consider = (rank: number | null, order: number, term: string) => {
    if (rank === null) return;
    if (best === null || rank * 2 + order < best.rank * 2 + best.order) best = { entry, rank, order, term };
  };
  consider(searchRank(name, [], query), 0, name);
  for (const { foodId } of ingredients) {
    const food = foods.get(foodId);
    // Eine unbekannte Zutat (zum Beispiel eine gelöschte eigene) lässt sich nicht durchsuchen.
    if (food) consider(searchRank(food.name.de, SYNONYMS[food.id] ?? [], query), 1, food.name.de);
  }
  return best;
}

const byRank = <T>(a: Candidate<T>, b: Candidate<T>) => a.rank * 2 + a.order - (b.rank * 2 + b.order);

/** Vorschläge beim Tippen: Namen und Zutaten, die zum Text passen; ab 2 Buchstaben, höchstens 5, ohne Tippfehler-Treffer. */
export function suggestStart(
  recipes: readonly Recipe[],
  shakes: readonly SavedShake[],
  foods: readonly Food[],
  query: string,
): string[] {
  const wanted = query.trim();
  if ([...wanted].length < SUGGEST_MIN) return [];
  const known = new Map(foods.map((food) => [food.id, food]));
  const all: Candidate<unknown>[] = [
    ...recipes.flatMap((recipe) => candidate<unknown>(recipe, recipe.title.de, recipe.ingredients, known, wanted) ?? []),
    ...[...shakes].reverse().flatMap((shake) => candidate<unknown>(shake, shake.name, shake.ingredients, known, wanted) ?? []),
  ]
    .filter(({ rank }) => rank < TYPO_RANK)
    .sort(byRank);
  return [...new Set(all.map(({ term }) => term))].slice(0, SUGGEST_MAX);
}

/**
 * `shakes` in der Reihenfolge des Speichers (älteste zuerst); bei gleichem Rang steht der
 * neueste vorn. `foods`: alle bekannten Zutaten, auch die eigenen.
 */
export function searchStart(
  recipes: readonly Recipe[],
  shakes: readonly SavedShake[],
  foods: readonly Food[],
  query: string,
): StartSearch {
  const wanted = query.trim();
  if (wanted === '') return { status: 'leer' };
  const known = new Map(foods.map((food) => [food.id, food]));
  const fromRecipes = recipes.flatMap((recipe) => candidate(recipe, recipe.title.de, recipe.ingredients, known, wanted) ?? []).sort(byRank);
  const fromShakes = [...shakes]
    .reverse()
    .flatMap((shake) => candidate(shake, shake.name, shake.ingredients, known, wanted) ?? [])
    .sort(byRank);
  const all = [...fromRecipes, ...fromShakes];
  if (all.length === 0) return { status: 'keine' };
  if (all.every(({ rank }) => rank >= TYPO_RANK)) {
    const ordered = [...all].sort((a, b) => a.rank * 2 + a.order - (b.rank * 2 + b.order));
    const terms = [...new Set(ordered.map(({ term }) => term))];
    return { status: 'meintest', suggestions: terms.slice(0, SUGGESTION_MAX) };
  }
  return {
    status: 'treffer',
    recipes: fromRecipes.map(({ entry }) => entry),
    shakes: fromShakes.map(({ entry }) => entry),
  };
}
