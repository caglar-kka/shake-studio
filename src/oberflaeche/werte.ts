/** Berechnete Nährwerte für die Anzeige: immer als Schätzwert oder Untergrenze gekennzeichnet. */
import tabelle from '../inhalte/naehrwerte-bls.json';
import { customNutrition, type CustomFood } from '../kern/eigene-zutaten';
import { roundKcal } from '../kern/hinweise';
import { computeNutrition, roundSum, type ComputedNutrient, type NutrientTable, type Sum } from '../kern/naehrwerte';
import type { Ingredient, Nutrient } from '../kern/rezepte';
import { formatNumber, formatOmega3, t } from './texte';

const base: NutrientTable = tabelle;
let table: NutrientTable = base;

/** Ergänzt die Tabelle um die eigenen Zutaten; ohne Aufruf oder mit leerer Liste gilt nur die BLS-Tabelle. */
export function registerCustomNutrition(customs: readonly CustomFood[]): void {
  const own = customNutrition(customs);
  table = {
    dichten: { ...base.dichten, ...own.dichten },
    lebensmittel: { ...base.lebensmittel, ...own.lebensmittel },
  };
}

export const nutritionOf = (ingredients: readonly Ingredient[]) => computeNutrition([...ingredients], table);

/** Werte für den Ring: unvollständige Summen zählen als unbekannt. */
export function knownValues(sums: Record<ComputedNutrient, Sum>): Record<Nutrient, number | null> {
  const known = ({ value, complete }: Sum) => (complete ? value : null);
  return {
    protein: known(sums.protein),
    fat: known(sums.fat),
    carbs: known(sums.carbs),
    fiber: known(sums.fiber),
    omega3: known(sums.omega3),
  };
}

export interface Estimate {
  /** „ca.“ oder, bei unvollständiger Summe, „mind.“. */
  prefix: string;
  value: string;
}

/** kcal in 5er-Schritten; Untergrenzen werden abgerundet. null = unbekannt. */
export function kcalEstimate({ value, complete }: Sum): Estimate | null {
  const rounded = complete ? roundKcal(value) : Math.floor(value / 5) * 5;
  if (!complete && rounded === 0) return null;
  return { prefix: t(complete ? 'wert.ca' : 'wert.mindestens'), value: formatNumber(rounded) };
}

export function kcalText(sum: Sum): string {
  const estimate = kcalEstimate(sum);
  return estimate ? t('detail.kcal', `${estimate.prefix} ${estimate.value}`) : t('naehrwert.fehlt');
}

/** Ganze Gramm, Omega-3 mit einer Dezimale. null = unbekannt, nie 0. */
export function gramText(nutrient: Nutrient, sum: Sum): string | null {
  const omega3 = nutrient === 'omega3';
  const rounded = roundSum(sum, omega3 ? 1 : 0);
  if (rounded === null || (!sum.complete && rounded === 0)) return null;
  const number = omega3 ? formatOmega3(rounded) : formatNumber(rounded);
  return `${t(sum.complete ? 'wert.ca' : 'wert.mindestens')} ${number} g`;
}

/** Annahmen hinter den Werten dieser Zutaten, jede einmal. */
export function assumptions(ingredients: readonly Ingredient[]): string[] {
  return [...new Set(ingredients.flatMap(({ foodId }) => table.lebensmittel[foodId]?.anzeige ?? []))];
}
