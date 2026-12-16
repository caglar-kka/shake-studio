/** Die gemeinsame Allergenregel im Kern (docs/allergene.md). */
import { describe, expect, it } from 'vitest';
import lebensmittel from '../src/inhalte/lebensmittel.json';
import {
  allergenStatus,
  blockedBy,
  filterStatus,
  ingredientFoods,
  isBlocked,
  statusLevel,
} from '../src/kern/allergenfilter';
import { allergenSummary } from '../src/kern/hinweise';
import { ALLERGENS, ALLERGEN_GROUP, EU_GROUPS, parseFoods, type EuGroup, type Food } from '../src/kern/lebensmittel';
import { validFoods } from './daten';
import { nurSpuren, unbekannt, enthaelt } from './zutaten';

/** Alle Reihenfolgen. */
const reihenfolgen = <T>(list: T[]): T[][] =>
  list.length <= 1 ? [list] : list.flatMap((item, i) => reihenfolgen(list.filter((_, j) => i !== j)).map((rest) => [item, ...rest]));

describe('Rangfolge je Allergen', () => {
  it('widersprüchliche Status: „enthält“ gewinnt in jeder Reihenfolge', () => {
    const zutaten = [enthaelt('milch'), nurSpuren('milch'), unbekannt('milch')];
    for (const foods of reihenfolgen(zutaten)) {
      expect(filterStatus(foods, ['milch'])).toEqual({ contains: ['milch'], traces: [], unknown: [] });
      expect(statusLevel(filterStatus(foods, ['milch'], true))).toBe('enthaelt');
    }
  });

  it('Spuren und „unbekannt“ derselben Gruppe werden beide genannt, in jeder Reihenfolge', () => {
    for (const foods of reihenfolgen([nurSpuren('milch'), unbekannt('milch')])) {
      const status = filterStatus(foods, ['milch']);
      expect(status).toEqual({ contains: [], traces: ['milch'], unknown: ['milch'] });
      expect(statusLevel(status)).toBe('spuren');
    }
  });

  it('„enthält“ verdrängt „unbekannt“ nur in der eigenen Gruppe', () => {
    const foods = [enthaelt('milch'), unbekannt('milch'), unbekannt('senf')];
    expect(filterStatus(foods, ['milch', 'senf'])).toEqual({ contains: ['milch'], traces: [], unknown: ['senf'] });
  });

  it('mehrere Ausschlüsse: alle betroffenen Gruppen werden genannt', () => {
    const foods = [enthaelt('milch'), nurSpuren('erdnuesse'), unbekannt('sulfite')];
    expect(filterStatus(foods, ['milch', 'erdnuesse', 'sulfite', 'senf'])).toEqual({
      contains: ['milch'],
      traces: ['erdnuesse'],
      unknown: ['sulfite'],
    });
  });

  it('nur mögliche Spuren: ausgeschlossen und als Spuren geführt', () => {
    const food = nurSpuren('sesam');
    expect(isBlocked(food, ['sesam'])).toBe(true);
    expect(blockedBy(food, ['sesam'])).toEqual({ contains: [], traces: ['sesam'], unknown: [] });
    expect(allergenSummary([food]).mayContain).toEqual(['sesam']);
  });

  it('alle 14 Gruppen: unbekannt gilt nie als frei', () => {
    expect(EU_GROUPS).toHaveLength(14);
    for (const group of EU_GROUPS) {
      expect(statusLevel(filterStatus([unbekannt(group)], [group])), group).toBe('unbekannt');
      expect(isBlocked(unbekannt(group), [group]), group).toBe(true);
    }
  });

  it('alle 14 Gruppen: eine unbekannte Zutat macht jede Gruppe unbekannt', () => {
    for (const group of EU_GROUPS) {
      expect(filterStatus([], [group], true).unknown, group).toEqual([group]);
    }
  });

  it('jede hinterlegte Art zählt in ihrer Gruppe, als Zutat und als Spur', () => {
    for (const art of ALLERGENS) {
      const group: EuGroup = ALLERGEN_GROUP[art];
      expect(statusLevel(filterStatus([enthaelt(art)], [group])), art).toBe('enthaelt');
      expect(statusLevel(filterStatus([nurSpuren(art)], [group])), art).toBe('spuren');
    }
  });

  it('ein nie gesetzter Filter trifft nichts', () => {
    expect(statusLevel(filterStatus(validFoods(), [], true))).toBeNull();
  });
});

describe('Fehlende Angaben', () => {
  it('unbekannte Zutaten-ID macht die Liste unvollständig', () => {
    const { foods, incomplete } = ingredientFoods([{ foodId: 'banane' }, { foodId: 'gibt-es-nicht' }], validFoods());
    expect(foods.map((food) => food.id)).toEqual(['banane']);
    expect(incomplete).toBe(true);
    expect(statusLevel(filterStatus(foods, ['milch'], incomplete))).toBe('unbekannt');
  });

  it('eine fehlende Allergenangabe lehnt die Prüfung der Daten ab, statt „frei“ anzunehmen', () => {
    for (const feld of ['allergens', 'contains', 'unknown', 'mayContain', 'mayContainStatus']) {
      const daten = structuredClone(lebensmittel) as unknown as { foods: Record<string, unknown>[] };
      const food = daten.foods[0]!;
      if (feld === 'allergens') delete food.allergens;
      else delete (food.allergens as Record<string, unknown>)[feld];
      expect(parseFoods(daten).ok, feld).toBe(false);
    }
  });

  it('ohne unbekannte Angaben entsteht kein „unbekannt“', () => {
    const banane: Food[] = validFoods().filter((food) => food.id === 'banane');
    expect(allergenStatus(banane)).toEqual({ contains: [], traces: [], unknown: [] });
  });
});
