import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { energyShares } from '../src/kern/energie';
import { PORTIONS, scaleRecipe } from '../src/kern/portion';
import { sources } from '../src/oberflaeche/ansichten';
import { gramText, kcalText, knownValues, nutritionOf, assumptions } from '../src/oberflaeche/werte';
import { recipeById, validCollection, validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';

const sum = (value: number, complete = true) => ({ value, complete, missing: complete ? [] : ['honig'] });
const sumsFor = (id: string, portions: (typeof PORTIONS)[number] = 1) =>
  nutritionOf(scaleRecipe(recipeById(id), validFoods(), portions).ingredients);

afterEach(() => vi.unstubAllGlobals());
beforeEach(() => vi.stubGlobal('document', fakeDocument));

describe('Schätzwerte', () => {
  it('stehen als „ca.“, Untergrenzen als „mind.“ und abgerundet', () => {
    expect(kcalText(sum(352.6))).toBe('ca. 355 kcal');
    expect(kcalText(sum(354, false))).toBe('mind. 350 kcal');
    expect(gramText('protein', sum(20.6))).toBe('ca. 21 g');
    expect(gramText('fiber', sum(7.9, false))).toBe('mind. 7 g');
    expect(gramText('omega3', sum(2))).toBe('ca. 2,0 g');
  });

  it('zeigen Unbekanntes nie als 0', () => {
    expect(gramText('fiber', sum(0, false))).toBeNull();
    expect(gramText('fiber', sum(0.4, false))).toBeNull();
    expect(kcalText(sum(0, false))).toBe('keine Angabe');
  });

  it('nennen die Annahmen zu Datteln, Kakao, Beeren, Zimt und Honig', () => {
    const all = validCollection().recipes.flatMap((recipe) => assumptions(recipe.ingredients)).join(' ');
    for (const word of ['getrocknet', 'stark entölt', 'Sauerkirschen', 'USDA', 'unvollständig']) expect(all).toContain(word);
    expect(assumptions(recipeById('mango-joghurt-shake').ingredients).join(' ')).toContain('Datteln');
  });
});

describe('je Rezept und Portion', () => {
  it('skaliert linear, und der Ring bleibt gleich', () => {
    for (const recipe of validCollection().recipes) {
      const one = sumsFor(recipe.id);
      const percent = energyShares(knownValues(one))?.map((entry) => entry.percent);
      expect(percent?.reduce((a, b) => a + b, 0), recipe.id).toBe(100);
      for (const portions of PORTIONS) {
        const scaled = sumsFor(recipe.id, portions);
        expect(scaled.kcal.value).toBeCloseTo(one.kcal.value * portions, 6);
        expect(energyShares(knownValues(scaled))?.map((entry) => entry.percent)).toEqual(percent);
      }
    }
  });
});

describe('Info: Quellen', () => {
  it('nennt Institut, BLS 4.0, Lizenz und dass es ein Auszug ist', () => {
    const list = sources() as unknown as Element;
    for (const word of ['Max Rubner-Institut', 'BLS 4.0', 'CC BY 4.0', 'Auszug', 'USDA']) expect(list.textContent).toContain(word);
    expect(list.all('a').map((link) => link.attributes.href)).toEqual([
      'https://doi.org/10.25826/Data20251217-134202-0',
      'https://creativecommons.org/licenses/by/4.0/deed.de',
    ]);
  });
});
