import { describe, expect, it } from 'vitest';
import {
  cleanName,
  createUserStore,
  DATA_KEY,
  defaultData,
  localStorageStore,
  NAME_MAX,
  parseUserData,
} from '../src/kern/nutzerdaten';
import { createBackup, parseBackup } from '../src/kern/sicherung';

/** Nachbau von window.localStorage im Arbeitsspeicher. */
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
    clear: () => map.clear(),
  };
  return { map, storage, users: createUserStore(localStorageStore(() => storage)) };
}

const stored = (map: Map<string, string>) => JSON.parse(map.get(DATA_KEY) ?? 'null');

describe('Favoriten', () => {
  it('speichert, liest und entfernt mit schemaVersion im eigenen Namensraum', async () => {
    const { map, users } = memory();
    await users.toggleFavorite('a');
    await users.toggleFavorite('b');
    expect(DATA_KEY.startsWith('shake-studio:')).toBe(true);
    expect(stored(map)).toEqual({ schemaVersion: 1, favorites: ['a', 'b'], name: '', welcomed: false });
    await users.toggleFavorite('a');
    expect((await users.load()).data.favorites).toEqual(['b']);
  });

  it('verliert bei gleichzeitigen Änderungen nichts', async () => {
    const { users } = memory();
    await Promise.all([users.toggleFavorite('a'), users.toggleFavorite('b'), users.setName('Kim')]);
    expect((await users.load()).data).toEqual({ favorites: ['a', 'b'], name: 'Kim', welcomed: false });
  });
});

describe('Favoriten eigener Shakes', () => {
  it('bleiben nach dem Neuladen, kommen in die Sicherung und verschwinden mit dem Shake', async () => {
    const { storage, users } = memory();
    const first = await users.addShake('Eins', [{ foodId: 'banane', amount: 50 }]);
    const second = await users.addShake('Zwei', [{ foodId: 'banane', amount: 50 }]);
    if (!first.ok || !second.ok) throw new Error('nicht gespeichert');
    await users.toggleFavorite(first.shake.id);
    await users.toggleFavorite(second.shake.id);
    await users.toggleFavorite('rezept');

    const reloaded = createUserStore(localStorageStore(() => storage));
    const data = (await reloaded.load()).data;
    expect(data.favorites).toEqual([first.shake.id, second.shake.id, 'rezept']);
    const file = createBackup(data, (await reloaded.loadShakes()).shakes, new Date());
    expect(parseBackup(file)).toMatchObject({ ok: true, backup: { favorites: data.favorites } });

    const result = await reloaded.deleteShake(first.shake.id);
    expect(result).toMatchObject({ ok: true, data: { favorites: [second.shake.id, 'rezept'] } });
    expect((await reloaded.load()).data.favorites).toEqual([second.shake.id, 'rezept']);
  });
});

describe('Anzeigename', () => {
  it('ist überspringbar und änderbar', async () => {
    const { users } = memory();
    await users.finishWelcome('');
    expect((await users.load()).data).toEqual({ ...defaultData(), welcomed: true });
    await users.setName('  Kim  ');
    expect((await users.load()).data.name).toBe('Kim');
    await users.setName('');
    expect((await users.load()).data.name).toBe('');
  });

  it('wird in der Länge begrenzt, ohne Zeichen zu zerteilen', () => {
    expect(cleanName('x'.repeat(100))).toHaveLength(NAME_MAX);
    expect(Array.from(cleanName('🥤'.repeat(40)))).toHaveLength(NAME_MAX);
  });

  it('entfernt Steuerzeichen und lässt Markup als reinen Text stehen', () => {
    expect(cleanName('a\n\tb‮c')).toBe('a b c');
    expect(cleanName('<img src=x>')).toBe('<img src=x>');
  });
});

describe('Meine Daten löschen', () => {
  it('entfernt nur Einträge dieser App', async () => {
    const { map, users } = memory({ 'fremd': '1', 'shake-studio-andere': '2', 'shake-studio:alt': '3' });
    await users.toggleFavorite('a');
    expect(await users.deleteAll()).toBe(true);
    expect([...map.keys()]).toEqual(['fremd', 'shake-studio-andere']);
  });
});

describe('defekte Speicherdaten', () => {
  const cases = [
    '{kaputt',
    'null',
    '[]',
    '{"schemaVersion":2,"favorites":[],"name":"","welcomed":true}',
    '{"schemaVersion":1,"favorites":"a","name":"","welcomed":true}',
    '{"schemaVersion":1,"favorites":[1],"name":"","welcomed":true}',
    '{"schemaVersion":1,"favorites":[],"name":5,"welcomed":true}',
  ];

  it.each(cases)('%s ergibt Standardwerte und wird nicht überschrieben', async (raw) => {
    const { map, users } = memory({ [DATA_KEY]: raw });
    expect(await users.load()).toEqual({ status: 'defekt', data: defaultData() });
    for (const result of [await users.toggleFavorite('a'), await users.setName('Kim'), await users.finishWelcome('')]) {
      expect(result).toEqual({ ok: false, reason: 'defekt' });
    }
    expect(map.get(DATA_KEY)).toBe(raw);
  });

  it('lässt sich nur durch ausdrückliches Löschen zurücksetzen', async () => {
    const { users } = memory({ [DATA_KEY]: '{kaputt' });
    await users.deleteAll();
    expect((await users.load()).status).toBe('ok');
  });

  it('stürzt bei gesperrtem Speicher nicht ab', async () => {
    const users = createUserStore(
      localStorageStore(() => {
        throw new Error('SecurityError');
      }),
    );
    expect((await users.load()).status).toBe('defekt');
    expect(await users.deleteAll()).toBe(false);
  });

  it('meldet volles Speicherkontingent', async () => {
    const { storage } = memory();
    const users = createUserStore(
      localStorageStore(() => ({
        ...storage,
        setItem: () => {
          throw new Error('QuotaExceededError');
        },
      })),
    );
    expect(await users.toggleFavorite('a')).toEqual({ ok: false, reason: 'speicher' });
  });

  it('akzeptiert fehlende Daten als ersten Start', () => {
    expect(parseUserData(null)).toEqual({ status: 'ok', data: defaultData() });
  });
});
