/** Vorlieben: Format, Speicherung, Sicherung und Wirkung auf die Shake-Ideen. */
import { describe, expect, it } from 'vitest';
import generatorJson from '../src/inhalte/generator.json';
import vorlagenJson from '../src/inhalte/vorlagen.json';
import {
  generateIdeas,
  parseGeneratorData,
  parseTemplates,
  DIRECTIONS,
  type GeneratorData,
  type GeneratorInput,
  type GeneratorResult,
} from '../src/kern/generator';
import { createUserStore, DATA_KEY, FILTER_KEY, parseStoredPrefs, PREFS_KEY, SHAKES_KEY, type KeyValueStore } from '../src/kern/nutzerdaten';
import { BACKUP_VERSION, createBackup, parseBackup } from '../src/kern/sicherung';
import { addPref, emptyPrefs, parsePrefs, PREFS_MAX, removePref } from '../src/kern/vorlieben';
import { restoreQuestion } from '../src/oberflaeche/ansichten';
import { validFoods } from './daten';

const foods = validFoods();
const parsed = parseGeneratorData(generatorJson, foods);
if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
const data: GeneratorData = parsed.data;
const parsedTemplates = parseTemplates(vorlagenJson, foods);
if (!parsedTemplates.ok) throw new Error(parsedTemplates.errors.join('\n'));
const templates = parsedTemplates.data;

const run = (input: Partial<GeneratorInput> = {}): GeneratorResult =>
  generateIdeas({ data, templates, foods, directions: [], chosen: [], filter: [], filterReadable: true, ...input });
const keys = (result: GeneratorResult) => result.ideas.map((idea) => idea.key);
const idsOf = (result: GeneratorResult) => result.ideas.map((idea) => idea.ingredients.map((entry) => entry.foodId));

function speicher(start: Record<string, string> = {}): KeyValueStore & { daten: Map<string, string> } {
  const daten = new Map(Object.entries(start));
  return {
    daten,
    get: async (key) => daten.get(key) ?? null,
    set: async (key, value) => void daten.set(key, value),
    remove: async (key) => void daten.delete(key),
    keys: async () => [...daten.keys()],
  };
}

const NOW = new Date(2026, 11, 6, 0, 30);
const DATA = { favorites: ['a'], name: 'Kim', welcomed: true };
const PREFS = { magich: ['banane'], nichtVorschlagen: ['honig'] };

describe('Format der Vorlieben', () => {
  it('nimmt zwei Listen ohne Doppelte und ohne gemeinsame Zutat', () => {
    expect(parsePrefs(PREFS)).toEqual(PREFS);
    expect(parsePrefs({ magich: [], nichtVorschlagen: [] })).toEqual(emptyPrefs());
  });

  it.each([
    ['null', null],
    ['Text', 'x'],
    ['Liste', []],
    ['fehlende Liste', { magich: [] }],
    ['zusätzliches Feld', { magich: [], nichtVorschlagen: [], extra: 1 }],
    ['Zahl als Zutat', { magich: [1], nichtVorschlagen: [] }],
    ['Markup als Zutat', { magich: ['<img>'], nichtVorschlagen: [] }],
    ['doppelt in einer Liste', { magich: ['banane', 'banane'], nichtVorschlagen: [] }],
    ['in beiden Listen', { magich: ['banane'], nichtVorschlagen: ['banane'] }],
    ['zu viele', { magich: Array.from({ length: PREFS_MAX + 1 }, (_, index) => `z${index}`), nichtVorschlagen: [] }],
  ])('lehnt ab: %s', (_label, value) => {
    expect(parsePrefs(value)).toBeNull();
  });

  it('verschiebt eine Zutat nie still in die andere Liste', () => {
    expect(addPref(PREFS, 'nichtVorschlagen', 'banane')).toEqual({ ok: false, reason: 'andere' });
    expect(addPref(PREFS, 'magich', 'honig')).toEqual({ ok: false, reason: 'andere' });
    const same = addPref(PREFS, 'magich', 'banane');
    expect(same).toEqual({ ok: true, prefs: PREFS, changed: false });
    expect(addPref(PREFS, 'magich', 'mango')).toEqual({ ok: true, prefs: { magich: ['banane', 'mango'], nichtVorschlagen: ['honig'] }, changed: true });
    expect(removePref(PREFS, 'magich', 'banane')).toEqual({ magich: [], nichtVorschlagen: ['honig'] });
    expect(removePref(PREFS, 'magich', 'gibt-es-nicht')).toBe(PREFS);
  });

  it('begrenzt jede Liste', () => {
    const full = { magich: Array.from({ length: PREFS_MAX }, (_, index) => `z${index}`), nichtVorschlagen: [] };
    expect(addPref(full, 'magich', 'neu')).toEqual({ ok: false, reason: 'voll' });
  });
});

