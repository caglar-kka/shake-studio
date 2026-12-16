/** Erfundene Zutaten für die Allergentests. Die App-Daten bleiben unberührt. */
import type { Allergen, EuGroup, Food } from '../src/kern/lebensmittel';
import { validFoods } from './daten';

function zutat(id: string, allergens: Partial<Food['allergens']>): Food {
  const vorlage = validFoods().find((food) => food.id === 'banane')!;
  return {
    ...vorlage,
    id,
    name: { de: id },
    allergens: { contains: [], unknown: [], mayContain: [], mayContainStatus: 'unbekannt', ...allergens },
  };
}

export const enthaelt = (art: Allergen): Food => zutat(`mit-${art}`, { contains: [art] });
export const nurSpuren = (art: Allergen): Food => zutat(`spuren-${art}`, { mayContain: [art] });
export const unbekannt = (group: EuGroup): Food => zutat(`offen-${group}`, { unknown: [group] });
