import { ALLERGENS, EU_GROUPS, type Allergen, type EuGroup, type Food, type FoodTag } from './lebensmittel';
import { stepText, type Portions, type ScaledIngredient } from './portion';
import type { LocalizedText } from './pruefen';
import type { Step } from './rezepte';

/** 0 = keine Zusatzwarnung, 1 = von 15 bis 20 g, 2 = über 20 g. */
export type LinseedLevel = 0 | 1 | 2;

/** Rundung der Anzeige: höchstens eine Nachkommastelle. */
export function roundForDisplay(value: number): number {
  return Math.round(value * 10) / 10;
}

/** kcal werden in der Anzeige auf 5er-Schritte gerundet. */
export function roundKcal(kcal: number): number {
  return Math.round(kcal / 5) * 5;
}

/** Maßgeblich ist die angezeigte Gesamtmenge (Vorlage, docs/13). */
export function linseedLevel(grams: number): LinseedLevel {
  const shown = roundForDisplay(grams);
  if (shown > 20) return 2;
  return shown >= 15 ? 1 : 0;
}

export type SafetyHint =
  | { kind: 'leinsamen'; grams: number; level: LinseedLevel }
  | { kind: 'tk_beere' }
  | { kind: 'zimt'; grams: number }
  | { kind: 'waschen' | 'blattgemuese' | 'chia' | 'koffein' | 'melone' | 'bitter' | 'nitrat' };

/** Tiefkühlbeeren: als solche geführt oder per Schalter „tiefgekühlt“. */
export const needsHeating = ({ food, frozen }: ScaledIngredient): boolean =>
  food.tags.includes('tk_beere') || (frozen === true && food.frozenSwitch === true);

/** Jede Art von Hinweis höchstens einmal, egal wie viele Zutaten sie auslösen. */
export function safetyHints(ingredients: readonly ScaledIngredient[]): SafetyHint[] {
  const tagged = (tag: FoodTag) => ingredients.filter(({ food }) => food.tags.includes(tag));
  const total = (list: readonly ScaledIngredient[]) => list.reduce((sum, { amount }) => sum + amount, 0);
  const hints: SafetyHint[] = [];

  const linseed = tagged('leinsamen_roh');
  if (linseed.length > 0) {
    const grams = total(linseed);
    hints.push({ kind: 'leinsamen', grams, level: linseedLevel(grams) });
  }
  if (tagged('chia').length > 0) hints.push({ kind: 'chia' });
  if (ingredients.some(needsHeating)) hints.push({ kind: 'tk_beere' });
  if (tagged('waschen').length > 0) hints.push({ kind: 'waschen' });
  if (tagged('blattgemuese').length > 0) hints.push({ kind: 'blattgemuese' });
  for (const kind of ['melone', 'bitter', 'nitrat'] as const) if (tagged(kind).length > 0) hints.push({ kind });
  const cinnamon = tagged('zimt');
  if (cinnamon.length > 0) hints.push({ kind: 'zimt', grams: total(cinnamon) });
  if (tagged('koffein').length > 0) hints.push({ kind: 'koffein' });
  return hints;
}

/** Zubereitungsschritte; bei Tiefkühlbeeren steht das Erhitzen aus dem Tag vorne. */
export function preparationSteps(
  steps: readonly Step[],
  ingredients: readonly ScaledIngredient[],
  portions: Portions,
  heatBerries: string,
): string[] {
  const berries = ingredients.some(needsHeating);
  return [...(berries ? [heatBerries] : []), ...steps.map((step) => stepText(step, portions))];
}

export interface AllergenSummary {
  contains: Allergen[];
  mayContain: Allergen[];
  /** Gruppen, die bei mindestens einer Zutat unbekannt sind. */
  unknown: EuGroup[];
  unknownNotes: LocalizedText[];
}

export function allergenSummary(foods: readonly Food[]): AllergenSummary {
  const contained = new Set(foods.flatMap((food) => food.allergens.contains));
  const traces = new Set(foods.flatMap((food) => food.allergens.mayContain));
  const unknown = new Set(foods.flatMap((food) => food.allergens.unknown));
  return {
    contains: ALLERGENS.filter((allergen) => contained.has(allergen)),
    mayContain: ALLERGENS.filter((allergen) => traces.has(allergen) && !contained.has(allergen)),
    unknown: EU_GROUPS.filter((group) => unknown.has(group)),
    unknownNotes: foods.flatMap((food) => (food.allergens.unknownNote ? [food.allergens.unknownNote] : [])),
  };
}
