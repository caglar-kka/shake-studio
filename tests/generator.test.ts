import { describe, expect, it } from 'vitest';
import generatorJson from '../src/inhalte/generator.json';
import vorlagenJson from '../src/inhalte/vorlagen.json';
import { filterStatus, ingredientFoods, statusLevel } from '../src/kern/allergenfilter';
import {
  caffeine,
  DIRECTIONS,
  generateIdeas,
  ideasPage,
  pageCount,
  paginate,
  parseGeneratorData,
  parseTemplates,
  parseWish,
  PAGE_SIZE,
  startAmounts,
  type Direction,
  type GeneratorData,
  type GeneratorInput,
  type GeneratorResult,
  type Idea,
  type TemplateData,
} from '../src/kern/generator';
import { EU_GROUPS, type Food } from '../src/kern/lebensmittel';
import { validFoods } from './daten';

const foods = validFoods();
const parsed = parseGeneratorData(generatorJson, foods);
if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
const data: GeneratorData = parsed.data;
const parsedTemplates = parseTemplates(vorlagenJson, foods);
if (!parsedTemplates.ok) throw new Error(parsedTemplates.errors.join('\n'));
const templates: TemplateData = parsedTemplates.data;

const run = (input: Partial<GeneratorInput> = {}): GeneratorResult =>
  generateIdeas({ data, templates, foods, directions: [], chosen: [], filter: [], filterReadable: true, ...input });
const food = (id: string) => foods.find((entry) => entry.id === id) as Food;
const rolesOf = (id: string) => data.rollen[id] ?? [];
const withClone = (change: (copy: Record<string, any>) => void) => {
  const copy = JSON.parse(JSON.stringify(generatorJson)) as Record<string, any>;
  change(copy);
  return parseGeneratorData(copy, foods);
};
const templatesWith = (change: (copy: Record<string, any>) => void) => {
  const copy = JSON.parse(JSON.stringify(vorlagenJson)) as Record<string, any>;
  change(copy);
  return parseTemplates(copy, foods);
};

/** Alles, was für jede Idee gelten muss, egal welche Eingabe. */
function checkIdea(idea: Idea, input: Partial<GeneratorInput>, label: string) {
  const ids = idea.ingredients.map((entry) => entry.foodId);
  expect(new Set(ids).size, label).toBe(ids.length);
  for (const id of input.chosen ?? []) expect(ids, `${label}: gewählte Zutat ${id}`).toContain(id);
  for (const direction of input.directions ?? []) {
    expect(
      idea.direction === direction || ids.some((id) => rolesOf(id).some((role) => data.richtungen[direction].rollen.includes(role))),
      `${label}: Richtung ${direction}`,
    ).toBe(true);
  }
  for (const entry of idea.ingredients) {
    const entryFood = food(entry.foodId);
    expect(entry.amount, `${label}: ${entry.foodId}`).toBeGreaterThan(0);
    expect(entry.amount).toBeLessThanOrEqual(entryFood.mixer!.max);
    expect(entry.unit).toBe(entryFood.mixer!.unit);
    expect(entry.foodId.startsWith('eigen:')).toBe(false);
  }
  expect(idea.steps.length).toBeGreaterThanOrEqual(2);
  expect(idea.steps.at(-1)).toBe(data.zubereitung.glas);
  expect(JSON.stringify(idea)).not.toMatch(/sicher|frei von|fachlich geprüft/i);
}

