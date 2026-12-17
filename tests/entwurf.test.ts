/** Zwischenstand des noch nicht gespeicherten Shakes. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseDraft, serializeDraft, type DraftState } from '../src/kern/entwurf';
import { createUserStore, DRAFT_KEY, type KeyValueStore } from '../src/kern/nutzerdaten';
import type { SavedShake } from '../src/kern/shakes';
import { createBackup } from '../src/kern/sicherung';
import { draftIngredients, emptyDraft, mixerFoods, mixerView, summaryView } from '../src/oberflaeche/mixer';
import { validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const foods = () => mixerFoods(validFoods());
const memory = () => {
  const map = new Map<string, string>();
  const store: KeyValueStore = {
    get: async (key) => map.get(key) ?? null,
    set: async (key, value) => void map.set(key, value),
    remove: async (key) => void map.delete(key),
    keys: async () => [...map.keys()],
  };
  return { map, store };
};
const wrap = (nodes: unknown[]) => {
  const root = new Element('div');
  root.append(...(nodes as Element[]));
  return root;
};
const draft = (): DraftState => ({
  mix: new Map([['banane', 50], ['himbeeren', 100]]),
  frozen: new Set(['himbeeren']),
  name: 'Mein Versuch',
  source: { name: 'Nuss-Honig-Shake', portion: true },
  gaps: [{ foodId: 'vollmilch-3-5', reason: 'filter', from: 250, to: 0, blocked: { contains: ['milch'], traces: [], unknown: [] } }],
});

describe('Zwischenstand', () => {
  it('kommt mit Mengen, „tiefgekühlt“, Name, Herkunft und Hinweisen zurück', async () => {
    const { store } = memory();
    await createUserStore(store).saveDraft(draft());
    expect(await createUserStore(store).loadDraft(foods())).toEqual(draft());
  });

  it('wird ohne Zutat im Mixer entfernt', async () => {
    const { map, store } = memory();
    const user = createUserStore(store);
    await user.saveDraft(draft());
    await user.saveDraft({ ...draft(), mix: new Map() });
    expect(map.has(DRAFT_KEY)).toBe(false);
  });

  it('wird von „Meine Daten löschen“ erfasst', async () => {
    const { map, store } = memory();
    const user = createUserStore(store);
    void user.saveDraft(draft());
    expect(await user.deleteAll()).toBe(true);
    expect(map.size).toBe(0);
  });

  it('hält den Stand beim Aufruf fest, auch wenn sich der Entwurf gleich weiter ändert', async () => {
    const { store } = memory();
    const user = createUserStore(store);
    const current = draft();
    const done = user.saveDraft(current);
    current.name = 'später';
    await done;
    expect((await user.loadDraft(foods()))!.name).toBe('Mein Versuch');
  });

  it('verwirft Unlesbares', () => {
    for (const raw of ['{', '[]', '{"schemaVersion":2}', '{"schemaVersion":1,"name":"","ingredients":[{"foodId":"banane","amount":-1}]}']) {
      expect(parseDraft(raw, foods()), raw).toBeNull();
    }
  });

  it('fängt Speicherfehler ab', async () => {
    const fail = async (): Promise<never> => {
      throw new Error('Speicher voll oder gesperrt');
    };
    const user = createUserStore({ get: fail, set: fail, remove: fail, keys: fail });
    expect(await user.saveDraft(draft())).toBe(false);
    expect(await user.saveDraft({ ...draft(), mix: new Map() })).toBe(false);
    expect(await user.loadDraft(foods())).toBeNull();
  });

  it('steht nicht in der Datensicherung', () => {
    const data = { favorites: [], name: '', welcomed: true };
    expect(createBackup(data, [], new Date(), [], [])).not.toMatch(/entwurf|ingredients/i);
  });

  it('nennt eine Zutat, die diese Version nicht mehr kennt', () => {
    const raw = serializeDraft({ mix: new Map([['banane', 50], ['frueher', 10]]), frozen: new Set(), name: '' });
    const restored = parseDraft(raw, foods())!;
    expect([...restored.mix]).toEqual([['banane', 50]]);
    expect(restored.gaps).toEqual([{ foodId: 'frueher', reason: 'unbekannt', from: 10, to: 0 }]);
  });

  it('bleibt beim Bearbeiten eine Bearbeitung; Unbekanntes geht beim Speichern nicht verloren', () => {
    const original: SavedShake = {
      id: 'user:a',
      name: 'Alt',
      created: '2026-12-16T10:00:00.000Z',
      ingredients: [{ foodId: 'banane', amount: 50 }, { foodId: 'frueher', amount: 10 }],
    };
    const loaded = new Map([['banane', 50], ['frueher', 10]]);
    const raw = serializeDraft({ mix: new Map(loaded), frozen: new Set(), name: 'Neu', edit: { original, loaded } });
    const restored = parseDraft(raw, foods())!;
    expect(restored.edit!.original).toEqual(original);
    expect(draftIngredients({ ...emptyDraft(), ...restored, mix: new Map(restored.mix), frozen: new Set(), edit: restored.edit! }, foods())).toEqual(
      original.ingredients,
    );
  });
});

describe('Ansichten melden Änderungen', () => {
  it('der Mixer erst bei einer Bedienung, nicht schon beim Zeichnen', () => {
    let count = 0;
    const view = mixerView(emptyDraft(), foods(), { onChange: () => count++ });
    const page = wrap([...view.content, view.bar]);
    expect(count).toBe(0);
    page.all('button').find((node) => node.attributes['data-tile'] === 'banane')!.click();
    page.all('button').find((node) => node.textContent === 'Leeren')!.click();
    expect(count).toBe(2);
  });

  it('die Prüfansicht beim Namen', () => {
    let count = 0;
    const current = { ...emptyDraft(), mix: new Map([['banane', 50]]) };
    const page = wrap(summaryView(current, foods(), async () => {}, [], undefined, () => count++));
    page.all('textarea').find((node) => node.attributes.id === 'shake-name')!.fire('input');
    expect(count).toBe(1);
  });
});
