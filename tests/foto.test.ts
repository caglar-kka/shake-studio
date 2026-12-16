import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  cleanJpeg,
  fromBase64,
  isStorablePhoto,
  PHOTO_MAX_BYTES,
  toBase64,
  type Photo,
  type PhotoEntry,
  type PhotoStore,
} from '../src/kern/foto';
import { createUserStore, DATA_KEY, SHAKES_KEY, localStorageStore } from '../src/kern/nutzerdaten';
import type { SavedShake } from '../src/kern/shakes';
import { createBackup, parseBackup } from '../src/kern/sicherung';
import { restoreQuestion } from '../src/oberflaeche/ansichten';
import { INPUT_MAX_BYTES, photoSection, preparePhoto, targetSize, type Picture } from '../src/oberflaeche/foto';
import { restore } from '../src/oberflaeche/sicherung';
import { Element, fakeDocument } from './dom-attrappe';

vi.mock('virtual:rechtliches', () => ({ default: null }));

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const segment = (marker: number, data: number[]) => [0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 255, ...data];
const text = (value: string) => [...value].map((char) => char.charCodeAt(0));
const EXIF = segment(0xe1, text('Exif\0\0GPS-Standort Kamera'));

/** Aufbau eines JPEG, ohne echte Bilddaten. */
function jpeg(width = 4, height = 3, extra: number[] = [], scan: number[] = [1, 0xff, 0, 2], tail: number[] = []) {
  return new Uint8Array([
    0xff, 0xd8,
    ...segment(0xe0, text('JFIF\0\x01\x01\0\0\x01\0\x01\0\0')),
    ...extra,
    ...segment(0xc0, [8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0]),
    ...segment(0xda, [1, 1, 0, 0, 63, 0]),
    ...scan,
    0xff, 0xd9,
    ...tail,
  ]);
}

const photo = (width = 4): Photo => ({ typ: 'image/jpeg', daten: jpeg(width).buffer });
const shake = (id: string): SavedShake => ({
  id,
  name: id,
  created: '2026-12-01T10:00:00.000Z',
  ingredients: [{ foodId: 'banane', amount: 50 }],
});
const NOW = new Date(2026, 11, 16, 12);
const DATA = { favorites: [], name: 'Kim', welcomed: true };

function memoryPhotos(initial: PhotoEntry[] = []) {
  const map = new Map(initial);
  const store: PhotoStore = {
    get: async (id) => map.get(id) ?? null,
    set: async (id, value) => void map.set(id, value),
    remove: async (id) => void map.delete(id),
    keys: async () => [...map.keys()],
    entries: async () => [...map],
    replaceAll: async (entries) => {
      map.clear();
      for (const [id, value] of entries) map.set(id, value);
    },
    clear: async () => map.clear(),
  };
  return { map, store };
}

const fail = async (): Promise<never> => {
  throw new Error('QuotaExceededError');
};

function setup(ids: string[], photos: PhotoEntry[] = [], override: Partial<PhotoStore> = {}) {
  const map = new Map([
    [DATA_KEY, JSON.stringify({ schemaVersion: 1, ...DATA })],
    [SHAKES_KEY, JSON.stringify({ schemaVersion: 1, shakes: ids.map(shake) })],
  ]);
  let full = false;
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (full && key === DATA_KEY) throw new Error('voll');
      map.set(key, value);
    },
    removeItem: (key: string) => void map.delete(key),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  } as unknown as Storage;
  const own = memoryPhotos(photos);
  const users = createUserStore(localStorageStore(() => storage), { ...own.store, ...override });
  return { map, photos: own.map, users, fill: () => (full = true) };
}

