import { describe, expect, it } from 'vitest';
import { isBlocked, filterStatus, statusLevel } from '../src/kern/allergenfilter';
import {
  checkCustomInput,
  customNutrition,
  customToFood,
  CUSTOM_MAX,
  parseCustomFoods,
  usageCount,
  type CustomFood,
} from '../src/kern/eigene-zutaten';
import { EU_GROUPS } from '../src/kern/lebensmittel';
import { mixIngredients } from '../src/kern/mixer';
import { computeNutrition } from '../src/kern/naehrwerte';
import {
  createUserStore,
  CUSTOM_KEY,
  DATA_KEY,
  FILTER_KEY,
  localStorageStore,
  parseStoredCustoms,
  SHAKES_KEY,
} from '../src/kern/nutzerdaten';
import { createBackup, parseBackup } from '../src/kern/sicherung';
import { validFoods } from './daten';

const NOW = new Date('2026-12-17T10:00:00.000Z');
const DATA = { favorites: [], name: 'Kim', welcomed: true };

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const storage = {
    get length() {
      return map.size;
    },
    key: (index: number) => [...map.keys()][index] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  } as unknown as Storage;
  return { map, users: createUserStore(localStorageStore(() => storage)) };
}

const INPUT = { name: 'Drachenfrucht', unit: 'g' as const, contains: [], nutrition: {} };

async function added(users: ReturnType<typeof memory>['users'], input = INPUT): Promise<CustomFood> {
  const result = await users.addCustom(input, NOW);
  if (!result.ok) throw new Error(`nicht gespeichert: ${result.reason}`);
  return result.custom;
}

describe('Eingabe prüfen', () => {
  it('nimmt einen Namen mit freiwilligen Werten an und ordnet die Allergene', () => {
    const result = checkCustomInput({ ...INPUT, contains: ['sesam', 'milch'], nutrition: { kcal: 52, protein: null } });
    expect(result).toEqual({
      ok: true,
      value: { name: 'Drachenfrucht', unit: 'g', contains: ['milch', 'sesam'], nutrition: { kcal: 52 } },
    });
  });

  it('lässt fehlende Werte fehlen und macht nie 0 daraus', () => {
    const result = checkCustomInput({ ...INPUT, nutrition: { kcal: undefined, fat: null } });
    expect(result.ok && result.value.nutrition).toEqual({});
    const zero = checkCustomInput({ ...INPUT, nutrition: { fat: 0 } });
    expect(zero.ok && zero.value.nutrition).toEqual({ fat: 0 });
  });

  it.each([
    ['leerer Name', { ...INPUT, name: '   ' }, 'name'],
    ['Name nur aus Steuerzeichen', { ...INPUT, name: '\n\t' }, 'name'],
    ['falsche Einheit', { ...INPUT, unit: 'kg' as never }, 'einheit'],
    ['unbekanntes Allergen', { ...INPUT, contains: ['mondstaub' as never] }, 'allergen'],
    ['doppeltes Allergen', { ...INPUT, contains: ['milch', 'milch'] as never }, 'allergen'],
    ['negativer Wert', { ...INPUT, nutrition: { kcal: -1 } }, 'wert'],
    ['Wert über der Grenze', { ...INPUT, nutrition: { protein: 101 } }, 'wert'],
    ['kcal über der Grenze', { ...INPUT, nutrition: { kcal: 1001 } }, 'wert'],
    ['Wert keine Zahl', { ...INPUT, nutrition: { fat: Number.NaN } }, 'wert'],
    ['Wert als Text', { ...INPUT, nutrition: { fat: '5' as never } }, 'wert'],
  ])('lehnt ab: %s', (_label, input, reason) => {
    expect(checkCustomInput(input)).toEqual({ ok: false, reason });
  });

  it('kürzt und bereinigt den Namen wie bei Shakes', () => {
    const result = checkCustomInput({ ...INPUT, name: `  Dra\nchen   ${'x'.repeat(40)}` });
    expect(result.ok && result.value.name.length).toBeLessThanOrEqual(30);
    expect(result.ok && result.value.name.startsWith('Dra chen x')).toBe(true);
  });
});

