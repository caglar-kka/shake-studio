/**
 * Belege zur Sicherungsdatei: Alte Formate (1 bis 5, auch 6) werden ohne Datenverlust eingespielt,
 * kaputte, zu große und leere Dateien werden abgelehnt, ohne etwas zu ändern, und „Alle Daten löschen“
 * entfernt auch Vorlieben und Fotos.
 */
import { describe, expect, it, vi } from 'vitest';
import type { CustomFood } from '../src/kern/eigene-zutaten';
import type { PhotoEntry, PhotoStore } from '../src/kern/foto';
import {
  createUserStore,
  CUSTOM_KEY,
  DATA_KEY,
  FILTER_KEY,
  localStorageStore,
  PREFS_KEY,
  SHAKES_KEY,
} from '../src/kern/nutzerdaten';
import type { SavedShake } from '../src/kern/shakes';
import { BACKUP_MAX_BYTES, BACKUP_VERSION, parseBackup } from '../src/kern/sicherung';
import { restore } from '../src/oberflaeche/sicherung';

const NOW = new Date(2026, 11, 17, 9, 0);

/** Aufbau eines kleinen JPEG, ohne echte Bilddaten (wie in foto.test.ts). */
const segment = (marker: number, data: number[]) => [0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 255, ...data];
const text = (value: string) => [...value].map((char) => char.charCodeAt(0));
function jpeg(width: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8,
    ...segment(0xe0, text('JFIF\0\x01\x01\0\0\x01\0\x01\0\0')),
    ...segment(0xc0, [8, 0, 3, width >> 8, width & 255, 1, 1, 0x11, 0]),
    ...segment(0xda, [1, 1, 0, 0, 63, 0]),
    1, 0xff, 0, 2,
    0xff, 0xd9,
  ]);
}
const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const photoOf = (width: number) => ({ typ: 'image/jpeg' as const, daten: jpeg(width).buffer as ArrayBuffer });

const shake = (id: string, name: string): SavedShake => ({
  id,
  name,
  created: '2026-12-01T10:00:00.000Z',
  ingredients: [{ foodId: 'banane', amount: 50 }],
});
const custom = (id: string, name: string): CustomFood => ({ id, name, unit: 'g', contains: [], nutrition: { kcal: 40 }, created: '2026-12-02T10:00:00.000Z' });

/** Ein Gerät, auf dem schon alles vorhanden ist, was die App speichert. */
function device() {
  const map = new Map<string, string>([
    [DATA_KEY, JSON.stringify({ schemaVersion: 1, favorites: ['geraet-favorit'], name: 'Gerät', welcomed: true })],
    [SHAKES_KEY, JSON.stringify({ schemaVersion: 1, shakes: [shake('user:geraet', 'Geräte-Shake')] })],
    [FILTER_KEY, JSON.stringify({ schemaVersion: 1, gruppen: ['sesam'] })],
    [CUSTOM_KEY, JSON.stringify({ schemaVersion: 1, zutaten: [custom('eigen:geraet', 'Geräte-Zutat')] })],
    [PREFS_KEY, JSON.stringify({ schemaVersion: 1, magich: ['mango'], nichtVorschlagen: ['honig'] })],
    ['fremd:eintrag', 'bleibt'],
  ]);
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  } as unknown as Storage;
  const photos = new Map<string, { typ: 'image/jpeg'; daten: ArrayBuffer }>([['user:geraet', photoOf(5)]]);
  const photoStore: PhotoStore = {
    get: async (id) => photos.get(id) ?? null,
    set: async (id, value) => void photos.set(id, value as never),
    remove: async (id) => void photos.delete(id),
    keys: async () => [...photos.keys()],
    entries: async () => [...photos] as PhotoEntry[],
    replaceAll: async (entries) => {
      photos.clear();
      for (const [id, value] of entries) photos.set(id, value as never);
    },
    clear: async () => photos.clear(),
  };
  const users = createUserStore(localStorageStore(() => storage), photoStore);
  const snapshot = () => JSON.stringify({ map: [...map], photos: [...photos].map(([id, value]) => [id, [...new Uint8Array(value.daten)]]) });
  return { map, photos, users, snapshot };
}

const fileOf = (content: string) => ({ size: new TextEncoder().encode(content).length, text: async () => content });
const head = (version: number) => ({ format: 'shake-studio-sicherung', version, erstellt: NOW.toISOString(), name: 'Datei', favorites: ['aus-der-datei'] });
const FILE_SHAKES = [shake('user:datei-1', 'Datei-Shake 1'), shake('user:datei-2', 'Datei-Shake 2')];
const FILE_CUSTOMS = [custom('eigen:datei', 'Datei-Zutat')];
const FILE_PREFS = { magich: ['banane'], nichtVorschlagen: ['mango'] };

