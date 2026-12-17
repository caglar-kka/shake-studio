import { afterEach, describe, expect, it } from 'vitest';
import { customToFood, type CustomFood } from '../src/kern/eigene-zutaten';
import { mixIngredients } from '../src/kern/mixer';
import { preparationSteps } from '../src/kern/hinweise';
import { scaleRecipe, PORTIONS } from '../src/kern/portion';
import { canShareText, copyTextVia, shareTextVia, type ShareEnv } from '../src/oberflaeche/teilen';
import { shareText } from '../src/oberflaeche/teilen-text';
import { registerCustomNutrition } from '../src/oberflaeche/werte';
import { validCollection, validFoods } from './daten';

afterEach(() => registerCustomNutrition([]));

const recipeText = (id: string, portions: (typeof PORTIONS)[number] = 1) => {
  const recipe = validCollection().recipes.find((entry) => entry.id === id)!;
  const scaled = scaleRecipe(recipe, validFoods(), portions);
  return shareText({
    name: recipe.title.de,
    portions,
    ingredients: scaled.ingredients,
    steps: preparationSteps(recipe.steps, scaled.ingredients, portions, 'Beeren erhitzen'),
  });
};

const custom = (patch: Partial<CustomFood> = {}): CustomFood => ({
  id: 'eigen:x1',
  name: 'Drachenfrucht',
  unit: 'g',
  contains: [],
  nutrition: { kcal: 60 },
  created: '2026-01-01T00:00:00.000Z',
  ...patch,
});

const fixedFoods = (...customs: CustomFood[]) => [...validFoods(), ...customs.map(customToFood)];

