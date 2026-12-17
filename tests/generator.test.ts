import { describe, expect, it } from 'vitest';
import generatorJson from '../src/inhalte/generator.json';
import texte from '../src/inhalte/texte.de.json';
import { filterStatus, ingredientFoods, statusLevel } from '../src/kern/allergenfilter';
import {
  caffeine,
  DIRECTIONS,
  generateIdeas,
  ideasPage,
  pageCount,
  parseGeneratorData,
  parseWish,
  PAGE_SIZE,
  unavailableDirections,
  type Direction,
  type GeneratorData,
  type GeneratorInput,
  type GeneratorResult,
  type Idea,
} from '../src/kern/generator';
import { EU_GROUPS, type Food } from '../src/kern/lebensmittel';
import { validCollection, validFoods } from './daten';

const foods = validFoods();
const recipes = validCollection().recipes;
const parsed = parseGeneratorData(generatorJson, foods, recipes);
if (!parsed.ok) throw new Error(parsed.errors.join('\n'));
const data: GeneratorData = parsed.data;
const maxTotal = Math.max(...recipes.map((recipe) => recipe.ingredients.reduce((sum, { amount }) => sum + amount, 0)));

const run = (input: Partial<GeneratorInput> = {}): GeneratorResult =>
  generateIdeas({ data, foods, recipes, directions: [], chosen: [], filter: [], filterReadable: true, ...input });
const food = (id: string) => foods.find((entry) => entry.id === id) as Food;
const rolesOf = (id: string) => data.rollen[id] ?? [];
const withClone = (change: (copy: Record<string, any>) => void) => {
  const copy = JSON.parse(JSON.stringify(generatorJson)) as Record<string, any>;
  change(copy);
  return parseGeneratorData(copy, foods, recipes);
};

/** Alles, was für jede Idee gelten muss, egal welche Eingabe. */
function checkIdea(idea: Idea, input: Partial<GeneratorInput>, label: string) {
  const ids = idea.ingredients.map((entry) => entry.foodId);
  expect(new Set(ids).size, label).toBe(ids.length);
  for (const id of input.chosen ?? []) expect(ids, `${label}: gewählte Zutat ${id}`).toContain(id);
  for (const direction of input.directions ?? []) {
    expect(
      ids.some((id) => rolesOf(id).some((role) => data.richtungen[direction].rollen.includes(role))),
      `${label}: Richtung ${direction}`,
    ).toBe(true);
  }
  for (const entry of idea.ingredients) {
    const entryFood = food(entry.foodId);
    expect(entry.amount, `${label}: ${entry.foodId}`).toBeGreaterThan(0);
    expect(entry.amount).toBeLessThanOrEqual(entryFood.mixer!.max);
    expect(entry.unit).toBe(entryFood.mixer!.unit);
    // Selbst ergänzt wird nur, was belegt ist.
    if (entry.added) {
      expect(data.belegt[entry.foodId], `${label}: ${entry.foodId} ist nicht belegt`).toBeDefined();
      expect(entry.evidenced).toBe(true);
    }
    expect(entry.evidenced).toBe(data.belegt[entry.foodId] !== undefined);
  }
  expect(idea.ingredients.find((entry) => entry.foodId === 'zimt-gemahlen')?.amount ?? 0).toBeLessThanOrEqual(1);
  expect(idea.ingredients.find((entry) => entry.foodId === 'leinsamen-geschrotet')?.amount ?? 0).toBeLessThanOrEqual(15);
  const milk = idea.ingredients.find((entry) => entry.foodId === data.fluessigkeit.zutat);
  if (milk) {
    expect(milk.amount).toBeLessThanOrEqual(250);
    expect(milk.amount).toBeGreaterThanOrEqual(data.fluessigkeit.mindestens);
    expect(idea.ingredients.reduce((sum, entry) => sum + entry.amount, 0)).toBeLessThanOrEqual(maxTotal);
  }
  // Keine Regel zwischen zwei ergänzten Zutaten; sonst nur mit Hinweis.
  const chosen = new Set(input.chosen ?? []);
  const used = ids.map(food);
  let violated = 0;
  for (const rule of data.regeln) {
    for (const x of used) {
      for (const y of used) {
        if (x.id === y.id) continue;
        const hit = (side: (typeof rule)['a'], f: Food) =>
          (side.rollen?.some((role) => rolesOf(f.id).includes(role)) ?? false) ||
          (side.zutaten?.includes(f.id) ?? false) ||
          (side.allergene?.some((kind) => f.allergens.contains.includes(kind) || f.allergens.mayContain.includes(kind)) ?? false) ||
          (side.tags?.some((tag) => f.tags.includes(tag)) ?? false);
        const excluded = (side: (typeof rule)['a'], f: Food) => side.ausser?.includes(f.id) ?? false;
        if (hit(rule.a, x) && !excluded(rule.a, x) && hit(rule.b, y) && !excluded(rule.b, y)) {
          violated += 1;
          expect(chosen.has(x.id) || chosen.has(y.id), `${label}: Regel ${rule.id} zwischen ergänzten Zutaten`).toBe(true);
          expect(idea.unusual, label).toContain(rule.text);
        }
      }
    }
  }
  if (violated === 0) expect(idea.unusual, label).toEqual([]);
  expect(idea.steps.length).toBeGreaterThanOrEqual(2);
  expect(idea.steps.at(-1)).toBe(data.zubereitung.glas);
  // Der Allergenfilter wird in checkFilter geprüft.
  expect(JSON.stringify(idea)).not.toMatch(/sicher|frei von|fachlich geprüft/i);
}

