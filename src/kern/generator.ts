/**
 * Shake-Ideen aus festen Vorlagen (src/inhalte/vorlagen.json), ohne KI und ohne Zufall: gleiche Eingabe
 * ergibt gleiche Ideen in gleicher Reihenfolge. Nichts davon ist erprobt oder fachlich geprüft.
 *
 * Die App setzt keine Ideen mehr selbst zusammen. Jede Idee ist eine Vorlage mit festen Mengen, höchstens
 * mit einem Austausch. Gewählte Richtungen, „ohne …“, Allergenfilter und Vorlieben wählen aus, welche
 * Vorlagen gezeigt werden und in welcher Reihenfolge. Der Allergenfilter hat Vorrang. Eigene Zutaten
 * kommen in keiner Vorlage vor.
 */
import { filterStatus, ingredientFoods, isBlocked, statusLevel } from './allergenfilter';
import { ALLERGENS, FOOD_TAGS, type Allergen, type EuGroup, type Food, type FoodTag } from './lebensmittel';
import { createChecks, isObject, type Obj, type ParseResult } from './pruefen';

export const ROLES = [
  'fluessig', 'saft', 'basis', 'cremig', 'eis', 'frucht', 'tropisch', 'beere', 'trockenfrucht', 'gemuese', 'gruen',
  'nuss', 'mus', 'samen', 'getreide', 'suess', 'sauer', 'fett', 'gewuerz', 'kraut', 'schoko', 'kaffee', 'tee', 'frisch',
] as const;
export const DIRECTIONS = ['schokoladig', 'fruchtig', 'beerig', 'tropisch', 'nussig', 'cremig', 'frisch', 'kaffee', 'gruen'] as const;
export type Role = (typeof ROLES)[number];
export type Direction = (typeof DIRECTIONS)[number];

/** Seitenweise höchstens so viele Ideen. */
export const PAGE_SIZE = 3;

export interface Side {
  rollen?: Role[];
  zutaten?: string[];
  allergene?: Allergen[];
  tags?: FoodTag[];
  ausser?: string[];
}
export interface Rule {
  id: string;
  text: string;
  a: Side;
  b: Side;
}
export interface GeneratorData {
  rollen: Record<string, Role[]>;
  richtungen: Record<Direction, { name: string; rollen: Role[]; woerter: string[] }>;
  ausschlussWoerter: Record<string, Side>;
  regeln: Rule[];
  grenzen: Record<string, { hoechstens: number; einheit: 'g' | 'ml'; quelle: string }>;
  koffein: { werte: Record<string, { mgJe100: number; quelle: string; url: string; abruf: string }>; hinweis: string };
  zubereitung: {
    einweichen: string;
    einweichenTrocken: string;
    moehre: string;
    abkuehlen: string;
    mixen1: string;
    mixen2: string;
    bitter: { zutaten: string[]; text: string };
    glas: string;
    quelle: string;
  };
}

/* ------------------------------------------------------------------ Daten prüfen */

const SIDE_KEYS = ['rollen', 'zutaten', 'allergene', 'tags', 'ausser'];