describe('JPEG ohne Metadaten', () => {
  it('entfernt Exif, Kommentare und Angehängtes, das Bild bleibt', () => {
    const dirty = jpeg(4, 3, [...EXIF, ...segment(0xfe, text('Kommentar'))], undefined, text('Anhang'));
    const clean = cleanJpeg(dirty)!;
    expect(clean.bytes).toEqual(jpeg(4, 3));
    expect([clean.width, clean.height]).toEqual([4, 3]);
  });

  it.each([
    ['leer', new Uint8Array()],
    ['PNG', new Uint8Array([0x89, 0x50, 0x4e, 0x47])],
    ['abgeschnitten', jpeg().slice(0, -2)],
    ['nur Anfang und Ende', new Uint8Array([0xff, 0xd8, 0xff, 0xd9])],
  ])('lehnt ab: %s', (_label, bytes) => {
    expect(cleanJpeg(bytes)).toBeNull();
  });

  it('nimmt nur kleine, bereinigte Bilder an', () => {
    expect(isStorablePhoto(jpeg(1024, 1024).buffer)).toBe(true);
    expect(isStorablePhoto(jpeg(1025, 3).buffer)).toBe(false);
    expect(isStorablePhoto(jpeg(4, 3, EXIF).buffer)).toBe(false);
    expect(isStorablePhoto(jpeg(4, 3, [], Array(PHOTO_MAX_BYTES).fill(1)).buffer)).toBe(false);
  });

  it('wandelt nach Base64 und zurück', () => {
    const data = new Uint8Array(100_000).map((_, index) => index % 256).buffer;
    expect(new Uint8Array(fromBase64(toBase64(data))!)).toEqual(new Uint8Array(data));
    expect(fromBase64('keine Daten!')).toBeNull();
  });
});

describe('Foto vorbereiten', () => {
  const picture = (encode: Picture['encode'], width = 4000, height = 3000) => {
    const close = vi.fn();
    return { close, open: async () => ({ width, height, encode, close }) };
  };
  const file = new Blob(['x']);

  it('verkleinert auf höchstens 1024 px und vergrößert nie', () => {
    expect(targetSize(4000, 3000)).toEqual({ width: 1024, height: 768 });
    expect(targetSize(3000, 4000)).toEqual({ width: 768, height: 1024 });
    expect(targetSize(300, 200)).toEqual({ width: 300, height: 200 });
    expect(targetSize(9000, 1)).toEqual({ width: 1024, height: 1 });
  });

  it('speichert als JPEG ohne Exif und gibt das Bild frei', async () => {
    const encode = vi.fn(async (width: number, height: number) => jpeg(width, height, EXIF).buffer);
    const { open, close } = picture(encode);
    const result = await preparePhoto(file, open);
    expect(encode).toHaveBeenCalledWith(1024, 768, 0.85);
    expect(result).toEqual({ ok: true, photo: { typ: 'image/jpeg', daten: jpeg(1024, 768).buffer } });
    expect(close).toHaveBeenCalledOnce();
  });

  it('senkt die Qualität, bis das Foto klein genug ist, und meldet sonst „zu groß“', async () => {
    const big = jpeg(4, 3, [], Array(PHOTO_MAX_BYTES).fill(1)).buffer;
    const second = picture(async (_w, _h, quality) => (quality > 0.8 ? big : jpeg().buffer));
    expect((await preparePhoto(file, second.open)).ok).toBe(true);
    expect(await preparePhoto(file, picture(async () => big).open)).toEqual({ ok: false, reason: 'gross' });
  });

  it('meldet nicht lesbare, leere, zu große und nicht speicherbare Bilder', async () => {
    const bild = { ok: false, reason: 'bild' };
    expect(await preparePhoto(file, fail)).toEqual(bild);
    expect(await preparePhoto(file, picture(fail).open)).toEqual(bild);
    expect(await preparePhoto(file, picture(async () => new ArrayBuffer(3)).open)).toEqual(bild);
    expect(await preparePhoto(file, picture(async () => jpeg().buffer, 0, 0).open)).toEqual(bild);
    const open = vi.fn(fail);
    expect(await preparePhoto({ size: INPUT_MAX_BYTES + 1 } as Blob, open)).toEqual({ ok: false, reason: 'gross' });
    expect(open).not.toHaveBeenCalled();
  });
});