/** Eine Sicherung in jedem Format, mit allem, was das Format kennt. */
const FORMATS: Record<number, Record<string, unknown>> = {
  1: head(1),
  2: { ...head(2), shakes: FILE_SHAKES },
  3: { ...head(3), shakes: FILE_SHAKES, allergenfilter: ['milch', 'eier'] },
  4: { ...head(4), shakes: FILE_SHAKES, allergenfilter: ['milch', 'eier'], fotos: [{ shake: 'user:datei-1', typ: 'image/jpeg', daten: toBase64(jpeg(7)) }] },
  5: {
    ...head(5),
    shakes: FILE_SHAKES,
    allergenfilter: ['milch', 'eier'],
    fotos: [{ shake: 'user:datei-1', typ: 'image/jpeg', daten: toBase64(jpeg(7)) }],
    eigeneZutaten: FILE_CUSTOMS,
  },
  6: {
    ...head(6),
    shakes: FILE_SHAKES,
    allergenfilter: ['milch', 'eier'],
    fotos: [{ shake: 'user:datei-1', typ: 'image/jpeg', daten: toBase64(jpeg(7)) }],
    eigeneZutaten: FILE_CUSTOMS,
    vorlieben: FILE_PREFS,
  },
};

const stored = (map: Map<string, string>, key: string) => JSON.parse(map.get(key) ?? 'null');

describe('Sicherung in den Formaten 1 bis 6 wird ohne Datenverlust eingespielt', () => {
  it('der Test deckt alle Formate bis zur aktuellen Version ab', () => {
    expect(Object.keys(FORMATS).map(Number)).toEqual([1, 2, 3, 4, 5, BACKUP_VERSION]);
  });

  it.each([1, 2, 3, 4, 5, 6])('Format %i: wird gelesen', (version) => {
    expect(parseBackup(JSON.stringify(FORMATS[version])).ok).toBe(true);
  });

  it.each([1, 2, 3, 4, 5, 6])('Format %i: alles aus der Datei kommt an, was die Datei nicht kennt, bleibt auf dem Gerät', async (version) => {
    const { map, photos, users } = device();
    const confirm = vi.fn(async () => true);
    expect(await restore(fileOf(JSON.stringify(FORMATS[version])), confirm, users.restore)).toBe('sicherung.wiederhergestellt');
    expect(confirm).toHaveBeenCalledOnce();

    // Immer: Name und Favoriten aus der Datei.
    expect(stored(map, DATA_KEY)).toMatchObject({ name: 'Datei', favorites: ['aus-der-datei'], welcomed: true });

    // Shakes: ab Format 2 genau die der Datei (kein Shake geht verloren), sonst bleiben die des Geräts.
    expect(stored(map, SHAKES_KEY).shakes).toEqual(version >= 2 ? FILE_SHAKES : [shake('user:geraet', 'Geräte-Shake')]);
    // Allergenfilter: ab Format 3 aus der Datei.
    expect(stored(map, FILTER_KEY).gruppen).toEqual(version >= 3 ? ['milch', 'eier'] : ['sesam']);
    // Fotos: ab Format 4 genau die der Datei; bei Format 2 und 3 fällt nur das Foto eines Shakes weg, den es nicht mehr gibt.
    if (version >= 4) expect([...photos.keys()]).toEqual(['user:datei-1']);
    else if (version >= 2) expect([...photos.keys()]).toEqual([]);
    else expect([...photos.keys()]).toEqual(['user:geraet']);
    // Eigene Zutaten: ab Format 5 aus der Datei, früher bleiben die des Geräts.
    expect(stored(map, CUSTOM_KEY).zutaten).toEqual(version >= 5 ? FILE_CUSTOMS : [custom('eigen:geraet', 'Geräte-Zutat')]);
    // Vorlieben: nur Format 6 bringt welche mit; früher bleiben die des Geräts.
    expect(stored(map, PREFS_KEY)).toMatchObject(version >= 6 ? FILE_PREFS : { magich: ['mango'], nichtVorschlagen: ['honig'] });
    // Fremdes bleibt immer.
    expect(map.get('fremd:eintrag')).toBe('bleibt');
  });
});

