import { describe, expect, it } from 'vitest';
import { parseFoods } from '../src/kern/lebensmittel';
import {
  changeAmount,
  CREAM,
  fillLevel,
  LINSEED_MAX,
  maxAmount,
  measureText,
  mixColor,
  mixIngredients,
  toStored,
  type Mix,
} from '../src/kern/mixer';
import { mixerFoods } from '../src/oberflaeche/mixer';
import { validCollection, validFoods } from './daten';

const foods = mixerFoods(validFoods(), validCollection());
const food = (id: string) => foods.find((entry) => entry.id === id)!;
const linseed = food('leinsamen-geschrotet');
const mixOf = (entries: Record<string, number>): Mix => new Map(Object.entries(entries));
const colorOf = (entries: Record<string, number>) => mixColor(mixIngredients(toStored(mixOf(entries)), foods));

function press(id: string, times: number, direction: 1 | -1 = 1, start: Mix = new Map()): Mix {
  let mix = start;
  for (let i = 0; i < times; i += 1) mix = changeAmount(mix, food(id), direction, foods);
  return mix;
}

describe('Zutaten im Mixer', () => {
  it('sind genau die Zutaten der zwölf Rezepte, jede in einer der vier Gruppen', () => {
    const used = new Set(validCollection().recipes.flatMap((recipe) => recipe.ingredients.map((i) => i.foodId)));
    expect(new Set(foods.map((entry) => entry.id))).toEqual(used);
    expect(new Set(foods.map((entry) => entry.mixer!.group))).toEqual(new Set(['fluessig', 'obst', 'nuesse', 'extras']));
    expect(linseed.mixer!.group).toBe('nuesse');
  });

  it('rechnen in der Einheit, die die Rezepte verwenden', () => {
    for (const recipe of validCollection().recipes) {
      for (const { foodId, unit } of recipe.ingredients) expect(food(foodId).mixer!.unit, foodId).toBe(unit);
    }
  });

  it('lassen jede Menge eines Rezepts unterhalb der Höchstmenge zu', () => {
    for (const recipe of validCollection().recipes) {
      for (const { foodId, amount } of recipe.ingredients) {
        expect(food(foodId).mixer!.max, `${recipe.id}: ${foodId}`).toBeGreaterThanOrEqual(amount);
      }
    }
  });

  it('gehen in festen Schritten von 0 bis zur Höchstmenge und zurück', () => {
    for (const entry of foods) {
      const { step, max } = entry.mixer!;
      const full = press(entry.id, max / step + 3);
      expect(full.get(entry.id), entry.id).toBe(max);
      expect(press(entry.id, 1, -1, full).get(entry.id) ?? 0, entry.id).toBe(max - step);
      expect(press(entry.id, max / step + 3, -1, full).has(entry.id), entry.id).toBe(false);
    }
  });

  it('nennen die Haushaltsmaße der Rezepte', () => {
    expect(measureText(food('banane'), 100)).toBe('1 kleine Banane');
    expect(measureText(food('banane'), 50)).toBe('½ kleine Banane');
    expect(measureText(food('banane'), 150)).toBe('1½ kleine Bananen');
    expect(measureText(food('honig'), 15)).toBe('¾ EL');
    expect(measureText(food('avocado'), 80)).toBe('½ Avocado');
    expect(measureText(food('vanilleeis'), 100)).toBe('2 Kugeln');
    expect(measureText(food('walnuesse'), 10)).toBeNull();
    expect(measureText(food('banane'), 0)).toBeNull();
    expect(measureText(food('banane'), 33)).toBeNull();
  });
});