describe('Text zum Teilen: Rezepte', () => {
  it('enthält bei jedem der 12 Rezepte alle Pflichtteile', () => {
    const recipes = validCollection().recipes;
    expect(recipes).toHaveLength(12);
    for (const recipe of recipes) {
      const text = recipeText(recipe.id);
      expect(text, recipe.id).toContain(recipe.title.de);
      expect(text, recipe.id).toContain('Zutaten');
      expect(text, recipe.id).toContain('Zubereitung');
      expect(text, recipe.id).toContain('Nährwerte');
      expect(text, recipe.id).toContain('berechnete Schätzwerte');
      expect(text, recipe.id).toContain('Enthält (laut Standardzutaten)');
      expect(text, recipe.id).toContain('Mögliche Spuren');
      expect(text, recipe.id).toContain('Unbekannt');
      expect(text, recipe.id).toContain('Unbekannt bedeutet nicht frei.');
      expect(text, recipe.id).toContain('Prüfe die Packungen.');
      expect(text, recipe.id).toContain('Shakes ergänzen die normalen Mahlzeiten. Sie ersetzen sie nicht.');
      expect(text, recipe.id).not.toMatch(/NaN|undefined|null|\[object/);
    }
  });

  it('nennt die gewählten Portionen und rechnet die Mengen um', () => {
    const one = recipeText(validCollection().recipes[0]!.id, 1);
    const three = recipeText(validCollection().recipes[0]!.id, 3);
    expect(one).toContain('Zutaten für 1 Portion');
    expect(three).toContain('Zutaten für 3 Portionen');
    expect(one).not.toContain('Portionen: ');
    expect(three).not.toContain('Portionen: ');
    expect(three).not.toBe(one);
  });

  it('enthält alle zutreffenden Warnhinweise, jeden einmal', () => {
    for (const recipe of validCollection().recipes) {
      const text = recipeText(recipe.id, 2);
      const hasLinseed = recipe.ingredients.some(({ foodId }) => validFoods().find((food) => food.id === foodId)?.tags.includes('leinsamen_roh'));
      expect(text.includes('Hinweis zu Leinsamen'), recipe.id).toBe(hasLinseed);
      expect(text.split('Hinweis zu Leinsamen').length - 1, recipe.id).toBeLessThanOrEqual(1);
      expect(text.split('Hinweis zu Tiefkühlbeeren').length - 1, recipe.id).toBeLessThanOrEqual(1);
    }
  });

  it('enthält weder Anzeigename noch Foto noch Favoriten, Vorlieben oder Allergenfilter', () => {
    const text = recipeText(validCollection().recipes[0]!.id);
    expect(text).not.toMatch(/Anzeigename|Foto|Favorit|Vorliebe|Allergenfilter|data:|https?:/i);
  });

  it('nennt nie „sicher“, „frei von“ oder „fachlich geprüft“', () => {
    for (const recipe of validCollection().recipes) {
      expect(recipeText(recipe.id), recipe.id).not.toMatch(/\bsicher\b|frei von|fachlich geprüft/i);
    }
  });
});

describe('Text zum Teilen: eigene Shakes und Grenzfälle', () => {
  it('kennzeichnet eigene Zutaten und lässt unbekannte Werte nie als 0 stehen', () => {
    const mine = custom({ nutrition: { kcal: 60 } });
    registerCustomNutrition([mine]);
    const foods = fixedFoods(mine);
    const ingredients = mixIngredients([{ foodId: 'eigen:x1', amount: 100 }], foods);
    const text = shareText({ name: 'Mein Shake', portions: 1, ingredients, steps: [] });
    expect(text).toContain('Drachenfrucht (Eigene Angabe, nicht aus der App)');
    expect(text).toContain('Energie: ca. 60 kcal');
    // Eiweiß, Fett, Kohlenhydrate, Ballaststoffe, Omega-3 sind nicht eingetragen.
    expect(text).toContain('Eiweiß: keine Angabe');
    expect(text).toContain('Omega-3 (ALA): keine Angabe');
    expect(text).not.toMatch(/: (ca\. |mind\. )?0 g/);
  });

  it('nennt die Allergene einer eigenen Zutat und lässt alles Übrige unbekannt', () => {
    const mine = custom({ contains: ['sesam'] });
    registerCustomNutrition([mine]);
    const ingredients = mixIngredients([{ foodId: 'eigen:x1', amount: 50 }], fixedFoods(mine));
    const text = shareText({ name: 'Sesamshake', portions: 1, ingredients, steps: [] });
    expect(text).toContain('Enthält (laut Standardzutaten): Sesam');
    expect(text).toMatch(/Unbekannt: .*Glutenhaltiges Getreide/);
    expect(text).not.toContain('Keine der 14 Gruppen');
  });

  it('behandelt eine unbekannte Zutat als unvollständig: alles unbekannt, Energie nur „mind.“ oder keine Angabe', () => {
    const foods = validFoods();
    const banana = foods.find((food) => food.mixer && food.id.includes('banane'))!;
    const ingredients = mixIngredients([{ foodId: banana.id, amount: 100 }], foods);
    const text = shareText({ name: 'Alt', portions: 1, ingredients, unknown: [{ foodId: 'gibt-es-nicht', amount: 50 }], steps: [] });
    expect(text).toContain('Eine Zutat, die diese App-Version nicht kennt');
    expect(text).toContain('Enthält (laut Standardzutaten): Unbekannt');
    for (const group of ['Glutenhaltiges Getreide', 'Milch', 'Lupinen', 'Weichtiere']) expect(text).toContain(group);
    expect(text).toMatch(/Energie: (mind\. \d+ kcal|keine Angabe)/);
  });

  it('gibt bei einer Mischung ohne jede bekannte Zutat keinen kaputten Text aus', () => {
    const text = shareText({ name: 'Leer', portions: 0.5, ingredients: [], unknown: [{ foodId: 'x', amount: 10 }], steps: [] });
    expect(text).toContain('Leer');
    expect(text).toContain('½ Portion');
    expect(text).not.toMatch(/NaN|undefined/);
  });

  it('hängt bei Beeren mit Schalter „aus“ den Hinweis „Falls tiefgekühlt“ an, nur bei eigenen Shakes', () => {
    const foods = validFoods();
    const berry = foods.find((food) => food.frozenSwitch === true)!;
    const ingredients = mixIngredients([{ foodId: berry.id, amount: 100 }], foods);
    expect(shareText({ name: 'B', portions: 1, ingredients, steps: [], maybeFrozenHint: true })).toContain('Falls tiefgekühlt');
    expect(shareText({ name: 'B', portions: 1, ingredients, steps: [] })).not.toContain('Falls tiefgekühlt');
    const frozen = mixIngredients([{ foodId: berry.id, amount: 100, frozen: true }], foods);
    const text = shareText({ name: 'B', portions: 1, ingredients: frozen, steps: [], maybeFrozenHint: true });
    expect(text).toContain('Hinweis zu Tiefkühlbeeren');
    expect(text).toContain('tiefgekühlt');
  });

  it('übernimmt den Namen unverändert, auch mit Sonderzeichen', () => {
    const foods = validFoods();
    const food = foods.find((entry) => entry.mixer)!;
    const ingredients = mixIngredients([{ foodId: food.id, amount: food.mixer!.step }], foods);
    const text = shareText({ name: '<b>„Mein“ $& Shake</b>', portions: 1, ingredients, steps: [] });
    expect(text.startsWith('<b>„Mein“ $& Shake</b>\n')).toBe(true);
  });
});

describe('Teilen und Kopieren', () => {
  const data = { title: 'T', text: 'X' };

  it('bietet Teilen nur an, wenn das Gerät den Text annimmt', () => {
    expect(canShareText({}, 'T', 'X')).toBe(false);
    expect(canShareText({ share: async () => {} }, 'T', 'X')).toBe(true);
    expect(canShareText({ share: async () => {}, canShare: () => false }, 'T', 'X')).toBe(false);
    expect(canShareText({ share: async () => {}, canShare: () => { throw new Error('x'); } }, 'T', 'X')).toBe(false);
  });

  it('meldet geteilt, abgebrochen und Fehler getrennt', async () => {
    const sent: unknown[] = [];
    expect(await shareTextVia({ share: async (value) => void sent.push(value) }, 'T', 'X')).toBe('geteilt');
    expect(sent).toEqual([data]);
    const abort = Object.assign(new Error('zu'), { name: 'AbortError' });
    expect(await shareTextVia({ share: async () => { throw abort; } }, 'T', 'X')).toBe('abgebrochen');
    expect(await shareTextVia({ share: async () => { throw new Error('kaputt'); } }, 'T', 'X')).toBe('fehler');
    expect(await shareTextVia({}, 'T', 'X')).toBe('fehler');
  });

  it('kopiert in die Zwischenablage und meldet Misserfolg ohne Rückweg', async () => {
    let copied = '';
    const env: ShareEnv = { writeText: async (text) => void (copied = text) };
    expect(await copyTextVia(env, 'Hallo')).toBe(true);
    expect(copied).toBe('Hallo');
    expect(await copyTextVia({ writeText: async () => { throw new Error('verweigert'); } }, 'Hallo')).toBe(false);
    expect(await copyTextVia({}, 'Hallo')).toBe(false);
  });
});
