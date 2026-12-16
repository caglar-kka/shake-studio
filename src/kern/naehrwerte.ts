/** Nährwerte aus Lebensmitteldaten und Mengen. Diese berechneten Werte zeigt die App. */
import type { Nutrient, Recipe } from './rezepte';

export type ComputedNutrient = Nutrient | 'kcal';
export const COMPUTED_NUTRIENTS: readonly ComputedNutrient[] = ['kcal', 'protein', 'fat', 'carbs', 'fiber', 'omega3'];

export interface NutrientTable {
  /** Dichte je Lebensmittel-ID, nötig für Mengen in ml. */
  dichten: Record<string, { gJeMl: number } | undefined>;
  /** anzeige: Annahme, die die App beim Rezept nennt. */
  lebensmittel: Record<string, { je100g: Record<ComputedNutrient, number | null>; anzeige?: string } | undefined>;
}

export interface Sum {
  /** Summe der bekannten Anteile. Bei `complete: false` also eine Untergrenze. */
  value: number;
  complete: boolean;
  /** Lebensmittel, deren Anteil unbekannt ist. */
  missing: string[];
}

/**
 * Gerundeter Wert einer Summe. Untergrenzen werden abgerundet, nie auf.
 * null = unbekannt (kein bekannter Anteil), nie 0.
 */
export function roundSum({ value, complete }: Sum, decimals = 0): number | null {
  if (!complete && value === 0) return null;
  const factor = 10 ** decimals;
  const scaled = value * factor;
  return (complete ? Math.round(scaled) : Math.floor(scaled + 1e-9)) / factor;
}

/** Unbekannt ist nie 0: Fehlende Anteile machen die Summe unvollständig. */
export function computeNutrition(
  ingredients: Recipe['ingredients'],
  table: NutrientTable,
): Record<ComputedNutrient, Sum> {
  const sum = (nutrient: ComputedNutrient): Sum => {
    let value = 0;
    const missing: string[] = [];
    for (const { foodId, amount, unit } of ingredients) {
      const per100 = table.lebensmittel[foodId]?.je100g[nutrient] ?? null;
      const factor = unit === 'ml' ? (table.dichten[foodId]?.gJeMl ?? null) : 1;
      if (per100 === null || factor === null) missing.push(foodId);
      else value += (amount * factor * per100) / 100;
    }
    return { value, complete: missing.length === 0, missing };
  };

  return Object.fromEntries(COMPUTED_NUTRIENTS.map((n) => [n, sum(n)])) as Record<ComputedNutrient, Sum>;
}
