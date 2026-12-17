/**
 * Automatische Shake-Ideen aus geprüften Daten (src/inhalte/generator.json), ohne KI und ohne Zufall:
 * gleiche Eingabe ergibt gleiche Ideen in gleicher Reihenfolge. Nichts davon ist fachlich geprüft.
 *
 * Selbst vorgeschlagen werden nur Zutaten, deren Menge und Zubereitung belegt sind (die 12 Rezepte oder
 * eine amtliche Quelle mit Link und Abrufdatum). Vom Nutzer gewählte Zutaten bleiben immer möglich;
 * für sie gibt es keine belegte Menge („nach Geschmack“). Der Allergenfilter hat Vorrang.
 */
import { filterStatus, ingredientFoods, statusLevel } from './allergenfilter';
import { ALLERGENS, FOOD_TAGS, type Allergen, type EuGroup, type Food, type FoodTag } from './lebensmittel';
import { createChecks, isObject, type Obj, type ParseResult } from './pruefen';
import type { Recipe } from './rezepte';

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
export interface Evidence {
  quelle: 'rezepte' | 'amtlich';
  menge: number;
  einheit: 'g' | 'ml';
  rezepte?: string[];
  url?: string;
  abruf?: string;
}
export interface GeneratorData {
  rollen: Record<string, Role[]>;
  richtungen: Record<Direction, { name: string; rollen: Role[]; woerter: string[] }>;
  ausschlussWoerter: Record<string, Side>;
  regeln: Rule[];
  grenzen: Record<string, { hoechstens: number; einheit: 'g' | 'ml'; quelle: string }>;
  fluessigkeit: { zutat: string; mindestens: number; regel: string };
  koffein: { werte: Record<string, { mgJe100: number; quelle: string; url: string; abruf: string }>; hinweis: string };
  ergaenzungen: string[][];
  belegt: Record<string, Evidence>;
  zubereitung: { einweichen: string; mixen1: string; mixen2: string; glas: string; ohneBeleg: string; quelle: string };
}

/* ------------------------------------------------------------------ Daten prüfen */

const SIDE_KEYS = ['rollen', 'zutaten', 'allergene', 'tags', 'ausser'];