describe('Daten', () => {
  it('sind gültig: Rollen für alle Zutaten, belegt sind genau die 21 Zutaten der Rezepte', () => {
    expect(Object.keys(data.rollen)).toHaveLength(foods.length);
    expect(Object.keys(data.belegt)).toHaveLength(21);
    for (const entry of Object.values(data.belegt)) expect(entry.quelle).toBe('rezepte');
  });

  it('belegen jede Menge mit der kleinsten Menge aus den Rezepten', () => {
    expect(data.belegt['banane']?.menge).toBe(60);
    expect(data.belegt['mango']?.menge).toBe(70);
    expect(data.belegt['vollmilch-3-5']?.menge).toBe(250);
  });

  it('lehnen eine fehlende Rolle ab', () => {
    expect(withClone((copy) => delete copy.rollen['banane']).ok).toBe(false);
  });
  it('lehnen eine erfundene Menge ab', () => {
    expect(withClone((copy) => (copy.belegt['mango'].menge = 100)).ok).toBe(false);
  });
  it('lehnen eine belegte Zutat ohne Beleg ab', () => {
    expect(withClone((copy) => delete copy.belegt['honig']).ok).toBe(false);
  });
  it('lehnen eine amtliche Quelle ohne Link und Abrufdatum ab', () => {
    const result = withClone((copy) => (copy.belegt['ingwer'] = { quelle: 'amtlich', menge: 5, einheit: 'g', url: 'http://example.org', abruf: 'gestern' }));
    expect(result.ok).toBe(false);
  });
  it('akzeptieren eine amtliche Quelle mit Link und Datum', () => {
    const result = withClone(
      (copy) => (copy.belegt['ingwer'] = { quelle: 'amtlich', menge: 5, einheit: 'g', url: 'https://www.bfr.bund.de/x', abruf: '2026-12-17' }),
    );
    expect(result.ok).toBe(true);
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
    expect(run()).toEqual({ ideas: [], excluded: 0, problems: [{ code: 'keine-auswahl' }] });
  });

  it('stecken in jeder Idee bei jeder Richtung und jeder gewählten Zutat', () => {
    const input = { directions: ['schokoladig'] as Direction[], chosen: ['banane'] };
    const result = run(input);
    expect(result.ideas.length).toBeGreaterThan(0);
    for (const idea of result.ideas) checkIdea(idea, input, idea.key);
  });

  it('markieren Ergänztes mit „kommt dazu“ und Gewähltes nicht', () => {
    const [idea] = run({ chosen: ['mango'] }).ideas;
    expect(idea?.ingredients.find((entry) => entry.foodId === 'mango')?.added).toBe(false);
    expect(idea?.ingredients.find((entry) => entry.foodId === data.fluessigkeit.zutat)?.added).toBe(true);
  });

  it('geben bei gleicher Eingabe gleiche Ideen in gleicher Reihenfolge', () => {
    const input = { directions: ['nussig', 'cremig'] as Direction[] };
    expect(run(input)).toEqual(run(input));
    expect(run({ ...input, directions: ['cremig', 'nussig'] })).toEqual(run(input));
  });

  it('haben nie doppelte Ideen', () => {
    const { ideas } = run({ directions: ['fruchtig'] });
    expect(new Set(ideas.map((idea) => idea.key)).size).toBe(ideas.length);
  });

  it('nennen für nicht belegte Richtungen eine Meldung statt zu schätzen', () => {
    for (const direction of ['frisch', 'kaffee', 'gruen'] as const) {
      expect(run({ directions: [direction] })).toEqual({
        ideas: [],
        excluded: 0,
        problems: [{ code: 'richtung-nicht-belegt', directions: [direction] }],
      });
    }
  });

  it('erlauben die nicht belegte Richtung, wenn die Zutat selbst gewählt ist', () => {
    const input = { directions: ['gruen'] as Direction[], chosen: ['spinat'] };
    const { ideas } = run(input);
    expect(ideas.length).toBeGreaterThan(0);
    for (const idea of ideas) checkIdea(idea, input, idea.key);
  });

  it('geben gewählten, nicht belegten Zutaten eine Menge „nach Geschmack“', () => {
    const [idea] = run({ chosen: ['spinat'] }).ideas;
    const spinach = idea?.ingredients.find((entry) => entry.foodId === 'spinat');
    expect(spinach).toMatchObject({ amount: food('spinat').mixer!.step, evidenced: false, added: false });
    expect(idea?.steps.join(' ')).toContain('Spinat');
    expect(idea?.steps.join(' ')).toContain('keine belegte Menge');
  });

  it('weisen bei unpassender gewählter Zutat auf die ungewöhnliche Kombination hin, statt sie wegzulassen', () => {
    const input = { chosen: ['ananas'] };
    const { ideas } = run(input);
    expect(ideas.length).toBeGreaterThan(0);
    expect(ideas.some((idea) => idea.unusual.length > 0)).toBe(true);
    for (const idea of ideas) {
      expect(idea.ingredients.some((entry) => entry.foodId === 'ananas')).toBe(true);
      checkIdea(idea, input, idea.key);
    }
  });

  it('schlägt nie selbst eine Zutat mit Regelverstoß vor', () => {
    for (const idea of run({ directions: ['schokoladig', 'tropisch'] }).ideas) expect(idea.unusual).toEqual([]);
  });

  it('nimmt eigene Zutaten nur, wenn sie gewählt sind', () => {
    const own: Food = { ...food('banane'), id: 'eigen:x1', name: { de: 'Meine Creme' }, custom: true };
    const withOwn = [...foods, own];
    expect(generateIdeas({ data, foods: withOwn, recipes, directions: ['cremig'], chosen: [], filter: [], filterReadable: true }).ideas.every(
      (idea) => !idea.ingredients.some((entry) => entry.foodId === 'eigen:x1'),
    )).toBe(true);
    const { ideas } = generateIdeas({ data, foods: withOwn, recipes, directions: [], chosen: ['eigen:x1'], filter: [], filterReadable: true });
    expect(ideas.length).toBeGreaterThan(0);
    expect(ideas[0]?.ingredients.find((entry) => entry.foodId === 'eigen:x1')).toMatchObject({ evidenced: false, added: false });
  });

  it('melden unbekannte gewählte Zutaten', () => {
    expect(run({ chosen: ['eigen:weg'] }).problems).toEqual([{ code: 'unbekannte-zutat', ids: ['eigen:weg'] }]);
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
    for (const idea of run({ directions: ['cremig'], without: ['milch'] }).ideas) {
      for (const entry of idea.ingredients) expect(food(entry.foodId).allergens.contains).not.toContain('milch');
    }
  });
  it('schlägt eine Richtung nicht vor, wenn „ohne“ sie ausschließt, und sagt es', () => {
    expect(run({ directions: ['nussig'], without: ['nüsse'] })).toEqual({
      ideas: [],
      excluded: 0,
      problems: [{ code: 'richtung-ausgeschlossen', directions: ['nussig'] }],
    });
    expect(run({ directions: ['schokoladig'], without: ['kakao'] }).problems[0]?.code).toBe('richtung-ausgeschlossen');
  });
  it('nimmt eine gewählte Zutat nicht, die ausgeschlossen ist', () => {
    expect(run({ chosen: ['honig'], without: ['honig'] })).toEqual({
      ideas: [],
      excluded: 0,
      problems: [{ code: 'gewaehlt-ausgeschlossen', ids: ['honig'] }],
    });
  });
});

