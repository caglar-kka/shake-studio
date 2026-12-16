/**
 * Allergenfilter nach den 14 EU-Gruppen. Ausgeblendet wird, was eine gewählte Gruppe enthält
 * oder bei wem sie unbekannt ist: Unbekannt gilt nie als frei.
 */
import { ALLERGEN_GROUP, EU_GROUPS, type Allergen, type EuGroup, type Food } from './lebensmittel';

export interface Blocked {
  /** Genaue Arten, die wegen des Filters stören. */
  contains: Allergen[];
  /** Gefilterte Gruppen, bei denen unbekannt ist, ob sie enthalten sind. */
  unknown: EuGroup[];
}

export function blockedBy(food: Food, filter: readonly EuGroup[]): Blocked {
  const wanted = new Set(filter);
  return {
    contains: [...food.allergens.contains, ...food.allergens.mayContain].filter((allergen) =>
      wanted.has(ALLERGEN_GROUP[allergen]),
    ),
    unknown: food.allergens.unknown.filter((group) => wanted.has(group)),
  };
}

export function isBlocked(food: Food, filter: readonly EuGroup[]): boolean {
  const { contains, unknown } = blockedBy(food, filter);
  return contains.length > 0 || unknown.length > 0;
}

/** Gruppen aus Speicher oder Sicherung: nur bekannte, keine doppelten, sonst null. */
export function parseGroups(value: unknown): EuGroup[] | null {
  if (!Array.isArray(value) || new Set(value).size !== value.length) return null;
  const known = (entry: unknown): entry is EuGroup => EU_GROUPS.some((group) => group === entry);
  return value.every(known) ? [...value] : null;
}