describe('Defekte, zu große und leere Sicherungsdateien werden abgelehnt, ohne Daten zu ändern', () => {
  const valid = JSON.stringify(FORMATS[6]);
  const bad: [string, string][] = [
    ['leer', ''],
    ['nur Leerraum', '  \n\t '],
    ['nur Byte-Reihenfolge-Marke', '\uFEFF'],
    ['null', 'null'],
    ['abgeschnitten', valid.slice(0, Math.floor(valid.length / 2))],
    ['kein JSON', 'Das ist keine Sicherung.'],
    ['fremde Datei', JSON.stringify({ format: 'andere-app', version: 1 })],
    ['neuere Version', JSON.stringify({ ...FORMATS[6], version: BACKUP_VERSION + 1 })],
    ['Foto ist kein JPEG', JSON.stringify({ ...FORMATS[6], fotos: [{ shake: 'user:datei-1', typ: 'image/jpeg', daten: toBase64(new Uint8Array([1, 2, 3])) }] })],
    ['Foto gehört zu keinem Shake', JSON.stringify({ ...FORMATS[6], fotos: [{ shake: 'user:fehlt', typ: 'image/jpeg', daten: toBase64(jpeg(7)) }] })],
    ['Zutat steht in beiden Vorlieben-Listen', JSON.stringify({ ...FORMATS[6], vorlieben: { magich: ['mango'], nichtVorschlagen: ['mango'] } })],
    ['unbekanntes Zusatzfeld', JSON.stringify({ ...FORMATS[6], zusatz: 1 })],
    ['doppelte Shake-ID', JSON.stringify({ ...FORMATS[6], shakes: [FILE_SHAKES[0], FILE_SHAKES[0]] })],
  ];

  it.each(bad)('%s: Meldung, keine Rückfrage, nichts geändert', async (_name, content) => {
    const { users, snapshot } = device();
    const before = snapshot();
    const confirm = vi.fn(async () => true);
    const message = await restore(fileOf(content), confirm, users.restore);
    expect(message).not.toBeNull();
    expect(message).not.toBe('sicherung.wiederhergestellt');
    expect(confirm).not.toHaveBeenCalled();
    expect(snapshot()).toBe(before);
  });

  it('eine zu große Datei wird nicht einmal gelesen und ändert nichts', async () => {
    const { users, snapshot } = device();
    const before = snapshot();
    const read = vi.fn(async () => valid);
    const confirm = vi.fn(async () => true);
    expect(await restore({ size: BACKUP_MAX_BYTES + 1, text: read }, confirm, users.restore)).toBe('sicherung.zugross');
    expect(read).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    expect(snapshot()).toBe(before);
  });

  it('eine zu große Datei mit gelogener Größe wird beim Prüfen abgelehnt und ändert nichts', async () => {
    const { users, snapshot } = device();
    const before = snapshot();
    const huge = ' '.repeat(BACKUP_MAX_BYTES + 1);
    expect(await restore({ size: 10, text: async () => huge }, async () => true, users.restore)).toBe('sicherung.zugross');
    expect(snapshot()).toBe(before);
  });

  it('eine nicht lesbare Datei ändert nichts', async () => {
    const { users, snapshot } = device();
    const before = snapshot();
    const unreadable = { size: 5, text: () => Promise.reject(new Error('NotReadableError')) };
    expect(await restore(unreadable, async () => true, users.restore)).toBe('sicherung.kaputt');
    expect(snapshot()).toBe(before);
  });

  it('Abbrechen bei der Rückfrage ändert nichts', async () => {
    const { users, snapshot } = device();
    const before = snapshot();
    expect(await restore(fileOf(valid), async () => false, users.restore)).toBeNull();
    expect(snapshot()).toBe(before);
  });
});

describe('„Alle Daten löschen“', () => {
  it('entfernt auch Vorlieben und Fotos, dazu alles andere der App, aber nichts Fremdes', async () => {
    const { map, photos, users } = device();
    expect(map.has(PREFS_KEY)).toBe(true);
    expect(photos.size).toBe(1);
    expect(await users.deleteAll()).toBe(true);
    expect(map.has(PREFS_KEY)).toBe(false);
    expect(photos.size).toBe(0);
    expect([...map.keys()].filter((key) => key.startsWith('shake-studio:'))).toEqual([]);
    expect(map.get('fremd:eintrag')).toBe('bleibt');
  });

  it('meldet einen Fehler, wenn die Fotos nicht gelöscht werden konnten, und löscht die übrigen Daten trotzdem', async () => {
    const { map, users } = device();
    const broken = createUserStore(
      localStorageStore(() => ({ getItem: (k: string) => map.get(k) ?? null, setItem: () => undefined, removeItem: (k: string) => void map.delete(k), key: (i: number) => [...map.keys()][i] ?? null, get length() { return map.size; } }) as unknown as Storage),
      { get: async () => null, set: async () => undefined, remove: async () => undefined, keys: async () => [], entries: async () => [], replaceAll: async () => undefined, clear: async () => { throw new Error('IndexedDB gesperrt'); } },
    );
    expect(await broken.deleteAll()).toBe(false);
    expect(map.has(PREFS_KEY)).toBe(false);
    expect(users).toBeDefined();
  });
});