describe('Seiten', () => {
  const list = [1, 2, 3, 4, 5, 6, 7];
  it('zeigen höchstens drei und erst alle verschiedenen, dann von vorn', () => {
    expect(ideasPage(list, 0)).toEqual([1, 2, 3]);
    expect(ideasPage(list, 1)).toEqual([4, 5, 6]);
    expect(ideasPage(list, 2)).toEqual([7, 1, 2]);
    expect(pageCount(list.length)).toBe(3);
  });
  it('erzwingen keine drei, wenn es weniger gibt', () => {
    expect(ideasPage([1, 2], 0)).toEqual([1, 2]);
    expect([...ideasPage([1, 2], 5)].sort()).toEqual([1, 2]);
    expect(ideasPage([1], 3)).toEqual([1]);
    expect(ideasPage([], 0)).toEqual([]);
  });
  it('zeigen nie dieselbe Idee zweimal auf einer Seite', () => {
    for (let count = 1; count <= 10; count += 1) {
      const items = Array.from({ length: count }, (_, index) => index);
      for (let page = 0; page < 12; page += 1) {
        const shown = ideasPage(items, page);
        expect(new Set(shown).size).toBe(shown.length);
        expect(shown.length).toBeLessThanOrEqual(PAGE_SIZE);
      }
    }
  });
});

