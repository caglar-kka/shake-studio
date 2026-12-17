import { describe, expect, it } from 'vitest';
import { roundKcal } from '../src/kern/hinweise';
import { PORTIONS, scaleRecipe, stepText } from '../src/kern/portion';
import { formatOmega3, t } from '../src/oberflaeche/texte';
import { kcalEstimate, nutritionOf } from '../src/oberflaeche/werte';
import { recipeById, validCollection, validFoods } from './daten';

describe('Rundung der Anzeige', () => {
  it.each([
    [352.5, 355],
    [347.5, 350],
    [342.5, 345],
    [352.4, 350],
    [700, 700],
  ])('rundet %s kcal auf %i', (kcal, shown) => {
    expect(roundKcal(kcal)).toBe(shown);
  });

  it('zeigt jede skalierte kcal-Zahl als Vielfaches von 5', () => {
    for (const recipe of validCollection().recipes) {
      for (const portions of PORTIONS) {
        const sums = nutritionOf(scaleRecipe(recipe, validFoods(), portions).ingredients);
        expect(Number(kcalEstimate(sums.kcal)?.value) % 5).toBe(0);
      }
    }
  });

  it.each([
    [2, '2,0'],
    [1.15, '1,2'],
    [2.3, '2,3'],
    [4.6, '4,6'],
    [0, '0'],
    [0.04, '0'],
  ])('zeigt %s g Omega-3 als %s', (grams, shown) => {
    expect(formatOmega3(grams)).toBe(shown);
  });

  it('setzt Ersetzungszeichen unverändert ein', () => {
    expect(t('rezepte.kcal', '$&')).toBe('$& kcal / Portion');
  });
});

describe('Mehrzahl in den Schritten', () => {
  const step = () => recipeById('mango-joghurt-shake').steps[0]!;

  it('bleibt bis 1 Portion in der Einzahl', () => {
    expect(stepText(step(), 0.5)).toContain('Die Dattel 5');
    expect(stepText(step(), 1)).toContain('Die Dattel 5');
  });

  it('steht ab 2 Portionen in der Mehrzahl', () => {
    expect(stepText(step(), 2)).toContain('Die Datteln 5');
    expect(stepText(step(), 3)).toContain('Die Datteln 5');
  });

  it('nennt bei mehreren Portionen nirgends mehr „Die Dattel“ oder ein einzelnes Glas', () => {
    for (const recipe of validCollection().recipes) {
      for (const entry of recipe.steps) {
        expect(stepText(entry, 3)).not.toMatch(/Die Dattel |^Dattel,|der Banane|Ins Glas|500-ml-Glas /);
      }
    }
  });
});
