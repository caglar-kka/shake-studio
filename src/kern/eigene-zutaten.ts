/**
 * Eigene Zutaten: von der Person selbst angelegt, ungeprüft. Nährwerte sind freiwillig, bei den
 * Allergenen lässt sich nur „enthält“ markieren, nie „frei“. Eine eigene Zutat wird nie von der
 * App vorgeschlagen, sondern nur, wenn die Person sie selbst wählt.
 */
import { ALLERGENS, EU_GROUPS, type Allergen, type Food } from './lebensmittel';
import { cleanName } from './name';
import type { ComputedNutrient, NutrientTable } from './naehrwerte';
import { isObject } from './pruefen';
import { UNITS, type Unit } from './rezepte';

export const CUSTOM_MAX = 100;
export const CUSTOM_ID_PREFIX = 'eigen:';
/** Nährwerte, die man eintragen kann; sie gelten je 100 der gewählten Einheit. */
export const CUSTOM_NUTRIENTS = ['kcal', 'protein', 'fat', 'carbs', 'fiber'] as const;
export type CustomNutrient = (typeof CUSTOM_NUTRIENTS)[number];

/** Obergrenzen je 100 g bzw. 100 ml: Alles darüber ist ein Tippfehler. */
export const CUSTOM_NUTRIENT_MAX: Record<CustomNutrient, number> = { kcal: 1000, protein: 100, fat: 100, carbs: 100, fiber: 100 };
/** Feste Mixer-Angaben: Schritt und Höchstmenge je eigener Zutat. */
export const CUSTOM_STEP = 10;
export const CUSTOM_MAX_AMOUNT = 500;

export interface CustomFood {
  id: string;
  name: string;
  unit: Unit;
  /** Nur was die Person als „enthält“ markiert hat. Alles Übrige bleibt unbekannt. */
  contains: Allergen[];
  /** Je 100 der Einheit; was fehlt, ist unbekannt und nie 0. */
  nutrition: Partial<Record<CustomNutrient, number>>;
  created: string;
}

export interface CustomInput {
  name: string;
  unit: Unit;
  contains: readonly Allergen[];
  nutrition: Partial<Record<CustomNutrient, number | null | undefined>>;
}

export const isCustomId = (id: string): boolean => id.startsWith(CUSTOM_ID_PREFIX);

const ID = /^eigen:[a-z0-9][a-z0-9._-]{0,60}$/;

export type CustomCheck = { ok: true; value: Omit<CustomFood, 'id' | 'created'> } | { ok: false; reason: 'name' | 'einheit' | 'allergen' | 'wert' };

/** Prüft und bereinigt eine Eingabe. Es wird nichts repariert, was falsch ist. */
export function checkCustomInput(input: CustomInput): CustomCheck {
  const name = cleanName(input.name);
  if (name === '') return { ok: false, reason: 'name' };
  if (!UNITS.includes(input.unit)) return { ok: false, reason: 'einheit' };
  if (new Set(input.contains).size !== input.contains.length || !input.contains.every((entry) => ALLERGENS.includes(entry))) {
    return { ok: false, reason: 'allergen' };
  }
  const nutrition: CustomFood['nutrition'] = {};
  for (const key of CUSTOM_NUTRIENTS) {
    const value = input.nutrition[key];
    if (value === undefined || value === null) continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > CUSTOM_NUTRIENT_MAX[key]) {
      return { ok: false, reason: 'wert' };
    }
    nutrition[key] = value;
  }
  // In der Reihenfolge der Anzeige, damit gleiche Eingabe gleich gespeichert wird.
  const contains = ALLERGENS.filter((entry) => input.contains.includes(entry));
  return { ok: true, value: { name, unit: input.unit, contains, nutrition } };
}

function parseCustom(value: unknown): CustomFood | null {
  if (!isObject(value)) return null;
  const { id, name, unit, contains, nutrition, created } = value;
  if (typeof id !== 'string' || !ID.test(id) || typeof name !== 'string' || typeof created !== 'string') return null;
  if (Number.isNaN(Date.parse(created)) || !Array.isArray(contains) || !isObject(nutrition)) return null;
  if (typeof unit !== 'string' || !UNITS.some((entry) => entry === unit)) return null;
  const extra = Object.keys(nutrition).filter((key) => !CUSTOM_NUTRIENTS.some((entry) => entry === key));
  if (extra.length > 0) return null;
  const checked = checkCustomInput({
    name,
    unit: unit as Unit,
    contains: contains as Allergen[],
    nutrition: nutrition as CustomInput['nutrition'],
  });
  // Ein gespeicherter Name muss schon bereinigt sein, sonst stimmt etwas nicht.
  if (!checked.ok || checked.value.name !== name) return null;
  return { id, created, ...checked.value };
}

/** null, sobald etwas nicht stimmt: Es wird nichts repariert und nichts teilweise übernommen. */
export function parseCustomFoods(value: unknown): CustomFood[] | null {
  if (!Array.isArray(value) || value.length > CUSTOM_MAX) return null;
  const list = value.map(parseCustom);
  if (!list.every((entry) => entry !== null)) return null;
  return new Set(list.map((entry) => entry.id)).size === list.length ? list : null;
}

/** Wie viele Shakes diese eigene Zutat benutzen; für die Rückfrage vor dem Löschen. */
export const usageCount = (id: string, shakes: readonly { ingredients: readonly { foodId: string }[] }[]): number =>
  shakes.filter((shake) => shake.ingredients.some(({ foodId }) => foodId === id)).length;

/**
 * Die eigene Zutat als Zutat der App. Bei den Allergenen ist jede Gruppe unbekannt, außer was die
 * Person als „enthält“ markiert hat. So blendet jeder Allergenfilter sie aus.
 */
export function customToFood(custom: CustomFood): Food {
  return {
    id: custom.id,
    name: { de: custom.name },
    tags: [],
    allergens: {
      contains: [...custom.contains],
      unknown: [...EU_GROUPS],
      mayContain: [],
      mayContainStatus: 'unbekannt',
      unknownNote: { de: 'Eigene Zutat, nicht geprüft: Allergene sind unbekannt, außer was du als „enthält“ markiert hast.' },
    },
    icon: custom.unit === 'ml' ? 'cup-soda' : 'leaf',
    dot: 'cream',
    mixer: { group: 'extras', unit: custom.unit, step: CUSTOM_STEP, max: CUSTOM_MAX_AMOUNT },
    custom: true,
  };
}

/**
 * Nährwerte der eigenen Zutaten im Format der Tabelle. Die Werte gelten je 100 der gewählten
 * Einheit; es wird nichts umgerechnet (bei ml steht die „Dichte“ fest auf 1, damit die Menge
 * unverändert eingeht). Was die Person nicht eingetragen hat, ist unbekannt.
 */
export function customNutrition(customs: readonly CustomFood[]): NutrientTable {
  const table: NutrientTable = { dichten: {}, lebensmittel: {} };
  for (const custom of customs) {
    const per100 = Object.fromEntries(
      (['kcal', 'protein', 'fat', 'carbs', 'fiber', 'omega3'] as const).map((key): [ComputedNutrient, number | null] => [
        key,
        key === 'omega3' ? null : (custom.nutrition[key] ?? null),
      ]),
    ) as Record<ComputedNutrient, number | null>;
    table.lebensmittel[custom.id] = { je100g: per100, anzeige: `${custom.name}: ungeprüfte eigene Angabe, Werte je 100 ${custom.unit}.` };
    if (custom.unit === 'ml') table.dichten[custom.id] = { gJeMl: 1 };
  }
  return table;
}
