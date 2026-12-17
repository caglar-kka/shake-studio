import { describe, expect, it } from 'vitest';
import type { SavedShake } from '../src/kern/shakes';
import { searchStart } from '../src/kern/startsuche';
import { SUGGESTION_MAX } from '../src/kern/zutatensuche';
import { validCollection, validFoods } from './daten';

const foods = validFoods();
const recipes = validCollection().recipes;

const shake = (id: string, name: string, ...foodIds: string[]): SavedShake => ({
  id: `user:${id}`,
  name,
  created: '2026-01-01T10:00:00.000Z',
  ingredients: foodIds.map((foodId) => ({ foodId, amount: 100 })),
});

const own = [shake('a', 'Morgenshake', 'banane'), shake('b', 'Sommerglück', 'mango', 'heidelbeeren'), shake('c', 'Banana Split', 'banane')];

function hits(query: string, shakes: SavedShake[] = own) {
  const result = searchStart(recipes, shakes, foods, query);
  if (result.status !== 'treffer') throw new Error(`${query}: ${result.status}`);
  return result;
}

describe('Startseite: Suche in Rezepten und eigenen Shakes', () => {
  it('leere Eingabe ändert nichts', () => {
    for (const query of ['', '   ']) expect(searchStart(recipes, own, foods, query)).toEqual({ status: 'leer' });
  });

  it('findet Rezepte nach Name', () => {
    const result = hits('Mango-Joghurt');
    expect(result.recipes.map((r) => r.id)).toContain('mango-joghurt-shake');
    expect(result.recipes[0]?.id).toBe('mango-joghurt-shake');
  });

  it('findet Rezepte und eigene Shakes nach Zutat', () => {
    const result = hits('Mango');
    expect(result.recipes.map((r) => r.id)).toContain('mango-mandel-shake');
    expect(result.shakes.map((s) => s.name)).toEqual(['Sommerglück']);
    expect(hits('Heidelbeeren').shakes.map((s) => s.name)).toEqual(['Sommerglück']);
  });

  it('findet eigene Shakes nach Name, auch ohne Umlaut und in anderer Schreibweise', () => {
    expect(hits('sommerglueck').shakes.map((s) => s.name)).toEqual(['Sommerglück']);
    expect(hits('MORGEN').shakes.map((s) => s.name)).toEqual(['Morgenshake']);
  });

  it('Treffer im Namen stehen vor Treffern in einer Zutat, bei gleichem Rang der neueste Shake vorn', () => {
    // „Banana Split“ trifft im Namen nur ähnlich, „Morgenshake“ genau über die Zutat Banane.
    const result = hits('Banane', [shake('a', 'Morgenshake', 'banane'), shake('c', 'Banana Split', 'honig')]);
    expect(result.shakes.map((s) => s.name)).toEqual(['Morgenshake', 'Banana Split']);
    // Name genau vor Zutat genau.
    expect(hits('Mango', [shake('p', 'Pur', 'mango'), shake('q', 'Mango', 'honig')]).shakes.map((s) => s.name)).toEqual(['Mango', 'Pur']);
    const same = hits('banane', [shake('x', 'Eins', 'banane'), shake('y', 'Zwei', 'banane')]);
    expect(same.shakes.map((s) => s.name)).toEqual(['Zwei', 'Eins']);
  });

  it('findet auch gespeicherte Ideen: Sie sind gewöhnliche gespeicherte Shakes', () => {
    const idea = shake('idee', 'Shake-Idee', 'mango');
    expect(hits('Mango', [idea]).shakes).toEqual([idea]);
  });

  it('nutzt die Synonyme der Zutaten', () => {
    const synonyms = hits('Erdnussbutter');
    expect(synonyms.recipes.map((r) => r.id)).toContain('schoko-erdnuss-shake');
  });

  it('Tippfehler führen zu „Meintest du …?“ mit vorhandenen Begriffen', () => {
    const result = searchStart(recipes, own, foods, 'Bannane');
    expect(result.status).toBe('meintest');
    if (result.status === 'meintest') {
      expect(result.suggestions.length).toBeLessThanOrEqual(SUGGESTION_MAX);
      expect(result.suggestions.length).toBeGreaterThan(0);
      // Jeder Vorschlag führt zu echten Treffern.
      for (const term of result.suggestions) expect(searchStart(recipes, own, foods, term).status, term).toBe('treffer');
    }
  });

  it('meldet „keine“, wenn nichts passt', () => {
    expect(searchStart(recipes, own, foods, 'xyzxyz')).toEqual({ status: 'keine' });
  });

  it('eine gelöschte Zutat in einem Shake bricht die Suche nicht', () => {
    const odd = shake('o', 'Seltsam', 'user:gibt-es-nicht');
    expect(hits('Seltsam', [odd]).shakes).toEqual([odd]);
    expect(searchStart(recipes, [odd], foods, 'Gibt').status).toBe('keine');
  });

  it('ohne eigene Shakes bleiben die Rezepte durchsuchbar', () => {
    expect(hits('Dattel', []).shakes).toEqual([]);
    expect(hits('Dattel', []).recipes.length).toBeGreaterThan(0);
  });

  it('blendet nichts aus: Der Allergenfilter ändert die Treffer nicht (nur die Markierung der Anzeige)', () => {
    // searchStart kennt keinen Filter; ein Rezept mit Milch ist also immer ein Treffer.
    expect(hits('Vollmilch').recipes.length).toBeGreaterThan(0);
  });
});
