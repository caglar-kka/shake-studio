/** Mixer, Prüfansicht, Bestätigung und Laden: die gemeinsame Regel für alle 14 Gruppen. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { EU_GROUPS, type Food } from '../src/kern/lebensmittel';
import type { SavedShake } from '../src/kern/shakes';
import { searchFoods } from '../src/kern/zutatensuche';
import { emptyDraft, loadDraft, mixerView, savedView, shakeView, summaryView } from '../src/oberflaeche/mixer';
import { validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';
import { nurSpuren, unbekannt } from './zutaten';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const einstellungen = () => validFoods().find((food) => food.id === 'banane')!.mixer!;
const mitMixer = (food: Food): Food => ({ ...food, mixer: einstellungen() });
const wrap = (nodes: unknown[]) => {
  const root = new Element('div');
  root.append(...(nodes as Element[]));
  return root;
};
const warnungen = (root: Element) =>
  root.descendants().filter((node) => node.attributes.class === 'filter-warnung').map((node) => node.textContent);

describe.each(EU_GROUPS)('Mixer: %s', (group) => {
  const offen = mitMixer(unbekannt(group));
  const stored = [{ foodId: offen.id, amount: 50 }];
  const shake: SavedShake = { id: 'user:a', name: 'A', created: '2026-12-16T10:00:00.000Z', ingredients: stored };

  it('blendet die Kachel aus und meldet sie in der Suche als ausgeblendet', () => {
    const view = mixerView(emptyDraft(), [offen], { filter: [group] });
    const kachel = wrap(view.content).all('li').find((item) => item.children.some((child) => typeof child !== 'string' && child.attributes['data-tile'] === offen.id));
    expect(kachel?.hidden).toBe(true);
    expect(searchFoods([offen], offen.name.de, [group])).toEqual({ hits: [], hidden: 1 });
  });

  it('lädt sie nicht in den Mixer und nennt den Grund', () => {
    const entwurf = loadDraft(stored, [offen], [group]);
    expect(entwurf.mix.size).toBe(0);
    expect(entwurf.gaps?.[0]?.blocked?.unknown).toEqual([group]);
  });

  it('warnt beim Prüfen und nach dem Speichern', () => {
    const entwurf = { ...emptyDraft(), mix: new Map([[offen.id, 50]]) };
    expect(warnungen(wrap(summaryView(entwurf, [offen], async () => {}, [group])))).toHaveLength(1);
    expect(warnungen(wrap(savedView(shake, [offen], [group])))).toHaveLength(1);
  });
});

describe('Mixer: nur mögliche Spuren', () => {
  const spur = mitMixer(nurSpuren('erdnuesse'));

  it('schließt aus und nennt die Spuren als Grund', () => {
    const entwurf = loadDraft([{ foodId: spur.id, amount: 50 }], [spur], ['erdnuesse']);
    expect(entwurf.mix.size).toBe(0);
    expect(wrap(mixerView(entwurf, [spur], { filter: ['erdnuesse'] }).content).textContent).toContain('mögliche Spuren: Erdnüsse');
  });

  it('zeigt sie beim Prüfen auch ohne Filter in der Allergenliste', () => {
    const entwurf = { ...emptyDraft(), mix: new Map([[spur.id, 50]]) };
    expect(wrap(summaryView(entwurf, [spur], async () => {})).textContent).toContain('Erdnüsse');
  });
});

describe('Mixer: gefilterte Zutat liegt schon im Shake', () => {
  const eine = mitMixer(unbekannt('senf'));
  const andere = mitMixer(nurSpuren('erdnuesse'));
  const satz = 'Sie ist noch drin und lässt sich unter „Mengen“ entfernen.';

  it('sagt es in Mixer, Mengen-Blatt und Prüfansicht und entfernt nichts', () => {
    const entwurf = { ...emptyDraft(), mix: new Map([[eine.id, 50]]) };
    const view = mixerView(entwurf, [eine], { filter: ['senf'] });
    const texte = warnungen(wrap(view.content));
    expect(texte).toHaveLength(2);
    for (const text of texte) expect(text).toContain(satz);
    expect(warnungen(wrap(summaryView(entwurf, [eine], async () => {}, ['senf'])))[0]).toContain(satz);
    expect([...entwurf.mix]).toEqual([[eine.id, 50]]);
  });

  it('spricht bei mehreren in der Mehrzahl', () => {
    const entwurf = { ...emptyDraft(), mix: new Map([[eine.id, 50], [andere.id, 50]]) };
    const view = mixerView(entwurf, [eine, andere], { filter: ['senf', 'erdnuesse'] });
    expect(warnungen(wrap(view.content))[0]).toContain('Sie sind noch drin');
  });

  it('sagt es nicht beim gespeicherten Shake', () => {
    const shake: SavedShake = { id: 'user:a', name: 'A', created: '2026-12-16T10:00:00.000Z', ingredients: [{ foodId: eine.id, amount: 50 }] };
    expect(wrap(shakeView(shake, [eine], () => {}, ['senf'])).textContent).not.toContain('noch drin');
  });
});

describe('Mixer: Bearbeiten eines alten Shakes', () => {
  it('warnt, solange eine erhaltene Zutat unbekannt ist', () => {
    const banane = validFoods().find((food) => food.id === 'banane')!;
    const original: SavedShake = {
      id: 'user:alt',
      name: 'Alt',
      created: '2026-01-01T10:00:00.000Z',
      ingredients: [{ foodId: 'banane', amount: 50 }, { foodId: 'frueher', amount: 10 }],
    };
    const entwurf = { ...emptyDraft(), mix: new Map([['banane', 50]]), edit: { original, loaded: new Map([['banane', 50]]) } };
    for (const group of EU_GROUPS) {
      const view = mixerView(entwurf, [banane], { filter: [group] });
      expect(warnungen(wrap(view.content)).join(), group).toContain('kennt diese App-Version nicht');
    }
  });
});
