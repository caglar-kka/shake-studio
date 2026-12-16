import { describe, expect, it } from 'vitest';
import tabelle from '../src/inhalte/naehrwerte-bls.json';
import { COMPUTED_NUTRIENTS, computeNutrition, roundSum, type NutrientTable } from '../src/kern/naehrwerte';
import { recipeById, validCollection, validFoods } from './daten';

const table: NutrientTable = tabelle;

describe('computeNutrition', () => {
  it('rechnet Gramm direkt und Milliliter über die Dichte', () => {
    const result = computeNutrition(
      [
        { foodId: 'vollmilch-3-5', amount: 100, unit: 'ml' },
        { foodId: 'banane', amount: 50, unit: 'g' },
      ],
      table,
    );
    expect(result.kcal.value).toBeCloseTo(1.031 * 62 + 0.5 * 79, 6);
    expect(result.kcal.complete).toBe(true);
  });

  it('wertet Unbekanntes nicht als 0, sondern meldet die Summe als unvollständig', () => {
    const result = computeNutrition(recipeById('nuss-honig-shake').ingredients, table);
    expect(result.fiber.complete).toBe(false);
    expect(result.fiber.missing).toEqual(['honig']);
  });

  it('rundet nur vollständige Summen kaufmännisch, Untergrenzen nie auf', () => {
    expect(roundSum({ value: 7.96, complete: true, missing: [] })).toBe(8);
    expect(roundSum({ value: 7.96, complete: false, missing: ['honig'] })).toBe(7);
    expect(roundSum({ value: 1.79, complete: false, missing: ['honig'] }, 1)).toBe(1.7);
    expect(roundSum({ value: 0, complete: false, missing: ['honig'] })).toBeNull();
    expect(roundSum({ value: 0, complete: true, missing: [] })).toBe(0);
  });

  it('meldet ml ohne hinterlegte Dichte als unbekannt', () => {
    const result = computeNutrition([{ foodId: 'banane', amount: 100, unit: 'ml' }], table);
    expect(result.kcal).toEqual({ value: 0, complete: false, missing: ['banane'] });
  });
});

describe('Nährwertdaten aus dem BLS', () => {
  it('haben für jedes Lebensmittel alle Felder', () => {
    for (const { id } of validFoods()) {
      expect(Object.keys(table.lebensmittel[id]?.je100g ?? {}), id).toEqual([...COMPUTED_NUTRIENTS]);
    }
  });

  it('ergeben für jeden Shake mindestens 1,3 g Omega-3 (ALA) aus den bekannten Anteilen', () => {
    for (const recipe of validCollection().recipes) {
      expect(computeNutrition(recipe.ingredients, table).omega3.value, recipe.id).toBeGreaterThanOrEqual(1.3);
    }
  });
});