describe('Flüssigkeit passt sich an', () => {
  it('bleibt bei 250 ml, solange die übrigen Zutaten nicht zu viel sind', () => {
    const { ideas } = run({ directions: ['schokoladig'] });
    expect(ideas[0]?.ingredients.find((entry) => entry.foodId === 'vollmilch-3-5')?.amount).toBe(250);
  });
  it('sinkt auf die Schrittweite der Milch, wenn viel anderes dabei ist, und die Gesamtmenge bleibt unter dem Höchstwert der Rezepte', () => {
    const chosen = ['banane', 'avocado', 'datteln', 'haferflocken', 'honig', 'schlagsahne-30'];
    const { ideas } = run({ chosen });
    expect(ideas.length).toBeGreaterThan(0);
    for (const idea of ideas) {
      checkIdea(idea, { chosen }, idea.key);
      expect(idea.ingredients.find((entry) => entry.foodId === 'vollmilch-3-5')!.amount % 50).toBe(0);
    }
    expect(ideas.some((idea) => idea.ingredients.find((entry) => entry.foodId === 'vollmilch-3-5')!.amount < 250)).toBe(true);
  });
  it('gibt keine Idee, wenn weniger als die Mindestmenge Flüssigkeit bliebe, und sagt es', () => {
    const chosen = ['banane', 'avocado', 'mango', 'beeren', 'datteln', 'haferflocken', 'walnuesse', 'erdnussmus', 'honig'];
    expect(run({ chosen })).toEqual({ ideas: [], excluded: 0, problems: [{ code: 'zu-viele-zutaten' }] });
  });
  it('lässt die Milch weg, wenn eine andere Flüssigkeit gewählt ist', () => {
    const { ideas } = run({ chosen: ['haferdrink'] });
    expect(ideas.length).toBeGreaterThan(0);
    for (const idea of ideas) expect(idea.ingredients.map((entry) => entry.foodId)).not.toContain('vollmilch-3-5');
  });
});

