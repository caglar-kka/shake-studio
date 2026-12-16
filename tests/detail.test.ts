import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { detail } from '../src/oberflaeche/detail';
import { card } from '../src/oberflaeche/uebersicht';
import { validCollection, validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const byClass = (root: Element, name: string) =>
  root.descendants().filter((node) => node.attributes.class?.split(' ').includes(name));

/** Was die Rezeptseite gerade an Werten zeigt. */
function shown(page: Element) {
  return {
    chip: byClass(page, 'meta-chip')[0]!.textContent,
    rows: byClass(page, 'nutrient-row__value').map((node) => node.textContent),
    ring: byClass(page, 'nutrient-ring')[0]!.attributes['aria-label'],
    center: byClass(page, 'nutrient-ring__center')[0]!.textContent,
  };
}

describe('Rezeptseite', () => {
  it('zeigt bei jeder Portion Schätzwerte, die zum Ring passen', () => {
    for (const recipe of validCollection().recipes) {
      const page = detail(recipe, validFoods()) as unknown as Element;
      const [less, more] = byClass(page, 'stepper__btn');
      const one = shown(page);
      expect(card(recipe).textContent, recipe.id).toContain(`${one.chip} / Portion`);

      less!.click();
      const all = [shown(page), one];
      more!.click();
      more!.click();
      all.push(shown(page));
      more!.click();
      all.push(shown(page));

      for (const state of all) {
        expect(state.rows, recipe.id).toHaveLength(6);
        for (const value of state.rows) expect(value, recipe.id).toMatch(/^(ca\.|mind\.) \d/);
        expect(state.rows[0]).toBe(state.chip);
        expect(state.center).toBe(state.chip.replace(/ /g, ''));
        expect(state.ring, recipe.id).toBe(one.ring);
      }
      expect(new Set(all.map((state) => state.chip)).size).toBe(4);
    }
  });

  it('zeichnet den Ring als SVG mit Farbklassen und Kennbuchstaben, nur für Screenreader benannt', () => {
    const page = detail(validCollection().recipes[0]!, validFoods()) as unknown as Element;
    const ring = byClass(page, 'nutrient-ring')[0]!;
    expect(ring.attributes.role).toBe('img');
    expect(ring.attributes['aria-label']).toMatch(/Eiweiß .*Fett .*Kohlenhydrate /);
    const [drawing] = ring.all('svg');
    expect(drawing!.attributes['aria-hidden']).toBe('true');
    expect(byClass(ring, 'nutrient-ring__base')).toHaveLength(1);
    const segments = byClass(ring, 'nutrient-ring__segment');
    expect(segments.map((node) => node.attributes.class!.split(' ')[1])).toEqual([
      'ring-segment--protein',
      'ring-segment--fat',
      'ring-segment--carbs',
    ]);
    // Die Segmente füllen den Kreis; zwischen ihnen bleibt die Trennlinie frei.
    const lengths = segments.map((node) => Number(node.attributes['stroke-dasharray']!.split(' ')[0]));
    expect(lengths.reduce((sum, length) => sum + length + 1.4, 0)).toBeCloseTo(100, 1);
    expect(ring.all('text').map((node) => node.textContent)).toEqual(['E', 'F', 'K']);
  });

  it('kennzeichnet die unvollständige Summe und nennt die Annahmen', () => {
    const recipe = validCollection().recipes.find((entry) => entry.id === 'schoko-erdnuss-shake')!;
    const text = (detail(recipe, validFoods()) as unknown as Element).textContent;
    expect(text).toContain('Ballaststoffe (unvollständig)');
    expect(text).toContain('Backkakao: stark entölt gerechnet');
    expect(text).not.toContain('Datteln: getrocknet');
  });
});
