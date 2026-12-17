/** Korrekturen nach dem Prüfbericht: vollständige Texte, voller Speicher, Namenslänge, kaputte Daten im Mixer. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import texte from '../src/inhalte/texte.de.json';
import { PHOTO_TYPE } from '../src/kern/foto';
import { NAME_MAX, cleanName, isNameTooLong } from '../src/kern/name';
import {
  createUserStore,
  CUSTOM_KEY,
  DATA_KEY,
  isStorageFull,
  localStorageStore,
  PREFS_KEY,
  SHAKES_KEY,
} from '../src/kern/nutzerdaten';
import { emptyDraft, mixerFoods, mixerView, summaryView, type MixerOptions } from '../src/oberflaeche/mixer';
import { restore } from '../src/oberflaeche/sicherung';
import { t } from '../src/oberflaeche/texte';
import { gramText } from '../src/oberflaeche/werte';
import { validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';

const NOW = new Date('2026-12-17T10:00:00.000Z');
const OLD_DATA = JSON.stringify({ schemaVersion: 1, favorites: [], name: 'Alex', welcomed: true });
const INGREDIENTS = [{ foodId: 'banane', amount: 100 }];
const INPUT = { name: 'Drachenfrucht', unit: 'g' as const, contains: [], nutrition: {} };

/** Wie der Browser bei vollem Speicher: ein Fehler mit diesem Namen. */
const full = () => new DOMException('voll', 'QuotaExceededError');

function memory(initial: Record<string, string> = {}, failOn?: { key: string; error: () => Error }) {
  const map = new Map(Object.entries(initial));
  const storage = {
    get length() {
      return map.size;
    },
    key: (index: number) => [...map.keys()][index] ?? null,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (key === failOn?.key) throw failOn.error();
      map.set(key, value);
    },
    removeItem: (key: string) => void map.delete(key),
  } as unknown as Storage;
  return { map, users: createUserStore(localStorageStore(() => storage)) };
}

describe('1. Warnsatz zum defekten Allergenfilter', () => {
  it('ist ein vollständiger Satz und nennt den Weg', () => {
    expect(texte['filter.defekt']).toMatch(/Bitte wähle den Filter im Mixer unter „Allergene“ neu\.$/);
  });

  it('kein Text endet mit Leerraum oder mitten in einer Aufzählung (Abbruch wie bei „unter “)', () => {
    // Diese beiden sind bewusst ein Satzanfang, an den die Ansicht einen weiteren Text hängt.
    const prefixes = ['leinsamen.anfang', 'leinsamen.anfang.idee'];
    const open = Object.entries(texte)
      .filter(([key, value]) => /\s$/.test(value) && !prefixes.includes(key))
      .map(([key]) => key);
    expect(open).toEqual([]);
  });
});

describe('5. Omega-3 bei null Gramm', () => {
  const sum = (value: number) => ({ value, complete: true, missing: [] });

  it('zeigt „0 g“ wie bei den anderen Werten, sonst eine Dezimale', () => {
    expect(gramText('omega3', sum(0))).toBe('ca. 0 g');
    expect(gramText('protein', sum(0))).toBe('ca. 0 g');
    expect(gramText('omega3', sum(0.04))).toBe('ca. 0 g');
    expect(gramText('omega3', sum(2))).toBe('ca. 2,0 g');
    expect(gramText('omega3', sum(1.15))).toBe('ca. 1,2 g');
  });

  it('eine unvollständige Summe von null bleibt „unbekannt“, nie 0', () => {
    expect(gramText('omega3', { value: 0, complete: false, missing: ['x'] })).toBeNull();
  });
});