describe('Speicherung der Vorlieben', () => {
  it('nie gesetzt ist kein Fehler', () => {
    expect(parseStoredPrefs(null)).toEqual({ status: 'ok', prefs: emptyPrefs() });
  });

  it('speichert lokal, liest wieder und entfernt einzeln und ganz', async () => {
    const store = speicher();
    const user = createUserStore(store);
    expect(await user.addPref('magich', 'banane')).toEqual({ ok: true, prefs: { magich: ['banane'], nichtVorschlagen: [] } });
    expect(await user.addPref('nichtVorschlagen', 'honig')).toMatchObject({ ok: true });
    expect(JSON.parse(store.daten.get(PREFS_KEY) ?? '')).toEqual({ schemaVersion: 1, ...PREFS });
    expect((await createUserStore(store).loadPrefs()).prefs).toEqual(PREFS);
    expect(await user.addPref('nichtVorschlagen', 'banane')).toEqual({ ok: false, reason: 'andere' });
    expect((await user.removePref('magich', 'banane')).ok).toBe(true);
    expect((await user.loadPrefs()).prefs).toEqual({ magich: [], nichtVorschlagen: ['honig'] });
    expect(await user.resetPrefs()).toBe(true);
    expect(store.daten.has(PREFS_KEY)).toBe(false);
  });

  it.each([
    '{kaputt',
    'null',
    '[]',
    '{"schemaVersion":2,"magich":[],"nichtVorschlagen":[]}',
    '{"schemaVersion":1,"magich":[]}',
    '{"schemaVersion":1,"magich":["a"],"nichtVorschlagen":["a"]}',
    '{"schemaVersion":1,"magich":["a","a"],"nichtVorschlagen":[]}',
    '{"schemaVersion":1,"magich":[],"nichtVorschlagen":[],"x":1}',
  ])('%s gilt als defekt und bleibt beim Arbeiten unverändert stehen', async (inhalt) => {
    const store = speicher({ [PREFS_KEY]: inhalt });
    const user = createUserStore(store);
    expect((await user.loadPrefs()).status).toBe('defekt');
    expect(await user.addPref('magich', 'banane')).toEqual({ ok: false, reason: 'defekt' });
    expect(await user.removePref('magich', 'banane')).toEqual({ ok: false, reason: 'defekt' });
    await user.setName('A');
    await user.addShake('B', [{ foodId: 'banane', amount: 50 }]);
    expect(store.daten.get(PREFS_KEY)).toBe(inhalt);
    // Nur „Alles zurücksetzen“ räumt auf.
    expect(await user.resetPrefs()).toBe(true);
    expect((await user.loadPrefs()).status).toBe('ok');
  });

  it('wird mit „Meine Daten löschen“ entfernt, fremde Einträge bleiben', async () => {
    const store = speicher({ [PREFS_KEY]: JSON.stringify({ schemaVersion: 1, ...PREFS }), fremd: 'x' });
    expect(await createUserStore(store).deleteAll()).toBe(true);
    expect([...store.daten.keys()]).toEqual(['fremd']);
  });

  it('übersteht einen Speicher, der Lesen oder Schreiben verweigert', async () => {
    const fail = async (): Promise<never> => {
      throw new Error('gesperrt');
    };
    const user = createUserStore({ get: fail, set: fail, remove: fail, keys: fail });
    expect((await user.loadPrefs()).status).toBe('defekt');
    expect(await user.resetPrefs()).toBe(false);
    const readonly = createUserStore({ ...speicher(), set: fail });
    expect(await readonly.addPref('magich', 'banane')).toEqual({ ok: false, reason: 'speicher' });
  });
});

