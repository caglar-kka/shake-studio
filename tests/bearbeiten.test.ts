import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createUserStore, localStorageStore, SHAKES_KEY } from '../src/kern/nutzerdaten';
import type { SavedShake, ShakeIngredient } from '../src/kern/shakes';
import { copyName, loadIntoMixer, mergeEdit } from '../src/kern/uebernehmen';
import { draftIngredients, editDraft, mixerFoods, mixerView, summaryView } from '../src/oberflaeche/mixer';
import { validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const foods = () => mixerFoods(validFoods());
const shake = (ingredients: ShakeIngredient[], name = 'Alt'): SavedShake => ({
  id: 'user:a',
  name,
  created: '2026-12-01T10:00:00.000Z',
  ingredients,
});

/** Zu viel Milch, unbekannte Zutat: beides kann der Mixer nicht so zeigen. */
const HEIKEL: ShakeIngredient[] = [
  { foodId: 'vollmilch-3-5', amount: 9000 },
  { foodId: 'unbekannt-neu', amount: 10 },
  { foodId: 'banane', amount: 50 },
];

describe('Shake in den Mixer holen und zurückschreiben', () => {
  const load = () => loadIntoMixer(HEIKEL, foods());
  const merge = (change: (mix: Map<string, number>) => void) => {
    const { mix, frozen } = load();
    const edited = new Map(mix);
    change(edited);
    return mergeEdit(HEIKEL, mix, edited, frozen, foods());
  };

  it('nennt jede Lücke mit Grund und Mengen', () => {
    expect(load().gaps).toEqual([
      { foodId: 'vollmilch-3-5', reason: 'hoechstmenge', from: 9000, to: 500 },
      { foodId: 'unbekannt-neu', reason: 'unbekannt', from: 10, to: 0 },
    ]);
  });

  it('ändert ohne Änderung im Mixer nichts', () => {
    expect(merge(() => undefined)).toEqual(HEIKEL);
  });

  it('übernimmt nur, was geändert, entfernt oder ergänzt wurde', () => {
    const result = merge((mix) => {
      mix.set('banane', 100);
      mix.set('honig', 5);
    });
    expect(result).toEqual([
      { foodId: 'vollmilch-3-5', amount: 9000 },
      { foodId: 'unbekannt-neu', amount: 10 },
      { foodId: 'banane', amount: 100 },
      { foodId: 'honig', amount: 5 },
    ]);
    expect(merge((mix) => mix.delete('vollmilch-3-5'))).toEqual(HEIKEL.slice(1));
    expect(merge((mix) => mix.set('vollmilch-3-5', 250))[0]).toEqual({ foodId: 'vollmilch-3-5', amount: 250 });
  });

  it('behält Leinsamen über der Grenze, die gar nicht in den Mixer passen', () => {
    // Die Daten führen nur eine Leinsamen-Zutat; eine zweite zeigt die gemeinsame Grenze.
    const erste = foods().find((food) => food.id === 'leinsamen-geschrotet')!;
    const beide = [...foods(), { ...erste, id: 'leinsamen-zwei' }];
    const stored = [
      { foodId: 'leinsamen-geschrotet', amount: 20 },
      { foodId: 'leinsamen-zwei', amount: 10 },
    ];
    const { mix, frozen, gaps } = loadIntoMixer(stored, beide);
    expect([...mix]).toEqual([['leinsamen-geschrotet', 20]]);
    expect(gaps).toEqual([{ foodId: 'leinsamen-zwei', reason: 'hoechstmenge', from: 10, to: 0 }]);
    expect(mergeEdit(stored, mix, mix, frozen, beide)).toEqual(stored);
  });

  it('getippter, anderer Name bleibt; leer oder gleich wie das Original wird eindeutig benannt', () => {
    expect(copyName('NEU', 'Alt', ['Neu', 'Alt (Kopie)'])).toBe('NEU');
    expect(copyName('  alt ', 'Alt', ['Alt (Kopie)'])).toBe('alt (Kopie 2)');
    expect(copyName(' \n ', 'Alt', ['Alt (Kopie)'])).toBe('Alt (Kopie 2)');
  });

  it('benennt eine gleichnamige Kopie um und bleibt in der Namenslänge', () => {
    expect(copyName('Neu', 'Alt')).toBe('Neu');
    expect(copyName('Alt', 'Alt')).toBe('Alt (Kopie)');
    expect(copyName('', 'Alt')).toBe('Alt (Kopie)');
    expect(copyName('x'.repeat(30), 'x'.repeat(30))).toBe(`${'x'.repeat(22)} (Kopie)`);
  });

  it('Kopie einer Kopie mit langem Namen hat nie denselben Namen und bleibt in 30 Zeichen', () => {
    const lang = 'x'.repeat(30);
    let name = lang;
    const gesehen = new Set<string>([name]);
    // Immer wieder die Kopie kopieren (ohne einen neuen Namen zu tippen).
    for (let i = 0; i < 25; i += 1) {
      const kopie = copyName('', name);
      expect(kopie, `Runde ${i}`).not.toBe(name);
      expect(Array.from(kopie).length).toBeLessThanOrEqual(30);
      expect(gesehen.has(kopie), `schon vorhanden: ${kopie}`).toBe(false);
      gesehen.add(kopie);
      name = kopie;
    }
    // Auch wenn der getippte Name dem alten entspricht, und bei kurzen Namen mit Zusatz.
    const kopie = `${'x'.repeat(22)} (Kopie)`;
    expect(copyName(kopie, kopie)).toBe(`${'x'.repeat(20)} (Kopie 2)`);
    expect(copyName('', 'Alt (Kopie)')).toBe('Alt (Kopie 2)');
    expect(copyName('', 'Alt (Kopie 2)')).toBe('Alt (Kopie 3)');
    expect(copyName('', 'Ä'.repeat(22) + ' (Kopie)')).toBe(`${'Ä'.repeat(20)} (Kopie 2)`);
  });

  describe('Grenzfälle der Kopiernamen', () => {
    const ganz = (name: string, zusatz: string) => {
      expect(name.endsWith(zusatz), `${name} endet auf ${zusatz}`).toBe(true);
      expect(Array.from(name).length).toBeLessThanOrEqual(30);
    };

    it('Ursprungsname mit genau 30 Zeichen: Zusatz ganz, Anfang gekürzt', () => {
      const original = 'Abcdefghij Abcdefghij Abcdefgh';
      expect(Array.from(original)).toHaveLength(30);
      const kopie = copyName('', original);
      ganz(kopie, ' (Kopie)');
      expect(kopie).toBe('Abcdefghij Abcdefghij (Kopie)');
      expect(kopie).not.toBe(original);
    });

    it.each([
      ['(Kopie)', '(Kopie 2)'],
      ['(Kopie 2)', '(Kopie 3)'],
      ['(Kopie 9)', '(Kopie 10)'],
      ['(Kopie 10)', '(Kopie 11)'],
      ['(Kopie 99)', '(Kopie 100)'],
    ])('Name endet schon auf „%s“: nächster Zusatz „%s“, vollständig lesbar', (alt, neu) => {
      for (const anfang of ['Alt', 'Mango', 'M'.repeat(30 - alt.length - 1)]) {
        const original = `${anfang} ${alt}`;
        expect(Array.from(original).length).toBeLessThanOrEqual(30);
        const kopie = copyName('', original);
        ganz(kopie, ` ${neu}`);
        expect(kopie).not.toBe(original);
        // Nur der Namensanfang wird gekürzt, nie der Zusatz oder ein Stück davon.
        expect(original.startsWith(kopie.slice(0, kopie.length - neu.length - 1))).toBe(true);
      }
    });

    it('Kopie einer Kopie bei vollem Namen: jeder Schritt neu, immer höchstens 30 Zeichen, Zusatz ganz', () => {
      let name = 'Z'.repeat(30);
      for (const zusatz of ['(Kopie)', '(Kopie 2)', '(Kopie 3)', '(Kopie 4)', '(Kopie 5)', '(Kopie 6)', '(Kopie 7)', '(Kopie 8)', '(Kopie 9)', '(Kopie 10)', '(Kopie 11)']) {
        name = copyName('', name);
        ganz(name, ` ${zusatz}`);
      }
    });

    it('gleicht nie einem anderen vorhandenen Namen, Groß- und Kleinschreibung zählt nicht', () => {
      const vorhanden = ['Alt (KOPIE)', 'alt (kopie 2)', 'ALT (Kopie 3)', 'Neu'];
      expect(copyName('', 'Alt', vorhanden)).toBe('Alt (Kopie 4)');
      expect(copyName('alt', 'Alt', vorhanden)).toBe('alt (Kopie 4)');
      // Ein anderer, selbst getippter Name bleibt unverändert, auch wenn es ihn schon gibt (Auftrag 4).
      expect(copyName('NEU', 'Alt', vorhanden)).toBe('NEU');
      expect(copyName('Neu', 'Alt', vorhanden)).toBe('Neu');
      expect(copyName('Alt (Kopie 2)', 'Alt', vorhanden)).toBe('Alt (Kopie 2)');
      // Ein neuer, freier Name bleibt, wie getippt.
      expect(copyName('Frei', 'Alt', vorhanden)).toBe('Frei');
      // Auch bei 30 Zeichen: nie ein vorhandener Name.
      const lang = 'x'.repeat(30);
      const belegt = [lang, `${'x'.repeat(22)} (Kopie)`, `${'X'.repeat(20)} (Kopie 2)`];
      const kopie = copyName('', lang, belegt);
      expect(kopie).toBe(`${'x'.repeat(20)} (Kopie 3)`);
      ganz(kopie, ' (Kopie 3)');
      expect(belegt.map((name) => name.toLowerCase())).not.toContain(kopie.toLowerCase());
    });
  });
});

describe('Bearbeiteten Shake speichern', () => {
  const original = shake([{ foodId: 'banane', amount: 50 }]);
  const setup = (shakes: SavedShake[] = [original]) => {
    const map = new Map([[SHAKES_KEY, JSON.stringify({ schemaVersion: 1, shakes })]]);
    const storage = { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value) };
    return createUserStore(localStorageStore(() => storage as unknown as Storage));
  };

  it('behält ID und Zeitpunkt und ersetzt Name und Zutaten', async () => {
    const users = setup();
    const result = await users.updateShake(original, ' Neu ', [{ foodId: 'banane', amount: 100 }]);
    const expected = { ...original, name: 'Neu', ingredients: [{ foodId: 'banane', amount: 100 }] };
    expect(result).toEqual({ ok: true, shake: expected });
    expect((await users.loadShakes()).shakes).toEqual([expected]);
  });

  it('lässt bei leerem Namen den bisherigen stehen', async () => {
    const result = await setup().updateShake(original, '  ', original.ingredients);
    expect(result.ok && result.shake.name).toBe('Alt');
  });

  it.each([
    ['fehlt', []],
    ['geaendert', [{ ...original, name: 'Anderswo' }]],
  ] as const)('überschreibt nichts: %s', async (reason, shakes) => {
    const users = setup([...shakes]);
    expect(await users.updateShake(original, 'Neu', original.ingredients)).toEqual({ ok: false, reason });
    expect((await users.loadShakes()).shakes).toEqual(shakes);
  });

  it('schreibt keine leere Zutatenliste', async () => {
    expect(await setup().updateShake(original, 'Neu', [])).toEqual({ ok: false, reason: 'speicher' });
  });

  // Auftrag 4: Ein selbst getippter Name wird nie verändert, auch wenn es ihn schon gibt.
  it('Speichern mit einem schon vorhandenen getippten Namen hängt nichts an', async () => {
    const users = setup([original]);
    const result = await users.addShake('alt', [{ foodId: 'banane', amount: 50 }]);
    expect(result.ok && result.shake.name).toBe('alt');
    expect((await users.loadShakes()).shakes.map((entry) => entry.name)).toEqual(['Alt', 'alt']);
  });

  it('Umbenennen auf einen vorhandenen Namen hängt nichts an', async () => {
    const zweiter = { ...shake([{ foodId: 'banane', amount: 50 }], 'Zweiter'), id: 'user:b' };
    const users = setup([original, zweiter]);
    const result = await users.updateShake(zweiter, 'ALT', zweiter.ingredients);
    expect(result.ok && result.shake.name).toBe('ALT');
    expect((await users.loadShakes()).shakes.map((entry) => entry.name)).toEqual(['Alt', 'ALT']);
  });

  it('Wiederherstellen ändert keine Namen, auch nicht bei gleichen Namen', async () => {
    const gleich = [
      original,
      { ...shake([{ foodId: 'banane', amount: 50 }], 'alt'), id: 'user:b' },
      { ...shake([{ foodId: 'banane', amount: 50 }], 'Alt (Kopie)'), id: 'user:c' },
      { ...shake([{ foodId: 'banane', amount: 50 }], 'Alt (Kopie)'), id: 'user:d' },
    ];
    const users = setup([]);
    expect((await users.restore({ favorites: [], name: '', shakes: gleich })).ok).toBe(true);
    expect((await users.loadShakes()).shakes).toEqual(gleich);
  });
});

