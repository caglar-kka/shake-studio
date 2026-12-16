import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import tabelle from '../src/inhalte/naehrwerte-bls.json';
import texte from '../src/inhalte/texte.de.json';
import lebensmittel from '../src/inhalte/lebensmittel.json';
import { blockedBy, isBlocked } from '../src/kern/allergenfilter';
import { allergenSummary, preparationSteps, safetyHints } from '../src/kern/hinweise';
import { EU_GROUPS, parseFoods, type EuGroup } from '../src/kern/lebensmittel';
import { mixIngredients, toStored } from '../src/kern/mixer';
import { computeNutrition, type NutrientTable } from '../src/kern/naehrwerte';
import {
  createUserStore,
  DATA_KEY,
  FILTER_KEY,
  localStorageStore,
  RECENT_MAX,
  SHAKES_KEY,
} from '../src/kern/nutzerdaten';
import { parseShakes } from '../src/kern/shakes';
import { createBackup, parseBackup } from '../src/kern/sicherung';
import { restoreQuestion } from '../src/oberflaeche/ansichten';
import { mixerFoods, shakesView, shakeView } from '../src/oberflaeche/mixer';
import { restore } from '../src/oberflaeche/sicherung';
import { validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const foods = mixerFoods(validFoods());
const food = (id: string) => foods.find((entry) => entry.id === id)!;
const table: NutrientTable = tabelle;
const mix = (entries: Record<string, number>, frozen: string[] = []) =>
  mixIngredients(toStored(new Map(Object.entries(entries)), new Set(frozen)), foods);
const kinds = (entries: Record<string, number>, frozen: string[] = []) =>
  safetyHints(mix(entries, frozen)).map((hint) => hint.kind);
const wrap = (nodes: unknown[]) => {
  const root = new Element('div');
  root.append(...(nodes as Element[]));
  return root;
};

const NOW = new Date(2026, 11, 16, 12, 0);
const DATA = { favorites: ['xxl-nuss-shake'], name: 'Kim', welcomed: true };
const shake = (...ingredients: { foodId: string; amount: number; frozen?: boolean }[]) => ({
  id: 'user:a',
  name: 'Test',
  created: NOW.toISOString(),
  ingredients,
});

describe('Datenformat Stufe A', () => {
  const OLD_IDS = [
    'vollmilch-3-5', 'naturjoghurt-3-5', 'joghurt-10', 'speisequark-20', 'schlagsahne-30', 'vanilleeis', 'banane',
    'mango', 'beeren', 'avocado', 'datteln', 'walnuesse', 'haselnuesse', 'mandeln-gemahlen', 'erdnussmus',
    'haferflocken', 'leinsamen-geschrotet', 'backkakao', 'honig', 'rapsoel', 'zimt-gemahlen',
  ];

  it('behält alle alten IDs', () => {
    expect(foods.slice(0, 21).map((entry) => entry.id)).toEqual(OLD_IDS);
  });

  it('gibt jeder Zutat Nährwerte; ml nur mit Dichte, und zwar nur Vollmilch und Wasser', () => {
    for (const entry of foods) expect(tabelle.lebensmittel, entry.id).toHaveProperty(entry.id);
    expect(foods.filter((entry) => entry.mixer!.unit === 'ml').map((entry) => entry.id)).toEqual(['vollmilch-3-5', 'wasser']);
    expect(Object.keys(tabelle.dichten)).toEqual(['vollmilch-3-5', 'wasser']);
    expect(tabelle.dichten.wasser.gJeMl).toBe(1);
  });

  it('lässt fehlende Werte unbekannt, nie 0', () => {
    expect(tabelle.lebensmittel.orangensaft.je100g.fat).toBeNull();
    const sums = computeNutrition([{ foodId: 'ahornsirup', amount: 10, unit: 'g' }], table);
    expect(sums.omega3).toEqual({ value: 0, complete: false, missing: ['ahornsirup'] });
    expect(sums.fiber.complete).toBe(false);
  });

  it.each([
    ['unknown fehlt', { unknown: undefined }],
    ['unbekannte Gruppe', { unknown: ['nuesse'] }],
  ])('lehnt Lebensmittel ab: %s', (_label, change) => {
    const copy: any = structuredClone(lebensmittel);
    Object.assign(copy.foods[0].allergens, change);
    expect(parseFoods(copy).ok).toBe(false);
  });
});

describe('Allergenfilter', () => {
  const hidden = (...filter: EuGroup[]) => foods.filter((entry) => isBlocked(entry, filter)).map((entry) => entry.id);

  it('blendet ohne Auswahl nichts aus', () => {
    expect(hidden()).toEqual([]);
  });

  it('fasst die genauen Arten in Gruppen zusammen', () => {
    expect(hidden('gluten')).toEqual([
      'vanilleeis', 'haferflocken', 'haferdrink', 'dinkelflocken', 'haferkleie', 'schokoladeneis',
      'kakaogetraenk', 'weizenkeime', 'cornflakes', 'knuspermuesli', 'zartbitterschokolade', 'nuss-nougat-creme',
      'erdbeereis', 'zitronensorbet',
    ]);
    expect(hidden('schalenfruechte')).toEqual([
      'vanilleeis', 'walnuesse', 'haselnuesse', 'mandeln-gemahlen', 'mandeldrink', 'cashewkerne', 'mandelmus',
      'schokoladeneis', 'kakaogetraenk', 'pistazien', 'pekannuesse', 'macadamianuesse', 'haselnussmus', 'cashewmus',
      'cornflakes', 'knuspermuesli', 'walnussoel', 'zartbitterschokolade', 'nuss-nougat-creme', 'erdbeereis',
      'zitronensorbet',
    ].sort((a, b) => foods.findIndex((f) => f.id === a) - foods.findIndex((f) => f.id === b)));
  });

  it('blendet auch aus, was unbekannt ist', () => {
    expect(hidden('sulfite')).toEqual([
      'vanilleeis', 'datteln', 'zitronensaft', 'schokoladeneis', 'traubensaft', 'kakaogetraenk', 'getrocknete-aprikosen',
      'getrocknete-feigen', 'rosinen', 'trockenpflaumen', 'getrocknete-cranberries', 'cornflakes', 'knuspermuesli',
      'kokosraspeln', 'zartbitterschokolade', 'limettensaft', 'nuss-nougat-creme', 'erdbeereis', 'zitronensorbet',
    ]);
    expect(blockedBy(food('datteln'), ['sulfite'])).toEqual({ contains: [], traces: [], unknown: ['sulfite'] });
    expect(blockedBy(food('zitronensaft'), ['sulfite'])).toEqual({ contains: [], traces: [], unknown: ['sulfite'] });
    expect(blockedBy(food('mandelmus'), ['schalenfruechte'])).toEqual({ contains: ['mandeln'], traces: [], unknown: [] });
  });

  it('kennt jede der 14 Gruppen', () => {
    for (const group of EU_GROUPS) expect(hidden(group).length, group).toBeGreaterThan(0);
  });

  it('nennt nirgends „allergenfrei“', () => {
    expect(JSON.stringify(texte)).not.toMatch(/allergenfrei/i);
  });

  it('fasst Unbekanntes einer Mischung zusammen', () => {
    expect(allergenSummary([food('zitronensaft'), food('banane')]).unknown).toEqual(['sulfite']);
    expect(allergenSummary([food('banane')]).unknown).toEqual([]);
  });

  it('warnt bei gespeicherten Shakes deutlich und löscht nichts', () => {
    const saved = shake({ foodId: 'mandelmus', amount: 20 }, { foodId: 'banane', amount: 100 });
    const detail = wrap(shakeView(saved, foods, () => undefined, ['schalenfruechte'])).textContent;
    expect(detail).toContain('Achtung: Enthält ein gefiltertes Allergen');
    expect(detail).toContain('Mandelmus: enthält Mandeln');
    expect(detail).toContain('20 g Mandelmus');
    expect(wrap(shakesView([saved], foods, ['schalenfruechte'])).textContent).toContain('gefiltertes Allergen');
    expect(wrap(shakesView([saved], foods, ['milch'])).textContent).not.toContain('gefiltertes Allergen');
    expect(saved.ingredients).toHaveLength(2);
  });

  it('behauptet bei unbekannter Zutat nicht „nicht enthalten“', () => {
    const text = (saved: ReturnType<typeof shake>) =>
      wrap(shakeView(saved, foods, () => undefined, ['milch'])).textContent;
    expect(text(shake({ foodId: 'banane', amount: 50 }))).toContain('Laut Rezeptur nicht enthalten');
    const foreign = text(shake({ foodId: 'banane', amount: 50 }, { foodId: 'neu-unbekannt', amount: 5 }));
    expect(foreign).not.toContain('Laut Rezeptur nicht enthalten');
    expect(foreign).toContain('nicht gegen den Filter prüfen');
  });
});

describe('neue Hinweise', () => {
  it('entstehen aus den Zutaten, jeder nur einmal', () => {
    expect(kinds({ apfel: 50, birne: 50, kiwi: 50 })).toEqual(['waschen']);
    expect(kinds({ spinat: 10 })).toEqual(['blattgemuese']);
    expect(kinds({ chiasamen: 5 })).toEqual(['chia']);
    expect(kinds({ backkakao: 5, schokoladeneis: 50 })).toEqual(['koffein']);
    expect(kinds({ banane: 50 })).toEqual([]);
  });

  it('nennen den Wortlaut aus dem Auftrag', () => {
    expect(texte['waschen.text']).toBe('Obst und Gemüse gründlich waschen und nur unbeschädigte Ware verwenden.');
    expect(texte['blattgemuese.text']).toContain('bei höchstens 7 °C aufbewahren.');
    expect(texte['chia.text']).toContain('Allergische Reaktionen sind möglich.');
    expect(texte['koffein.text']).toBe('Enthält Koffein.');
  });

  it('stehen am gespeicherten Shake', () => {
    const saved = shake({ foodId: 'spinat', amount: 10 }, { foodId: 'chiasamen', amount: 500 });
    const text = wrap(shakeView(saved, foods, () => undefined)).textContent;
    expect(text).toContain(texte['blattgemuese.text']);
    expect(text).toContain(texte['chia.text']);
    expect(text).toContain('30 g Chiasamen');
  });

  it('lässt die Leinsamen-Höchstmenge auch mit Schalter und Import nicht umgehen', () => {
    const stored = parseShakes([shake({ foodId: 'leinsamen-geschrotet', amount: 10_000, frozen: true })])!;
    expect(mixIngredients(stored[0]!.ingredients, foods)[0]).toMatchObject({ amount: 20 });
  });
});

describe('Schalter „tiefgekühlt“', () => {
  it('gibt es genau bei sechs Beeren', () => {
    expect(foods.filter((entry) => entry.frozenSwitch).map((entry) => entry.id)).toEqual([
      'erdbeeren', 'himbeeren', 'heidelbeeren', 'brombeeren', 'rote-johannisbeeren', 'cranberries',
    ]);
  });

  it('bringt Hinweis und Zubereitungsschritt wie bei Tiefkühlbeeren', () => {
    expect(kinds({ erdbeeren: 50 })).toEqual(['waschen']);
    expect(kinds({ erdbeeren: 50 }, ['erdbeeren'])).toEqual(['tk_beere', 'waschen']);
    expect(preparationSteps([], mix({ himbeeren: 25 }, ['himbeeren']), 1, 'erhitzen')).toEqual(['erhitzen']);
    expect(preparationSteps([], mix({ himbeeren: 25 }), 1, 'erhitzen')).toEqual([]);
  });

  it('wirkt nur, wo es den Schalter gibt', () => {
    expect(kinds({ banane: 50 }, ['banane'])).toEqual([]);
  });

  it('wird im Shake gespeichert und angezeigt', () => {
    const saved = shake({ foodId: 'erdbeeren', amount: 50, frozen: true });
    expect(parseShakes([saved])).toEqual([saved]);
    expect(parseShakes([shake({ foodId: 'erdbeeren', amount: 50, frozen: 'ja' as never })])).toBeNull();
    const text = wrap(shakeView(saved, foods, () => undefined)).textContent;
    expect(text).toContain('50 g Erdbeeren (tiefgekühlt)');
    expect(text).toContain(texte['schritt.tk_beere']);
  });
});

function memory(initial: Record<string, string> = {}, failOn?: string) {
  const map = new Map(Object.entries(initial));
  const storage = {
    get length() {
      return map.size;
    },
    key: (index: number) => [...map.keys()][index] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (key === failOn) throw new Error('QuotaExceededError');
      map.set(key, value);
    },
    removeItem: (key: string) => void map.delete(key),
  } as unknown as Storage;
  return { map, users: createUserStore(localStorageStore(() => storage)) };
}