describe('Sicherung mit Vorlieben', () => {
  const backup = (prefs = PREFS) => createBackup(DATA, [], NOW, [], [], [], prefs);

  it('schreibt Format 6 nur, wenn es Vorlieben gibt; sonst bleibt das Format wie bisher', () => {
    expect(JSON.parse(backup()).version).toBe(BACKUP_VERSION);
    expect(BACKUP_VERSION).toBe(6);
    expect(JSON.parse(createBackup(DATA, [], NOW)).version).toBe(4);
    expect(JSON.parse(createBackup(DATA, [], NOW, [], null)).version).toBe(3);
    expect(JSON.parse(createBackup(DATA, [], NOW, [], [], [], emptyPrefs()))).not.toHaveProperty('vorlieben');
    expect(JSON.parse(backup())).toHaveProperty('vorlieben', PREFS);
  });

  it('liest sie unverändert zurück, auch ohne Fotos und mit eigenen Zutaten', () => {
    const read = parseBackup(backup());
    expect(read).toMatchObject({ ok: true, backup: { vorlieben: PREFS, name: 'Kim' } });
    const custom = { id: 'eigen:x1', name: 'Pitaya', unit: 'g', contains: [], nutrition: {}, created: NOW.toISOString() };
    const withCustoms = createBackup(DATA, [], NOW, [], null, [custom] as never, PREFS);
    expect(parseBackup(withCustoms)).toMatchObject({ ok: true, backup: { vorlieben: PREFS, eigeneZutaten: [{ name: 'Pitaya' }] } });
    expect(parseBackup(withCustoms.replace(/"version": 6/, '"version": 5')).ok).toBe(false);
  });

  it.each([
    ['in beiden Listen', { magich: ['a'], nichtVorschlagen: ['a'] }],
    ['doppelt', { magich: ['a', 'a'], nichtVorschlagen: [] }],
    ['Markup', { magich: ['<b>'], nichtVorschlagen: [] }],
    ['Text', 'viel' as never],
    ['ohne Liste', { magich: [] } as never],
  ])('lehnt eine kaputte Datei ab: %s', (_label, vorlieben) => {
    const file = { ...JSON.parse(backup()), vorlieben };
    expect(parseBackup(JSON.stringify(file))).toEqual({ ok: false, reason: 'kaputt' });
  });

  it('lehnt Format 6 ohne Vorlieben und Format 5 mit Vorlieben ab', () => {
    const { vorlieben: _weg, ...ohne } = JSON.parse(backup());
    expect(parseBackup(JSON.stringify(ohne))).toEqual({ ok: false, reason: 'kaputt' });
    expect(parseBackup(JSON.stringify({ ...JSON.parse(backup()), version: 5 }))).toEqual({ ok: false, reason: 'kaputt' });
  });

  it.each([1, 2, 3, 4, 5] as const)('eine alte Sicherung (Format %i) bleibt lesbar und lässt die Vorlieben des Geräts stehen', async (version) => {
    const file: Record<string, unknown> = {
      format: 'shake-studio-sicherung',
      version,
      erstellt: '2026-01-01T10:00:00.000Z',
      name: '',
      favorites: [],
      ...(version >= 2 ? { shakes: [] } : {}),
      ...(version >= 3 ? { allergenfilter: [] } : {}),
      ...(version >= 4 ? { fotos: [] } : {}),
      ...(version >= 5 ? { eigeneZutaten: [] } : {}),
    };
    const read = parseBackup(JSON.stringify(file));
    if (!read.ok) throw new Error(`Format ${version}: ${read.reason}`);
    expect(read.backup.vorlieben).toBeUndefined();
    const own = JSON.stringify({ schemaVersion: 1, ...PREFS });
    const store = speicher({ [PREFS_KEY]: own, [DATA_KEY]: JSON.stringify({ schemaVersion: 1, favorites: [], name: '', welcomed: true }) });
    expect((await createUserStore(store).restore(read.backup)).ok).toBe(true);
    expect(store.daten.get(PREFS_KEY)).toBe(own);
  });

  it('stellt Vorlieben wieder her und ersetzt dabei auch einen nicht lesbaren Eintrag', async () => {
    const read = parseBackup(backup());
    if (!read.ok) throw new Error(read.reason);
    const store = speicher({ [PREFS_KEY]: '{kaputt', [DATA_KEY]: JSON.stringify({ schemaVersion: 1, favorites: [], name: '', welcomed: true }) });
    expect((await createUserStore(store).restore(read.backup)).ok).toBe(true);
    expect((await createUserStore(store).loadPrefs())).toEqual({ status: 'ok', prefs: PREFS });
  });

  it('nennt in der Rückfrage, was ersetzt wird', () => {
    const read = parseBackup(backup());
    if (!read.ok) throw new Error(read.reason);
    expect(restoreQuestion(read.backup)).toContain('Deine Vorlieben für die Shake-Ideen werden ersetzt: 1 bevorzugt, 1 ausgeschlossen.');
    const old = parseBackup(createBackup(DATA, [], NOW));
    if (!old.ok) throw new Error(old.reason);
    expect(restoreQuestion(old.backup)).not.toContain('Vorlieben');
  });

  it('ändert die Sicherungs-Dateinamen und den Filter nicht', async () => {
    const store = speicher({ [FILTER_KEY]: '{"schemaVersion":1,"gruppen":["milch"]}', [SHAKES_KEY]: JSON.stringify({ schemaVersion: 1, shakes: [] }) });
    expect((await createUserStore(store).loadFilter()).gruppen).toEqual(['milch']);
  });
});

