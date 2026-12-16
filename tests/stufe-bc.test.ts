import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import tabelle from '../src/inhalte/naehrwerte-bls.json';
import texte from '../src/inhalte/texte.de.json';
import { isBlocked } from '../src/kern/allergenfilter';
import { safetyHints } from '../src/kern/hinweise';
import { mixColor, mixIngredients, toStored } from '../src/kern/mixer';
import { searchFoods } from '../src/kern/zutatensuche';
import { mixerFoods, shakeView } from '../src/oberflaeche/mixer';
import { imageUrl, picture } from '../src/oberflaeche/zutatenbild';
import { validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const foods = mixerFoods(validFoods());
const food = (id: string) => foods.find((entry) => entry.id === id)!;
const mix = (entries: Record<string, number>, frozen: string[] = []) =>
  mixIngredients(toStored(new Map(Object.entries(entries)), new Set(frozen)), foods);
const kinds = (entries: Record<string, number>, frozen: string[] = []) =>
  safetyHints(mix(entries, frozen)).map((hint) => hint.kind);
const shakeText = (...ids: string[]) => {
  const root = new Element('div');
  const shake = {
    id: 'user:a',
    name: 'Test',
    created: '2026-12-16T10:00:00.000Z',
    ingredients: ids.map((foodId) => ({ foodId, amount: 10 })),
  };
  root.append(...(shakeView(shake, foods, () => undefined) as unknown as Element[]));
  return root.textContent;
};

describe('Datenformat Stufe B und C', () => {
  it('hat 134 Zutaten mit eindeutiger ID und eindeutigem Namen', () => {
    expect(new Set(foods.map((entry) => entry.id)).size).toBe(134);
    expect(new Set(foods.map((entry) => entry.name.de)).size).toBe(134);
  });

  it('lässt fehlende Werte unbekannt, nie 0', () => {
    const value = (id: keyof typeof tabelle.lebensmittel) => tabelle.lebensmittel[id].je100g;
    expect(value('molke-natur').omega3).toBeNull();
    expect(value('trockenpflaumen').fat).toBeNull();
    expect(value('schwarzer-tee-aufgebrueht').protein).toBeNull();
    expect(value('ricotta').fiber).toBeNull();
  });

  it('zeigt ohne Bild einen Farbkreis in der Farbe der Zutat, ohne Farbe in Creme', () => {
    const circle = (id: string) => picture(food(id).image, food(id).name.de, food(id).color) as unknown as Element;
    expect(food('brombeeren').image).toBeUndefined();
    expect(circle('brombeeren').textContent).toBe('B');
    expect(circle('ingwer').textContent).toBe('I');
    expect(food('ingwer').color).toBeUndefined();
  });

  it('liefert jedes genannte Bild mit', () => {
    for (const entry of foods) if (entry.image) expect(imageUrl(entry.image), entry.id).toBeDefined();
  });

  it('färbt die Mischung nach den neuen Zutaten', () => {
    expect(mixColor(mix({ 'kirschsaft': 100 }))).toBe('#9E1638');
  });
});

describe('neue Allergene', () => {
  it.each([
    ['stangensellerie', 'sellerie'],
    ['sesam', 'sesam'],
    ['tahin-sesammus', 'sesam'],
    ['pistazien', 'schalenfruechte'],
    ['pekannuesse', 'schalenfruechte'],
    ['macadamianuesse', 'schalenfruechte'],
    ['weizenkeime', 'gluten'],
    ['seidentofu', 'soja'],
  ] as const)('filtert %s über die Gruppe %s', (id, group) => {
    expect(isBlocked(food(id), [group])).toBe(true);
    expect(isBlocked(food(id), [])).toBe(false);
  });

  it('nennt die genaue Art', () => {
    expect(shakeText('pistazien', 'macadamianuesse')).toContain('Schalenfrüchte (Pistazien, Macadamianüsse)');
    expect(shakeText('stangensellerie')).toContain('Sellerie');
    expect(shakeText('sesam')).toContain('Sesam');
  });
});

describe('neue Hinweise', () => {
  it('entstehen aus den Zutaten, jeder nur einmal', () => {
    expect(kinds({ wassermelone: 50, honigmelone: 50 })).toEqual(['melone']);
    expect(kinds({ zucchini: 25, 'kuerbis-gekocht': 25 })).toEqual(['bitter']);
    expect(kinds({ 'rote-bete-saft': 50, 'rote-bete-gekocht': 25 })).toEqual(['nitrat']);
    expect(kinds({ 'espresso-aufgebrueht': 30, 'zartbitterschokolade': 5 })).toEqual(['koffein']);
  });

  it('nennen den Wortlaut aus dem Auftrag', () => {
    expect(texte['melone.text']).toBe('Angeschnittene Melone rasch verbrauchen oder gekühlt aufbewahren.');
    expect(texte['bitter.text']).toBe('Schmecken Zucchini oder Kürbis bitter, nicht verwenden und wegwerfen.');
    expect(texte['nitrat.text']).toBe(
      'Rote Bete speichert viel Nitrat. Abwechseln und nicht dauerhaft große Mengen verwenden.',
    );
    expect(texte['info.quellen.bfr']).toContain('Fragen und Antworten zu Nitrat und Nitrit in Lebensmitteln');
  });

  it('stehen am gespeicherten Shake', () => {
    const text = shakeText('wassermelone', 'zucchini', 'rote-bete-saft');
    for (const key of ['melone.text', 'bitter.text', 'nitrat.text'] as const) expect(text).toContain(texte[key]);
  });

  it('bringt der Schalter auch bei den drei neuen Beeren', () => {
    for (const id of ['brombeeren', 'rote-johannisbeeren', 'cranberries']) {
      expect(kinds({ [id]: 50 }, [id]), id).toEqual(['tk_beere', 'waschen']);
    }
  });
});

describe('Suche mit neuen Synonymen', () => {
  const ids = (query: string) => searchFoods(foods, query).hits.map((entry) => entry.id);

  it.each([
    ['Traube', 'weintrauben'],
    ['Weintraube', 'weintrauben'],
    ['Rote Rübe', 'rote-bete-gekocht'],
    ['Rote Bete', 'rote-bete-gekocht'],
    ['Sesammus', 'tahin-sesammus'],
    ['Tahin', 'tahin-sesammus'],
    ['Sharon', 'kaki'],
    ['Passionsfrucht', 'maracuja-passionsfrucht'],
    ['Marille', 'aprikose'],
    ['Zwetschge', 'pflaume'],
    ['Hüttenkäse', 'koerniger-frischkaese'],
  ])('findet mit „%s“', (query, id) => {
    expect(ids(query)).toContain(id);
  });
});
