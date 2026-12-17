import { describe, expect, it, vi } from 'vitest';
import { createUserStore, DATA_KEY, localStorageStore, type SaveResult } from '../src/kern/nutzerdaten';
import { BACKUP_MAX_BYTES, backupFileName, createBackup, parseBackup, type Backup } from '../src/kern/sicherung';
import { deliver, restore } from '../src/oberflaeche/sicherung';

const NOW = new Date(2026, 11, 6, 0, 30);
const DATA = { favorites: ['beeren-quark-shake', 'xxl-nuss-shake'], name: 'Kim', welcomed: true };

const backupText = () => createBackup(DATA, [], NOW);
const valid = () => JSON.parse(backupText()) as Record<string, unknown>;
const withFields = (fields: Record<string, unknown>) => JSON.stringify({ ...valid(), ...fields });

const fileOf = (text: string) => new File([text], 'x.json', { type: 'application/json' });

function memory(raw: string) {
  const map = new Map([[DATA_KEY, raw]]);
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  } as unknown as Storage;
  return { map, users: createUserStore(localStorageStore(() => storage)) };
}

const OLD = JSON.stringify({ schemaVersion: 1, favorites: ['alt'], name: 'Alex', welcomed: true });

describe('Sicherungsdatei', () => {
  it('trägt das Datum der Ortszeit im Namen', () => {
    expect(backupFileName(NOW)).toBe('shake-studio-sicherung-2026-12-06.json');
  });

  it('ist versioniert und enthält nur Name, Favoriten, Shakes und Allergenfilter', () => {
    expect(valid()).toEqual({
      format: 'shake-studio-sicherung',
      version: 4,
      erstellt: NOW.toISOString(),
      name: 'Kim',
      favorites: DATA.favorites,
      shakes: [],
      allergenfilter: [],
      fotos: [],
    });
  });

  it('wird unverändert wieder gelesen, auch mit Byte-Reihenfolge-Marke', () => {
    const expected = {
      ok: true,
      backup: {
        erstellt: NOW.toISOString(),
        name: 'Kim',
        favorites: DATA.favorites,
        shakes: [],
        allergenfilter: [],
        fotos: [],
      },
    };
    expect(parseBackup(backupText())).toEqual(expected);
    expect(parseBackup(`﻿${backupText()}`)).toEqual(expected);
  });

  it.each([
    ['leer', ''],
    ['abgeschnitten', backupText().slice(0, 40)],
    ['ohne Version', withFields({ version: undefined })],
    ['Version 0', withFields({ version: 0 })],
    ['Version als Text', withFields({ version: '3' })],
    ['ohne Allergenfilter', withFields({ allergenfilter: undefined })],
    ['unbekannte Gruppe im Filter', withFields({ allergenfilter: ['nuesse'] })],
    ['doppelte Gruppe im Filter', withFields({ allergenfilter: ['milch', 'milch'] })],
    ['ohne Favoriten', withFields({ favorites: undefined })],
    ['Favoriten als Text', withFields({ favorites: 'a' })],
    ['Zahl als Favorit', withFields({ favorites: [1] })],
    ['Markup als Favorit', withFields({ favorites: ['<img>'] })],
    ['zu viele Favoriten', withFields({ favorites: Array(1001).fill('a') })],
    ['Name als Zahl', withFields({ name: 5 })],
    ['Name zu lang', withFields({ name: 'x'.repeat(31) })],
    ['Name mit Steuerzeichen', withFields({ name: 'a\nb' })],
    ['falsches Datum', withFields({ erstellt: 'gestern' })],
    ['zusätzliches Feld', withFields({ welcomed: true })],
  ])('lehnt eine kaputte Datei ab: %s', (_label, text) => {
    expect(parseBackup(text)).toEqual({ ok: false, reason: 'kaputt' });
  });

  it('meldet eine zu große Datei als zu groß, nicht als kaputt', () => {
    expect(parseBackup(' '.repeat(BACKUP_MAX_BYTES + 1))).toEqual({ ok: false, reason: 'zugross' });
    expect(parseBackup(' '.repeat(BACKUP_MAX_BYTES))).toEqual({ ok: false, reason: 'kaputt' });
  });

  it.each(['null', '[]', '"text"', '{}', '{"schemaVersion":1,"favorites":[],"name":""}', withFields({ format: 'anderes' })])(
    'lehnt eine fremde Datei ab: %s',
    (text) => {
      expect(parseBackup(text)).toEqual({ ok: false, reason: 'fremd' });
    },
  );

  it('erkennt eine neuere Dateiversion, auch mit unbekannten Feldern', () => {
    // 6 ist jetzt das Format mit Vorlieben; die erste unbekannte Version ist 7.
    expect(parseBackup(withFields({ version: 7, extra: [] }))).toEqual({ ok: false, reason: 'neuer' });
  });
});

