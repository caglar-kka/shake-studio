import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import css from '../src/oberflaeche/css/mixer.css?raw';
import { emptyDraft, mixerFoods, mixerView, savedView, shakesView, shakeView, summaryView } from '../src/oberflaeche/mixer';
import { imageUrl } from '../src/oberflaeche/zutatenbild';
import { validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const foods = () => mixerFoods(validFoods());
const byClass = (root: Element, name: string) =>
  root.descendants().filter((node) => node.attributes.class?.split(' ').includes(name));
const wrap = (nodes: unknown[]) => {
  const root = new Element('div');
  root.append(...(nodes as Element[]));
  return root;
};

function mixer(draft = emptyDraft(), options: Parameters<typeof mixerView>[2] = {}) {
  const view = mixerView(draft, foods(), options);
  const page = wrap([...view.content, view.bar]);
  const find = (attribute: string, value: string) =>
    page.descendants().filter((node) => node.attributes[attribute] === value);
  const tap = (id: string, direction: 1 | -1 = 1) =>
    find('data-food', id)
      .find((node) => node.attributes['data-step'] === String(direction))!
      .click();
  const list = () => byClass(page, 'mixer-liste')[0]!;
  const tile = (id: string, root: Element = list()) =>
    byClass(root, 'kacheln')
      .flatMap((grid) => grid.all('button'))
      .find((node) => node.attributes['data-tile'] === id)!;
  const itemOf = (node: Element, root: Element = page) =>
    root.all('li').find((item) => item.children.includes(node))!;
  const bar = () => byClass(page, 'mixer-bar')[0]!;
  const button = (text: string) => bar().all('button').find((node) => node.textContent === text);
  const chips = () => byClass(bar(), 'mixer-chip').filter((chip) => !itemOf(chip).hidden);
  const toggle = (group: string) => find('data-group', group).find((node) => node.tag === 'button')!;
  const box = (group: string) =>
    find('data-group', group).find((node) => node.tag === 'input') as Element & { checked?: boolean };
  const choose = (group: string, checked = true) => {
    box(group).checked = checked;
    box(group).fire('change');
  };
  return { draft, page, tap, tile, itemOf, bar, button, chips, toggle, choose, find };
}

describe('Mixer-Ansicht', () => {
  it('startet leer, ohne Vorlagen', () => {
    const { page, bar, button, chips } = mixer();
    expect(byClass(page, 'kachel').every((node) => node.attributes['aria-pressed'] === 'false')).toBe(true);
    expect(chips()).toEqual([]);
    expect(button('Mengen')!.hidden).toBe(true);
    expect(button('Erst Zutat wählen')!.attributes['aria-disabled']).toBe('true');
    expect(byClass(bar(), 'mixer')[0]!.attributes['aria-label']).toBe('Mixer, leer');
  });

  it('öffnet mit der Kategorie-Übersicht, keine Kategorie offen', () => {
    expect(emptyDraft().open.size).toBe(0);
    const { page } = mixer();
    const heads = byClass(page, 'kategorie__kopf');
    expect(heads.map((head) => head.attributes['aria-expanded'])).toEqual(Array(8).fill('false'));
    expect(byClass(page, 'kategorie__inhalt').every((content) => content.hidden)).toBe(true);
  });

  it('zeigt acht aufklappbare Kategorien mit Bild und Zahl der gewählten Zutaten', () => {
    const { draft, page, tile, toggle } = mixer();
    expect(byClass(page, 'kategorie__kopf')).toHaveLength(8);
    for (const head of byClass(page, 'kategorie__kopf')) expect(head.all('img')).toHaveLength(1);
    expect(toggle('obst').attributes['aria-expanded']).toBe('false');
    toggle('obst').click();
    expect(toggle('obst').attributes['aria-expanded']).toBe('true');
    expect(draft.open.has('obst')).toBe(true);
    tile('banane').click();
    tile('mango').click();
    expect(toggle('obst').textContent).toContain('2 gewählt');
  });

  it('wählt mit der Kachel und nimmt beim zweiten Tippen wieder heraus', () => {
    const used: string[] = [];
    const { draft, tile, chips } = mixer(emptyDraft(), { onUsed: (id) => used.push(id) });
    tile('banane').click();
    expect(draft.mix.get('banane')).toBe(50);
    expect(tile('banane').attributes['aria-pressed']).toBe('true');
    expect(chips().map((chip) => chip.textContent)).toEqual(['Banane (ohne Schale) · 50 g']);
    tile('banane').click();
    expect(draft.mix.size).toBe(0);
    expect(tile('banane').attributes['aria-pressed']).toBe('false');
    expect(used).toEqual(['banane']);
  });

  it('zeigt „Zuletzt benutzt“ ohne gefilterte Zutaten', () => {
    const recent = ['vanilleeis', 'banane', 'gibt-es-nicht'];
    const { page, itemOf, choose } = mixer(emptyDraft(), { recent });
    const row = byClass(page, 'zuletzt')[0]!;
    const visible = () => row.all('button').filter((node) => !itemOf(node, row).hidden).map((node) => node.attributes['data-tile']);
    expect(visible()).toEqual(['vanilleeis', 'banane']);
    choose('milch');
    expect(visible()).toEqual(['banane']);
  });

  it('blendet über das Allergen-Blatt aus, ohne die Mischung zu verändern', () => {
    const saved: string[][] = [];
    const { draft, page, tile, itemOf, chips, choose, bar } = mixer(emptyDraft(), { onFilter: (g) => saved.push(g) });
    tile('vollmilch-3-5').click();
    choose('milch');
    expect(saved).toEqual([['milch']]);
    expect(itemOf(tile('vollmilch-3-5')).hidden).toBe(true);
    expect(itemOf(tile('banane')).hidden).toBe(false);
    expect(draft.mix.get('vollmilch-3-5')).toBeGreaterThan(0);
    expect(byClass(page, 'mixer-warnung')[0]!.textContent).toContain('Vollmilch 3,5 %: enthält Milch');
    expect(chips()[0]!.textContent).toContain('gefiltert: Vollmilch');
    expect(byClass(bar(), 'mixer-chip--gefiltert')).toHaveLength(1);
    choose('milch', false);
    expect(saved[1]).toEqual([]);
    expect(itemOf(tile('vollmilch-3-5')).hidden).toBe(false);
    expect(byClass(page, 'mixer-warnung')[0]!.textContent).toBe('');
  });

  it('nutzt Farbkreis mit Anfangsbuchstaben, wo es kein Bild gibt', () => {
    const { tile } = mixer();
    for (const [id, letter] of [['himbeeren', 'H'], ['datteln', 'D'], ['zimt-gemahlen', 'Z']] as const) {
      expect(byClass(tile(id), 'zutatenbild--kreis')[0]!.textContent).toBe(letter);
      expect(tile(id).all('img')).toHaveLength(0);
    }
    expect(tile('banane').all('img')[0]!.attributes.src).toContain('1f34c');
  });

  it('liefert jedes in den Daten genannte Bild mit', () => {
    for (const food of foods()) if (food.image) expect(imageUrl(food.image), food.id).toBeDefined();
  });

  it('füllt den Mixer in der Leiste, ohne kcal und Eiweiß, und leert wieder', () => {
    const { draft, page, tap, bar, button } = mixer();
    tap('banane');
    tap('banane');
    expect(draft.mix.get('banane')).toBe(100);
    expect(bar().textContent).not.toMatch(/kcal|Eiweiß/);
    expect(page.textContent).toContain('1 kleine Banane');
    expect(button('Weiter')!.attributes['aria-disabled']).toBe('false');
    button('Leeren')!.click();
    expect(draft.mix.size).toBe(0);
    expect(byClass(bar(), 'mixer')[0]!.attributes['aria-label']).toBe('Mixer, leer');
  });

  it('sucht über alle Kategorien und meldet, wenn nichts passt', () => {
    const { page, choose } = mixer();
    const input = page.all('input')[0]! as Element & { value?: string };
    const results = byClass(page, 'mixer-treffer')[0]!;
    const groups = byClass(page, 'mixer-liste')[0]!;
    const search = (value: string) => {
      input.value = value;
      input.fire('input');
      return byClass(results, 'kachel__name').map((name) => name.textContent);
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

    choose('milch');
    expect(search('quark')).toEqual([]);
    expect(results.textContent).toContain('ausgeblendete Treffer: 2');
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
    const { page, tile } = mixer();
    tile('beeren').click();
    const graphic = byClass(page, 'mixer')[0]!;
    expect(graphic.all('img')).toHaveLength(0);
    expect(graphic.textContent).toBe('');
  });
});

describe('Menge eintippen', () => {
  const setup = (...ids: string[]) => {
    const view = mixer();
    for (const id of ids) view.tile(id).click();
    const field = (id: string) => view.find('data-amount', id)[0]! as Element & { value: string };
    const type = (id: string, value: string) => {
      field(id).value = value;
      field(id).fire('input');
    };
    const enter = (id: string, value: string) => {
      type(id, value);
      field(id).fire('blur');
    };
    const note = () => byClass(view.page, 'mix-row__grenze').map((node) => node.textContent).join('');
    return { ...view, field, type, enter, note };
  };

  it('zeigt die Menge im Feld mit Zahlentastatur und übernimmt jede ganze Zahl', () => {
    const { draft, field, enter, tap, chips, page } = setup('banane');
    expect(field('banane').value).toBe('50');
    expect(field('banane').attributes.inputmode).toBe('numeric');
    const label = byClass(page, 'mix-menge__wert').find((node) => node.children.includes(field('banane')))!;
    expect(label.textContent).toBe('g');
    enter('banane', '137');
    expect(draft.mix.get('banane')).toBe(137);
    expect(chips()[0]!.textContent).toContain('137 g');
    tap('banane');
    expect(field('banane').value).toBe('187');
    tap('banane', -1);
    expect(draft.mix.get('banane')).toBe(137);
  });

  it('übernimmt das Getippte auch, wenn eine Taste das Feld nicht verlässt', () => {
    const { draft, type, tap } = setup('banane');
    type('banane', '10');
    tap('banane');
    expect(draft.mix.get('banane')).toBe(60);
  });

  it('stellt bei leerem Feld, 0 oder keiner ganzen Zahl den alten Wert wieder her', () => {
    const { draft, field, enter } = setup('banane');
    for (const value of ['', '0', '12,5', '-5']) {
      enter('banane', value);
      expect(draft.mix.get('banane'), value).toBe(50);
      expect(field('banane').value, value).toBe('50');
    }
  });

  it('begrenzt zu hohe Werte sofort und zeigt das kurz an', () => {
    vi.useFakeTimers();
    const { draft, field, type, enter, note } = setup('banane');
    const max = foods().find((food) => food.id === 'banane')!.mixer!.max;
    type('banane', '99999');
    expect(field('banane').value).toBe(String(max));
    expect(note()).toContain('Höchstmenge');
    vi.advanceTimersByTime(5000);
    expect(note()).toBe('');
    enter('banane', '99999');
    expect(draft.mix.get('banane')).toBe(max);
    vi.useRealTimers();
  });

  it('hält die Grenze für Leinsamen auch beim Tippen', () => {
    const { draft, enter, note } = setup('leinsamen-geschrotet');
    enter('leinsamen-geschrotet', '50');
    expect(draft.mix.get('leinsamen-geschrotet')).toBe(20);
    expect(note()).toContain('20 g');
  });
});

describe('Herz bei eigenen Shakes', () => {
  const shake = { id: 'user:c', name: 'Meins', created: '2026-12-16T10:00:00.000Z', ingredients: [{ foodId: 'banane', amount: 50 }] };

  it('steht in Liste und Detailansicht, in der Liste neben dem Link', () => {
    for (const view of [shakesView([shake], foods()), shakeView(shake, foods(), () => undefined)]) {
      const root = wrap(view);
      const hearts = root.all('button').filter((node) => node.attributes['data-favorite'] === 'user:c');
      expect(hearts).toHaveLength(1);
      expect(root.all('a').some((link) => link.descendants().includes(hearts[0]!))).toBe(false);
    }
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
      'Spuren sind unbekannt.',
      'Laut Rezeptur nicht enthalten',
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
    const reduced = css.slice(css.indexOf('prefers-reduced-motion'), css.indexOf('/* ---------- Gruppen:'));
    const animated = [...css.matchAll(/^\.(mixer__[a-z]+)[^{\n]*\{[^}\n]*animation: mixer-/gm)].map((match) => match[1]!);
    expect(animated.length).toBeGreaterThan(2);
    for (const name of animated) expect(reduced).toContain(`.${name}`);
    expect(reduced).toContain('animation: none');
    expect(reduced).toContain('transition: none');
  });
});