describe('Daten', () => {
  it('sind gültig: Rollen für alle Zutaten', () => {
    expect(Object.keys(data.rollen)).toHaveLength(foods.length);
  });
  it('lehnen eine fehlende Rolle ab', () => {
    expect(withClone((copy) => delete copy.rollen['banane']).ok).toBe(false);
  });
  it('lehnen mehr als 1 g Zimt oder 15 g Leinsamen ab', () => {
    expect(withClone((copy) => (copy.grenzen['zimt-gemahlen'].hoechstens = 2)).ok).toBe(false);
    expect(withClone((copy) => (copy.grenzen['leinsamen-geschrotet'].hoechstens = 16)).ok).toBe(false);
  });
  it('lehnen eine Regel mit unbekannter Zutat und eine fremde Rolle ab', () => {
    expect(withClone((copy) => (copy.regeln[0].a = { zutaten: ['gibtsnicht'] })).ok).toBe(false);
    expect(withClone((copy) => (copy.rollen['banane'] = ['erfunden'])).ok).toBe(false);
  });
  it('lehnen einen Koffeinwert ohne Quelle ab', () => {
    expect(withClone((copy) => (copy.koffein.werte['backkakao'] = { mgJe100: 5 })).ok).toBe(false);
  });
  it('lehnen fehlerhafte Vorlagen ab', () => {
    expect(templatesWith((copy) => (copy.vorlagen[0].zutaten[0].id = 'gibtsnicht')).ok).toBe(false);
    expect(templatesWith((copy) => (copy.vorlagen[0].name = 'Schoko (ohne Milch)')).ok).toBe(false);
    expect(templatesWith((copy) => (copy.vorlagen[1].nr = copy.vorlagen[0].nr)).ok).toBe(false);
    expect(templatesWith((copy) => (copy.vorlagen[0].austausch.von = 'honig')).ok).toBe(false);
    expect(templatesWith((copy) => (copy.nieGleichzeitig[0] = [1, 9999])).ok).toBe(false);
  });
});

describe('Wunschtext', () => {
  it('erkennt Richtungen an der Wortliste', () => {
    expect(parseWish('schokoladig und nussig', data).directions).toEqual(['schokoladig', 'nussig']);
    expect(parseWish('Ich will was Cremiges mit Erdnüssen', data).directions).toEqual(['nussig', 'cremig']);
    expect(parseWish('Kaffee', data).directions).toEqual(['kaffee']);
  });
  it('liest „ohne“ auch als Aufzählung', () => {
    const wish = parseWish('fruchtig ohne Honig, Zucker und Nüsse', data);
    expect(wish.directions).toEqual(['fruchtig']);
    expect(wish.without).toEqual(['honig', 'zucker', 'nüsse']);
  });
  it('beendet „ohne“ bei einer Richtung', () => {
    const wish = parseWish('ohne Milch, schokoladig', data);
    expect(wish.without).toEqual(['milch']);
    expect(wish.directions).toEqual(['schokoladig']);
  });
  it('meldet unbekannte Wörter', () => {
    expect(parseWish('schokoladig xyzzy', data).unknown).toEqual(['xyzzy']);
  });
  it('gibt bei gleichem Text gleiche Antwort', () => {
    expect(parseWish('Nussig ohne Honig', data)).toEqual(parseWish('Nussig ohne Honig', data));
  });
});