describe('Fotos speichern und löschen', () => {
  it('speichert nur zu einem vorhandenen Shake und ersetzt das alte Foto', async () => {
    const { users, photos } = setup(['user:a']);
    expect(await users.savePhoto('user:a', photo(4))).toEqual({ ok: true });
    expect(await users.savePhoto('user:a', photo(5))).toEqual({ ok: true });
    expect(photos.get('user:a')).toEqual(photo(5));
    expect(await users.savePhoto('user:weg', photo())).toEqual({ ok: false, reason: 'fehlt' });
    expect(photos.size).toBe(1);
  });

  it('lässt den Shake bei vollem Speicher unverändert', async () => {
    const { users, map } = setup(['user:a'], [], { set: fail });
    const before = map.get(SHAKES_KEY);
    expect(await users.savePhoto('user:a', photo())).toEqual({ ok: false, reason: 'speicher' });
    expect(map.get(SHAKES_KEY)).toBe(before);
  });

  it('entfernt das Foto mit dem Shake, fremde bleiben', async () => {
    const { users, photos } = setup(['user:a', 'user:b'], [['user:a', photo()], ['user:b', photo()]]);
    expect(await users.deleteShake('user:a')).toEqual({ ok: true });
    expect([...photos.keys()]).toEqual(['user:b']);
  });

  it('meldet ein übrig gebliebenes Foto und räumt es später weg', async () => {
    let broken = true;
    const own = memoryPhotos([['user:a', photo()]]);
    const { users } = setup(['user:a'], [], {
      keys: own.store.keys,
      remove: async (id) => (broken ? fail() : own.store.remove(id)),
    });
    expect(await users.deleteShake('user:a')).toEqual({ ok: true, photoLeft: true });
    broken = false;
    await users.cleanupPhotos();
    expect(own.map.size).toBe(0);
  });

  it('räumt bei nicht lesbaren Shakes nichts weg', async () => {
    const { users, photos, map } = setup([], [['user:a', photo()]]);
    map.set(SHAKES_KEY, '{kaputt');
    await users.cleanupPhotos();
    expect(photos.size).toBe(1);
  });

  it('entfernt mit „Meine Daten löschen“ auch die Fotos', async () => {
    const { users, photos, map } = setup(['user:a'], [['user:a', photo()]]);
    expect(await users.deleteAll()).toBe(true);
    expect(photos.size + map.size).toBe(0);
  });

  it('meldet, wenn die Fotos nicht gelöscht werden konnten, und löscht den Rest', async () => {
    const { users, map } = setup(['user:a'], [], { clear: fail });
    expect(await users.deleteAll()).toBe(false);
    expect(map.size).toBe(0);
  });
});