export function parseGeneratorData(input: unknown, foods: readonly Food[], recipes: readonly Recipe[]): ParseResult<GeneratorData> {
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

  const belegtIn = obj(input.belegt, 'belegt');
  const belegt: Record<string, Evidence> = {};
  const fromRecipes = new Map<string, { min: number; unit: string; ids: string[] }>();
  for (const recipe of recipes) {
    for (const { foodId: id, amount, unit } of recipe.ingredients) {
      const entry = fromRecipes.get(id) ?? { min: amount, unit, ids: [] };
      entry.min = Math.min(entry.min, amount);
      entry.ids.push(recipe.id);
      fromRecipes.set(id, entry);
    }
  }
  for (const [id, value] of Object.entries(belegtIn)) {
    const path = `belegt.${id}`;
    const entry = obj(value, path);
    const food = foods.find((candidate) => candidate.id === id);
    if (!food?.mixer) {
      errors.push(`${path}: Zutat unbekannt oder nicht im Mixer wählbar`);
      continue;
    }
    const quelle = oneOf(entry.quelle, ['rezepte', 'amtlich'] as const, `${path}.quelle`);
    const einheit = oneOf(entry.einheit, ['g', 'ml'] as const, `${path}.einheit`);
    const menge = positive(entry.menge, `${path}.menge`);
    if (einheit !== food.mixer.unit) errors.push(`${path}.einheit: Einheit des Mixers (${food.mixer.unit}) erwartet`);
    if (quelle === 'rezepte') {
      const known = fromRecipes.get(id);
      if (!known || known.min !== menge || known.unit !== einheit) errors.push(`${path}: Menge weicht von den Rezepten ab`);
      const ids = list(entry.rezepte, `${path}.rezepte`, text, true);
      if (known && JSON.stringify(ids) !== JSON.stringify(known.ids)) errors.push(`${path}.rezepte: weicht von den Rezepten ab`);
      belegt[id] = { quelle, menge, einheit, rezepte: ids };
    } else {
      const url = text(entry.url, `${path}.url`);
      const abruf = text(entry.abruf, `${path}.abruf`);
      if (!/^https:\/\/(www\.)?(bfr\.bund\.de|efsa\.europa\.eu)\//.test(url)) errors.push(`${path}.url: Link zu BfR oder EFSA erwartet`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(abruf)) errors.push(`${path}.abruf: Datum JJJJ-MM-TT erwartet`);
      belegt[id] = { quelle, menge, einheit, url, abruf };
    }
  }
  for (const id of fromRecipes.keys()) if (!belegt[id]) errors.push(`belegt.${id}: Zutat der Rezepte fehlt`);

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

  const liquid = obj(input.fluessigkeit, 'fluessigkeit');
  const fluessigkeit = {
    zutat: foodId(liquid.zutat, 'fluessigkeit.zutat'),
    mindestens: positive(liquid.mindestens, 'fluessigkeit.mindestens'),
    regel: text(liquid.regel, 'fluessigkeit.regel'),
  };
  if (fluessigkeit.zutat && !belegt[fluessigkeit.zutat]) errors.push('fluessigkeit.zutat: belegte Zutat erwartet');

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
    // USDA FoodData Central ist nur für Koffeinwerte zugelassen (Mengen unter „belegt“ bleiben bei BfR und EFSA).
    if (!/^https:\/\/(www\.)?(bfr\.bund\.de|efsa\.europa\.eu)\//.test(url) && !/^https:\/\/fdc\.nal\.usda\.gov\//.test(url)) {
      errors.push(`${path}.url: Link zu BfR, EFSA oder USDA FoodData Central erwartet`);
    }
    const abruf = text(entry.abruf, `${path}.abruf`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(abruf)) errors.push(`${path}.abruf: Datum JJJJ-MM-TT erwartet`);
    werte[id] = { mgJe100: typeof mg === 'number' ? mg : 0, quelle: text(entry.quelle, `${path}.quelle`), url, abruf };
  }

  const ergaenzungen = list(input.ergaenzungen, 'ergaenzungen', (item, path) =>
    list(item, path, (id, p) => {
      const value = foodId(id, p);
      if (value && !belegt[value]) errors.push(`${p}: nur belegte Zutaten erwartet`);
      return value;
    }),
  true);

  const prep = obj(input.zubereitung, 'zubereitung');
  const zubereitung = {
    einweichen: text(prep.einweichen, 'zubereitung.einweichen'),
    mixen1: text(prep.mixen1, 'zubereitung.mixen1'),
    mixen2: text(prep.mixen2, 'zubereitung.mixen2'),
    glas: text(prep.glas, 'zubereitung.glas'),
    ohneBeleg: text(prep.ohneBeleg, 'zubereitung.ohneBeleg'),
    quelle: text(prep.quelle, 'zubereitung.quelle'),
  };
  if (!zubereitung.mixen1.includes('{liste}') || !zubereitung.mixen1.includes('{fluessig}')) errors.push('zubereitung.mixen1: {liste} und {fluessig} erwartet');
  if (!zubereitung.mixen2.includes('{liste}')) errors.push('zubereitung.mixen2: {liste} erwartet');
  if (!zubereitung.ohneBeleg.includes('{liste}')) errors.push('zubereitung.ohneBeleg: {liste} erwartet');

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      rollen, richtungen, ausschlussWoerter, regeln, grenzen, fluessigkeit,
      koffein: { werte, hinweis: text(caf.hinweis, 'koffein.hinweis') },
      ergaenzungen, belegt, zubereitung,
    },
  };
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
  | 'richtung-nicht-belegt'
  | 'richtung-ausgeschlossen'
  | 'gewaehlt-ausgeschlossen'
  | 'gewaehlt-nicht-vorschlagen'
  | 'richtung-nicht-vorschlagen'
  | 'zu-viele-zutaten'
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
  /** true: Die App ergänzt die Zutat („kommt dazu“); false: Du hast sie gewählt. */
  added: boolean;
  /** false: Menge „nach Geschmack“, nicht belegt (eine Schrittweite im Mixer). */
  evidenced: boolean;
}
export interface Idea {
  key: string;
  ingredients: IdeaIngredient[];
  steps: string[];
  /** Hinweise „ungewöhnliche Kombination“ (Regeltexte), nur bei gewählten Zutaten. */
  unusual: string[];
  directions: Direction[];
}
export interface GeneratorInput {
  data: GeneratorData;
  foods: readonly Food[];
  recipes: readonly Recipe[];
  directions: readonly Direction[];
  chosen: readonly string[];
  /** Ausschluss-Wörter aus parseWish (Schlüssel von `ausschlussWoerter`). */
  without?: readonly string[];
  filter: readonly EuGroup[];
  filterReadable: boolean;
  /**
   * Geschmacksvorlieben (Zutaten-IDs). „Nicht vorschlagen“ kommt in keiner Idee vor, die die App ergänzt;
   * „Mag ich“ stellt Ideen mit diesen Zutaten nach vorn. Das ist keine Allergieangabe: Der Filter gilt davor.
   */
  prefs?: { magich: readonly string[]; nichtVorschlagen: readonly string[] };
  /** false: Die gespeicherten Vorlieben sind nicht lesbar; dann gibt es keine Ideen, statt sie still zu übergehen. */
  prefsReadable?: boolean;
}
export interface GeneratorResult {
  /** Alle verschiedenen Ideen in fester Reihenfolge; Seiten daraus mit `ideasPage`. */
  ideas: Idea[];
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

/** Eine Seite aus der festen Liste: höchstens drei, nie doppelt auf einer Seite; nach der letzten Seite beginnt es von vorn. */
export function ideasPage<T>(ideas: readonly T[], page: number): T[] {
  if (ideas.length === 0) return [];
  const size = Math.min(PAGE_SIZE, ideas.length);
  const start = (Math.max(0, Math.floor(page)) * PAGE_SIZE) % ideas.length;
  return Array.from({ length: size }, (_, index) => ideas[(start + index) % ideas.length] as T);
}

/** Wie viele Seiten es gibt, bis sich die Ideen wiederholen. */
export const pageCount = (count: number) => Math.ceil(count / PAGE_SIZE);

/**
 * Richtungen, die die App ohne eigene Zutat des Nutzers nicht bedienen kann: Keine belegte, im Mixer
 * wählbare Zutat (aus den Daten, nicht von Hand) hat eine passende Rolle. Der Allergenfilter und „ohne …“
 * ändern daran nichts; das ist eine Eigenschaft der Daten.
 */
export function unavailableDirections(data: GeneratorData, foods: readonly Food[]): Direction[] {
  const evidenced = Object.keys(data.belegt).filter((id) => {
    const food = foods.find((entry) => entry.id === id);
    return food?.mixer && !food.custom;
  });
  return DIRECTIONS.filter(
    (direction) => !evidenced.some((id) => (data.rollen[id] ?? []).some((role) => data.richtungen[direction].rollen.includes(role))),
  );
}

export function generateIdeas(input: GeneratorInput): GeneratorResult {
  const { data, foods, recipes, filter } = input;
  const none = (...problems: Problem[]): GeneratorResult => ({ ideas: [], excluded: 0, problems });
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

  const evidencedIds = Object.keys(data.belegt).filter((id) => byId.get(id)?.mixer && !byId.get(id)?.custom);
  const allowed = evidencedIds.filter((id) => !isWithout(id));
  const pool = allowed.filter((id) => !disliked.has(id));
  const covers = (direction: Direction, ids: readonly string[]) =>
    ids.some((id) => rolesOf(id).some((role) => data.richtungen[direction].rollen.includes(role)));
  const candidates = (direction: Direction, ids: readonly string[]) => ids.filter((id) => covers(direction, [id]));

  const problems: Problem[] = [];
  for (const direction of directions) {
    if (covers(direction, chosen) || candidates(direction, pool).length > 0) continue;
    problems.push({
      code:
        candidates(direction, allowed).length > 0
          ? 'richtung-nicht-vorschlagen'
          : candidates(direction, evidencedIds).length > 0
            ? 'richtung-ausgeschlossen'
            : 'richtung-nicht-belegt',
      directions: [direction],
    });
  }
  if (problems.length > 0) return { ideas: [], excluded: 0, problems };

  // Ankerzutaten: Jede gewählte Richtung muss in jeder Idee stecken.
  let sets: string[][] = [chosen];
  for (const direction of directions) {
    sets = sets.flatMap((set) => (covers(direction, set) ? [set] : candidates(direction, pool).map((id) => [...set, id])));
  }

  const order = new Map(foods.map((food, index) => [food.id, index]));
  const chosenSet = new Set(chosen);
  const liquidId = data.fluessigkeit.zutat;
  const ownLiquid = chosen.some((id) => rolesOf(id).includes('fluessig'));
  const maxTotal = Math.max(...recipes.map((recipe) => recipe.ingredients.reduce((sum, { amount }) => sum + amount, 0)));

  const seen = new Set<string>();
  const ideas: Idea[] = [];
  let excluded = 0;
  let tooMuch = 0;
  for (const extra of data.ergaenzungen) {
    for (const set of sets) {
      const add = extra.filter((id) => pool.includes(id));
      if (add.length < extra.length) continue;
      const base = !ownLiquid && !set.includes(liquidId) && pool.includes(liquidId) ? [liquidId] : [];
      const ids = [...new Set([...set, ...add, ...base])].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
      // Nur Flüssigkeit ist noch kein Shake.
      if (ids.every((id) => rolesOf(id).includes('fluessig'))) continue;
      const key = ids.join('+');
      if (seen.has(key)) continue;
      seen.add(key);
      const amounts = ids.map((id) => amountFor(id, data, byId));
      // Flüssigkeit passt sich an die übrigen Zutaten an.
      const liquid = amounts.find((entry) => entry.foodId === liquidId);
      if (liquid?.evidenced) {
        const solids = amounts.filter((entry) => entry !== liquid).reduce((sum, { amount }) => sum + amount, 0);
        const step = byId.get(liquidId)?.mixer?.step ?? 1;
        const room = Math.floor(Math.min(liquid.amount, maxTotal - solids) / step) * step;
        if (room < data.fluessigkeit.mindestens) {
          tooMuch += 1;
          continue;
        }
        liquid.amount = room;
      }
      const usable = ids.flatMap((id) => byId.get(id) ?? []);
      const unusual = ruleHints(data, usable, chosenSet, rolesOf);
      if (unusual === null) continue;
      const { foods: found, incomplete } = ingredientFoods(amounts, foods);
      if (statusLevel(filterStatus(found, filter, incomplete)) !== null) {
        excluded += 1;
        continue;
      }
      ideas.push({
        key,
        ingredients: amounts.map((entry) => ({ ...entry, added: !chosenSet.has(entry.foodId) })),
        steps: buildSteps(amounts, data, byId, liquidId, rolesOf),
        unusual,
        directions,
      });
    }
  }
  if (liked.size > 0) {
    // „Mag ich“: Ideen mit mehr beliebten Zutaten zuerst. Die Sortierung ist stabil, die übrige Reihenfolge bleibt fest.
    const score = (idea: Idea) => idea.ingredients.filter(({ foodId }) => liked.has(foodId)).length;
    const scores = new Map(ideas.map((idea) => [idea.key, score(idea)]));
    ideas.sort((a, b) => (scores.get(b.key) ?? 0) - (scores.get(a.key) ?? 0));
  }
  if (ideas.length === 0) {
    if (excluded > 0) problems.push({ code: 'alle-ausgeschlossen' });
    else if (tooMuch > 0) problems.push({ code: 'zu-viele-zutaten' });
  }
  return { ideas, excluded, problems };
}

function amountFor(id: string, data: GeneratorData, byId: ReadonlyMap<string, Food>) {
  const food = byId.get(id) as Food;
  const mixer = food.mixer as NonNullable<Food['mixer']>;
  const evidence = data.belegt[id];
  const cap = data.grenzen[id]?.hoechstens ?? Infinity;
  const evidenced = evidence !== undefined && !food.custom;
  const amount = evidenced ? Math.min(evidence.menge, cap, mixer.max) : Math.min(mixer.step, mixer.max);
  return { foodId: id, amount, unit: mixer.unit, evidenced };
}

/** null: Die Kombination verletzt eine Regel zwischen zwei ergänzten Zutaten; die Idee entfällt. */
function ruleHints(data: GeneratorData, ingredients: readonly Food[], chosen: ReadonlySet<string>, rolesOf: (id: string) => readonly Role[]): string[] | null {
  const hints: string[] = [];
  for (const rule of data.regeln) {
    for (const x of ingredients) {
      for (const y of ingredients) {
        if (x.id === y.id) continue;
        if (!sideMatches(rule.a, x, rolesOf(x.id)) || !sideMatches(rule.b, y, rolesOf(y.id))) continue;
        if (!chosen.has(x.id) && !chosen.has(y.id)) return null;
        if (!hints.includes(rule.text)) hints.push(rule.text);
      }
    }
  }
  return hints;
}

const LATE_ROLES: readonly Role[] = ['frucht', 'tropisch', 'beere', 'eis'];

function buildSteps(
  amounts: readonly { foodId: string; evidenced: boolean }[],
  data: GeneratorData,
  byId: ReadonlyMap<string, Food>,
  liquidId: string,
  rolesOf: (id: string) => readonly Role[],
): string[] {
  // Im Fließtext ohne Zusatz nach dem Komma („Mango, Fruchtfleisch“ → „Mango“), sonst zerfällt die Aufzählung.
  const name = (id: string) => (byId.get(id)?.name.de ?? id).split(', ')[0] as string;
  const prep = data.zubereitung;
  const liquids = amounts.filter(({ foodId }) => foodId === liquidId || rolesOf(foodId).includes('fluessig')).map(({ foodId }) => foodId);
  const solids = amounts.map(({ foodId }) => foodId).filter((id) => !liquids.includes(id));
  const late = solids.filter((id) => rolesOf(id).some((role) => LATE_ROLES.includes(role)));
  const early = solids.filter((id) => !late.includes(id));
  const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
  const steps: string[] = [];
  if (solids.includes('datteln')) steps.push(prep.einweichen);
  const fluessig = joinDe(liquids.map(name));
  if (early.length > 0 && late.length > 0) {
    steps.push(fill(prep.mixen1, { liste: joinDe(early.map(name)), fluessig }), fill(prep.mixen2, { liste: joinDe(late.map(name)) }));
  } else if (solids.length > 0) {
    steps.push(fill(prep.mixen1, { liste: joinDe((early.length > 0 ? early : late).map(name)), fluessig }));
  }
  const unevidenced = amounts.filter(({ evidenced }) => !evidenced).map(({ foodId }) => name(foodId));
  if (unevidenced.length > 0) steps.push(fill(prep.ohneBeleg, { liste: joinDe(unevidenced) }));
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