describe('Allergenfilter hat Vorrang', () => {
  const blockedIn = (idea: Idea, filter: (typeof EU_GROUPS)[number][]) => {
    const { foods: used, incomplete } = ingredientFoods(idea.ingredients, foods);
    return statusLevel(filterStatus(used, filter, incomplete)) !== null;
  };

  it('zeigt bei nicht lesbarem Filter keine Idee', () => {
    expect(run({ directions: ['nussig'], filterReadable: false })).toEqual({ ideas: [], excluded: 0, problems: [{ code: 'filter-defekt' }] });
  });

  it.each(EU_GROUPS)('lässt bei Filter %s keine Idee durch, die ihn trifft (enthält, Spuren, unbekannt)', (group) => {
    for (const direction of DIRECTIONS) {
      const result = run({ directions: [direction], filter: [group] });
      for (const idea of result.ideas) expect(blockedIn(idea, [group]), `${direction} ${group} ${idea.key}`).toBe(false);
      if (result.ideas.length === 0 && result.problems.length === 0) throw new Error('Leeres Ergebnis ohne Grund');
    }
  });

  it('zählt Ausgeschlossenes und nennt den Grund, wenn nichts bleibt', () => {
    const result = run({ directions: ['cremig'], filter: ['milch'] });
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

  it.each(DIRECTIONS)('Richtung %s einzeln: keine Regel verletzt, Richtung in jeder Idee', (direction) => {
    const input = { directions: [direction] };
    const result = run(input);
    expect(result.ideas.length > 0 || result.problems.length > 0).toBe(true);
    for (const idea of result.ideas) checkIdea(idea, input, `${direction} ${idea.key}`);
  });

  it('alle Richtungspaare: jede Idee hält beide Richtungen und alle Regeln, sonst gibt es eine Meldung', () => {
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

  it('jede der 134 Zutaten einzeln gewählt: steckt in jeder Idee, Regeln und Grenzen halten', () => {
    for (const entry of foods) {
      const input = { chosen: [entry.id] };
      const result = run(input);
      expect(result.ideas.length > 0 || result.problems.length > 0, entry.id).toBe(true);
      for (const idea of result.ideas) checkIdea(idea, input, `${entry.id} ${idea.key}`);
    }
  });

  it('jede Zutat mit jeder Richtung und jedem der 14 Filter: nie eine gesperrte Zutat', () => {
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

  it('keine Idee nennt Mengen für nicht belegte Zutaten als belegt', () => {
    for (const entry of foods) {
      for (const idea of run({ chosen: [entry.id] }).ideas) {
        for (const item of idea.ingredients) expect(item.evidenced).toBe(data.belegt[item.foodId] !== undefined);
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
    expect(
      withClone((copy) => (copy.belegt['ingwer'] = { quelle: 'amtlich', menge: 5, einheit: 'g', url: usda, abruf: '2026-12-17' })).ok,
    ).toBe(false);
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

describe('Richtungen ohne eigene Zutat', () => {
  it('werden aus den Daten abgeleitet: Frisch, Kaffee und Grün', () => {
    expect(unavailableDirections(data, foods)).toEqual(['frisch', 'kaffee', 'gruen']);
  });
  it('jede nicht gesperrte Richtung liefert Ideen, jede gesperrte keine', () => {
    const locked = unavailableDirections(data, foods);
    for (const direction of DIRECTIONS) {
      const result = run({ directions: [direction] });
      if (locked.includes(direction)) {
        expect(result.ideas, direction).toHaveLength(0);
        expect(result.problems[0]?.code).toBe('richtung-nicht-belegt');
      } else expect(result.ideas.length, direction).toBeGreaterThan(0);
    }
  });
  it('die gesperrte Richtung wird frei, sobald eine belegte Zutat die Rolle hat', () => {
    const open: GeneratorData = { ...data, belegt: { ...data.belegt, 'kaffee-aufgebrueht': { quelle: 'amtlich', menge: 50, einheit: 'g', url: 'https://www.bfr.bund.de/x', abruf: '2026-12-17' } } };
    expect(unavailableDirections(open, foods)).toEqual(['frisch', 'gruen']);
  });
});

describe('Texte', () => {
  it('der Hinweis zur Anzeige der Ideen sagt nicht „sicher“ oder „frei von“', () => {
    expect(JSON.stringify(data.zubereitung) + JSON.stringify(data.fluessigkeit) + JSON.stringify(data.koffein)).not.toMatch(/sicher|frei von/i);
    expect(typeof texte).toBe('object');
  });
});