describe('Sicherung im Format 4', () => {
  const file = (photos: PhotoEntry[] | null = [['user:a', photo()]]) =>
    createBackup(DATA, [shake('user:a')], NOW, [], photos);
  const changed = (fields: object) => {
    const value = JSON.parse(file());
    value.fotos = [{ ...value.fotos[0], ...fields }];
    return JSON.stringify(value);
  };

  it('nimmt die Fotos vorhandener Shakes mit und liest sie wieder', () => {
    const written = file([['user:a', photo()], ['user:weg', photo()]]);
    expect(JSON.parse(written).version).toBe(4);
    const result = parseBackup(written);
    expect(result.ok && result.backup.fotos).toEqual([['user:a', photo()]]);
  });

  it('schreibt ohne lesbare Fotos Format 3', () => {
    const result = parseBackup(file(null));
    expect(JSON.parse(file(null)).version).toBe(3);
    expect(result.ok && result.backup.fotos).toBeUndefined();
  });

  it.each([
    ['anderer Typ', { typ: 'image/png' }],
    ['kein Base64', { daten: '<svg>' }],
    ['kein JPEG', { daten: btoa('<svg onload=alert(1)>..') }],
    ['mit Standortdaten', { daten: toBase64(jpeg(4, 3, EXIF).buffer) }],
    ['zu breit', { daten: toBase64(jpeg(2000, 3).buffer) }],
    ['ohne passenden Shake', { shake: 'user:weg' }],
    ['zusätzliches Feld', { ort: 'x' }],
  ])('lehnt ab: %s', (_label, fields) => {
    expect(parseBackup(changed(fields))).toEqual({ ok: false, reason: 'kaputt' });
  });

  it('lehnt zwei Fotos zum selben Shake und eine fehlende Liste ab', () => {
    const value = JSON.parse(file());
    for (const fotos of [[value.fotos[0], value.fotos[0]], 'x', undefined]) {
      expect(parseBackup(JSON.stringify({ ...value, fotos }))).toEqual({ ok: false, reason: 'kaputt' });
    }
  });

  const run = (users: ReturnType<typeof setup>['users'], written: string) =>
    restore(new File([written], 'x.json'), async () => true, users.restore);

  it('ersetzt beim Wiederherstellen alle Fotos', async () => {
    const { users, photos } = setup(['user:b'], [['user:b', photo()]]);
    expect(await run(users, file())).toBe('sicherung.wiederhergestellt');
    expect([...photos]).toEqual([['user:a', photo()]]);
  });

  it('behält bei Format 3 nur Fotos von Shakes, die es noch gibt', async () => {
    const { users, photos } = setup(['user:a', 'user:b'], [['user:a', photo(7)], ['user:b', photo()]]);
    expect(await run(users, file(null))).toBe('sicherung.wiederhergestellt');
    expect([...photos]).toEqual([['user:a', photo(7)]]);
  });

  it('ändert nichts, wenn die Fotos nicht gespeichert werden können', async () => {
    const { users, map } = setup(['user:b'], [], { replaceAll: fail });
    const before = new Map(map);
    expect(await run(users, file())).toBe('sicherung.fotofehler');
    expect(map).toEqual(before);
  });

  it('stellt Shakes und Fotos zurück, wenn danach das Speichern scheitert', async () => {
    const { users, map, photos, fill } = setup(['user:b'], [['user:b', photo()]]);
    const before = new Map(map);
    fill();
    expect(await run(users, file())).toBe('speicher.fehler');
    expect(map).toEqual(before);
    expect([...photos]).toEqual([['user:b', photo()]]);
  });

  it('nennt die Fotos in der Rückfrage', () => {
    const question = (written: string) => {
      const result = parseBackup(written);
      return result.ok ? restoreQuestion(result.backup) : '';
    };
    expect(question(file())).toContain('Sie enthält 1 Foto.');
    expect(question(file(null))).toContain('Sie enthält keine Fotos.');
  });
});

describe('Abschnitt „Foto“', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve));
  const actions = { save: vi.fn(), remove: vi.fn() };
  const section = (initial: Photo | null, own = actions) => {
    const root = photoSection('Mango', initial, false, own) as unknown as Element;
    const button = (label: string) => root.all('button').find((node) => node.textContent === label);
    const choose = (index: number) => {
      const input = root.all('input')[index] as Element & { files?: unknown[] };
      input.files = [{}];
      input.fire('change');
      return settle();
    };
    const status = () => root.all('p').find((node) => node.attributes.role === 'status')!.textContent;
    return { root, button, choose, status };
  };

  it('bietet Kamera und Galerie, ohne Foto nichts zum Löschen', () => {
    const { root, button } = section(null);
    expect(root.all('input').map((input) => input.attributes.capture)).toEqual(['environment', undefined]);
    expect(button('Foto löschen')).toBeUndefined();
    expect(root.all('img')).toEqual([]);
  });

  it('zeigt das gewählte Foto und löscht es wieder', async () => {
    const { root, button, choose, status } = section(null, {
      save: vi.fn(async () => ({ ok: true as const, photo: photo() })),
      remove: vi.fn(async () => true),
    });
    await choose(1);
    expect(status()).toBe('Foto gespeichert.');
    expect(root.all('img')[0]!.attributes.alt).toBe('Dein Foto zu Mango');
    button('Foto löschen')!.click();
    await settle();
    expect(root.all('img')).toEqual([]);
    expect(status()).toBe('Foto gelöscht.');
  });

  it('behält bei einem Fehler das bisherige Foto und sagt warum', async () => {
    const { root, choose, status } = section(photo(), {
      save: vi.fn(async () => ({ ok: false as const, message: 'foto.fehler.bild' as const })),
      remove: vi.fn(),
    });
    await choose(0);
    expect(status()).toContain('lässt sich nicht verarbeiten');
    expect(root.all('img')).toHaveLength(1);
  });
});