describe('Ansichten beim Bearbeiten', () => {
  const wrap = (nodes: unknown[]) => {
    const root = new Element('div');
    root.append(...(nodes as Element[]));
    return root;
  };
  const buttons = (root: Element) => root.all('button').map((node) => node.textContent);

  it('nennt im Mixer und vor dem Speichern, was bleibt', () => {
    const draft = editDraft(shake(HEIKEL), foods());
    for (const root of [wrap(mixerView(draft, foods()).content), wrap(summaryView(draft, foods(), async () => undefined))]) {
      expect(root.textContent).toContain('gespeichert sind 9000 ml');
      expect(root.textContent).toContain('„unbekannt-neu“');
    }
    expect(draftIngredients(draft, foods())).toEqual(HEIKEL);
  });

  it('bietet Speichern, Kopie und Abbrechen, aber kein Foto', () => {
    const root = wrap(summaryView(editDraft(shake(HEIKEL), foods()), foods(), async () => undefined));
    expect(buttons(root)).toEqual(expect.arrayContaining(['Änderungen speichern', 'Als Kopie speichern', 'Abbrechen']));
    expect(buttons(root)).not.toContain('Aus Galerie wählen');
  });

  it('leert beim Bearbeiten die Zutaten, nicht den Namen', () => {
    const draft = editDraft(shake([{ foodId: 'banane', amount: 50 }]), foods());
    const { bar } = mixerView(draft, foods());
    (bar as unknown as Element).all('button').find((node) => node.textContent === 'Leeren')!.click();
    expect(draft.mix.size).toBe(0);
    expect(draft.name).toBe('Alt');
  });
});