export function parseGeneratorData(input: unknown, foods: readonly Food[]): ParseResult<GeneratorData> {
  const errors: string[] = [];
  if (!isObject(input)) return { ok: false, errors: ['Wurzel: Objekt erwartet'] };
  if (input.schemaVersion !== 1) errors.push('schemaVersion: 1 erwartet');
  const { text, oneOf, positive } = createChecks(errors);
  const foodIds = new Set(foods.map((food) => food.id));
  const obj = (value: unknown, path: string): Obj => {
    if (isObject(value)) return value;
    errors.push(`${path}: Objekt erwartet`);
    return {};
  };
  const list = <T>(value: unknown, path: string, one: (item: unknown, itemPath: string) => T, nonEmpty = false): T[] => {
    if (!Array.isArray(value) || (nonEmpty && value.length === 0)) {
      errors.push(`${path}: ${nonEmpty ? 'nicht leere ' : ''}Liste erwartet`);
      return [];
    }
    return value.map((item, index) => one(item, `${path}[${index}]`));
  };
  const foodId = (value: unknown, path: string): string => {
    const id = text(value, path);
    if (id && !foodIds.has(id)) errors.push(`${path}: unbekannte Zutat „${id}“`);
    return id;
  };
  const side = (value: unknown, path: string): Side => {
    const entry = obj(value, path);
    for (const key of Object.keys(entry)) if (!SIDE_KEYS.includes(key)) errors.push(`${path}.${key}: unbekanntes Feld`);
    const result: Side = {};
    if (entry.rollen !== undefined) result.rollen = list(entry.rollen, `${path}.rollen`, (item, p) => oneOf(item, ROLES, p), true);
    if (entry.zutaten !== undefined) result.zutaten = list(entry.zutaten, `${path}.zutaten`, foodId, true);
    if (entry.allergene !== undefined) result.allergene = list(entry.allergene, `${path}.allergene`, (item, p) => oneOf(item, ALLERGENS, p), true);
    if (entry.tags !== undefined) result.tags = list(entry.tags, `${path}.tags`, (item, p) => oneOf(item, FOOD_TAGS, p), true);
    if (entry.ausser !== undefined) result.ausser = list(entry.ausser, `${path}.ausser`, foodId, true);
    if (!result.rollen && !result.zutaten && !result.allergene && !result.tags) errors.push(`${path}: mindestens ein Merkmal erwartet`);
    return result;
  };

  const rolesIn = obj(input.rollen, 'rollen');
  const rollen: Record<string, Role[]> = {};
  for (const id of foodIds) rollen[id] = list(rolesIn[id], `rollen.${id}`, (item, p) => oneOf(item, ROLES, p), true);
  for (const id of Object.keys(rolesIn)) if (!foodIds.has(id)) errors.push(`rollen.${id}: unbekannte Zutat`);

  const dirIn = obj(input.richtungen, 'richtungen');
  const richtungen = {} as GeneratorData['richtungen'];
  for (const key of DIRECTIONS) {
    const entry = obj(dirIn[key], `richtungen.${key}`);
    richtungen[key] = {
      name: text(entry.name, `richtungen.${key}.name`),
      rollen: list(entry.rollen, `richtungen.${key}.rollen`, (item, p) => oneOf(item, ROLES, p), true),
      woerter: list(entry.woerter, `richtungen.${key}.woerter`, (item, p) => {
        const word = text(item, p);
        if (word !== word.toLowerCase()) errors.push(`${p}: Kleinbuchstaben erwartet`);
        return word;
      }, true),
    };
  }
  for (const key of Object.keys(dirIn)) if (!(DIRECTIONS as readonly string[]).includes(key)) errors.push(`richtungen.${key}: unbekannte Richtung`);

  const exIn = obj(input.ausschlussWoerter, 'ausschlussWoerter');
  const ausschlussWoerter: Record<string, Side> = {};
  for (const [word, value] of Object.entries(exIn)) {
    if (word !== word.toLowerCase()) errors.push(`ausschlussWoerter.${word}: Kleinbuchstaben erwartet`);
    ausschlussWoerter[word] = side(value, `ausschlussWoerter.${word}`);
  }

  const seen = new Set<string>();
  const regeln = list(input.regeln, 'regeln', (item, path): Rule => {
    const entry = obj(item, path);
    const id = text(entry.id, `${path}.id`);
    if (seen.has(id)) errors.push(`${path}.id: doppelt`);
    seen.add(id);
    return { id, text: text(entry.text, `${path}.text`), a: side(entry.a, `${path}.a`), b: side(entry.b, `${path}.b`) };
  });

  const limitIn = obj(input.grenzen, 'grenzen');
  const grenzen: GeneratorData['grenzen'] = {};
  for (const [id, value] of Object.entries(limitIn)) {
    const path = `grenzen.${id}`;
    const entry = obj(value, path);
    const food = foods.find((candidate) => candidate.id === id);
    if (!food?.mixer) errors.push(`${path}: Zutat unbekannt oder nicht im Mixer wählbar`);
    const einheit = oneOf(entry.einheit, ['g', 'ml'] as const, `${path}.einheit`);
    if (food?.mixer && einheit !== food.mixer.unit) errors.push(`${path}.einheit: Einheit des Mixers erwartet`);
    grenzen[id] = { hoechstens: positive(entry.hoechstens, `${path}.hoechstens`), einheit, quelle: text(entry.quelle, `${path}.quelle`) };
  }
  if ((grenzen['zimt-gemahlen']?.hoechstens ?? Infinity) > 1) errors.push('grenzen.zimt-gemahlen: höchstens 1 g erwartet');
  if ((grenzen['leinsamen-geschrotet']?.hoechstens ?? Infinity) > 15) errors.push('grenzen.leinsamen-geschrotet: höchstens 15 g erwartet');

  const caf = obj(input.koffein, 'koffein');
  const werteIn = obj(caf.werte, 'koffein.werte');
  const werte: GeneratorData['koffein']['werte'] = {};
  for (const [id, value] of Object.entries(werteIn)) {
    const path = `koffein.werte.${id}`;
    const entry = obj(value, path);
    const food = foods.find((candidate) => candidate.id === id);
    if (!food?.tags.includes('koffein')) errors.push(`${path}: Zutat mit Kennzeichen „koffein“ erwartet`);
    const mg = entry.mgJe100;
    if (typeof mg !== 'number' || !Number.isFinite(mg) || mg < 0) errors.push(`${path}.mgJe100: Zahl ab 0 erwartet`);
    const url = text(entry.url, `${path}.url`);
    // USDA FoodData Central ist nur für Koffeinwerte zugelassen.
    if (!/^https:\/\/(www\.)?(bfr\.bund\.de|efsa\.europa\.eu)\//.test(url) && !/^https:\/\/fdc\.nal\.usda\.gov\//.test(url)) {
      errors.push(`${path}.url: Link zu BfR, EFSA oder USDA FoodData Central erwartet`);
    }
    const abruf = text(entry.abruf, `${path}.abruf`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(abruf)) errors.push(`${path}.abruf: Datum JJJJ-MM-TT erwartet`);
    werte[id] = { mgJe100: typeof mg === 'number' ? mg : 0, quelle: text(entry.quelle, `${path}.quelle`), url, abruf };
  }

  const prep = obj(input.zubereitung, 'zubereitung');
  const bitterIn = obj(prep.bitter, 'zubereitung.bitter');
  const zubereitung = {
    einweichen: text(prep.einweichen, 'zubereitung.einweichen'),
    einweichenTrocken: text(prep.einweichenTrocken, 'zubereitung.einweichenTrocken'),
    moehre: text(prep.moehre, 'zubereitung.moehre'),
    abkuehlen: text(prep.abkuehlen, 'zubereitung.abkuehlen'),
    mixen1: text(prep.mixen1, 'zubereitung.mixen1'),
    mixen2: text(prep.mixen2, 'zubereitung.mixen2'),
    bitter: { zutaten: list(bitterIn.zutaten, 'zubereitung.bitter.zutaten', foodId, true), text: text(bitterIn.text, 'zubereitung.bitter.text') },
    glas: text(prep.glas, 'zubereitung.glas'),
    quelle: text(prep.quelle, 'zubereitung.quelle'),
  };
  if (!zubereitung.mixen1.includes('{liste}') || !zubereitung.mixen1.includes('{fluessig}')) errors.push('zubereitung.mixen1: {liste} und {fluessig} erwartet');
  if (!zubereitung.mixen2.includes('{liste}')) errors.push('zubereitung.mixen2: {liste} erwartet');
  if (!zubereitung.einweichenTrocken.includes('{liste}')) errors.push('zubereitung.einweichenTrocken: {liste} erwartet');

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      rollen, richtungen, ausschlussWoerter, regeln, grenzen,
      koffein: { werte, hinweis: text(caf.hinweis, 'koffein.hinweis') },
      zubereitung,
    },
  };
}