describe('Leinsamen', () => {
  it('gehen nie über 20 g je Shake', () => {
    expect(LINSEED_MAX).toBe(20);
    expect(press(linseed.id, 50).get(linseed.id)).toBe(20);
    expect(maxAmount(new Map(), linseed, foods)).toBe(20);
  });

  it('bleiben bei 20 g, auch wenn die Daten mehr erlauben würden', () => {
    const generous = { ...linseed, mixer: { ...linseed.mixer!, max: 100 } };
    let mix: Mix = new Map();
    for (let i = 0; i < 30; i += 1) mix = changeAmount(mix, generous, 1, [generous]);
    expect(mix.get(linseed.id)).toBe(20);
    expect(mixIngredients([{ foodId: linseed.id, amount: 90 }], [generous])[0]!.amount).toBe(20);
  });

  it('teilen sich die 20 g, falls es je zwei Leinsamen-Lebensmittel gibt', () => {
    const second = { ...linseed, id: 'leinsamen-zwei' };
    const both = [linseed, second];
    expect(maxAmount(mixOf({ [linseed.id]: 15 }), second, both)).toBe(5);
    const stored = [{ foodId: linseed.id, amount: 15 }, { foodId: second.id, amount: 15 }];
    expect(mixIngredients(stored, both).map((entry) => entry.amount)).toEqual([15, 5]);
  });

  it('werden auch bei gespeicherten Shakes begrenzt', () => {
    expect(mixIngredients([{ foodId: linseed.id, amount: 500 }], foods)[0]!.amount).toBe(20);
  });
});

describe('Farbe der Mischung', () => {
  it.each([
    ['Kakao braun', { backkakao: 5, banane: 200, beeren: 150 }, 'backkakao'],
    ['Beeren pink', { beeren: 25, mango: 200, banane: 200 }, 'beeren'],
    ['Mango orange', { mango: 20, avocado: 160, banane: 200 }, 'mango'],
    ['Avocado grün', { avocado: 40, banane: 200 }, 'avocado'],
    ['Banane gelb', { banane: 50, 'vollmilch-3-5': 500 }, 'banane'],
  ])('%s', (_label, mix, main) => {
    expect(colorOf(mix)).toBe(food(main).color);
  });

  it('ist sonst und bei leerem Mixer Creme', () => {
    expect(colorOf({ 'vollmilch-3-5': 250, datteln: 100, honig: 40 })).toBe(CREAM);
    expect(colorOf({})).toBe(CREAM);
  });

  it('ist Creme, wenn einer Zutat der Farbwert fehlt', () => {
    const { color: _color, ...plain } = food('beeren');
    expect(mixColor(mixIngredients([{ foodId: 'beeren', amount: 50 }], [plain]))).toBe(CREAM);
  });

  it('steht als gültiger Farbwert in den Daten jeder Zutat', () => {
    for (const entry of foods) expect(entry.color, entry.id).toMatch(/^#[0-9A-F]{6}$/);
  });
});

describe('Füllstand', () => {
  const level = (mix: Record<string, number>) => fillLevel(mixIngredients(toStored(mixOf(mix)), foods));

  it('steigt mit der Menge und endet bei voll', () => {
    expect(level({})).toBe(0);
    expect(level({ 'vollmilch-3-5': 250 })).toBeGreaterThan(level({ 'vollmilch-3-5': 50 }));
    expect(level({ 'vollmilch-3-5': 500, banane: 200, mango: 200 })).toBe(1);
  });
});

describe('gespeicherte Zutaten', () => {
  it('lässt Unbekanntes und Mengen von 0 weg', () => {
    const stored = [{ foodId: 'gibt-es-nicht', amount: 5 }, { foodId: 'banane', amount: 0 }];
    expect(mixIngredients(stored, foods)).toEqual([]);
  });
});

describe('Lebensmittelprüfung für den Mixer', () => {
  const base = {
    id: 'x',
    name: { de: 'X' },
    tags: [],
    allergens: { contains: [], mayContain: [], mayContainStatus: 'unbekannt' },
    icon: 'leaf',
    dot: 'cream',
  };
  const parse = (fields: object) => parseFoods({ schemaVersion: 1, foods: [{ ...base, ...fields }] });

  it('erlaubt Lebensmittel ohne Mixer-Angaben und ohne Farbe', () => {
    expect(parse({}).ok).toBe(true);
  });

  it.each([
    { color: 'rot' },
    { mixer: { group: 'obst', unit: 'g', step: 30, max: 100 } },
    { mixer: { group: 'obst', unit: 'g', step: 0, max: 100 } },
    { mixer: { group: 'gemuese', unit: 'g', step: 10, max: 100 } },
  ])('lehnt %j ab', (fields) => {
    expect(parse(fields).ok).toBe(false);
  });
});
