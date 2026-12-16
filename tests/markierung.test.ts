/** Markierung nach dem Filter in Übersicht, Rezept, Favoriten und eigenen Shakes: nichts verschwindet. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { EU_GROUPS } from '../src/kern/lebensmittel';
import type { SavedShake } from '../src/kern/shakes';
import { favoritesView } from '../src/oberflaeche/ansichten';
import { detail } from '../src/oberflaeche/detail';
import { filterWarning, registerRecipes, showMarks } from '../src/oberflaeche/markierung';
import { mixerFoods, shakeList, shakesView, shakeView } from '../src/oberflaeche/mixer';
import { card } from '../src/oberflaeche/uebersicht';
import { recipeById, validCollection, validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';
import { enthaelt, nurSpuren, unbekannt } from './zutaten';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  registerRecipes(validCollection().recipes, validFoods());
  showMarks([]);
});

const wrap = (nodes: unknown[]) => {
  const root = new Element('div');
  root.append(...(nodes as Element[]));
  return root;
};
const warnungen = (root: unknown) =>
  [root as Element, ...(root as Element).descendants()].filter((node) => node.attributes.class === 'filter-warnung');
const text = (root: unknown) => warnungen(root).map((node) => node.textContent).join(' | ');
const shake = (...ids: string[]): SavedShake => ({
  id: 'user:a',
  name: 'Test',
  created: '2026-12-16T10:00:00.000Z',
  ingredients: ids.map((foodId) => ({ foodId, amount: 50 })),
});
const foods = () => mixerFoods(validFoods());

describe('Rezeptübersicht, Detail und Favoriten', () => {
  const rezept = () => recipeById('nuss-honig-shake');

  it('ohne Filter keine Markierung', () => {
    expect(warnungen(card(rezept()))).toEqual([]);
    expect(warnungen(detail(rezept(), validFoods()))).toEqual([]);
  });

  it('Übersicht: Karte bleibt und nennt alle betroffenen Gruppen mit Text', () => {
    showMarks(['milch', 'schalenfruechte']);
    const karte = card(rezept());
    expect(karte.textContent).toContain(rezept().title.de);
    expect(text(karte)).toContain('Achtung: Enthält ein gefiltertes Allergen');
    expect(text(karte)).toContain('Milch');
    expect(text(karte)).toContain('Haselnüsse');
  });

  it('Detail: nennt je Zutat, was der Filter trifft, und behält den Pflichttext', () => {
    showMarks(['milch']);
    const seite = detail(rezept(), validFoods()) as unknown as Element;
    expect(text(seite)).toContain('Vollmilch');
    expect(seite.textContent).toContain('Prüfe immer die Zutatenliste und Allergenhinweise');
    expect(seite.textContent).toContain(rezept().title.de);
  });

  it('Favoriten: Rezept und eigener Shake bleiben sichtbar, markiert, mit Hinweis zu Spuren', () => {
    showMarks(['milch']);
    const list = shakeList([shake('buttermilch')], foods(), ['milch']);
    const seite = wrap(favoritesView([rezept()], { list, count: 1 }));
    expect(warnungen(seite)).toHaveLength(2);
    expect(seite.textContent).toContain('Auch ohne Markierung sind Spuren unbekannt');
  });

  it('nicht angemeldetes Rezept gilt als unbekannt, nicht als unbedenklich', () => {
    registerRecipes([], []);
    showMarks(['senf']);
    expect(text(card(rezept()))).toContain('Unbekannt, ob ein gefiltertes Allergen enthalten ist');
  });
});

describe('Eigene Shakes', () => {
  it('Liste und Ansicht markieren, ohne etwas auszublenden', () => {
    const liste = wrap(shakesView([shake('buttermilch', 'banane')], foods(), ['milch']));
    expect(text(liste)).toContain('enthält Milch');
    const ansicht = wrap(shakeView(shake('buttermilch', 'banane'), foods(), () => {}, ['milch']));
    expect(text(ansicht)).toContain('enthält Milch');
    expect(ansicht.textContent).toContain('Banane');
  });

  it('alter Shake mit unbekannter Zutaten-ID gilt nie als frei', () => {
    for (const group of EU_GROUPS) {
      const liste = wrap(shakesView([shake('gibt-es-nicht')], foods(), [group]));
      expect(warnungen(liste), group).toHaveLength(1);
      const ansicht = wrap(shakeView(shake('gibt-es-nicht'), foods(), () => {}, [group]));
      expect(warnungen(ansicht), group).toHaveLength(1);
    }
  });

  it('eine über der Höchstmenge gekürzte Zutat zählt bei den Allergenen mit', () => {
    const leinsamen = foods().filter((food) => food.tags.includes('leinsamen_roh'));
    const erste = leinsamen[0]!;
    const zweite = { ...unbekannt('senf'), tags: erste.tags, mixer: erste.mixer! };
    const voll = { ...shake(erste.id, zweite.id), ingredients: [erste.id, zweite.id].map((foodId) => ({ foodId, amount: 20 })) };
    expect(text(wrap(shakeView(voll, [erste, zweite], () => {}, ['senf'])))).toContain('Senf');
  });
});

describe('alle 14 Gruppen in jeder Art der Markierung', () => {
  it.each(EU_GROUPS)('%s', (group) => {
    const offen = unbekannt(group);
    for (const einzeln of [false, true]) {
      expect(text(wrap(filterWarning([offen], [group], false, einzeln)))).toContain('unbekannt, ob enthalten');
    }
    const eigene = { ...offen, mixer: foods()[0]!.mixer! };
    const ansicht = wrap(shakeView(shake(eigene.id), [eigene], () => {}, [group]));
    expect(warnungen(ansicht)).toHaveLength(1);
    expect(warnungen(wrap([shakeList([shake(eigene.id)], [eigene], [group])]))).toHaveLength(1);
  });
});

describe('Titel nach der stärksten Angabe', () => {
  it('Spuren und unbekannt heißen nicht „enthält“', () => {
    expect(text(wrap(filterWarning([nurSpuren('milch')], ['milch'])))).toContain('Mögliche Spuren eines gefilterten');
    expect(text(wrap(filterWarning([unbekannt('milch')], ['milch'])))).not.toContain('Enthält ein gefiltertes');
  });

  it('nennt Spuren und unbekannt derselben Gruppe beide', () => {
    for (const einzeln of [false, true]) {
      const ergebnis = text(wrap(filterWarning([nurSpuren('milch'), unbekannt('milch')], ['milch'], false, einzeln)));
      expect(ergebnis).toContain('mögliche Spuren: Milch');
      expect(ergebnis).toContain('unbekannt, ob enthalten: Milch');
    }
  });

  it('„enthält“ bleibt stehen, auch wenn eine andere Zutat unbekannt ist', () => {
    const ergebnis = text(wrap(filterWarning([unbekannt('milch'), enthaelt('milch')], ['milch'], false, true)));
    expect(ergebnis).toContain('Achtung: Enthält ein gefiltertes Allergen');
    expect(ergebnis).toContain('enthält Milch');
  });
});