/* ------------------------------------------------------------------ Vorlagen */

export interface TemplateIngredient {
  foodId: string;
  /** In der Einheit der Zutat im Mixer (g, bei Vollmilch und Wasser ml). */
  amount: number;
}
export interface Template {
  nr: number;
  name: string;
  /** Der Abschnitt der Vorlagenliste. */
  direction: Direction;
  /** Die Vorlagenliste führt sie als „ohne Milch“; der Zusatz gehört nicht zum Namen. */
  noMilk: boolean;
  ingredients: TemplateIngredient[];
  /** Eine Zutat gegen eine andere mit eigener Menge tauschen. */
  swap?: { from: string; to: string; amount: number };
}
export interface TemplateData {
  templates: Template[];
  /** Gruppen von Vorlagen-Nummern, die nie auf derselben Seite stehen (nie gleichzeitig, Fast-Doppelungen). */
  apart: number[][];
}

export function parseTemplates(input: unknown, foods: readonly Food[]): ParseResult<TemplateData> {
  const errors: string[] = [];
  if (!isObject(input)) return { ok: false, errors: ['Wurzel: Objekt erwartet'] };
  if (input.schemaVersion !== 1) errors.push('schemaVersion: 1 erwartet');
  const { text, oneOf, positive } = createChecks(errors);
  const byId = new Map(foods.map((food) => [food.id, food]));
  const known = (value: unknown, path: string): string => {
    const id = text(value, path);
    if (id && !byId.get(id)?.mixer) errors.push(`${path}: Zutat „${id}“ unbekannt oder nicht im Mixer wählbar`);
    return id;
  };
  if (!Array.isArray(input.vorlagen) || input.vorlagen.length === 0) errors.push('vorlagen: nicht leere Liste erwartet');
  const numbers = new Set<number>();
  const templates = (Array.isArray(input.vorlagen) ? input.vorlagen : []).map((entry: unknown, index): Template => {
    const path = `vorlagen[${index}]`;
    if (!isObject(entry)) {
      errors.push(`${path}: Objekt erwartet`);
      return { nr: 0, name: '', direction: 'cremig', noMilk: false, ingredients: [] };
    }
    const nr = positive(entry.nr, `${path}.nr`);
    if (numbers.has(nr)) errors.push(`${path}.nr: ${nr} ist doppelt`);
    numbers.add(nr);
    const name = text(entry.name, `${path}.name`);
    if (/\(ohne Milch\)/i.test(name)) errors.push(`${path}.name: „(ohne Milch)“ gehört nicht zum Namen`);
    const ids = new Set<string>();
    const ingredients = (Array.isArray(entry.zutaten) ? entry.zutaten : []).map((item: unknown, at): TemplateIngredient => {
      const itemPath = `${path}.zutaten[${at}]`;
      const row = isObject(item) ? item : {};
      if (!isObject(item)) errors.push(`${itemPath}: Objekt erwartet`);
      const foodId = known(row.id, `${itemPath}.id`);
      if (ids.has(foodId)) errors.push(`${itemPath}.id: „${foodId}“ ist doppelt`);
      ids.add(foodId);
      return { foodId, amount: positive(row.menge, `${itemPath}.menge`) };
    });
    if (ingredients.length === 0) errors.push(`${path}.zutaten: nicht leere Liste erwartet`);
    let swap: Template['swap'];
    if (entry.austausch !== undefined) {
      const raw = isObject(entry.austausch) ? entry.austausch : {};
      if (!isObject(entry.austausch)) errors.push(`${path}.austausch: Objekt erwartet`);
      const from = text(raw.von, `${path}.austausch.von`);
      const to = known(raw.zu, `${path}.austausch.zu`);
      if (from && !ids.has(from)) errors.push(`${path}.austausch.von: „${from}“ steht nicht in den Zutaten`);
      if (to && ids.has(to)) errors.push(`${path}.austausch.zu: „${to}“ steht schon in den Zutaten`);
      swap = { from, to, amount: positive(raw.menge, `${path}.austausch.menge`) };
    }
    return {
      nr,
      name,
      direction: oneOf(entry.richtung, DIRECTIONS, `${path}.richtung`),
      noMilk: entry.ohneMilch === true,
      ingredients,
      ...(swap ? { swap } : {}),
    };
  });
  const apart: number[][] = [];
  for (const key of ['nieGleichzeitig', 'fastDoppelt'] as const) {
    const groups = input[key];
    if (!Array.isArray(groups)) {
      errors.push(`${key}: Liste erwartet`);
      continue;
    }
    groups.forEach((group: unknown, index) => {
      const path = `${key}[${index}]`;
      if (!Array.isArray(group) || group.length < 2 || !group.every((nr) => typeof nr === 'number' && numbers.has(nr))) {
        errors.push(`${path}: Liste von mindestens zwei bekannten Vorlagen-Nummern erwartet`);
        return;
      }
      apart.push([...group]);
    });
  }
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, data: { templates, apart } };
}