describe('2. Voller Speicher', () => {
  it('erkennt den Fehler am Namen', () => {
    expect(isStorageFull(full())).toBe(true);
    expect(isStorageFull(Object.assign(new Error('x'), { name: 'NS_ERROR_DOM_QUOTA_REACHED' }))).toBe(true);
    expect(isStorageFull(new Error('QuotaExceededError'))).toBe(false);
    expect(isStorageFull(null)).toBe(false);
  });

  it('meldet voll als „platz“, jeden anderen Fehler weiter als „speicher“', async () => {
    const volle = memory({ [DATA_KEY]: OLD_DATA }, { key: DATA_KEY, error: full });
    expect(await volle.users.toggleFavorite('a')).toEqual({ ok: false, reason: 'platz' });
    expect(volle.map.get(DATA_KEY)).toBe(OLD_DATA);

    const andere = memory({ [DATA_KEY]: OLD_DATA }, { key: DATA_KEY, error: () => new Error('gesperrt') });
    expect(await andere.users.toggleFavorite('a')).toEqual({ ok: false, reason: 'speicher' });
  });

  it('gilt für Shakes, Vorlieben und eigene Zutaten, und nichts wird verändert', async () => {
    const shakes = memory({}, { key: SHAKES_KEY, error: full });
    expect(await shakes.users.addShake('Morgens', INGREDIENTS, NOW)).toEqual({ ok: false, reason: 'platz' });
    expect(shakes.map.has(SHAKES_KEY)).toBe(false);

    const prefs = memory({}, { key: PREFS_KEY, error: full });
    expect(await prefs.users.addPref('magich', 'banane')).toEqual({ ok: false, reason: 'platz' });
    expect(prefs.map.has(PREFS_KEY)).toBe(false);

    const customs = memory({}, { key: CUSTOM_KEY, error: full });
    expect(await customs.users.addCustom(INPUT, NOW)).toEqual({ ok: false, reason: 'platz' });
    expect(customs.map.has(CUSTOM_KEY)).toBe(false);
  });

  it('ändern eines vorhandenen Shakes bei vollem Speicher lässt den Stand stehen', async () => {
    const { map, users } = memory();
    const added = await users.addShake('Morgens', INGREDIENTS, NOW);
    if (!added.ok) throw new Error('nicht gespeichert');
    const before = map.get(SHAKES_KEY);
    const fullStore = memory({ [SHAKES_KEY]: before ?? '' }, { key: SHAKES_KEY, error: full });
    expect(await fullStore.users.updateShake(added.shake, 'Neu', INGREDIENTS)).toEqual({ ok: false, reason: 'platz' });
    expect(fullStore.map.get(SHAKES_KEY)).toBe(before);
  });

  it('die Meldung heißt „Nicht gespeichert: Der Speicher ist voll.“, auch beim Wiederherstellen', async () => {
    expect(t('speicher.voll')).toBe('Nicht gespeichert: Der Speicher ist voll.');
    const file = { size: 1, text: async () => '' };
    const parsedBackup = JSON.stringify({ format: 'shake-studio-sicherung', version: 1, erstellt: NOW.toISOString(), name: '', favorites: [] });
    const message = await restore({ ...file, text: async () => parsedBackup }, async () => true, async () => ({ ok: false, reason: 'platz' }));
    expect(message).toBe('speicher.voll');
  });
});

describe('3. Shake-Name nie still kürzen', () => {
  it('erkennt einen zu langen Namen, statt ihn zu kürzen', () => {
    expect(isNameTooLong('x'.repeat(NAME_MAX))).toBe(false);
    expect(isNameTooLong('x'.repeat(NAME_MAX + 1))).toBe(true);
    // Leerraum und Steuerzeichen zählen nicht mit, genau wie beim Bereinigen.
    expect(isNameTooLong(`  ${'x'.repeat(NAME_MAX)}\n\n`)).toBe(false);
    // Zeichen zählen, nicht UTF-16-Einheiten.
    expect(isNameTooLong('🍌'.repeat(NAME_MAX))).toBe(false);
    expect(isNameTooLong('🍌'.repeat(NAME_MAX + 1))).toBe(true);
  });

  it('cleanName kürzt weiter (für Anzeigename und Sicherung); isNameTooLong sagt vorher, wann', () => {
    const long = 'y'.repeat(NAME_MAX + 5);
    expect(Array.from(cleanName(long))).toHaveLength(NAME_MAX);
    expect(isNameTooLong(long)).toBe(true);
  });

  describe('Eingabefeld', () => {
    beforeAll(() => vi.stubGlobal('document', fakeDocument));
    afterAll(() => vi.unstubAllGlobals());

    const foods = () => mixerFoods(validFoods());
    const summary = (name: string) => {
      const draft = emptyDraft();
      draft.mix = new Map([['banane', 100]]);
      draft.name = name;
      const root = new Element('div');
      root.append(...(summaryView(draft, foods(), async () => undefined) as unknown as Element[]));
      return { draft, root };
    };
    const field = (root: Element) => root.descendants().find((node) => node.attributes.id === 'shake-name')!;
    const withId = (root: Element, id: string) => root.descendants().find((node) => node.attributes.id === id)!;

    it('zeigt die Grenze immer und begrenzt die Eingabe', () => {
      const { root } = summary('');
      expect(field(root).attributes.maxlength).toBe(String(NAME_MAX));
      expect(withId(root, 'shake-name-hinweis').textContent).toBe(`Höchstens ${NAME_MAX} Zeichen.`);
      expect(withId(root, 'shake-name-grenze').textContent).toBe('');
      expect(field(root).attributes['aria-describedby']).toBe('shake-name-hinweis shake-name-grenze');
    });

    it('meldet, wenn die Höchstlänge erreicht ist', () => {
      const { root } = summary('x'.repeat(NAME_MAX));
      expect(withId(root, 'shake-name-grenze').textContent).toBe(`Du hast die Höchstlänge von ${NAME_MAX} Zeichen erreicht.`);
    });

    it('die Meldung folgt dem Tippen', () => {
      const { root, draft } = summary('');
      const input = field(root) as Element & { value: string };
      input.value = 'x'.repeat(NAME_MAX);
      input.fire('input');
      expect(draft.name).toBe('x'.repeat(NAME_MAX));
      expect(withId(root, 'shake-name-grenze').textContent).toContain('Höchstlänge');
      input.value = 'kurz';
      input.fire('input');
      expect(withId(root, 'shake-name-grenze').textContent).toBe('');
    });
  });
});

