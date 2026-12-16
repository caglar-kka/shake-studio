/** Regeln des Shake-Mixers: Mengen, Höchstmengen, Füllstand und Farbe. */
import type { Food } from './lebensmittel';
import type { ScaledIngredient } from './portion';
import type { ShakeIngredient } from './shakes';

/** Feste Regel: je Shake nie mehr als so viel rohe Leinsamen, egal was in den Daten steht. */
export const LINSEED_MAX = 20;
/** So viele g bzw. ml füllen die Mixer-Grafik ganz. */
export const MIXER_CAPACITY = 700;
/** Creme: für Zutaten ohne eigene Farbe. */
export const CREAM = '#F3E6C8';

/** Menge je Lebensmittel-ID. */
export type Mix = ReadonlyMap<string, number>;

const isLinseed = (food: Food) => food.tags.includes('leinsamen_roh');

/** Höchstmenge dieses Lebensmittels bei der jetzigen Mischung. */
export function maxAmount(mix: Mix, food: Food, foods: readonly Food[]): number {
  const max = food.mixer?.max ?? 0;
  if (!isLinseed(food)) return max;
  const others = foods
    .filter((other) => other.id !== food.id && isLinseed(other))
    .reduce((sum, other) => sum + (mix.get(other.id) ?? 0), 0);
  return Math.max(0, Math.min(max, LINSEED_MAX - others));
}

/** Ein Schritt mehr (+1) oder weniger (−1), nie unter 0 und nie über die Höchstmenge. */
export function changeAmount(mix: Mix, food: Food, direction: 1 | -1, foods: readonly Food[]): Map<string, number> {
  const next = new Map(mix);
  const step = food.mixer?.step ?? 0;
  const amount = Math.min((mix.get(food.id) ?? 0) + direction * step, maxAmount(mix, food, foods));
  if (amount > 0) next.set(food.id, amount);
  else next.delete(food.id);
  return next;
}

/**
 * Zutaten einer Mischung in der Reihenfolge der Lebensmitteldaten, Höchstmengen angewandt.
 * Gilt auch für gespeicherte oder wiederhergestellte Shakes. Unbekannte IDs fehlen hier.
 */
export function mixIngredients(stored: readonly ShakeIngredient[], foods: readonly Food[]): ScaledIngredient[] {
  const entries = new Map(stored.map((entry) => [entry.foodId, entry]));
  let linseedLeft = LINSEED_MAX;
  return foods.flatMap((food) => {
    const entry = entries.get(food.id);
    if (entry === undefined || !food.mixer) return [];
    let amount = Math.min(entry.amount, food.mixer.max);
    if (isLinseed(food)) {
      amount = Math.min(amount, linseedLeft);
      linseedLeft -= amount;
    }
    if (amount <= 0) return [];
    const measure = measureText(food, amount);
    const frozen = entry.frozen === true && food.frozenSwitch === true;
    return [
      {
        foodId: food.id,
        amount,
        unit: food.mixer.unit,
        ...(measure ? { measure: { de: measure } } : {}),
        ...(frozen ? { frozen } : {}),
        food,
      },
    ];
  });
}

/** `frozen`: Zutaten, deren Schalter „tiefgekühlt“ an ist. */
export const toStored = (mix: Mix, frozen: ReadonlySet<string> = new Set()): ShakeIngredient[] =>
  [...mix].map(([foodId, amount]) => ({ foodId, amount, ...(frozen.has(foodId) ? { frozen: true } : {}) }));

const FRACTIONS: Record<number, string> = { 0: '', 0.25: '¼', 0.5: '½', 0.75: '¾' };

/** „1½ kleine Bananen“; null, wenn es kein Maß gibt oder die Menge kein Viertel davon ist. */
export function measureText(food: Food, amount: number): string | null {
  const measure = food.mixer?.measure;
  if (!measure || amount <= 0) return null;
  const count = amount / measure.per;
  const whole = Math.floor(count);
  const fraction = FRACTIONS[count - whole];
  if (fraction === undefined) return null;
  return `${whole || ''}${fraction} ${(count > 1 ? measure.many : measure.one).de}`;
}

/** 0 bis 1. g und ml zählen gleich: Die Grafik ist keine Messung. */
export function fillLevel(ingredients: readonly ScaledIngredient[]): number {
  return Math.min(1, ingredients.reduce((sum, { amount }) => sum + amount, 0) / MIXER_CAPACITY);
}

/**
 * Farbe nach der Hauptzutat, in der Rangfolge des Entwurfs: Kakao vor Beeren, Mango,
 * Avocado und Banane, unabhängig von der Menge. Ohne eine davon: Creme.
 */
export function mixColor(ingredients: readonly ScaledIngredient[]): string {
  const rank = (food: Food) => food.colorRank ?? Number.MAX_SAFE_INTEGER;
  const colored = ingredients.filter(({ food }) => food.color && food.color.toUpperCase() !== CREAM);
  return [...colored].sort((a, b) => rank(a.food) - rank(b.food))[0]?.food.color ?? CREAM;
}