describe('Ideen', () => {
  it('geben ohne Auswahl nichts aus und nennen den Grund', () => {
    expect(run()).toEqual({ ideas: [], pages: [], excluded: 0, problems: [{ code: 'keine-auswahl' }] });
  });

  it('enthalten bei jeder Richtung und jeder gewählten Zutat beides', () => {
    const input = { directions: ['schokoladig'] as Direction[], chosen: ['banane'] };
    const result = run(input);
    expect(result.ideas.length).toBeGreaterThan(0);
    for (const idea of result.ideas) checkIdea(idea, input, idea.key);
  });

  it('nehmen Mengen und Namen fest aus der Vorlage', () => {
    const idea = run({ directions: ['schokoladig'] }).ideas.find((entry) => entry.nr === 1)!;
    expect(idea.name).toBe('Schoko-Banane');
    expect(idea.ingredients).toEqual([
      { foodId: 'vollmilch-3-5', amount: 250, unit: 'ml' },
      { foodId: 'banane', amount: 60, unit: 'g' },
      { foodId: 'haferflocken', amount: 25, unit: 'g' },
      { foodId: 'backkakao', amount: 10, unit: 'g' },
      { foodId: 'erdnussmus', amount: 25, unit: 'g' },
    ]);
    expect(idea.swapped).toBe(false);
  });

  it('zeigen je Vorlage höchstens eine Variante: Grundform, sonst der Austausch', () => {
    const all = run({ directions: ['schokoladig'] }).ideas;
    expect(new Set(all.map((idea) => idea.nr)).size).toBe(all.length);
    const swapped = run({ chosen: ['haselnussmus'] }).ideas.find((idea) => idea.nr === 1)!;
    expect(swapped.swapped).toBe(true);
    expect(swapped.key).toBe('1b');
    expect(swapped.ingredients.find((entry) => entry.foodId === 'haselnussmus')?.amount).toBe(15);
    expect(swapped.ingredients.map((entry) => entry.foodId)).not.toContain('erdnussmus');
  });

  it('geben bei gleicher Eingabe gleiche Ideen in gleicher Reihenfolge', () => {
    const input = { directions: ['nussig', 'cremig'] as Direction[] };
    expect(run(input)).toEqual(run(input));
    expect(run({ ...input, directions: ['cremig', 'nussig'] })).toEqual(run(input));
  });

  it('stellen Vorlagen aus dem gewählten Abschnitt zuerst', () => {
    const { ideas } = run({ directions: ['kaffee'] });
    const own = ideas.filter((idea) => idea.direction === 'kaffee').length;
    expect(own).toBeGreaterThan(0);
    expect(ideas.slice(0, own).every((idea) => idea.direction === 'kaffee')).toBe(true);
  });

  it('mischen ohne Richtung die Abschnitte', () => {
    const first = run({ chosen: ['banane'] }).pages[0]!;
    expect(new Set(first.map((idea) => idea.direction)).size).toBeGreaterThan(1);
  });

  it('zeigen alle neun Richtungen mit Ideen, auch Frisch, Kaffee und Grün', () => {
    for (const direction of DIRECTIONS) {
      const input = { directions: [direction] };
      const result = run(input);
      expect(result.ideas.length, direction).toBeGreaterThan(0);
      for (const idea of result.ideas) checkIdea(idea, input, `${direction} ${idea.key}`);
    }
  });

  it('nennen ohne Vorlage mit allen gewählten Zutaten den Grund', () => {
    const chosen = ['ananas', 'backkakao', 'kaffee-aufgebrueht'];
    expect(run({ chosen })).toEqual({ ideas: [], pages: [], excluded: 0, problems: [{ code: 'keine-vorlage', ids: chosen }] });
    expect(startAmounts(chosen, foods)).toEqual([
      { foodId: 'ananas', amount: 50 },
      { foodId: 'backkakao', amount: 5 },
      { foodId: 'kaffee-aufgebrueht', amount: 50 },
    ]);
  });

  it('schlagen eigene Zutaten nie vor und melden sie gewählt als „keine Vorlage“', () => {
    const own: Food = { ...food('banane'), id: 'eigen:x1', name: { de: 'Meine Creme' }, custom: true };
    const withOwn = [...foods, own];
    const all = generateIdeas({ data, templates, foods: withOwn, directions: ['cremig'], chosen: [], filter: [], filterReadable: true });
    expect(all.ideas.every((idea) => !idea.ingredients.some((entry) => entry.foodId === 'eigen:x1'))).toBe(true);
    const chosen = generateIdeas({ data, templates, foods: withOwn, directions: [], chosen: ['eigen:x1'], filter: [], filterReadable: true });
    expect(chosen.problems).toEqual([{ code: 'keine-vorlage', ids: ['eigen:x1'] }]);
  });

  it('melden unbekannte gewählte Zutaten', () => {
    expect(run({ chosen: ['eigen:weg'] }).problems).toEqual([{ code: 'unbekannte-zutat', ids: ['eigen:weg'] }]);
  });

  it('enthalten bei Möhre, Tee, Kaffee, Trockenfrüchten und Gurke die zugehörigen Hinweise', () => {
    const steps = (id: string) => run({ chosen: [id] }).ideas.map((idea) => idea.steps.join(' | '));
    expect(steps('moehre').every((text) => text.includes(data.zubereitung.moehre))).toBe(true);
    expect(steps('espresso-aufgebrueht').every((text) => text.includes(data.zubereitung.abkuehlen))).toBe(true);
    expect(steps('gruener-tee-aufgebrueht').every((text) => text.includes(data.zubereitung.abkuehlen))).toBe(true);
    expect(steps('gurke').every((text) => text.includes('Schmeckt es bitter, nicht verwenden.'))).toBe(true);
    expect(steps('getrocknete-feigen').every((text) => text.includes('einweichen'))).toBe(true);
    for (const idea of run({ chosen: ['banane'] }).ideas) {
      const bitterFood = idea.ingredients.some((entry) => data.zubereitung.bitter.zutaten.includes(entry.foodId));
      expect(idea.steps.join(' ').includes('bitter'), idea.key).toBe(bitterFood);
    }
  });
});

