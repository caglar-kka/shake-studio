import { describe, expect, it } from 'vitest';
import { createUserStore, DATA_KEY, localStorageStore, SHAKES_KEY } from '../src/kern/nutzerdaten';
import { BACKUP_MAX_BYTES, createBackup, parseBackup } from '../src/kern/sicherung';
import { parseShakes, SHAKES_MAX, type SavedShake } from '../src/kern/shakes';
import { restoreQuestion } from '../src/oberflaeche/ansichten';
import { restore } from '../src/oberflaeche/sicherung';

const NOW = new Date(2026, 11, 16, 12, 0);
const DATA = { favorites: ['xxl-nuss-shake'], name: 'Kim', welcomed: true };
const INGREDIENTS = [{ foodId: 'vollmilch-3-5', amount: 250 }, { foodId: 'banane', amount: 100 }];
const SHAKE: SavedShake = { id: 'user:abc', name: 'Morgens', created: NOW.toISOString(), ingredients: INGREDIENTS };
const STORED = JSON.stringify({ schemaVersion: 1, shakes: [SHAKE] });
const OLD_DATA = JSON.stringify({ schemaVersion: 1, favorites: ['alt'], name: 'Alex', welcomed: true });

/** Eine Sicherung, wie Version 0.5.0 sie geschrieben hat. */
const FORMAT_1 = `{
  "format": "shake-studio-sicherung",
  "version": 1,
  "erstellt": "2026-12-16T10:00:00.000Z",
  "name": "Kim",
  "favorites": ["xxl-nuss-shake"]
}
`;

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

const shakesIn = (map: Map<string, string>) => (JSON.parse(map.get(SHAKES_KEY) ?? 'null') as { shakes: SavedShake[] }).shakes;

describe('Meine Shakes speichern', () => {
  it('speichert mit eigener ID in einem eigenen Eintrag und löscht wieder', async () => {
    const { map, users } = memory({ [DATA_KEY]: OLD_DATA });
    const first = await users.addShake('  Morgens ', INGREDIENTS, NOW);
    const second = await users.addShake('', INGREDIENTS, NOW);
    expect(first.ok && second.ok).toBe(true);
    const stored = shakesIn(map);
    expect(stored.map((shake) => shake.name)).toEqual(['Morgens', 'Mein Shake']);
    expect(stored[0]!.id).toMatch(/^user:/);
    expect(stored[0]!.id).not.toBe(stored[1]!.id);
    // Die übrigen Daten bleiben unberührt: Version 0.5.0 liest sie weiter.
    expect(map.get(DATA_KEY)).toBe(OLD_DATA);
    await users.deleteShake(stored[0]!.id);
    expect((await users.loadShakes()).shakes.map((shake) => shake.name)).toEqual(['Mein Shake']);
  });

  it('speichert keinen leeren Shake', async () => {
    const { map, users } = memory();
    expect(await users.addShake('Leer', [], NOW)).toEqual({ ok: false, reason: 'speicher' });
    expect(map.has(SHAKES_KEY)).toBe(false);
  });

  it('nimmt höchstens die Höchstzahl an', async () => {
    const full = Array.from({ length: SHAKES_MAX }, (_, i) => ({ ...SHAKE, id: `user:${i}` }));
    const { users } = memory({ [SHAKES_KEY]: JSON.stringify({ schemaVersion: 1, shakes: full }) });
    expect(await users.addShake('Zu viel', INGREDIENTS, NOW)).toEqual({ ok: false, reason: 'voll' });
  });

  it.each(['{kaputt', '{"schemaVersion":2,"shakes":[]}', '{"schemaVersion":1,"shakes":[{}]}'])(
    'überschreibt nicht lesbare Shakes nie: %s',
    async (raw) => {
      const { map, users } = memory({ [SHAKES_KEY]: raw });
      expect((await users.loadShakes()).status).toBe('defekt');
      expect(await users.addShake('A', INGREDIENTS, NOW)).toEqual({ ok: false, reason: 'defekt' });
      expect(await users.deleteShake('user:abc')).toEqual({ ok: false, reason: 'defekt' });
      expect(map.get(SHAKES_KEY)).toBe(raw);
    },
  );

  it('wird von „Meine Daten löschen“ erfasst', async () => {
    const { map, users } = memory({ [DATA_KEY]: OLD_DATA, [SHAKES_KEY]: STORED, fremd: '1' });
    expect(await users.deleteAll()).toBe(true);
    expect([...map.keys()]).toEqual(['fremd']);
  });
});