describe('6. Kaputte Shake-Daten oder eigene Zutaten', () => {
  const BROKEN = '{kaputt';

  describe('Speichern überschreibt nichts', () => {
    it('kaputte Shakes: Anlegen, Ändern und Löschen lassen den Eintrag unberührt', async () => {
      const { map, users } = memory({ [SHAKES_KEY]: BROKEN, [DATA_KEY]: OLD_DATA });
      expect(await users.addShake('Neu', INGREDIENTS, NOW)).toEqual({ ok: false, reason: 'defekt' });
      const original = { id: 'user:a', name: 'A', created: NOW.toISOString(), ingredients: INGREDIENTS };
      expect(await users.updateShake(original, 'B', INGREDIENTS)).toEqual({ ok: false, reason: 'defekt' });
      expect(await users.deleteShake('user:a')).toEqual({ ok: false, reason: 'defekt' });
      expect(await users.savePhoto('user:a', { typ: PHOTO_TYPE, daten: new ArrayBuffer(1) })).toEqual({ ok: false, reason: 'defekt' });
      expect(map.get(SHAKES_KEY)).toBe(BROKEN);
      expect(map.get(DATA_KEY)).toBe(OLD_DATA);
    });

    it('kaputte eigene Zutaten: Anlegen, Ändern und Löschen lassen den Eintrag unberührt', async () => {
      const { map, users } = memory({ [CUSTOM_KEY]: BROKEN });
      expect(await users.addCustom(INPUT, NOW)).toEqual({ ok: false, reason: 'defekt' });
      expect(await users.updateCustom('eigen:a', INPUT)).toEqual({ ok: false, reason: 'defekt' });
      expect(await users.deleteCustom('eigen:a')).toEqual({ ok: false, reason: 'defekt' });
      expect(map.get(CUSTOM_KEY)).toBe(BROKEN);
    });

    it('auch eine gültige Schemaversion mit falschem Inhalt gilt als kaputt und bleibt', async () => {
      const wrong = JSON.stringify({ schemaVersion: 1, shakes: [{ id: 'user:a', name: '', ingredients: [] }] });
      const { map, users } = memory({ [SHAKES_KEY]: wrong });
      expect(await users.addShake('Neu', INGREDIENTS, NOW)).toEqual({ ok: false, reason: 'defekt' });
      expect(map.get(SHAKES_KEY)).toBe(wrong);
    });

    it('Wiederherstellen einer Sicherung mit Shakes überschreibt keine kaputten Shakes', async () => {
      const { map, users } = memory({ [SHAKES_KEY]: BROKEN, [DATA_KEY]: OLD_DATA });
      const result = await users.restore({ favorites: [], name: 'Kim', shakes: [] });
      expect(result).toEqual({ ok: false, reason: 'defekt' });
      expect(map.get(SHAKES_KEY)).toBe(BROKEN);
      expect(map.get(DATA_KEY)).toBe(OLD_DATA);
    });
  });

  describe('Warnung im Mixer', () => {
    beforeAll(() => vi.stubGlobal('document', fakeDocument));
    afterAll(() => vi.unstubAllGlobals());

    const mixer = (problems: NonNullable<MixerOptions['problems']>) => {
      const view = mixerView(emptyDraft(), mixerFoods(validFoods()), { problems });
      const root = new Element('div');
      root.append(...(view.content as unknown as Element[]));
      return root.descendants().filter((node) => node.attributes['data-mixer-problem'] !== undefined);
    };

    it('zeigt ohne Probleme nichts', () => {
      expect(mixer([])).toEqual([]);
    });

    it('sagt bei kaputten eigenen Zutaten, was gilt', () => {
      const [alert] = mixer(['mixer.problem.eigene']);
      expect(alert!.attributes.role).toBe('alert');
      expect(alert!.textContent).toBe(texte['mixer.problem.eigene']);
      expect(alert!.textContent).toContain('nicht lesbar');
      expect(alert!.textContent).toContain('Es wird nichts überschrieben');
    });

    it('sagt bei kaputten Shakes, dass Speichern gerade nicht geht', () => {
      const [alert] = mixer(['mixer.problem.shakes']);
      expect(alert!.textContent).toBe(texte['mixer.problem.shakes']);
      expect(alert!.textContent).toContain('lassen sich gerade nicht speichern');
    });

    it('nennt beide Probleme getrennt', () => {
      expect(mixer(['mixer.problem.eigene', 'mixer.problem.shakes'])).toHaveLength(2);
    });
  });
});