describe('„ohne …“ hat Vorrang', () => {
  it('lässt ausgeschlossene Zutaten nie vorkommen', () => {
    const { ideas } = run({ directions: ['fruchtig'], without: ['honig', 'zucker'] });
    expect(ideas.length).toBeGreaterThan(0);
    for (const idea of ideas) expect(idea.ingredients.map((entry) => entry.foodId)).not.toContain('honig');
  });
  it('schließt Rollen und Allergene aus', () => {
    for (const idea of run({ directions: ['cremig'], without: ['nüsse'] }).ideas) {
      for (const entry of idea.ingredients) expect(rolesOf(entry.foodId)).not.toContain('nuss');
    }
    const result = run({ directions: ['cremig'], without: ['milch'] });
    expect(result.ideas.length).toBeGreaterThan(0);
    for (const idea of result.ideas) {
      for (const entry of idea.ingredients) expect(food(entry.foodId).allergens.contains).not.toContain('milch');
    }
  });
  it('sagt es, wenn „ohne“ alle passenden Ideen ausschließt', () => {
    const result = run({ directions: ['nussig'], without: ['nüsse'] });
    expect(result).toEqual({ ideas: [], pages: [], excluded: 0, problems: [{ code: 'richtung-ausgeschlossen', directions: ['nussig'] }] });
    expect(run({ directions: ['schokoladig'], without: ['kakao'] }).problems[0]?.code).toBe('richtung-ausgeschlossen');
  });
  it('nimmt eine gewählte Zutat nicht, die ausgeschlossen ist', () => {
    expect(run({ chosen: ['honig'], without: ['honig'] })).toEqual({
      ideas: [],
      pages: [],
      excluded: 0,
      problems: [{ code: 'gewaehlt-ausgeschlossen', ids: ['honig'] }],
    });
  });
});

