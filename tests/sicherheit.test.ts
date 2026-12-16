import { describe, expect, it } from 'vitest';
import tabelle from '../src/inhalte/naehrwerte-bls.json';
import texte from '../src/inhalte/texte.de.json';
import { preparationSteps } from '../src/kern/hinweise';
import { PORTIONS, scaleRecipe } from '../src/kern/portion';
import { t } from '../src/oberflaeche/texte';
import { recipeById, validCollection, validFoods } from './daten';

const BERRY_RECIPES = ['beeren-quark-shake', 'beeren-quark-shake-mit-sahne'];

describe('Leinsamen-Regel', () => {
  it('hat in keiner Portion mehr als 10 g Leinsamen', () => {
    for (const recipe of validCollection().recipes) {
      const grams = scaleRecipe(recipe, validFoods(), 1)
        .ingredients.filter(({ food }) => food.tags.includes('leinsamen_roh'))
        .reduce((sum, { amount }) => sum + amount, 0);
      expect(grams, recipe.id).toBeLessThanOrEqual(10);
    }
  });

  it('zählt Portionen und nennt die Grenze von 20 g', () => {
    expect(t('leinsamen.regel')).toContain('höchstens zwei Rezeptportionen mit Leinsamen');
    expect(t('leinsamen.regel')).toContain('nicht mehr als 20 g');
    expect(t('leinsamen.regel')).not.toContain('Shakes');
  });
});

describe('Tiefkühlbeeren', () => {
  it('stellt das Erhitzen nur bei den Beerenrezepten an den Anfang der Zubereitung', () => {
    for (const recipe of validCollection().recipes) {
      for (const portions of PORTIONS) {
        const { ingredients } = scaleRecipe(recipe, validFoods(), portions);
        const steps = preparationSteps(recipe.steps, ingredients, portions, t('schritt.tk_beere'));
        const berries = BERRY_RECIPES.includes(recipe.id);
        expect(steps.indexOf(t('schritt.tk_beere')), recipe.id).toBe(berries ? 0 : -1);
        expect(steps).toHaveLength(recipe.steps.length + (berries ? 1 : 0));
      }
    }
  });

  it.each(['schritt.tk_beere', 'beeren.text'] as const)('nennt in %s Temperatur, Dauer-Warnung und Abkühlen', (key) => {
    expect(t(key)).toContain('gleichmäßig und vollständig auf über 90 °C Kerntemperatur');
    expect(t(key)).toContain('kurzes Erhitzen reicht nicht');
    expect(t(key)).toContain('erst danach zugeben');
  });

  it('schreibt dem BfR weder das Abkühlen noch eine Dauer zu', () => {
    const bfr = t('beeren.text').split('Laut BfR')[1] ?? '';
    expect(bfr).not.toBe('');
    expect(bfr).not.toMatch(/abkühl|Minute/i);
  });
});

describe('Zimt', () => {
  it('behauptet nicht, dass es Cassia-Zimt ist', () => {
    expect(t('zimt.text', 1)).toContain('ist hier nicht bekannt');
    expect(recipeById('dattel-zimt-shake').ingredients.map((i) => i.foodId)).toContain('zimt-gemahlen');
    expect(validFoods().find((f) => f.id === 'zimt-gemahlen')?.name.de).toBe('Zimt, gemahlen');
  });

  it('unterstellt weder in Texten noch in Daten eine Sorte', () => {
    const alles = JSON.stringify([texte, validFoods(), validCollection(), tabelle]);
    expect(alles).not.toMatch(/meist Cassia|zimt_cassia/i);
  });
});

describe('Kakao und Beerenmischung', () => {
  it.each(['backkakao', 'beeren'] as const)('führt bei %s die Sorte als nicht angegeben', (id) => {
    expect(tabelle.lebensmittel[id].sorte).toBe('nicht angegeben');
  });
});
