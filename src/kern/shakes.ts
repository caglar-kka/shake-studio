/** Selbst gemixte Shakes: Format und strenge Prüfung, für Speicher und Sicherungsdatei. */
import { cleanName } from './name';
import { isObject } from './pruefen';

export const SHAKES_MAX = 100;
const INGREDIENTS_MAX = 100;
const AMOUNT_MAX = 10_000;
const ID = /^[a-z0-9][a-z0-9:._-]{0,99}$/;

export interface ShakeIngredient {
  foodId: string;
  amount: number;
  /** Schalter „tiefgekühlt“; fehlt, wenn er aus ist. */
  frozen?: boolean;
}

export interface SavedShake {
  /** Eigene Einträge beginnen mit „user:“. */
  id: string;
  name: string;
  /** Zeitpunkt des Speicherns (ISO 8601). */
  created: string;
  ingredients: ShakeIngredient[];
}

const isId = (value: unknown): value is string => typeof value === 'string' && ID.test(value);

function parseIngredient(value: unknown): ShakeIngredient | null {
  if (!isObject(value)) return null;
  const { foodId, amount, frozen } = value;
  if (!isId(foodId) || typeof amount !== 'number') return null;
  if (frozen !== undefined && typeof frozen !== 'boolean') return null;
  return amount > 0 && amount <= AMOUNT_MAX ? { foodId, amount, ...(frozen ? { frozen } : {}) } : null;
}

function parseShake(value: unknown): SavedShake | null {
  if (!isObject(value)) return null;
  const { id, name, created, ingredients } = value;
  if (!isId(id) || typeof name !== 'string' || name === '' || cleanName(name) !== name) return null;
  if (typeof created !== 'string' || Number.isNaN(Date.parse(created))) return null;
  if (!Array.isArray(ingredients) || ingredients.length === 0 || ingredients.length > INGREDIENTS_MAX) return null;
  const parsed = ingredients.map(parseIngredient);
  if (!parsed.every((entry) => entry !== null)) return null;
  if (new Set(parsed.map((entry) => entry.foodId)).size !== parsed.length) return null;
  return { id, name, created, ingredients: parsed };
}

/** null, sobald etwas nicht stimmt: Es wird nichts repariert und nichts teilweise übernommen. */
export function parseShakes(value: unknown): SavedShake[] | null {
  if (!Array.isArray(value) || value.length > SHAKES_MAX) return null;
  const shakes = value.map(parseShake);
  if (!shakes.every((shake) => shake !== null)) return null;
  return new Set(shakes.map((shake) => shake.id)).size === shakes.length ? shakes : null;
}
