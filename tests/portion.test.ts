import { describe, expect, it } from 'vitest';
import { allergenSummary, linseedLevel, safetyHints } from '../src/kern/hinweise';
import { PORTIONS, scaleRecipe, type Portions } from '../src/kern/portion';
import type { Recipe } from '../src/kern/rezepte';
import { recipeById, validCollection, validFoods } from './daten';

const foods = validFoods();
const scaled = (id: string, portions: Portions) => scaleRecipe(recipeById(id), foods, portions);

describe('scaleRecipe', () => {
  it('bietet genau die vier Portionen an', () => {
    expect(PORTIONS).toEqual([0.5, 1, 2, 3]);
  });

  it.each([
    [0.5, 125, 17.5, 4, 220],
    [1, 250, 35, 8, 440],
    [2, 500, 70, 16, 880],
    [3, 750, 105, 24, 1320],
  ] as const)('skaliert %s Portionen linear', (portions, milk, peanut, linseed, ml) => {
    const result = scaled('schoko-erdnuss-shake', portions);
    const amount = (id: string) => result.ingredients.find((entry) => entry.foodId === id)?.amount;
    expect(amount('vollmilch-3-5')).toBe(milk);
    expect(amount('erdnussmus')).toBe(peanut);
    expect(amount('leinsamen-geschrotet')).toBe(linseed);
    expect(result.yieldMl).toBe(ml);
  });

  it('rundet nicht', () => {
    expect(scaled('nuss-honig-shake', 0.5).yieldMl).toBe(215);
  });

  it('nennt Haushaltsmaße nur bei 1 Portion', () => {
    const measures = (portions: Portions) =>
      scaled('schoko-erdnuss-shake', portions).ingredients.flatMap((entry) => entry.measure?.de ?? []);
    expect(measures(1)).toContain('1¾ EL');
    for (const portions of [0.5, 2, 3] as const) expect(measures(portions)).toEqual([]);
  });

  it('verändert das Rezept selbst nicht', () => {
    const recipe = recipeById('schoko-erdnuss-shake');
    scaleRecipe(recipe, foods, 3);
    expect(recipe.ingredients[0]?.amount).toBe(250);
  });
});

describe('Leinsamen', () => {
  it.each([
    [14.9, 0],
    [15, 1],
    [20, 1],
    [20.1, 2],
  ] as const)('%s g ergibt Stufe %i', (grams, level) => {
    expect(linseedLevel(grams)).toBe(level);

    const recipe: Recipe = {
      ...recipeById('schoko-erdnuss-shake'),
      ingredients: [{ foodId: 'leinsamen-geschrotet', amount: grams, unit: 'g' }],
    };
    expect(safetyHints(scaleRecipe(recipe, foods, 1).ingredients)).toEqual([{ kind: 'leinsamen', grams, level }]);
  });

  it.each([
    ['schoko-erdnuss-shake', [0, 0, 1, 2]],
    ['orientalischer-dattel-erdnuss-shake', [0, 0, 0, 1]],
  ] as const)('%s warnt je Portion wie in der Vorlage', (id, levels) => {
    const actual = PORTIONS.map((portions) => {
      const hint = safetyHints(scaled(id, portions).ingredients).find((entry) => entry.kind === 'leinsamen');
      return hint?.kind === 'leinsamen' ? hint.level : undefined;
    });
    expect(actual).toEqual(levels);
  });
});

describe('Hinweise aus Tags', () => {
  const recipesWith = (kind: string) =>
    validCollection()
      .recipes.filter((recipe) => safetyHints(scaleRecipe(recipe, foods, 1).ingredients).some((hint) => hint.kind === kind))
      .map((recipe) => recipe.id)
      .sort();

  it('trifft genau die betroffenen Rezepte', () => {
    expect(recipesWith('leinsamen')).toHaveLength(7);
    expect(recipesWith('tk_beere')).toEqual(['beeren-quark-shake', 'beeren-quark-shake-mit-sahne']);
    expect(recipesWith('zimt')).toEqual(['bananenbrot-shake', 'dattel-zimt-shake']);
  });

  it('skaliert die Zimtmenge mit', () => {
    expect(safetyHints(scaled('dattel-zimt-shake', 3).ingredients)).toContainEqual({ kind: 'zimt', grams: 3 });
  });
});

describe('Allergene', () => {
  const summary = (id: string) => allergenSummary(scaled(id, 1).ingredients.map((entry) => entry.food));

  it('fasst die Angaben der Standardzutaten zusammen', () => {
    expect(summary('xxl-nuss-shake').contains).toEqual(['milch', 'hafer', 'haselnuesse', 'mandeln', 'walnuesse']);
    expect(summary('mango-joghurt-shake').contains).toEqual(['milch']);
  });

  it('führt Ei beim Vanilleeis als unbekannt, nicht als enthalten oder frei', () => {
    const result = summary('vanille-bananen-shake');
    expect(result.contains).toEqual(['milch']);
    expect(result.unknownNotes[0]?.de).toContain('ggf. Ei');
  });
});
