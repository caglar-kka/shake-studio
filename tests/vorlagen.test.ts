/** Datentest über alle Vorlagen und ihre Austausche (src/inhalte/vorlagen.json). */
import { describe, expect, it } from 'vitest';
import generatorJson from '../src/inhalte/generator.json';
import tabelle from '../src/inhalte/naehrwerte-bls.json';
import vorlagenJson from '../src/inhalte/vorlagen.json';
import { parseGeneratorData, parseTemplates, templateIngredients, type Side, type Template } from '../src/kern/generator';
import type { Food } from '../src/kern/lebensmittel';
import { validFoods } from './daten';

const foods = validFoods();
const byId = new Map(foods.map((food) => [food.id, food]));
const parsedData = parseGeneratorData(generatorJson, foods);
const parsedTemplates = parseTemplates(vorlagenJson, foods);
if (!parsedData.ok || !parsedTemplates.ok) throw new Error('Daten ungültig');
const data = parsedData.data;
const { templates, apart } = parsedTemplates.data;

const variants = templates.flatMap((template) =>
  (template.swap ? [false, true] : [false]).map((swapped) => ({
    template,
    swapped,
    label: `${template.nr} ${template.name}${swapped ? ' (Austausch)' : ''}`,
    ingredients: templateIngredients(template, swapped),
  })),
);
const rolesOf = (id: string) => data.rollen[id] ?? [];

const hit = (side: Side, food: Food) =>
  !(side.ausser?.includes(food.id) ?? false) &&
  ((side.rollen?.some((role) => rolesOf(food.id).includes(role)) ?? false) ||
    (side.zutaten?.includes(food.id) ?? false) ||
    (side.allergene?.some((kind) => food.allergens.contains.includes(kind) || food.allergens.mayContain.includes(kind)) ?? false) ||
    (side.tags?.some((tag) => food.tags.includes(tag)) ?? false));

