/** Suche über alle Zutaten; sagt auch, wie viele Treffer der Allergenfilter ausblendet. */
import synonyme from '../inhalte/synonyme.json';
import { isBlocked } from './allergenfilter';
import type { EuGroup, Food } from './lebensmittel';
import { searchBy } from './suche';

const SYNONYMS: Record<string, string[] | undefined> = synonyme;

export function searchFoods(
  foods: readonly Food[],
  query: string,
  filter: readonly EuGroup[] = [],
): { hits: Food[]; hidden: number } {
  const all = searchBy(foods, query, (food) => ({ name: food.name.de, synonyms: SYNONYMS[food.id] ?? [] }));
  const hits = all.filter((food) => !isBlocked(food, filter));
  return { hits, hidden: all.length - hits.length };
}