describe('Filter und „Zuletzt benutzt“ im Speicher', () => {
  it('speichert den Filter in einem eigenen Eintrag', async () => {
    const { map, users } = memory();
    expect(await users.loadFilter()).toEqual({ status: 'ok', gruppen: [] });
    expect(await users.setFilter(['milch', 'soja'])).toBe(true);
    expect(await users.loadFilter()).toEqual({ status: 'ok', gruppen: ['milch', 'soja'] });
    expect(await users.deleteAll()).toBe(true);
    expect(map.size).toBe(0);
  });

  it.each(['{kaputt', '{"schemaVersion":1,"gruppen":["nuesse"]}'])('meldet einen nicht lesbaren Filter: %s', async (raw) => {
    const { users } = memory({ [FILTER_KEY]: raw });
    expect(await users.loadFilter()).toEqual({ status: 'defekt', gruppen: [] });
  });

  it('merkt sich die zuletzt benutzten Zutaten, neueste zuerst, ohne Doppelte', async () => {
    const { users } = memory();
    for (const id of ['banane', 'mango', 'banane']) await users.addRecent(id);
    expect(await users.loadRecent()).toEqual(['banane', 'mango']);
    for (let i = 0; i < 20; i += 1) await users.addRecent(`z${i}`);
    expect(await users.loadRecent()).toHaveLength(RECENT_MAX);
  });

  it('speichert den Schalter mit dem Shake', async () => {
    const { users } = memory();
    await users.addShake('A', [{ foodId: 'erdbeeren', amount: 50, frozen: true }], NOW);
    expect((await users.loadShakes()).shakes[0]!.ingredients).toEqual([{ foodId: 'erdbeeren', amount: 50, frozen: true }]);
  });
});