describe('Vorlagen', () => {
  it('haben die vorgesehene Anzahl: 148 Vorlagen, 68 ohne Milch, 29 mit Austausch', () => {
    expect(templates).toHaveLength(148);
    expect(templates.filter((template) => template.noMilk)).toHaveLength(68);
    expect(templates.filter((template) => template.swap)).toHaveLength(29);
    expect(variants).toHaveLength(148 + 29);
  });

  it('lassen die gestrichenen Nummern 45, 56, 57, 96 und 108 aus', () => {
    const numbers = templates.map((template) => template.nr);
    for (const nr of [45, 56, 57, 96, 108]) expect(numbers).not.toContain(nr);
  });

  it('haben 3 bis 6 bekannte Zutaten ohne Doppelte', () => {
    for (const { ingredients, label } of variants) {
      expect(ingredients.length, label).toBeGreaterThanOrEqual(3);
      expect(ingredients.length, label).toBeLessThanOrEqual(6);
      expect(new Set(ingredients.map((entry) => entry.foodId)).size, label).toBe(ingredients.length);
      for (const entry of ingredients) expect(byId.get(entry.foodId)?.mixer, `${label}: ${entry.foodId}`).toBeDefined();
    }
  });

  it('bleiben unter der Höchstmenge im Mixer, auch beim Austausch', () => {
    for (const { ingredients, label } of variants) {
      for (const entry of ingredients) expect(entry.amount, `${label}: ${entry.foodId}`).toBeLessThanOrEqual(byId.get(entry.foodId)!.mixer!.max);
    }
  });

  it('enthalten Flüssigkeit', () => {
    for (const { ingredients, label } of variants) {
      expect(ingredients.some((entry) => rolesOf(entry.foodId).includes('fluessig')), label).toBe(true);
    }
  });

  it('halten die Grenzen aus generator.json ein', () => {
    for (const { ingredients, label } of variants) {
      for (const entry of ingredients) {
        const limit = data.grenzen[entry.foodId];
        if (limit) expect(entry.amount, `${label}: ${entry.foodId}`).toBeLessThanOrEqual(limit.hoechstens);
      }
    }
  });

  it('verletzen keine Regel aus generator.json', () => {
    for (const { ingredients, label } of variants) {
      const used = ingredients.map((entry) => byId.get(entry.foodId)!);
      for (const rule of data.regeln) {
        for (const x of used) {
          for (const y of used) {
            if (x.id !== y.id) expect(hit(rule.a, x) && hit(rule.b, y), `${label}: Regel ${rule.id} (${x.id}, ${y.id})`).toBe(false);
          }
        }
      }
    }
  });

  it('kombinieren nie Kiwi oder Ananas mit Soja und nie Ananas, Kiwi, Papaya mit Milch', () => {
    for (const { ingredients, label } of variants) {
      const ids = ingredients.map((entry) => entry.foodId);
      const used = ids.map((id) => byId.get(id)!);
      const sour = ids.some((id) => ['kiwi', 'ananas', 'ananassaft'].includes(id));
      const bitter = ids.some((id) => ['kiwi', 'ananas', 'ananassaft', 'papaya'].includes(id));
      if (sour) expect(used.some((food) => food.allergens.contains.includes('soja')), `${label}: Soja`).toBe(false);
      if (bitter) expect(used.some((food) => food.allergens.contains.includes('milch')), `${label}: Milch`).toBe(false);
    }
  });

  it('tragen „ohne Milch“ nur, wenn keine Zutat Milch enthält', () => {
    for (const template of templates.filter((entry: Template) => entry.noMilk)) {
      for (const swapped of template.swap ? [false, true] : [false]) {
        for (const entry of templateIngredients(template, swapped)) {
          expect(byId.get(entry.foodId)!.allergens.contains, `${template.nr}: ${entry.foodId}`).not.toContain('milch');
        }
      }
    }
  });

  it('tragen „ohne Milch“ nur, wenn der Milch-Status jeder Zutat belegt „nicht enthalten“ ist (auch nicht „unbekannt“)', () => {
    const offen: string[] = [];
    for (const template of templates.filter((entry: Template) => entry.noMilk)) {
      for (const swapped of template.swap ? [false, true] : [false]) {
        for (const entry of templateIngredients(template, swapped)) {
          const { contains, unknown } = byId.get(entry.foodId)!.allergens;
          if (contains.includes('milch') || unknown.includes('milch')) offen.push(`${template.nr} ${template.name}: ${entry.foodId}${swapped ? ' (Austausch)' : ''}`);
        }
      }
    }
    expect(offen).toEqual([]);
  });

  it('haben keinen Namen doppelt, auch nicht bei anderer Groß- und Kleinschreibung, und keinen Zusatz „(ohne Milch)“ im Namen', () => {
    const names = templates.map((template) => template.name.toLocaleLowerCase('de'));
    expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([]);
    expect(templates.filter((template) => /\(ohne Milch\)/i.test(template.name))).toEqual([]);
  });

  it('Vorlage 86 „Zitronen-Sorbet-Kiwi“: Milch bei Zitronensorbet ist unbekannt, deshalb nicht als „ohne Milch“ geführt', () => {
    const template = templates.find((entry) => entry.nr === 86)!;
    expect(template.name).toBe('Zitronen-Sorbet-Kiwi');
    expect(byId.get('zitronensorbet')!.allergens.unknown).toContain('milch');
    expect(template.noMilk).toBeFalsy();
  });

  it('nennen in den Gruppen „nie zusammen“ nur vorhandene Nummern', () => {
    const numbers = new Set(templates.map((template) => template.nr));
    expect(apart.length).toBe(24);
    for (const group of apart) for (const nr of group) expect(numbers.has(nr), String(nr)).toBe(true);
  });

  it('rechnen getrocknete Cranberries als gezuckert und sagen es', () => {
    const entry = (tabelle.lebensmittel as Record<string, { annahme?: string; anzeige?: string }>)['getrocknete-cranberries'];
    expect(entry?.annahme).toContain('gezuckert');
    expect(entry?.anzeige).toContain('gezuckert gerechnet');
  });
});