describe('Prüfung gespeicherter Shakes', () => {
  const broken = (fields: object) => parseShakes([{ ...SHAKE, ...fields }]);

  it('nimmt einen gültigen Shake unverändert an', () => {
    expect(parseShakes([SHAKE])).toEqual([SHAKE]);
  });

  it.each([
    { id: '<img>' },
    { name: '' },
    { name: 'x'.repeat(31) },
    { name: 'a\nb' },
    { created: 'gestern' },
    { ingredients: [] },
    { ingredients: [{ foodId: 'banane', amount: 0 }] },
    { ingredients: [{ foodId: 'banane', amount: -5 }] },
    { ingredients: [{ foodId: 'banane', amount: '5' }] },
    { ingredients: [{ foodId: 'banane', amount: 1e9 }] },
    { ingredients: [INGREDIENTS[0], INGREDIENTS[0]] },
  ])('verwirft %j', (fields) => {
    expect(broken(fields)).toBeNull();
  });

  it('verwirft doppelte IDs und zu lange Listen', () => {
    expect(parseShakes([SHAKE, SHAKE])).toBeNull();
    expect(parseShakes(Array.from({ length: SHAKES_MAX + 1 }, (_, i) => ({ ...SHAKE, id: `user:${i}` })))).toBeNull();
  });
});

describe('Sicherung mit Shakes', () => {
  const run = async (text: string, initial: Record<string, string>, failOn?: string) => {
    const { map, users } = memory(initial, failOn);
    const file = new File([text], 'x.json', { type: 'application/json' });
    return { message: await restore(file, async () => true, users.restore), map };
  };
  const current = { [DATA_KEY]: OLD_DATA, [SHAKES_KEY]: STORED };

  it('stellt Shakes wieder her und ersetzt die vorhandenen', async () => {
    const other = { ...SHAKE, id: 'user:neu', name: 'Abends' };
    const { message, map } = await run(createBackup(DATA, [other], NOW), current);
    expect(message).toBe('sicherung.wiederhergestellt');
    expect(shakesIn(map)).toEqual([other]);
  });

  it('liest eine alte Sicherung und behält dabei die Shakes', async () => {
    const { message, map } = await run(FORMAT_1, current);
    expect(message).toBe('sicherung.wiederhergestellt');
    expect(JSON.parse(map.get(DATA_KEY)!)).toEqual({ schemaVersion: 1, ...DATA });
    expect(map.get(SHAKES_KEY)).toBe(STORED);
  });

  it('nennt in der Rückfrage, was mit den Shakes geschieht', () => {
    const question = (text: string) => {
      const parsed = parseBackup(text);
      if (!parsed.ok) throw new Error(parsed.reason);
      return restoreQuestion(parsed.backup);
    };
    expect(question(FORMAT_1)).toContain('Deine Shakes bleiben');
    expect(question(createBackup(DATA, [SHAKE], NOW))).toContain('1 eigenen Shake.');
    expect(question(createBackup(DATA, [], NOW))).toContain('deine Shakes werden ersetzt');
  });

  it('lehnt die ganze Datei ab, wenn ein Shake darin kaputt ist', async () => {
    const text = createBackup(DATA, [{ ...SHAKE, ingredients: [] }], NOW);
    const { message, map } = await run(text, current);
    expect(message).toBe('sicherung.kaputt');
    expect(map.get(DATA_KEY)).toBe(OLD_DATA);
    expect(map.get(SHAKES_KEY)).toBe(STORED);
  });

  it('ändert nichts, wenn das Speichern auf halbem Weg scheitert', async () => {
    const { message, map } = await run(createBackup(DATA, [], NOW), current, DATA_KEY);
    expect(message).toBe('speicher.fehler');
    expect(map.get(SHAKES_KEY)).toBe(STORED);
    expect(map.get(DATA_KEY)).toBe(OLD_DATA);
  });

  it('überschreibt nicht lesbare Shakes nicht', async () => {
    const { message, map } = await run(createBackup(DATA, [], NOW), { ...current, [SHAKES_KEY]: '{kaputt' });
    expect(message).toBe('speicher.gesperrt');
    expect(map.get(SHAKES_KEY)).toBe('{kaputt');
    expect(map.get(DATA_KEY)).toBe(OLD_DATA);
  });

  it('passt auch mit der Höchstzahl großer Shakes unter die Größengrenze', () => {
    const ingredients = Array.from({ length: 57 }, (_, i) => ({
      foodId: `lebensmittel-mit-langer-id-${i}`,
      amount: 500,
      frozen: true,
    }));
    const full = Array.from({ length: SHAKES_MAX }, (_, i) => ({ ...SHAKE, id: `user:${i}`, name: '🥤'.repeat(30), ingredients }));
    const text = createBackup({ ...DATA, favorites: [] }, full, NOW);
    expect(new TextEncoder().encode(text).length).toBeLessThan(BACKUP_MAX_BYTES);
    expect(parseBackup(text).ok).toBe(true);
  });
});
