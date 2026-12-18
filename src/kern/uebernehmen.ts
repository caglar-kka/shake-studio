/**
 * Gespeicherte Zutaten in den Mixer holen und Änderungen zurückschreiben, ohne dass etwas
 * unbemerkt wegfällt oder gekürzt wird.
 */
import { blockedBy, isBlocked, type AllergenStatus } from './allergenfilter';
import { mixIngredients, type Mix } from './mixer';
import type { EuGroup, Food } from './lebensmittel';
import { cleanName, NAME_MAX } from './name';
import type { ShakeIngredient } from './shakes';

/** unbekannt: nicht im Mixer. hoechstmenge: nur teilweise oder gar nicht. filter: ausgeschlossen. */
export interface Gap {
  foodId: string;
  reason: 'unbekannt' | 'hoechstmenge' | 'filter';
  /** Menge in der Quelle. */
  from: number;
  /** Menge im Mixer; 0: gar nicht. */
  to: number;
  /** Bei „filter“: weshalb. */
  blocked?: AllergenStatus;
}

export interface Loaded {
  mix: Map<string, number>;
  frozen: Set<string>;
  gaps: Gap[];
}

/** `foods`: die Zutaten mit Mixer-Angaben. `filter`: diese Allergengruppen kommen nicht hinein. */
export function loadIntoMixer(
  stored: readonly ShakeIngredient[],
  foods: readonly Food[],
  filter: readonly EuGroup[] = [],
): Loaded {
  const byId = new Map(foods.map((food) => [food.id, food]));
  const excluded = (foodId: string) => {
    const food = byId.get(foodId);
    return food !== undefined && isBlocked(food, filter);
  };
  const shown = mixIngredients(stored.filter(({ foodId }) => !excluded(foodId)), foods);
  const mix = new Map<string, number>();
  const frozen = new Set<string>();
  const gaps: Gap[] = [];
  for (const { foodId, amount } of stored) {
    const entry = shown.find((ingredient) => ingredient.foodId === foodId);
    const to = entry?.amount ?? 0;
    if (entry) {
      mix.set(foodId, to);
      if (entry.frozen) frozen.add(foodId);
    }
    const food = byId.get(foodId);
    if (to >= amount) continue;
    if (!food) gaps.push({ foodId, reason: 'unbekannt', from: amount, to });
    else if (excluded(foodId)) gaps.push({ foodId, reason: 'filter', from: amount, to, blocked: blockedBy(food, filter) });
    else gaps.push({ foodId, reason: 'hoechstmenge', from: amount, to });
  }
  return { mix, frozen, gaps };
}

/**
 * Der bearbeitete Shake: Was der Mixer nicht zeigen konnte, bleibt, wie es gespeichert war,
 * ebenso jede Menge, die seit dem Laden nicht geändert wurde.
 */
export function mergeEdit(
  original: readonly ShakeIngredient[],
  loaded: Mix,
  mix: Mix,
  frozen: ReadonlySet<string>,
  foods: readonly Food[],
): ShakeIngredient[] {
  const entry = (foodId: string, amount: number, cold: boolean): ShakeIngredient => ({
    foodId,
    amount,
    ...(cold ? { frozen: true } : {}),
  });
  const kept = original.flatMap((stored): ShakeIngredient[] => {
    const { foodId } = stored;
    const before = loaded.get(foodId);
    const now = mix.get(foodId);
    if (now === undefined) return before === undefined ? [stored] : [];
    // Ohne Schalter kann der Mixer „tiefgekühlt“ nicht zeigen, also auch nicht ändern.
    const switchable = foods.some((food) => food.id === foodId && food.frozenSwitch);
    const cold = switchable ? frozen.has(foodId) : stored.frozen === true;
    return [entry(foodId, now === before ? stored.amount : now, cold)];
  });
  const added = [...mix]
    .filter(([foodId]) => !original.some((stored) => stored.foodId === foodId))
    .map(([foodId, amount]) => entry(foodId, amount, frozen.has(foodId)));
  return [...kept, ...added];
}

const COPY = ' (Kopie)';
/** „ (Kopie)“ oder „ (Kopie 2)“ am Ende eines Namens. */
const COPY_SUFFIX = / \(Kopie(?: (\d+))?\)$/;

/** Stamm und Zusatz passen zusammen in NAME_MAX Zeichen; gekürzt wird nur der Stamm. */
function withSuffix(stem: string, suffix: string): string {
  return cleanName(`${Array.from(stem).slice(0, NAME_MAX - suffix.length).join('').trim()}${suffix}`);
}

/** Namen gelten als gleich, wenn sie sich nur in Groß- und Kleinschreibung unterscheiden. */
const fold = (name: string): string => name.toLocaleLowerCase('de');

/**
 * Name einer Kopie: Bleibt er wie beim Original (leer oder gleich, Groß- und Kleinschreibung egal), ist er automatisch erzeugt
 * und gleicht nie dem Original und keinem Namen aus `existing`: Dann wird gezählt („(Kopie)“, „(Kopie 2)“, „(Kopie 3)“ …).
 * Der Zusatz bleibt ganz, gekürzt wird der Anfang des Namens.
 * Ein anderer, selbst getippter Name bleibt, wie getippt, auch wenn ihn ein anderer Shake schon trägt.
 */
export function copyName(typed: string, original: string, existing: readonly string[] = []): string {
  const taken = new Set([original, ...existing].map(fold));
  const name = cleanName(typed) || original;
  if (fold(name) !== fold(original)) return name;
  const marked = COPY_SUFFIX.exec(name);
  if (!marked) {
    const plain = withSuffix(name, COPY);
    if (!taken.has(fold(plain))) return plain;
  }
  const stem = name.replace(COPY_SUFFIX, '');
  const first = Number(marked?.[1] ?? 1) + 1;
  for (let count = first; count < first + 1000; count += 1) {
    const candidate = withSuffix(stem, ` (Kopie ${count})`);
    if (!taken.has(fold(candidate))) return candidate;
  }
  // Nicht erreichbar: Der Zähler wächst, der Zusatz bleibt am Ende und verdrängt den Stamm.
  return withSuffix(stem, ` (Kopie ${first + 1000})`);
}
