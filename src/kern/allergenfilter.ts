/**
 * Die eine Allergenregel für alle Ansichten, nach den 14 EU-Gruppen (docs/allergene.md).
 * „Enthält“ verdrängt „mögliche Spuren“ desselben Allergens und „unbekannt“ derselben Gruppe.
 * Spuren und unbekannt stehen nebeneinander und gelten nie als frei.
 */
import { ALLERGEN_GROUP, ALLERGENS, EU_GROUPS, type Allergen, type EuGroup, type Food } from './lebensmittel';

export interface AllergenStatus {
  /** Laut Standardzutat enthaltene Arten. */
  contains: Allergen[];
  /** Arten mit möglichen Spuren, die nicht schon enthalten sind. */
  traces: Allergen[];
  /** Gruppen, bei denen etwas unbekannt ist und kein Enthalten feststeht. */
  unknown: EuGroup[];
}

export type AllergenLevel = 'enthaelt' | 'spuren' | 'unbekannt';

/** `incomplete`: Eine Zutat kennt die App nicht; dann ist jede übrige Gruppe unbekannt. */
export function allergenStatus(foods: readonly Food[], incomplete = false): AllergenStatus {
  const contained = new Set(foods.flatMap((food) => food.allergens.contains));
  const traced = new Set(foods.flatMap((food) => food.allergens.mayContain));
  const contains = ALLERGENS.filter((allergen) => contained.has(allergen));
  const traces = ALLERGENS.filter((allergen) => traced.has(allergen) && !contained.has(allergen));
  const present = new Set(contains.map((allergen) => ALLERGEN_GROUP[allergen]));
  const open = new Set(incomplete ? EU_GROUPS : foods.flatMap((food) => food.allergens.unknown));
  return { contains, traces, unknown: EU_GROUPS.filter((group) => open.has(group) && !present.has(group)) };
}

/** Nur das, was die gefilterten Gruppen betrifft. */
export function filterStatus(foods: readonly Food[], filter: readonly EuGroup[], incomplete = false): AllergenStatus {
  const wanted = new Set(filter);
  const { contains, traces, unknown } = allergenStatus(foods, incomplete);
  const hit = (allergen: Allergen) => wanted.has(ALLERGEN_GROUP[allergen]);
  return { contains: contains.filter(hit), traces: traces.filter(hit), unknown: unknown.filter((group) => wanted.has(group)) };
}

/** Die stärkste Angabe; null, wenn der Filter nichts trifft. Das heißt nicht „frei“. */
export function statusLevel({ contains, traces, unknown }: AllergenStatus): AllergenLevel | null {
  if (contains.length > 0) return 'enthaelt';
  if (traces.length > 0) return 'spuren';
  return unknown.length > 0 ? 'unbekannt' : null;
}

export const blockedBy = (food: Food, filter: readonly EuGroup[]): AllergenStatus => filterStatus([food], filter);

export const isBlocked = (food: Food, filter: readonly EuGroup[]): boolean =>
  statusLevel(blockedBy(food, filter)) !== null;

/** Die Lebensmittel gespeicherter Zutaten, ungekürzt; `incomplete`, wenn eines unbekannt ist. */
export function ingredientFoods(
  ingredients: readonly { foodId: string }[],
  foods: readonly Food[],
): { foods: Food[]; incomplete: boolean } {
  const found = ingredients.flatMap(({ foodId }) => foods.find((food) => food.id === foodId) ?? []);
  return { foods: found, incomplete: found.length < ingredients.length };
}

/** Gruppen aus Speicher oder Sicherung: nur bekannte, keine doppelten, sonst null. */
export function parseGroups(value: unknown): EuGroup[] | null {
  if (!Array.isArray(value) || new Set(value).size !== value.length) return null;
  const known = (entry: unknown): entry is EuGroup => EU_GROUPS.some((group) => group === entry);
  return value.every(known) ? [...value] : null;
}