describe('Wiederherstellen', () => {
  const run = async (text: string, answer = true, raw = OLD) => {
    const { map, users } = memory(raw);
    const confirm = vi.fn(async (_backup: Backup) => answer);
    const message = await restore(fileOf(text), confirm, users.restore);
    return { message, confirm, stored: map.get(DATA_KEY) };
  };

  it('fragt nach und ersetzt dann Name und Favoriten', async () => {
    const { message, confirm, stored } = await run(backupText());
    expect(confirm).toHaveBeenCalledOnce();
    expect(message).toBe('sicherung.wiederhergestellt');
    expect(JSON.parse(stored ?? '')).toEqual({ schemaVersion: 1, ...DATA });
  });

  it('ändert nach Abbrechen nichts', async () => {
    const { message, stored } = await run(backupText(), false);
    expect(message).toBeNull();
    expect(stored).toBe(OLD);
  });

  it.each([
    ['{kaputt', 'sicherung.kaputt'],
    ['{"rezepte":[]}', 'sicherung.fremd'],
    [withFields({ version: 7 }), 'sicherung.neuer'],
  ])('behält bei %s die Daten und fragt nicht', async (text, expected) => {
    const { message, confirm, stored } = await run(text);
    expect(message).toBe(expected);
    expect(confirm).not.toHaveBeenCalled();
    expect(stored).toBe(OLD);
  });

  it('liest eine zu große Datei gar nicht erst', async () => {
    const text = vi.fn(async () => '');
    const apply = vi.fn<() => Promise<SaveResult>>();
    expect(await restore({ size: BACKUP_MAX_BYTES + 1, text }, async () => true, apply)).toBe('sicherung.zugross');
    expect(text).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
  });

  it('meldet eine nicht lesbare Datei', async () => {
    const file = { size: 1, text: () => Promise.reject(new Error('NotReadableError')) };
    expect(await restore(file, async () => true, vi.fn())).toBe('sicherung.kaputt');
  });

  it('überschreibt keine nicht lesbaren Speicherdaten', async () => {
    const { message, stored } = await run(backupText(), true, '{kaputt');
    expect(message).toBe('speicher.gesperrt');
    expect(stored).toBe('{kaputt');
  });
});

describe('Datei übergeben', () => {
  const file = fileOf('{}');
  const abort = () => Promise.reject(Object.assign(new Error('zu'), { name: 'AbortError' }));

  it('öffnet das Teilen-Menü, wenn der Browser die Datei annimmt', async () => {
    const share = vi.fn(async () => undefined);
    const canShare = vi.fn(() => true);
    const save = vi.fn();
    expect(await deliver(file, { share, canShare }, save)).toBe('geteilt');
    expect(canShare).toHaveBeenCalledWith({ files: [file] });
    expect(share).toHaveBeenCalledWith({ files: [file] });
    expect(save).not.toHaveBeenCalled();
  });

  it('lädt herunter, wenn canShare fehlt oder ablehnt', async () => {
    const share = vi.fn(async () => undefined);
    for (const target of [{}, { share }, { share, canShare: () => false }]) {
      const save = vi.fn();
      expect(await deliver(file, target, save)).toBe('geladen');
      expect(save).toHaveBeenCalledWith(file);
    }
    expect(share).not.toHaveBeenCalled();
  });

  it('lädt nach Abbrechen im Teilen-Menü nichts herunter', async () => {
    const save = vi.fn();
    expect(await deliver(file, { share: abort, canShare: () => true }, save)).toBe('abgebrochen');
    expect(save).not.toHaveBeenCalled();
  });

  it('lädt herunter, wenn das Teilen scheitert', async () => {
    const save = vi.fn();
    const share = () => Promise.reject(new Error('NotAllowedError'));
    expect(await deliver(file, { share, canShare: () => true }, save)).toBe('geladen');
    expect(save).toHaveBeenCalledWith(file);
  });
});