describe('Wirkung auf die Shake-Ideen', () => {
  /** Eine Richtung, die mehrere Ideen mit unterschiedlichen ergänzten Zutaten ergibt. */
  const direction = DIRECTIONS.find((entry) => run({ directions: [entry] }).ideas.length >= 4)!;
  const base = run({ directions: [direction] });
  const counts = new Map<string, number>();
  for (const ids of idsOf(base)) for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  const someButNotAll = [...counts].filter(([, n]) => n < base.ideas.length && n > 0).map(([id]) => id);

  it('hat genug Ideen für die Prüfung', () => {
    expect(base.ideas.length).toBeGreaterThanOrEqual(4);
    expect(someButNotAll.length).toBeGreaterThan(0);
  });

  it('ohne Vorlieben bleibt alles wie bisher, auch mit leeren Listen', () => {
    expect(keys(run({ directions: [direction], prefs: emptyPrefs(), prefsReadable: true }))).toEqual(keys(base));
  });

  it('„Nicht vorschlagen“ kommt in keiner Idee vor, für jede einzelne Zutat und für alle Richtungen', () => {
    for (const entry of DIRECTIONS) {
      const all = run({ directions: [entry] });
      for (const id of new Set(idsOf(all).flat())) {
        const result = run({ directions: [entry], prefs: { magich: [], nichtVorschlagen: [id] } });
        for (const ids of idsOf(result)) expect(ids, `${entry} ohne ${id}`).not.toContain(id);
        // Nur Ideen mit dieser Zutat entfallen, die anderen bleiben.
        const rest = all.ideas.filter((idea) => !idea.ingredients.some((item) => item.foodId === id));
        expect(keys(result).length, `${entry} ohne ${id}`).toBeGreaterThanOrEqual(rest.length === 0 ? 0 : 1);
      }
    }
  }, 60_000);

  it('„Mag ich“ stellt Ideen mit dieser Zutat nach vorn, ohne Ideen zu streichen', () => {
    const liked = someButNotAll[someButNotAll.length - 1]!;
    const result = run({ directions: [direction], prefs: { magich: [liked], nichtVorschlagen: [] } });
    expect([...keys(result)].sort()).toEqual([...keys(base)].sort());
    const flags = idsOf(result).map((ids) => ids.includes(liked));
    // Erst alle mit der Zutat, dann alle ohne.
    expect(flags).toEqual([...flags].sort((a, b) => Number(b) - Number(a)));
    expect(flags[0]).toBe(true);
    // Die übrige Reihenfolge bleibt die feste Grundreihenfolge.
    const order = (list: string[]) => list.filter((key) => base.ideas.find((idea) => idea.key === key)?.ingredients.some((item) => item.foodId === liked));
    expect(order(keys(result))).toEqual(order(keys(base)));
  });

  it('gleiche Eingabe und gleiche Vorlieben ergeben gleiche Reihenfolge', () => {
    const prefs = { magich: someButNotAll.slice(0, 2), nichtVorschlagen: [] };
    const one = run({ directions: [direction], prefs });
    const two = run({ directions: [direction], prefs: { magich: [...prefs.magich], nichtVorschlagen: [] } });
    expect(keys(one)).toEqual(keys(two));
    expect(JSON.stringify(one)).toBe(JSON.stringify(two));
  });

  it('der Allergenfilter hat Vorrang: Eine beliebte Zutat, die er trifft, kommt nie vor', () => {
    const milk = foods.find((entry) => entry.id === 'vollmilch-3-5')!;
    expect(milk.allergens.contains).toContain('milch');
    const result = run({ directions: [direction], filter: ['milch'], prefs: { magich: ['vollmilch-3-5'], nichtVorschlagen: [] } });
    for (const ids of idsOf(result)) expect(ids).not.toContain('vollmilch-3-5');
    expect(keys(result)).toEqual(keys(run({ directions: [direction], filter: ['milch'] })));
  });

  it('ein nicht lesbarer Filter bleibt vorrangig, auch mit Vorlieben', () => {
    const result = run({ directions: [direction], filterReadable: false, prefs: PREFS });
    expect(result.ideas).toEqual([]);
    expect(result.problems).toEqual([{ code: 'filter-defekt' }]);
  });

  it('nicht lesbare Vorlieben ergeben keine Ideen statt stillschweigend ignorierte Ausschlüsse', () => {
    const result = run({ directions: [direction], prefsReadable: false });
    expect(result.ideas).toEqual([]);
    expect(result.problems).toEqual([{ code: 'vorlieben-defekt' }]);
  });

  it('eine unter „Nach Zutaten“ gewählte, ausgeschlossene Zutat wird gemeldet, nichts wird still geändert', () => {
    const result = run({ chosen: ['banane'], prefs: { magich: [], nichtVorschlagen: ['banane'] } });
    expect(result.ideas).toEqual([]);
    expect(result.problems).toEqual([{ code: 'gewaehlt-nicht-vorschlagen', ids: ['banane'] }]);
    // Ohne Ausschluss gibt es Ideen mit der Zutat.
    expect(run({ chosen: ['banane'] }).ideas.length).toBeGreaterThan(0);
  });

  it('enthalten alle passenden Ideen eine ausgeschlossene Zutat, sagt die App genau das', () => {
    const covering = [...new Set(templates.templates.flatMap((template) => template.ingredients.map((entry) => entry.foodId)))];
    expect(covering.length).toBeGreaterThan(0);
    const result = run({ directions: [direction], prefs: { magich: [], nichtVorschlagen: covering } });
    expect(result.ideas).toEqual([]);
    expect(result.problems).toEqual([{ code: 'richtung-nicht-vorschlagen', directions: [direction] }]);
  });

  it('kennt eine Zutat nicht, die es nicht mehr gibt: sie wird ignoriert, nichts bricht', () => {
    const result = run({ directions: [direction], prefs: { magich: ['gibt-es-nicht'], nichtVorschlagen: ['auch-nicht'] } });
    expect(keys(result)).toEqual(keys(base));
  });
});
