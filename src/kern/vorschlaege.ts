/**
 * Vorschläge aus den vorhandenen Rezepten: „Das habe ich da“ und „Das muss rein“.
 * Es entstehen keine neuen Rezepte und es gibt keine Aussage über Mengen. Der Allergenfilter hat
 * Vorrang und wird nie gelockert. Gleiche Eingabe ergibt gleiche Reihenfolge.
 */
import { filterStatus, ingredientFoods, statusLevel } from './allergenfilter';
import type { EuGroup, Food } from './lebensmittel';
import type { Recipe } from './rezepte';

export interface RecipeSuggestion {
  recipeId: string;
  /** Zutaten des Rezepts, die nicht unter „Das habe ich da“ stehen, in der Reihenfolge des Rezepts. */
  missing: string[];
  /** Zutaten des Rezepts, die vorhanden sind. */
  used: string[];
}

/**
 * Warum es nichts zu zeigen gibt:
 * - keine-auswahl: nichts gewählt.
 * - filter-defekt: Der gespeicherte Filter ist nicht lesbar; es gibt keine Vorschläge.
 * - unbekannte-zutat: Eine gewählte Zutat kennt die App nicht.
 * - in-keinem-rezept: Eine gewünschte Zutat kommt in keinem Rezept vor (`nowhere`).
 * - zusammen-keins: Jede gewünschte Zutat kommt vor, aber nie alle in einem Rezept.
 * - nichts-passt: Keine vorhandene Zutat kommt in einem Rezept vor.
 * - alle-ausgeschlossen: Rezepte würden passen, aber der Allergenfilter schließt sie alle aus.
 */
export type EmptyReason =
  | 'keine-auswahl'
  | 'filter-defekt'
  | 'unbekannte-zutat'
  | 'in-keinem-rezept'
  | 'zusammen-keins'
  | 'nichts-passt'
  | 'alle-ausgeschlossen';

export interface SuggestionResult {
  matches: RecipeSuggestion[];
  /** Rezepte, die zur Auswahl passen, aber wegen des Allergenfilters nicht gezeigt werden. */
  excluded: number;
  /** Nur bei leerem Ergebnis. */
  reason?: EmptyReason;
  /** Bei „unbekannte-zutat“ und „in-keinem-rezept“: welche Zutaten. */
  nowhere: string[];
}

export interface SuggestionInput {
  recipes: readonly Recipe[];
  foods: readonly Food[];
  /** „Das habe ich da“. */
  have: readonly string[];
  /** „Das muss rein“: Wunsch, zählt nicht als vorhanden. */
  must: readonly string[];
  filter: readonly EuGroup[];
  /** false: Der gespeicherte Filter ist nicht lesbar. */
  filterReadable: boolean;
}

const unique = (ids: readonly string[]): string[] => [...new Set(ids)];

export function suggestRecipes({ recipes, foods, have, must, filter, filterReadable }: SuggestionInput): SuggestionResult {
  const empty = (reason: EmptyReason, nowhere: string[] = []): SuggestionResult => ({ matches: [], excluded: 0, reason, nowhere });
  const haveIds = unique(have);
  const mustIds = unique(must);
  if (!filterReadable) return empty('filter-defekt');
  if (haveIds.length === 0 && mustIds.length === 0) return empty('keine-auswahl');

  const known = new Set(foods.map((food) => food.id));
  const unknown = unique([...haveIds, ...mustIds]).filter((id) => !known.has(id));
  if (unknown.length > 0) return empty('unbekannte-zutat', unknown);

  const inRecipe = (recipe: Recipe, id: string) => recipe.ingredients.some((entry) => entry.foodId === id);
  const nowhere = mustIds.filter((id) => !recipes.some((recipe) => inRecipe(recipe, id)));
  if (nowhere.length > 0) return empty('in-keinem-rezept', nowhere);

  const haveSet = new Set(haveIds);
  // Alle gewünschten Zutaten müssen im Rezept sein. Ohne Wünsche genügt eine vorhandene.
  const fits = recipes.filter((recipe) =>
    mustIds.length > 0 ? mustIds.every((id) => inRecipe(recipe, id)) : recipe.ingredients.some((entry) => haveSet.has(entry.foodId)),
  );
  if (fits.length === 0) return empty(mustIds.length > 0 ? 'zusammen-keins' : 'nichts-passt', mustIds.length > 0 ? [] : haveIds);

  const allowed = fits.filter((recipe) => {
    const { foods: used, incomplete } = ingredientFoods(recipe.ingredients, foods);
    return statusLevel(filterStatus(used, filter, incomplete)) === null;
  });
  const excluded = fits.length - allowed.length;
  if (allowed.length === 0) return { matches: [], excluded, reason: 'alle-ausgeschlossen', nowhere: [] };

  const order = new Map(recipes.map((recipe, index) => [recipe.id, index]));
  const matches = allowed
    .map((recipe): RecipeSuggestion => {
      const ids = recipe.ingredients.map((entry) => entry.foodId);
      return { recipeId: recipe.id, missing: ids.filter((id) => !haveSet.has(id)), used: ids.filter((id) => haveSet.has(id)) };
    })
    .sort(
      (a, b) =>
        a.missing.length - b.missing.length ||
        b.used.length - a.used.length ||
        (order.get(a.recipeId) ?? 0) - (order.get(b.recipeId) ?? 0),
    );
  return { matches, excluded, nowhere: [] };
}