describe('Sicherung Format 1 bis 3', () => {
  const FROZEN = shake({ foodId: 'erdbeeren', amount: 50, frozen: true });
  const OLD_DATA = JSON.stringify({ schemaVersion: 1, favorites: [], name: 'Alex', welcomed: true });
  const OLD_SHAKES = JSON.stringify({ schemaVersion: 1, shakes: [shake({ foodId: 'banane', amount: 50 })] });
  const OLD_FILTER = JSON.stringify({ schemaVersion: 1, gruppen: ['soja'] });
  const current = { [DATA_KEY]: OLD_DATA, [SHAKES_KEY]: OLD_SHAKES, [FILTER_KEY]: OLD_FILTER };
  const head = { format: 'shake-studio-sicherung', erstellt: NOW.toISOString(), name: 'Kim', favorites: DATA.favorites };
  const format1 = JSON.stringify({ ...head, version: 1 });
  const format2 = JSON.stringify({ ...head, version: 2, shakes: [shake({ foodId: 'mango', amount: 20 })] });
  const format3 = createBackup(DATA, [FROZEN], NOW, ['milch']);

  const run = async (text: string, failOn?: string) => {
    const { map, users } = memory(current, failOn);
    const file = new File([text], 'x.json', { type: 'application/json' });
    return { message: await restore(file, async () => true, users.restore), map };
  };

  it('stellt aus Format 3 Shakes mit Schalter und den Filter her', async () => {
    const { message, map } = await run(format3);
    expect(message).toBe('sicherung.wiederhergestellt');
    expect(JSON.parse(map.get(SHAKES_KEY)!).shakes).toEqual([FROZEN]);
    expect(JSON.parse(map.get(FILTER_KEY)!).gruppen).toEqual(['milch']);
  });

  it.each([
    ['1', format1],
    ['2', format2],
  ])('liest Format %s und behält den Filter', async (_version, text) => {
    const { message, map } = await run(text);
    expect(message).toBe('sicherung.wiederhergestellt');
    expect(map.get(FILTER_KEY)).toBe(OLD_FILTER);
  });

  it('übernimmt aus Format 2 die Shakes ohne Verlust', async () => {
    const { map } = await run(format2);
    expect(JSON.parse(map.get(SHAKES_KEY)!).shakes).toEqual([shake({ foodId: 'mango', amount: 20 })]);
  });

  it('nimmt nach einem Fehler alle Änderungen zurück', async () => {
    const { message, map } = await run(format3, DATA_KEY);
    expect(message).toBe('speicher.fehler');
    expect(Object.fromEntries(map)).toEqual(current);
  });

  it('nennt in der Rückfrage, was mit dem Filter geschieht', () => {
    const question = (text: string) => {
      const parsed = parseBackup(text);
      if (!parsed.ok) throw new Error(parsed.reason);
      return restoreQuestion(parsed.backup);
    };
    expect(question(format3)).toContain('Allergenfilter wird ersetzt durch: Milch.');
    expect(question(createBackup(DATA, [], NOW))).toContain('Allergenfilter wird aufgehoben.');
    expect(question(format2)).not.toContain('Allergenfilter');
  });
});