/* ------------------------------------------------------------------ Wunschtext */

export interface Wish {
  directions: Direction[];
  /** Wörter nach „ohne“, die die Liste kennt (klein geschrieben). */
  without: string[];
  /** Wörter, die weder Richtung noch Ausschluss sind. */
  unknown: string[];
}

/** Liest „schokoladig und nussig ohne Honig, Zucker“. „ohne …“ gilt bis „mit“, „aber“ oder eine Richtung. */
export function parseWish(input: string, data: GeneratorData): Wish {
  const directions = new Set<Direction>();
  const without: string[] = [];
  const unknown: string[] = [];
  let open = false;
  const direction = (token: string) => DIRECTIONS.find((key) => data.richtungen[key].woerter.some((word) => token.includes(word)));
  for (const token of input.toLowerCase().split(/[\s,;.]+/).filter(Boolean)) {
    if (['ohne', 'kein', 'keine', 'keinen', 'keiner'].includes(token)) open = true;
    else if (['mit', 'aber', 'dafür'].includes(token)) open = false;
    else if (['und', 'oder', 'sowie', 'auch', 'bitte', 'ein', 'eine', 'einen', 'mal', 'etwas', 'was'].includes(token)) continue;
    else if (open && data.ausschlussWoerter[token]) without.push(token);
    else {
      const found = direction(token);
      if (found) {
        directions.add(found);
        open = false;
      } else unknown.push(token);
    }
  }
  return {
    directions: DIRECTIONS.filter((key) => directions.has(key)),
    without: [...new Set(without)],
    unknown: [...new Set(unknown)],
  };
}

