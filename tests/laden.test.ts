import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadIntoMixer } from '../src/kern/uebernehmen';
import { loadDraft, mixerFoods, mixerView, summaryView } from '../src/oberflaeche/mixer';
import { validCollection, validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const foods = () => mixerFoods(validFoods());
const wrap = (nodes: unknown[]) => {
  const root = new Element('div');
  root.append(...(nodes as Element[]));
  return root;
};

describe('Rezept in den Mixer laden', () => {
  it('übernimmt ohne Filter jedes Rezept vollständig und in derselben Einheit', () => {
    for (const recipe of validCollection().recipes) {
      const { mix, gaps } = loadIntoMixer(recipe.ingredients, foods());
      expect(gaps, recipe.id).toEqual([]);
      expect(Object.fromEntries(mix), recipe.id).toEqual(
        Object.fromEntries(recipe.ingredients.map(({ foodId, amount }) => [foodId, amount])),
      );
      for (const { foodId, unit } of recipe.ingredients) {
        expect(foods().find((food) => food.id === foodId)!.mixer!.unit, `${recipe.id}: ${foodId}`).toBe(unit);
      }
    }
  });

  it('nennt jede durch den Allergenfilter ausgeschlossene Zutat mit Grund, auch unbekannte Gruppen', () => {
    const recipe = validCollection().recipes.find((entry) => entry.id === 'dattel-zimt-shake')!;
    const before = structuredClone(recipe);
    const draft = loadDraft(recipe.ingredients, foods(), ['milch', 'sulfite']);
    expect([...draft.mix.keys()]).toEqual(['leinsamen-geschrotet', 'zimt-gemahlen']);
    expect(recipe).toEqual(before);
    for (const root of [wrap(mixerView(draft, foods()).content), wrap(summaryView(draft, foods(), async () => undefined))]) {
      for (const line of [
        'Nicht vollständig übernommen',
        'Vollmilch 3,5 %: nicht übernommen wegen deines Allergenfilters (enthält Milch).',
        'Datteln, entsteint: nicht übernommen wegen deines Allergenfilters (unbekannt, ob enthalten: Schwefeldioxid und Sulfite).',
        'Joghurt 10 % Fett: nicht übernommen',
        'Schlagsahne 30 %: nicht übernommen',
      ]) {
        expect(root.textContent).toContain(line);
      }
    }
  });

  it('lässt die Sicherheitshinweise der übernommenen Zutaten wirken', () => {
    const recipe = validCollection().recipes.find((entry) => entry.id === 'beeren-quark-shake')!;
    const text = wrap(summaryView(loadDraft(recipe.ingredients, foods(), []), foods(), async () => undefined)).textContent;
    expect(text).toContain('Hinweis zu Tiefkühlbeeren');
    expect(text).toContain('über 90 °C Kerntemperatur');
    expect(text).toContain('Walnüsse');
  });
});

describe('Nach dem Laden erkennbar', () => {
  const geladen = (root: Element) => root.descendants().find((node) => node.attributes.class === 'mix-geladen')!;
  const recipe = () => validCollection().recipes.find((entry) => entry.id === 'nuss-honig-shake')!;

  it('nennt Namen und Mengen', () => {
    const draft = loadDraft(recipe().ingredients, foods(), [], { name: recipe().title.de, portion: true });
    const notice = geladen(wrap(mixerView(draft, foods()).content));
    expect(notice.hidden).toBe(false);
    expect(notice.textContent).toContain('Geladen: Nuss-Honig-Shake (1 Portion)');
    expect(notice.all('li')).toHaveLength(recipe().ingredients.length);
    expect(notice.textContent).toContain('Vollmilch 3,5 % 250 ml');
  });

  it('verschwindet mit „Leeren“', () => {
    const draft = loadDraft(recipe().ingredients, foods(), [], { name: 'Eigener', portion: false });
    const view = mixerView(draft, foods());
    const page = wrap([...view.content, view.bar]);
    expect(geladen(page).textContent).toContain('Geladen: Eigener');
    page.all('button').find((node) => node.textContent === 'Leeren')!.click();
    expect(geladen(page).hidden).toBe(true);
    expect(draft.source).toBeUndefined();
  });

  it('fehlt ohne Laden', () => {
    const draft = { ...loadDraft(recipe().ingredients, foods(), []) };
    expect(geladen(wrap(mixerView(draft, foods()).content)).hidden).toBe(true);
  });
});

describe('Eigenen Shake in den Mixer laden', () => {
  it('nennt Höchstmenge und unbekannte Zutat, behält „tiefgekühlt“ und ändert die Quelle nicht', () => {
    const frozen = foods().find((food) => food.frozenSwitch)!;
    const stored = [
      { foodId: 'vollmilch-3-5', amount: 9000 },
      { foodId: 'unbekannt-neu', amount: 10 },
      { foodId: frozen.id, amount: frozen.mixer!.step, frozen: true },
    ];
    const before = structuredClone(stored);
    const draft = loadDraft(stored, foods(), []);
    const text = wrap(mixerView(draft, foods()).content).textContent;
    expect(text).toContain('Vollmilch 3,5 %: auf die Höchstmenge 500 ml begrenzt (statt 9000 ml).');
    expect(text).toContain('„unbekannt-neu“). Sie wurde nicht übernommen.');
    expect(draft.frozen.has(frozen.id)).toBe(true);
    expect(draft.edit).toBeUndefined();
    expect(stored).toEqual(before);
  });
});