describe('Seiten', () => {
  const list = [1, 2, 3, 4, 5, 6, 7].map((nr) => ({ nr }));
  it('zeigen höchstens drei und erst alle verschiedenen, dann von vorn', () => {
    const pages = paginate(list, []);
    expect(ideasPage(pages, 0).map((e) => e.nr)).toEqual([1, 2, 3]);
    expect(ideasPage(pages, 1).map((e) => e.nr)).toEqual([4, 5, 6]);
    expect(ideasPage(pages, 2).map((e) => e.nr)).toEqual([7]);
    expect(ideasPage(pages, 3).map((e) => e.nr)).toEqual([1, 2, 3]);
    expect(pageCount(pages)).toBe(3);
    expect(ideasPage([], 0)).toEqual([]);
  });
  it('trennen Fast-Doppelungen auf verschiedene Seiten und verlieren keine Idee', () => {
    const pages = paginate(list, [[1, 2], [2, 3]]);
    for (const page of pages) {
      expect(page.length).toBeLessThanOrEqual(PAGE_SIZE);
      expect(page.some((e) => e.nr === 1) && page.some((e) => e.nr === 2)).toBe(false);
      expect(page.some((e) => e.nr === 2) && page.some((e) => e.nr === 3)).toBe(false);
    }
    expect(pages.flat().map((e) => e.nr).sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it('halten in allen echten Ergebnissen die Trennung ein', () => {
    for (const direction of DIRECTIONS) {
      for (const page of run({ directions: [direction] }).pages) {
        expect(page.length).toBeLessThanOrEqual(PAGE_SIZE);
        for (const group of templates.apart) expect(page.filter((idea) => group.includes(idea.nr)).length, `${direction} ${group}`).toBeLessThanOrEqual(1);
      }
    }
  });
  it('führen bei Filter, in dem nur eine Doppelung möglich ist, diese eine', () => {
    const result = run({ directions: ['schokoladig'], without: ['milch'] });
    const nrs = result.ideas.map((idea) => idea.nr);
    expect(nrs).toContain(3);
    expect(nrs).toContain(107);
  });
});

describe('Allergenfilter hat Vorrang', () => {
  const blockedIn = (idea: Idea, filter: (typeof EU_GROUPS)[number][]) => {
    const { foods: used, incomplete } = ingredientFoods(idea.ingredients, foods);
    return statusLevel(filterStatus(used, filter, incomplete)) !== null;
  };

  it('zeigt bei nicht lesbarem Filter keine Idee', () => {
    expect(run({ directions: ['nussig'], filterReadable: false })).toEqual({ ideas: [], pages: [], excluded: 0, problems: [{ code: 'filter-defekt' }] });
  });

  it.each(EU_GROUPS)('lässt bei Filter %s keine Idee durch, die ihn trifft (enthält, Spuren, unbekannt)', (group) => {
    for (const direction of DIRECTIONS) {
      const result = run({ directions: [direction], filter: [group] });
      for (const idea of result.ideas) expect(blockedIn(idea, [group]), `${direction} ${group} ${idea.key}`).toBe(false);
      if (result.ideas.length === 0 && result.problems.length === 0) throw new Error('Leeres Ergebnis ohne Grund');
    }
  });

  it('zeigt mit Filter Milch Ideen ohne Milch', () => {
    const result = run({ directions: ['cremig'], filter: ['milch'] });
    expect(result.ideas.length).toBeGreaterThan(0);
    expect(result.excluded).toBeGreaterThan(0);
  });

  it('zählt Ausgeschlossenes und nennt den Grund, wenn nichts bleibt', () => {
    const result = run({ directions: ['kaffee'], filter: ['milch', 'soja', 'gluten', 'schalenfruechte', 'sesam', 'erdnuesse', 'sulfite', 'gluten'] });
    expect(result.ideas).toEqual([]);
    expect(result.excluded).toBeGreaterThan(0);
    expect(result.problems).toEqual([{ code: 'alle-ausgeschlossen' }]);
  });

  it('schließt auch eine gewählte Zutat aus, die der Filter trifft', () => {
    const result = run({ chosen: ['erdnussmus'], filter: ['erdnuesse'] });
    expect(result.ideas).toEqual([]);
    expect(result.problems).toEqual([{ code: 'alle-ausgeschlossen' }]);
  });

  it('schließt unbekannte Allergene aus (Eis, Datteln)', () => {
    const result = run({ directions: ['fruchtig'], filter: ['sulfite'] });
    for (const idea of result.ideas) expect(idea.ingredients.map((entry) => entry.foodId)).not.toContain('datteln');
    expect(result.excluded).toBeGreaterThan(0);
  });
});

describe('Prüfkatalog', () => {
  const pairs = DIRECTIONS.flatMap((a, index) => DIRECTIONS.slice(index + 1).map((b) => [a, b] as const));

  it('umfasst alle 9 Richtungen und alle 36 Paare', () => {
    expect(DIRECTIONS).toHaveLength(9);
    expect(pairs).toHaveLength(36);
  });

  it('alle Richtungspaare: jede Idee hält beide Richtungen, sonst gibt es eine Meldung', () => {
    let withIdeas = 0;
    for (const [a, b] of pairs) {
      const input = { directions: [a, b] };
      const result = run(input);
      expect(result.ideas.length > 0 || result.problems.length > 0, `${a}+${b}`).toBe(true);
      if (result.ideas.length > 0) withIdeas += 1;
      for (const idea of result.ideas) checkIdea(idea, input, `${a}+${b} ${idea.key}`);
    }
    expect(withIdeas).toBeGreaterThan(0);
  });

  it('jede der Zutaten einzeln gewählt: steckt in jeder Idee, sonst gibt es eine Meldung', () => {
    for (const entry of foods) {
      const input = { chosen: [entry.id] };
      const result = run(input);
      expect(result.ideas.length > 0 || result.problems.length > 0, entry.id).toBe(true);
      for (const idea of result.ideas) checkIdea(idea, input, `${entry.id} ${idea.key}`);
    }
  });

  it('jede Zutat mit jedem der 14 Filter: nie eine gesperrte Zutat', () => {
    for (const group of EU_GROUPS) {
      for (const entry of foods) {
        const result = run({ chosen: [entry.id], filter: [group] });
        for (const idea of result.ideas) {
          const { foods: used, incomplete } = ingredientFoods(idea.ingredients, foods);
          expect(statusLevel(filterStatus(used, [group], incomplete)), `${entry.id} ${group}`).toBeNull();
        }
      }
    }
  });
});

describe('Koffein', () => {
  it('meldet keine, wenn keine Zutat als koffeinhaltig gekennzeichnet ist', () => {
    expect(caffeine([{ foodId: 'banane', amount: 60 }], foods, data)).toEqual({ status: 'keine' });
  });
  it('hinterlegt für Backkakao 230 mg je 100 g aus USDA FoodData Central, mit Link und Abrufdatum', () => {
    const entry = data.koffein.werte['backkakao'];
    expect(entry?.mgJe100).toBe(230);
    expect(entry?.url).toMatch(/^https:\/\/fdc\.nal\.usda\.gov\/.*169593/);
    expect(entry?.abruf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(entry?.quelle).toMatch(/NDB 19165/);
    // Nur Backkakao: kein Wert für Schokolade und andere Produkte.
    expect(Object.keys(data.koffein.werte)).toEqual(['backkakao']);
  });
  it('Kakao allein ergibt eine Summe aus dem belegten Wert', () => {
    expect(caffeine([{ foodId: 'backkakao', amount: 10 }], foods, data)).toEqual({ status: 'summe', mg: 23 });
    expect(caffeine([{ foodId: 'backkakao', amount: 5 }, { foodId: 'banane', amount: 60 }], foods, data)).toEqual({ status: 'summe', mg: 11.5 });
  });
  it('Kakao plus Kaffee bleibt unbekannt, nie nur die Kakao-Summe', () => {
    expect(caffeine([{ foodId: 'backkakao', amount: 10 }, { foodId: 'kaffee-aufgebrueht', amount: 100 }], foods, data)).toEqual({
      status: 'unbekannt',
      ids: ['kaffee-aufgebrueht'],
    });
  });
  it('Schokolade und Schokoladeneis erben den Kakaowert nicht', () => {
    expect(caffeine([{ foodId: 'zartbitterschokolade', amount: 20 }], foods, data)).toEqual({ status: 'unbekannt', ids: ['zartbitterschokolade'] });
    expect(caffeine([{ foodId: 'backkakao', amount: 10 }, { foodId: 'schokoladeneis', amount: 50 }], foods, data).status).toBe('unbekannt');
  });
  it('meldet unbekannt statt 0, wenn der belegte Wert fehlt', () => {
    const empty: GeneratorData = { ...data, koffein: { ...data.koffein, werte: {} } };
    expect(caffeine([{ foodId: 'backkakao', amount: 10 }, { foodId: 'kaffee-aufgebrueht', amount: 100 }], foods, empty)).toEqual({
      status: 'unbekannt',
      ids: ['backkakao', 'kaffee-aufgebrueht'],
    });
  });
  it('lässt USDA nur für Koffeinwerte zu, nicht für Mengen unter „belegt“', () => {
    const usda = 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/169593/nutrients';
    expect(withClone((copy) => (copy.koffein.werte['backkakao'].url = usda)).ok).toBe(true);
    expect(withClone((copy) => (copy.koffein.werte['backkakao'].url = 'https://example.com/x')).ok).toBe(false);
    expect(withClone((copy) => (copy.koffein.werte['backkakao'].abruf = 'gestern')).ok).toBe(false);
  });
  it('rechnet nur mit belegten Werten zusammen', () => {
    const withValues: GeneratorData = {
      ...data,
      koffein: {
        ...data.koffein,
        werte: {
          backkakao: { mgJe100: 100, quelle: 'Test', url: 'https://www.bfr.bund.de/x', abruf: '2026-12-17' },
          'kaffee-aufgebrueht': { mgJe100: 40, quelle: 'Test', url: 'https://www.bfr.bund.de/x', abruf: '2026-12-17' },
        },
      },
    };
    expect(
      caffeine([{ foodId: 'backkakao', amount: 10 }, { foodId: 'kaffee-aufgebrueht', amount: 100 }, { foodId: 'banane', amount: 60 }], foods, withValues),
    ).toEqual({ status: 'summe', mg: 50 });
    expect(caffeine([{ foodId: 'backkakao', amount: 10 }, { foodId: 'espresso-aufgebrueht', amount: 30 }], foods, withValues).status).toBe('unbekannt');
  });
});

describe('Texte', () => {
  it('der Hinweis zur Anzeige der Ideen sagt nicht „sicher“ oder „frei von“', () => {
    expect(JSON.stringify(data.zubereitung) + JSON.stringify(data.koffein)).not.toMatch(/sicher|frei von/i);
  });
});