/* ------------------------------------------------------------------ Ideen */

export type ProblemCode =
  | 'filter-defekt'
  | 'vorlieben-defekt'
  | 'keine-auswahl'
  | 'unbekannte-zutat'
  /** Keine Vorlage enthält alle gewählten Zutaten (auch eigene). `ids`: die gewählten Zutaten. */
  | 'keine-vorlage'
  /** Keine Vorlage passt zu den gewählten Richtungen. */
  | 'keine-vorlage-richtung'
  | 'richtung-ausgeschlossen'
  | 'gewaehlt-ausgeschlossen'
  | 'gewaehlt-nicht-vorschlagen'
  | 'richtung-nicht-vorschlagen'
  | 'alle-ausgeschlossen';
export interface Problem {
  code: ProblemCode;
  directions?: Direction[];
  ids?: string[];
}
export interface IdeaIngredient {
  foodId: string;
  amount: number;
  unit: 'g' | 'ml';
}
export interface Idea {
  /** Nummer der Vorlage, bei der Variante mit Austausch mit „b“. */
  key: string;
  nr: number;
  name: string;
  /** Der Abschnitt der Vorlage. */
  direction: Direction;
  /** true: Die Idee zeigt den Austausch statt der Grundform. */
  swapped: boolean;
  ingredients: IdeaIngredient[];
  steps: string[];
}
export interface GeneratorInput {
  data: GeneratorData;
  templates: TemplateData;
  foods: readonly Food[];
  directions: readonly Direction[];
  chosen: readonly string[];
  /** Ausschluss-Wörter aus parseWish (Schlüssel von `ausschlussWoerter`). */
  without?: readonly string[];
  filter: readonly EuGroup[];
  filterReadable: boolean;
  /**
   * Geschmacksvorlieben (Zutaten-IDs). „Nicht vorschlagen“ kommt in keiner Idee vor; „Mag ich“ stellt Ideen
   * mit diesen Zutaten nach vorn. Das ist keine Allergieangabe: Der Filter gilt davor.
   */
  prefs?: { magich: readonly string[]; nichtVorschlagen: readonly string[] };
  /** false: Die gespeicherten Vorlieben sind nicht lesbar; dann gibt es keine Ideen, statt sie still zu übergehen. */
  prefsReadable?: boolean;
}
export interface GeneratorResult {
  /** Alle verschiedenen Ideen in der Reihenfolge der Seiten (`pages.flat()`). */
  ideas: Idea[];
  /** Seiten zu höchstens drei Ideen; Fast-Doppelungen stehen nie auf derselben Seite. */
  pages: Idea[][];
  /** Ideen, die der Allergenfilter ausschließt. */
  excluded: number;
  problems: Problem[];
}

