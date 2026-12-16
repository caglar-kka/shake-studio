import type { Nutrient } from './rezepte';

/** Reihenfolge im Ring und in der Liste. */
export const MACROS = ['protein', 'fat', 'carbs'] as const;
export type Macro = (typeof MACROS)[number];

const KCAL_PER_GRAM: Record<Macro, number> = { protein: 4, fat: 9, carbs: 4 };

export interface EnergyShare {
  macro: Macro;
  /** Ungerundet, 0 bis 1: für die Ringsegmente. */
  share: number;
  /** Ganze Prozent für den Text; zusammen immer 100. */
  percent: number;
}

/**
 * Energieverteilung nur aus Eiweiß, Fett und Kohlenhydraten.
 * null, wenn ein Wert fehlt oder alle drei 0 sind.
 */
export function energyShares(nutrition: Record<Nutrient, number | null>): EnergyShare[] | null {
  const energies: { macro: Macro; kcal: number }[] = [];
  for (const macro of MACROS) {
    const grams = nutrition[macro];
    if (grams === null) return null;
    energies.push({ macro, kcal: grams * KCAL_PER_GRAM[macro] });
  }
  const total = energies.reduce((sum, entry) => sum + entry.kcal, 0);
  if (total <= 0) return null;

  const shares = energies.map(({ macro, kcal }) => ({ macro, share: kcal / total, percent: Math.floor((kcal * 100) / total) }));
  // Größte Reste zuerst aufrunden, damit die Summe 100 ergibt.
  const missing = 100 - shares.reduce((sum, entry) => sum + entry.percent, 0);
  [...shares]
    .sort((a, b) => ((b.share * 100) % 1) - ((a.share * 100) % 1))
    .slice(0, missing)
    .forEach((entry) => (entry.percent += 1));
  return shares;
}