describe('Lesen aus dem Speicher', () => {
  const good = (id = 'eigen:abc'): CustomFood => ({ id, name: 'Teig', unit: 'g', contains: [], nutrition: {}, created: NOW.toISOString() });

  it('nimmt gültige Einträge an und lehnt alles andere ganz ab', () => {
    expect(parseCustomFoods([good()])).toEqual([good()]);
    expect(parseCustomFoods([])).toEqual([]);
    for (const bad of [
      'x',
      [{ ...good(), id: 'banane' }],
      [{ ...good(), id: 'eigen:ABC' }],
      [good(), good()],
      [{ ...good(), unit: 'kg' }],
      [{ ...good(), name: ' Teig' }],
      [{ ...good(), name: '' }],
      [{ ...good(), created: 'gestern' }],
      [{ ...good(), contains: ['milch', 'milch'] }],
      [{ ...good(), nutrition: { kcal: 5, vitamin: 1 } }],
      [{ ...good(), nutrition: { kcal: -5 } }],
      [{ ...good(), extra: 1 }].map((entry) => ({ ...entry, nutrition: 5 })),
      [good(), 5],
    ]) {
      expect(parseCustomFoods(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it('begrenzt die Anzahl', () => {
    const many = Array.from({ length: CUSTOM_MAX + 1 }, (_, index) => good(`eigen:z${index}`));
    expect(parseCustomFoods(many)).toBeNull();
    expect(parseCustomFoods(many.slice(0, CUSTOM_MAX))).toHaveLength(CUSTOM_MAX);
  });

  it('meldet nicht Lesbares als defekt und fehlendes als leer', () => {
    expect(parseStoredCustoms(null)).toEqual({ status: 'ok', customs: [] });
    expect(parseStoredCustoms('{kaputt').status).toBe('defekt');
    expect(parseStoredCustoms(JSON.stringify({ schemaVersion: 2, zutaten: [] })).status).toBe('defekt');
    expect(parseStoredCustoms(JSON.stringify({ schemaVersion: 1, zutaten: [{ id: 'x' }] })).status).toBe('defekt');
  });
});

describe('Allergene einer eigenen Zutat', () => {
  const custom = (contains: CustomFood['contains'] = []): CustomFood => ({
    id: 'eigen:t1',
    name: 'Ohne Nüsse und Milch',
    unit: 'g',
    contains,
    nutrition: {},
    created: NOW.toISOString(),
  });

  it.each(EU_GROUPS)('wird vom Filter „%s“ ausgeblendet, weil alles unbekannt ist', (group) => {
    expect(isBlocked(customToFood(custom()), [group])).toBe(true);
    expect(statusLevel(filterStatus([customToFood(custom())], [group]))).toBe('unbekannt');
  });

  it('bewertet nie nach dem Namen: „Ohne Nüsse“ bleibt unbekannt', () => {
    const food = customToFood(custom());
    expect(food.allergens.contains).toEqual([]);
    expect(food.allergens.unknown).toEqual([...EU_GROUPS]);
    expect(food.allergens.mayContainStatus).toBe('unbekannt');
  });

  it('zeigt „enthält“ für das Markierte und lässt den Rest unbekannt', () => {
    const food = customToFood(custom(['milch']));
    expect(statusLevel(filterStatus([food], ['milch']))).toBe('enthaelt');
    expect(statusLevel(filterStatus([food], ['eier']))).toBe('unbekannt');
  });

  it('ist als eigene Zutat gekennzeichnet und nur im Mixer wählbar', () => {
    const food = customToFood(custom());
    expect(food.custom).toBe(true);
    expect(food.mixer?.group).toBe('extras');
    expect(validFoods().some((entry) => entry.custom)).toBe(false);
  });
});

describe('Nährwerte einer eigenen Zutat', () => {
  const custom = (unit: 'g' | 'ml', nutrition: CustomFood['nutrition']): CustomFood => ({
    id: 'eigen:n1',
    name: 'Saft',
    unit,
    contains: [],
    nutrition,
    created: NOW.toISOString(),
  });

  it('rechnet je 100 der gewählten Einheit, ohne g und ml umzurechnen', () => {
    const table = customNutrition([custom('ml', { kcal: 40, protein: 2 }), custom('g', { kcal: 40 })].map((entry, index) => ({ ...entry, id: `eigen:n${index}` })));
    const sums = computeNutrition([{ foodId: 'eigen:n0', amount: 250, unit: 'ml' }], table);
    expect(sums.kcal).toEqual({ value: 100, complete: true, missing: [] });
    expect(sums.protein.value).toBe(5);
    const grams = computeNutrition([{ foodId: 'eigen:n1', amount: 250, unit: 'g' }], table);
    expect(grams.kcal.value).toBe(100);
  });

  it('lässt Nicht-Eingetragenes unbekannt, nie 0', () => {
    const table = customNutrition([custom('g', { kcal: 40 })]);
    const sums = computeNutrition([{ foodId: 'eigen:n1', amount: 100, unit: 'g' }], table);
    expect(sums.kcal.complete).toBe(true);
    for (const nutrient of ['protein', 'fat', 'carbs', 'fiber', 'omega3'] as const) {
      expect(sums[nutrient].complete, nutrient).toBe(false);
      expect(sums[nutrient].missing, nutrient).toEqual(['eigen:n1']);
    }
  });

  it('nennt die Annahme: ungeprüfte eigene Angabe', () => {
    const table = customNutrition([custom('ml', {})]);
    expect(table.lebensmittel['eigen:n1']?.anzeige).toContain('ungeprüfte eigene Angabe');
  });
});

describe('Speichern, Bearbeiten, Löschen', () => {
  it('legt an, liest wieder, ändert Name und Werte und behält ID und Zeitpunkt', async () => {
    const { map, users } = memory();
    const custom = await added(users);
    expect(custom.id.startsWith('eigen:')).toBe(true);
    expect(custom.created).toBe(NOW.toISOString());
    expect(JSON.parse(map.get(CUSTOM_KEY) ?? '').schemaVersion).toBe(1);
    expect((await users.loadCustoms()).customs).toEqual([custom]);

    const updated = await users.updateCustom(custom.id, { ...INPUT, name: 'Pitaya', contains: ['sesam'], nutrition: { kcal: 50 } });
    expect(updated.ok && updated.custom).toEqual({ ...custom, name: 'Pitaya', contains: ['sesam'], nutrition: { kcal: 50 } });
    expect((await users.loadCustoms()).customs).toHaveLength(1);
  });

  it('lehnt Ungültiges ab, ohne etwas zu schreiben', async () => {
    const { map, users } = memory();
    expect(await users.addCustom({ ...INPUT, name: ' ' })).toEqual({ ok: false, reason: 'ungueltig' });
    expect(await users.addCustom({ ...INPUT, nutrition: { kcal: -3 } })).toEqual({ ok: false, reason: 'ungueltig' });
    expect(map.has(CUSTOM_KEY)).toBe(false);
  });

  it('meldet bei unbekannter ID „fehlt“', async () => {
    const { users } = memory();
    expect(await users.updateCustom('eigen:nichts', INPUT)).toEqual({ ok: false, reason: 'fehlt' });
    expect(await users.deleteCustom('eigen:nichts')).toEqual({ ok: false, reason: 'fehlt' });
  });

  it('überschreibt nicht lesbare Daten nie', async () => {
    const { map, users } = memory({ [CUSTOM_KEY]: '{kaputt' });
    expect(await users.addCustom(INPUT)).toEqual({ ok: false, reason: 'defekt' });
    expect(await users.updateCustom('eigen:x', INPUT)).toEqual({ ok: false, reason: 'defekt' });
    expect(await users.deleteCustom('eigen:x')).toEqual({ ok: false, reason: 'defekt' });
    expect(map.get(CUSTOM_KEY)).toBe('{kaputt');
  });

  it('nimmt nach 100 Zutaten keine weitere an', async () => {
    const { users } = memory();
    for (let index = 0; index < CUSTOM_MAX; index += 1) await added(users, { ...INPUT, name: `Z${index}` });
    expect(await users.addCustom(INPUT)).toEqual({ ok: false, reason: 'voll' });
  });

  it('lässt beim Löschen einer benutzten Zutat alle gespeicherten Shakes unverändert', async () => {
    const { map, users } = memory();
    const custom = await added(users);
    const shake = await users.addShake('Mein Drache', [
      { foodId: custom.id, amount: 50 },
      { foodId: 'banane', amount: 100 },
    ]);
    if (!shake.ok) throw new Error('nicht gespeichert');
    const other = await users.addShake('Ohne', [{ foodId: 'banane', amount: 50 }]);
    if (!other.ok) throw new Error('nicht gespeichert');
    const before = map.get(SHAKES_KEY);
    const stored = (await users.loadShakes()).shakes;
    expect(usageCount(custom.id, stored)).toBe(1);

    expect(await users.deleteCustom(custom.id)).toEqual({ ok: true });
    expect(map.get(SHAKES_KEY)).toBe(before);
    expect((await users.loadShakes()).shakes).toEqual(stored);
    expect((await users.loadCustoms()).customs).toEqual([]);

    // Danach zeigt der Shake die Zutat nicht mehr, aber die übrigen unverändert.
    const shown = mixIngredients(stored[0]!.ingredients, validFoods());
    expect(shown.map((entry) => entry.foodId)).toEqual(['banane']);
  });

  it('berührt Favoriten, Filter und Name nicht', async () => {
    const { map, users } = memory();
    await users.toggleFavorite('a');
    await users.setFilter(['milch']);
    const before = [map.get(DATA_KEY), map.get(FILTER_KEY)];
    const custom = await added(users);
    await users.deleteCustom(custom.id);
    expect([map.get(DATA_KEY), map.get(FILTER_KEY)]).toEqual(before);
  });

  it('wird mit „Meine Daten löschen“ entfernt', async () => {
    const { map, users } = memory();
    await added(users);
    expect(await users.deleteAll()).toBe(true);
    expect(map.has(CUSTOM_KEY)).toBe(false);
  });
});

describe('Sicherung mit eigenen Zutaten', () => {
  const custom: CustomFood = { id: 'eigen:b1', name: 'Pitaya', unit: 'ml', contains: ['sesam'], nutrition: { kcal: 40 }, created: NOW.toISOString() };

  it('bleibt ohne eigene Zutaten im bisherigen Format', () => {
    expect(JSON.parse(createBackup(DATA, [], NOW)).version).toBe(4);
    expect(JSON.parse(createBackup(DATA, [], NOW, [], null)).version).toBe(3);
    expect(JSON.parse(createBackup(DATA, [], NOW)).eigeneZutaten).toBeUndefined();
  });

  it('schreibt Format 5 mit eigenen Zutaten und liest sie unverändert zurück', () => {
    const text = createBackup(DATA, [], NOW, [], [], [custom]);
    expect(JSON.parse(text).version).toBe(5);
    const parsed = parseBackup(text);
    expect(parsed.ok && parsed.backup.eigeneZutaten).toEqual([custom]);
    expect(parsed.ok && parsed.backup.fotos).toEqual([]);
  });

  it('erlaubt Format 5 ohne Fotos, wenn sie nicht lesbar waren', () => {
    const text = createBackup(DATA, [], NOW, [], null, [custom]);
    const file = JSON.parse(text);
    expect(file.version).toBe(5);
    expect('fotos' in file).toBe(false);
    const parsed = parseBackup(text);
    expect(parsed.ok && parsed.backup.fotos).toBeUndefined();
    expect(parsed.ok && parsed.backup.eigeneZutaten).toEqual([custom]);
  });

  it('lehnt Format 5 ohne oder mit kaputten eigenen Zutaten ab', () => {
    const file = JSON.parse(createBackup(DATA, [], NOW, [], [], [custom]));
    for (const broken of [
      { ...file, eigeneZutaten: undefined },
      { ...file, eigeneZutaten: [{ ...custom, id: 'banane' }] },
      { ...file, eigeneZutaten: 'x' },
      { ...file, extra: 1 },
    ]) {
      expect(parseBackup(JSON.stringify(broken))).toEqual({ ok: false, reason: 'kaputt' });
    }
  });

  it.each([1, 2, 3, 4] as const)('liest Format %i weiter, ohne eigene Zutaten zu kennen', (version) => {
    const base = { format: 'shake-studio-sicherung', version, erstellt: NOW.toISOString(), name: 'Kim', favorites: [] as string[] };
    const file =
      version === 1
        ? base
        : version === 2
          ? { ...base, shakes: [] }
          : version === 3
            ? { ...base, shakes: [], allergenfilter: [] }
            : { ...base, shakes: [], allergenfilter: [], fotos: [] };
    const parsed = parseBackup(JSON.stringify(file));
    expect(parsed.ok).toBe(true);
    expect(parsed.ok && 'eigeneZutaten' in parsed.backup).toBe(false);
  });

  it('ersetzt beim Wiederherstellen die eigenen Zutaten, eine ältere Sicherung lässt sie stehen', async () => {
    const { users } = memory();
    const mine = await added(users, { ...INPUT, name: 'Meine' });
    const old = parseBackup(createBackup(DATA, [], NOW));
    if (!old.ok) throw new Error('nicht lesbar');
    expect((await users.restore(old.backup)).ok).toBe(true);
    expect((await users.loadCustoms()).customs).toEqual([mine]);

    const fresh = parseBackup(createBackup(DATA, [], NOW, [], [], [custom]));
    if (!fresh.ok) throw new Error('nicht lesbar');
    expect((await users.restore(fresh.backup)).ok).toBe(true);
    expect((await users.loadCustoms()).customs).toEqual([custom]);
  });

  it('stellt nichts wieder her, solange die eigenen Zutaten nicht lesbar sind', async () => {
    const { map, users } = memory({ [CUSTOM_KEY]: '{kaputt' });
    const fresh = parseBackup(createBackup(DATA, [], NOW, [], [], [custom]));
    if (!fresh.ok) throw new Error('nicht lesbar');
    expect(await users.restore(fresh.backup)).toEqual({ ok: false, reason: 'defekt' });
    expect(map.get(CUSTOM_KEY)).toBe('{kaputt');
    expect(map.has(DATA_KEY)).toBe(false);
  });

  it('ändert beim Anlegen keinen bestehenden Eintrag (keine Migration nötig)', async () => {
    const shakes = JSON.stringify({ schemaVersion: 1, shakes: [] });
    const filter = JSON.stringify({ schemaVersion: 1, gruppen: ['milch'] });
    const data = JSON.stringify({ schemaVersion: 1, favorites: ['x'], name: 'Kim', welcomed: true });
    const { map, users } = memory({ [SHAKES_KEY]: shakes, [FILTER_KEY]: filter, [DATA_KEY]: data });
    await added(users);
    expect([map.get(SHAKES_KEY), map.get(FILTER_KEY), map.get(DATA_KEY)]).toEqual([shakes, filter, data]);
  });
});