const joinDe = (names: readonly string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}`);

function sideMatches(side: Side, food: Food, roles: readonly Role[]): boolean {
  if (side.ausser?.includes(food.id)) return false;
  return (
    (side.rollen?.some((role) => roles.includes(role)) ?? false) ||
    (side.zutaten?.includes(food.id) ?? false) ||
    (side.allergene?.some((kind) => food.allergens.contains.includes(kind) || food.allergens.mayContain.includes(kind)) ?? false) ||
    (side.tags?.some((tag) => food.tags.includes(tag)) ?? false)
  );
}

/** Die Zutaten einer Vorlage in der gezeigten Form: Grundform oder mit Austausch (an derselben Stelle). */
export function templateIngredients(template: Template, swapped: boolean): TemplateIngredient[] {
  const swap = template.swap;
  if (!swapped || !swap) return template.ingredients;
  return template.ingredients.map((entry) => (entry.foodId === swap.from ? { foodId: swap.to, amount: swap.amount } : entry));
}

/** Seiten zu höchstens drei Ideen; `apart`: Nummern, die nie auf derselben Seite stehen. Die Reihenfolge bleibt erhalten. */
export function paginate<T extends { nr: number }>(ideas: readonly T[], apart: readonly (readonly number[])[]): T[][] {
  const clash = (a: number, b: number) => a !== b && apart.some((group) => group.includes(a) && group.includes(b));
  const pages: T[][] = [];
  let rest = [...ideas];
  while (rest.length > 0) {
    const page: T[] = [];
    const later: T[] = [];
    for (const idea of rest) {
      if (page.length < PAGE_SIZE && !page.some((other) => clash(other.nr, idea.nr))) page.push(idea);
      else later.push(idea);
    }
    pages.push(page);
    rest = later;
  }
  return pages;
}

/** Eine Seite; nach der letzten beginnt es von vorn. */
export function ideasPage<T>(pages: readonly (readonly T[])[], page: number): T[] {
  if (pages.length === 0) return [];
  return [...(pages[Math.max(0, Math.floor(page)) % pages.length] as readonly T[])];
}

/** Wie viele Seiten es gibt, bis sich die Ideen wiederholen. */
export const pageCount = (pages: readonly unknown[]) => pages.length;

/** Menge „eine Schrittweite“ für gewählte Zutaten ohne Vorlage („Im Mixer mischen“). */
export function startAmounts(ids: readonly string[], foods: readonly Food[]): { foodId: string; amount: number }[] {
  return ids.flatMap((id) => {
    const mixer = foods.find((food) => food.id === id)?.mixer;
    return mixer ? [{ foodId: id, amount: Math.min(mixer.step, mixer.max) }] : [];
  });
}

export function generateIdeas(input: GeneratorInput): GeneratorResult {
  const { data, foods, filter } = input;
  const none = (...problems: Problem[]): GeneratorResult => ({ ideas: [], pages: [], excluded: 0, problems });
  if (!input.filterReadable) return none({ code: 'filter-defekt' });
  if (input.prefsReadable === false) return none({ code: 'vorlieben-defekt' });
  const directions = DIRECTIONS.filter((key) => input.directions.includes(key));
  const chosen = [...new Set(input.chosen)];
  if (directions.length === 0 && chosen.length === 0) return none({ code: 'keine-auswahl' });

  const byId = new Map(foods.map((food) => [food.id, food]));
  const unknown = chosen.filter((id) => !byId.get(id)?.mixer);
  if (unknown.length > 0) return none({ code: 'unbekannte-zutat', ids: unknown });

  const rolesOf = (id: string): readonly Role[] => data.rollen[id] ?? [];
  const withoutSides = (input.without ?? []).flatMap((word) => data.ausschlussWoerter[word] ?? []);
  const isWithout = (id: string) => {
    const food = byId.get(id);
    return food !== undefined && withoutSides.some((side) => sideMatches(side, food, rolesOf(id)));
  };
  const blockedChosen = chosen.filter(isWithout);
  if (blockedChosen.length > 0) return none({ code: 'gewaehlt-ausgeschlossen', ids: blockedChosen });

  // Eine selbst gewählte Zutat, die auf „Nicht vorschlagen“ steht: sagen, nicht still ändern.
  const disliked = new Set(input.prefs?.nichtVorschlagen ?? []);
  const blockedByTaste = chosen.filter((id) => disliked.has(id));
  if (blockedByTaste.length > 0) return none({ code: 'gewaehlt-nicht-vorschlagen', ids: blockedByTaste });
  const liked = new Set(input.prefs?.magich ?? []);

  // Der Allergenfilter hat Vorrang, auch vor einer gewählten Zutat.
  if (chosen.some((id) => isBlocked(byId.get(id) as Food, filter))) return none({ code: 'alle-ausgeschlossen' });

  interface Variant {
    template: Template;
    swapped: boolean;
    ingredients: IdeaIngredient[];
  }
  const variantsOf = (template: Template): Variant[] =>
    (template.swap ? [false, true] : [false]).flatMap((swapped) => {
      const rows = templateIngredients(template, swapped).flatMap(({ foodId, amount }) => {
        const mixer = byId.get(foodId)?.mixer;
        return mixer ? [{ foodId, amount, unit: mixer.unit }] : [];
      });
      return rows.length === template.ingredients.length ? [{ template, swapped, ingredients: rows }] : [];
    });

  const fitsChoice = ({ template, ingredients }: Variant): boolean => {
    const ids = ingredients.map((entry) => entry.foodId);
    return (
      chosen.every((id) => ids.includes(id)) &&
      directions.every(
        (direction) =>
          template.direction === direction || ids.some((id) => rolesOf(id).some((role) => data.richtungen[direction].rollen.includes(role))),
      )
    );
  };
  const fitsWithout = ({ ingredients }: Variant) => !ingredients.some((entry) => isWithout(entry.foodId));
  const fitsTaste = ({ ingredients }: Variant) => !ingredients.some((entry) => disliked.has(entry.foodId));
  const fitsFilter = ({ ingredients }: Variant): boolean => {
    const { foods: found, incomplete } = ingredientFoods(ingredients, foods);
    return statusLevel(filterStatus(found, filter, incomplete)) === null;
  };

  // Stufe für Stufe, damit ein leeres Ergebnis seinen Grund nennen kann.
  const steps = [fitsChoice, fitsWithout, fitsTaste, fitsFilter];
  const counts = [0, 0, 0, 0];
  const picked: Variant[] = [];
  for (const template of input.templates.templates) {
    const variants = variantsOf(template);
    steps.forEach((_, level) => {
      if (variants.some((variant) => steps.slice(0, level + 1).every((check) => check(variant)))) counts[level] = (counts[level] ?? 0) + 1;
    });
    // Je Vorlage höchstens eine Variante: die Grundform, wenn sie erlaubt ist und die Wahl erfüllt, sonst der Austausch.
    const found = variants.find((variant) => steps.every((check) => check(variant)));
    if (found) picked.push(found);
  }

  const problems: Problem[] = [];
  const reason = (code: ProblemCode, extra: Partial<Problem> = {}) => problems.push({ code, ...extra });
  const excluded = (counts[2] ?? 0) - (counts[3] ?? 0);
  if ((counts[0] ?? 0) === 0) {
    if (chosen.length > 0) reason('keine-vorlage', { ids: chosen });
    else reason('keine-vorlage-richtung', { directions });
  } else if ((counts[1] ?? 0) === 0) reason('richtung-ausgeschlossen', { directions });
  else if ((counts[2] ?? 0) === 0) reason('richtung-nicht-vorschlagen', { directions });
  else if (picked.length === 0) reason('alle-ausgeschlossen');
  if (problems.length > 0) return { ideas: [], pages: [], excluded: problems[0]?.code === 'alle-ausgeschlossen' ? excluded : 0, problems };

  // Reihenfolge: „Mag ich“ zuerst, dann Vorlagen aus dem gewählten Abschnitt; die Abschnitte wechseln sich ab.
  const sections = [...new Set(input.templates.templates.map((template) => template.direction))];
  const buckets = sections.map((section) => picked.filter(({ template }) => template.direction === section));
  const mixed: Variant[] = [];
  for (let round = 0; mixed.length < picked.length; round += 1) {
    for (const bucket of buckets) {
      const next = bucket[round];
      if (next) mixed.push(next);
    }
  }
  const tier = ({ template }: Variant) => (directions.length === 0 || directions.includes(template.direction) ? 0 : 1);
  const score = ({ ingredients }: Variant) => ingredients.filter(({ foodId }) => liked.has(foodId)).length;
  const ordered = mixed
    .map((variant, index) => ({ variant, index }))
    .sort((a, b) => score(b.variant) - score(a.variant) || tier(a.variant) - tier(b.variant) || a.index - b.index)
    .map(({ variant }) => variant);

  const ideas: Idea[] = ordered.map(({ template, swapped, ingredients }) => ({
    key: swapped ? `${template.nr}b` : String(template.nr),
    nr: template.nr,
    name: template.name,
    direction: template.direction,
    swapped,
    ingredients,
    steps: buildSteps(ingredients, data, byId, rolesOf),
  }));
  const pages = paginate(ideas, input.templates.apart);
  return { ideas: pages.flat(), pages, excluded, problems };
}

const LATE_ROLES: readonly Role[] = ['frucht', 'tropisch', 'beere', 'eis'];

function buildSteps(
  amounts: readonly { foodId: string }[],
  data: GeneratorData,
  byId: ReadonlyMap<string, Food>,
  rolesOf: (id: string) => readonly Role[],
): string[] {
  // Im Fließtext ohne Zusatz nach dem Komma („Mango, Fruchtfleisch“ → „Mango“), sonst zerfällt die Aufzählung.
  const name = (id: string) => (byId.get(id)?.name.de ?? id).split(', ')[0] as string;
  const prep = data.zubereitung;
  const ids = amounts.map(({ foodId }) => foodId);
  const liquids = ids.filter((id) => rolesOf(id).includes('fluessig'));
  const solids = ids.filter((id) => !liquids.includes(id));
  const late = solids.filter((id) => id === 'eiswuerfel' || rolesOf(id).some((role) => LATE_ROLES.includes(role)));
  const early = solids.filter((id) => !late.includes(id));
  const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
  const steps: string[] = [];
  if (ids.includes('datteln')) steps.push(prep.einweichen);
  const otherDried = ids.filter((id) => id !== 'datteln' && rolesOf(id).includes('trockenfrucht'));
  if (otherDried.length > 0) steps.push(fill(prep.einweichenTrocken, { liste: joinDe(otherDried.map(name)) }));
  if (ids.includes('moehre')) steps.push(prep.moehre);
  if (ids.some((id) => rolesOf(id).some((role) => role === 'kaffee' || role === 'tee'))) steps.push(prep.abkuehlen);
  const fluessig = joinDe(liquids.map(name));
  if (early.length > 0 && late.length > 0) {
    steps.push(fill(prep.mixen1, { liste: joinDe(early.map(name)), fluessig }), fill(prep.mixen2, { liste: joinDe(late.map(name)) }));
  } else if (solids.length > 0) {
    steps.push(fill(prep.mixen1, { liste: joinDe((early.length > 0 ? early : late).map(name)), fluessig }));
  }
  if (ids.some((id) => prep.bitter.zutaten.includes(id))) steps.push(prep.bitter.text);
  steps.push(prep.glas);
  return steps;
}

/* ------------------------------------------------------------------ Koffein */

export type CaffeineResult =
  | { status: 'keine' }
  | { status: 'summe'; mg: number }
  | { status: 'unbekannt'; ids: string[] };

/** Zählt nur belegte Werte. Fehlt bei einer Zutat mit Koffein-Kennzeichen der Wert, ist die Summe unbekannt, nie 0. */
export function caffeine(ingredients: readonly { foodId: string; amount: number }[], foods: readonly Food[], data: GeneratorData): CaffeineResult {
  const tagged = ingredients.filter(({ foodId }) => foods.find((food) => food.id === foodId)?.tags.includes('koffein'));
  if (tagged.length === 0) return { status: 'keine' };
  const missing = tagged.filter(({ foodId }) => data.koffein.werte[foodId] === undefined).map(({ foodId }) => foodId);
  if (missing.length > 0) return { status: 'unbekannt', ids: missing };
  const mg = tagged.reduce((sum, { foodId, amount }) => sum + (amount / 100) * (data.koffein.werte[foodId]?.mgJe100 ?? 0), 0);
  return { status: 'summe', mg: Math.round(mg * 10) / 10 };
}
