/** Gespeicherter Filter und alte Daten: nichts wird still überschrieben, nichts gilt als frei. */
import { describe, expect, it } from 'vitest';
import texte from '../src/inhalte/texte.de.json';
import { createUserStore, FILTER_KEY, parseStoredFilter, SHAKES_KEY, type KeyValueStore } from '../src/kern/nutzerdaten';
import { parseBackup } from '../src/kern/sicherung';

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

const alt = (version: 1 | 2) =>
  JSON.stringify({
    format: 'shake-studio-sicherung',
    version,
    erstellt: '2026-01-01T10:00:00.000Z',
    name: '',
    favorites: [],
    ...(version === 2
      ? {
          shakes: [
            { id: 'user:alt', name: 'Alt', created: '2026-01-01T10:00:00.000Z', ingredients: [{ foodId: 'frueher', amount: 10 }] },
          ],
        }
      : {}),
  });

describe('Gespeicherter Filter', () => {
  it('nie gesetzt ist kein Fehler', () => {
    expect(parseStoredFilter(null)).toEqual({ status: 'ok', gruppen: [] });
  });

  it.each([
    '{kaputt',
    'null',
    '[]',
    '{"schemaVersion":2,"gruppen":[]}',
    '{"schemaVersion":1}',
    '{"schemaVersion":1,"gruppen":["mondstaub"]}',
    '{"schemaVersion":1,"gruppen":["milch","milch"]}',
  ])('%s gilt als defekt und bleibt beim Arbeiten unverändert stehen', async (inhalt) => {
    const store = speicher({ [FILTER_KEY]: inhalt });
    const user = createUserStore(store);
    expect((await user.loadFilter()).status).toBe('defekt');
    await user.setName('A');
    await user.addShake('B', [{ foodId: 'banane', amount: 50 }]);
    await user.addRecent('banane');
    expect(store.daten.get(FILTER_KEY)).toBe(inhalt);
  });
});

describe('Alte Sicherungen', () => {
  it.each([1, 2] as const)('Format %i lässt den gesetzten Filter stehen', async (version) => {
    const filter = '{"schemaVersion":1,"gruppen":["milch"]}';
    const store = speicher({ [FILTER_KEY]: filter });
    const gelesen = parseBackup(alt(version));
    if (!gelesen.ok) throw new Error(gelesen.reason);
    expect((await createUserStore(store).restore(gelesen.backup)).ok).toBe(true);
    expect(store.daten.get(FILTER_KEY)).toBe(filter);
    // Die unbekannte Zutat bleibt gespeichert und wird beim Anzeigen als unbekannt geprüft.
    if (version === 2) expect(store.daten.get(SHAKES_KEY)).toContain('frueher');
  });

  it('eine Sicherung mit unbekannter Gruppe wird ganz abgelehnt', () => {
    const datei = { ...JSON.parse(alt(2)), version: 3, allergenfilter: ['mondstaub'] };
    expect(parseBackup(JSON.stringify(datei)).ok).toBe(false);
  });
});

describe('Wortlaut', () => {
  it('sagt nirgends „sicher“ oder „frei von“ zu und behält den Pflichttext', () => {
    for (const [key, value] of Object.entries(texte as Record<string, string>)) {
      expect(value, key).not.toMatch(/(?<![\p{L}])sicher(?![\p{L}])|frei von|allergenfrei|\bfür Allergiker/iu);
    }
    expect(texte['allergen.pflicht']).toContain('Prüfe immer die Zutatenliste');
  });
});
