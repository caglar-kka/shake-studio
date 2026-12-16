import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import css from '../src/oberflaeche/css/mixer.css?raw';
import { emptyDraft, mixerFoods, mixerView, savedView, shakesView, shakeView, summaryView } from '../src/oberflaeche/mixer';
import { validCollection, validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const foods = () => mixerFoods(validFoods(), validCollection());
const byClass = (root: Element, name: string) =>
  root.descendants().filter((node) => node.attributes.class?.split(' ').includes(name));
const wrap = (nodes: unknown[]) => {
  const root = new Element('div');
  root.append(...(nodes as Element[]));
  return root;
};

function mixer(draft = emptyDraft()) {
  const view = mixerView(draft, foods());
  const page = wrap([...view.content, view.bar]);
  const tap = (id: string, direction: 1 | -1 = 1) =>
    page
      .all('button')
      .find((node) => node.attributes['data-food'] === id && node.attributes['data-step'] === String(direction))!
      .click();
  const bar = () => byClass(page, 'mixer-bar')[0]!;
  const button = (text: string) => bar().all('button').find((node) => node.textContent === text);
  return { draft, page, tap, bar, button };
}

describe('Mixer-Ansicht', () => {
  it('startet leer, ohne Vorlagen', () => {
    const { page, bar, button } = mixer();
    expect(byClass(page, 'mix-row__count').map((node) => node.textContent).every((text) => text === '0')).toBe(true);
    expect(button('Erst Zutat wählen')!.attributes['aria-disabled']).toBe('true');
    expect(byClass(bar(), 'mixer')[0]!.attributes['aria-label']).toBe('Mixer, leer');
  });

  it('füllt den Mixer in der Leiste, ohne kcal und Eiweiß, und leert wieder', () => {
    const { draft, page, tap, bar, button } = mixer();
    tap('banane');
    tap('banane');
    expect(draft.mix.get('banane')).toBe(100);
    expect(bar().textContent).not.toMatch(/kcal|Eiweiß/);
    expect(page.textContent).toContain('100 g (1 kleine Banane)');
    expect(button('Weiter')!.attributes['aria-disabled']).toBe('false');
    button('Leeren')!.click();
    expect(draft.mix.size).toBe(0);
    expect(byClass(bar(), 'mixer')[0]!.attributes['aria-label']).toBe('Mixer, leer');
  });

  it('sucht über alle Gruppen und meldet, wenn nichts passt', () => {
    const { page } = mixer();
    const input = page.all('input')[0]! as Element & { value?: string };
    const results = byClass(page, 'mixer-treffer')[0]!;
    const groups = byClass(page, 'mixer-liste')[0]!;
    const search = (value: string) => {
      input.value = value;
      input.fire('input');
      return byClass(results, 'mix-row')
        .filter((row) => !row.hidden)
        .map((row) => byClass(row, 'mix-row__name')[0]!.textContent);
    };

    expect(results.hidden).toBe(true);
    const names = search('NUSS');
    expect(names).toEqual(search('nüss'));
    expect(names.length).toBeGreaterThan(1);
    expect(groups.hidden).toBe(true);
    expect(results.hidden).toBe(false);

    expect(search('xyz')).toEqual([]);
    expect(results.textContent).toContain('Keine Zutat gefunden.');

    search('  ');
    expect(groups.hidden).toBe(false);
    expect(results.hidden).toBe(true);
  });

  it('nennt bei 20 g Leinsamen die Grenze je Shake und die Tagesmenge', () => {
    const { draft, page, tap } = mixer();
    const note = () => byClass(page, 'mix-limit')[0]!.textContent;
    for (let i = 0; i < 3; i += 1) tap('leinsamen-geschrotet');
    expect(note()).toBe('');
    for (let i = 0; i < 5; i += 1) tap('leinsamen-geschrotet');
    expect(draft.mix.get('leinsamen-geschrotet')).toBe(20);
    expect(note()).toContain('höchstens 20 g je Shake');
    expect(note()).toContain('gesamte Tagesaufnahme');
  });

  it('zeigt keine Bilder oder Stücke im Mixer', () => {
    const { page, tap } = mixer();
    tap('beeren');
    const graphic = byClass(page, 'mixer')[0]!;
    expect(graphic.all('img')).toHaveLength(0);
    expect(graphic.textContent).toBe('');
  });
});

describe('Prüfen und gespeicherte Shakes', () => {
  const draft = { ...emptyDraft(), mix: new Map([['vollmilch-3-5', 250], ['haferflocken', 30], ['leinsamen-geschrotet', 10], ['beeren', 50]]) };

  it('zeigt Zutaten, Nährwerte mit Annahmen, Hinweise und Allergene', () => {
    const text = wrap(summaryView(draft, foods(), async () => undefined)).textContent;
    for (const expected of [
      '250 ml Vollmilch 3,5 %',
      'Ballaststoffe',
      'Annahmen für die Berechnung',
      'Hinweis zu Leinsamen',
      'Hinweis zu Tiefkühlbeeren',
      'Milch',
      'Hafer (glutenhaltiges Getreide)',
      'Unbekannt bedeutet nicht frei.',
      'Die Allergenangaben beziehen sich auf die Standardzutaten.',
    ]) {
      expect(text).toContain(expected);
    }
  });

  it('kennzeichnet unbekannte Zutaten, statt sie still wegzulassen', () => {
    const shake = {
      id: 'user:a',
      name: 'Neu',
      created: '2026-12-16T10:00:00.000Z',
      ingredients: [{ foodId: 'vollmilch-3-5', amount: 250 }, { foodId: 'unbekannt-neu', amount: 10 }],
    };
    const text = wrap(shakeView(shake, foods(), () => undefined)).textContent;
    expect(text).toContain('kennt diese App-Version nicht');
    expect(text).toContain('mind.');
  });

  const saved = (...ingredients: { foodId: string; amount: number }[]) => ({
    id: 'user:b',
    name: 'Alt',
    created: '2026-12-16T10:00:00.000Z',
    ingredients,
  });

  it('kennzeichnet in der Liste und nach dem Speichern die Summe mit unbekannter Zutat mit „mind.“', () => {
    const known = { foodId: 'vollmilch-3-5', amount: 250 };
    const incomplete = saved(known, { foodId: 'unbekannt-neu', amount: 10 });
    for (const view of [(shake: typeof incomplete) => shakesView([shake], foods()), (shake: typeof incomplete) => savedView(shake, foods())]) {
      expect(wrap(view(incomplete)).textContent).toMatch(/mind\. \d+ kcal/);
      expect(wrap(view(saved(known))).textContent).toMatch(/ca\. \d+ kcal/);
    }
  });

  it('meldet in der Detailansicht begrenzte Mengen, ohne die gespeicherten Daten zu ändern', () => {
    const hint = 'Einige Mengen wurden auf die Höchstmenge begrenzt.';
    const detail = (shake: ReturnType<typeof saved>) => wrap(shakeView(shake, foods(), () => undefined)).textContent;
    for (const foodId of ['vollmilch-3-5', 'leinsamen-geschrotet']) {
      const shake = saved({ foodId, amount: 9000 });
      expect(detail(shake)).toContain(hint);
      expect(shake.ingredients).toEqual([{ foodId, amount: 9000 }]);
    }
    expect(detail(saved({ foodId: 'leinsamen-geschrotet', amount: 20 }))).not.toContain(hint);
    expect(detail(saved({ foodId: 'vollmilch-3-5', amount: 250 }, { foodId: 'unbekannt-neu', amount: 10 }))).not.toContain(hint);
  });
});

describe('Bewegung reduzieren', () => {
  it('schaltet jede Animation der Grafik ab', () => {
    const reduced = css.slice(css.indexOf('prefers-reduced-motion'), css.indexOf('/* ---------- Gruppen'));
    const animated = [...css.matchAll(/^\.(mixer__[a-z]+)[^{\n]*\{[^}\n]*animation: mixer-/gm)].map((match) => match[1]!);
    expect(animated.length).toBeGreaterThan(2);
    for (const name of animated) expect(reduced).toContain(`.${name}`);
    expect(reduced).toContain('animation: none');
    expect(reduced).toContain('transition: none');
  });
});
