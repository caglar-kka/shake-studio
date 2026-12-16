import { ALLERGENS, type Allergen, type Food, type FoodTag } from './lebensmittel';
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
  | { kind: 'zimt'; grams: number };

export function safetyHints(ingredients: readonly ScaledIngredient[]): SafetyHint[] {
  const tagged = (tag: FoodTag) => ingredients.filter(({ food }) => food.tags.includes(tag));
  const total = (list: readonly ScaledIngredient[]) => list.reduce((sum, { amount }) => sum + amount, 0);
  const hints: SafetyHint[] = [];

  const linseed = tagged('leinsamen_roh');
  if (linseed.length > 0) {
    const grams = total(linseed);
    hints.push({ kind: 'leinsamen', grams, level: linseedLevel(grams) });
  }
  if (tagged('tk_beere').length > 0) hints.push({ kind: 'tk_beere' });
  const cinnamon = tagged('zimt');
  if (cinnamon.length > 0) hints.push({ kind: 'zimt', grams: total(cinnamon) });
  return hints;
}

/** Zubereitungsschritte; bei Tiefkühlbeeren steht das Erhitzen aus dem Tag vorne. */
export function preparationSteps(
  steps: readonly Step[],
  ingredients: readonly ScaledIngredient[],
  portions: Portions,
  heatBerries: string,
): string[] {
  const berries = ingredients.some(({ food }) => food.tags.includes('tk_beere'));
  return [...(berries ? [heatBerries] : []), ...steps.map((step) => stepText(step, portions))];
}

export interface AllergenSummary {
  contains: Allergen[];
  mayContain: Allergen[];
  unknownNotes: LocalizedText[];
}

export function allergenSummary(foods: readonly Food[]): AllergenSummary {
  const contained = new Set(foods.flatMap((food) => food.allergens.contains));
  const traces = new Set(foods.flatMap((food) => food.allergens.mayContain));
  return {
    contains: ALLERGENS.filter((allergen) => contained.has(allergen)),
    mayContain: ALLERGENS.filter((allergen) => traces.has(allergen) && !contained.has(allergen)),
    unknownNotes: foods.flatMap((food) => (food.allergens.unknownNote ? [food.allergens.unknownNote] : [])),
  };
}
