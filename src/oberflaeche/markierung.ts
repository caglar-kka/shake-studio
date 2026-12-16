/**
 * Markierung nach dem Allergenfilter, für alle Ansichten dieselbe: immer mit Text, nie nur
 * mit Farbe. Ausgeblendet wird hier nichts.
 */
import { filterStatus, ingredientFoods, statusLevel, type AllergenStatus } from '../kern/allergenfilter';
import type { EuGroup, Food } from '../kern/lebensmittel';
import type { Recipe } from '../kern/rezepte';
import { el } from './dom';
import { t } from './texte';

export const groupNames = (groups: readonly EuGroup[]) => groups.map((group) => t(`gruppe.${group}`)).join(', ');

/** Je Status eine Zeile, die stärkste zuerst. */
export function statusLines({ contains, traces, unknown }: AllergenStatus): string[] {
  const kinds = (list: AllergenStatus['contains']) => list.map((entry) => t(`allergen.${entry}`)).join(', ');
  return [
    ...(contains.length > 0 ? [t('filter.warnung.enthaelt', kinds(contains))] : []),
    ...(traces.length > 0 ? [t('filter.warnung.spuren', kinds(traces))] : []),
    ...(unknown.length > 0 ? [t('filter.warnung.unbekannt', groupNames(unknown))] : []),
  ];
}

const TITLES = {
  enthaelt: 'filter.warnung.titel',
  spuren: 'filter.warnung.titel.spuren',
  unbekannt: 'filter.warnung.titel.unbekannt',
} as const;

/**
 * Warnung, wenn der Filter etwas trifft; sonst nichts. `incomplete`: Eine Zutat kennt die App
 * nicht. `perFood`: je Zutat eine Zeile statt einer Zusammenfassung.
 */
export function filterWarning(
  foods: readonly Food[],
  filter: readonly EuGroup[],
  incomplete = false,
  perFood = false,
): HTMLElement[] {
  const total = filterStatus(foods, filter, incomplete);
  const level = statusLevel(total);
  if (level === null) return [];
  const title = el('strong', {}, t(TITLES[level]));
  if (!perFood) {
    const lines = [...statusLines(total), ...(incomplete ? [t('filter.warnung.fremd')] : [])];
    return [el('span', { class: 'filter-warnung' }, title, ...lines.map((line) => el('span', {}, line)))];
  }
  const lines = foods.flatMap((food) => {
    const parts = statusLines(filterStatus([food], filter));
    return parts.length > 0 ? [`${food.name.de}: ${parts.join('; ')}`] : [];
  });
  if (incomplete) {
    // Was bei den bekannten Zutaten weder enthalten noch Spur ist, bleibt wegen der fremden offen.
    const open = statusLines({ contains: [], traces: [], unknown: total.unknown });
    lines.push([t('filter.warnung.fremd'), ...open].join(' '));
  }
  return [el('div', { class: 'filter-warnung', role: 'alert' }, title, el('ul', {}, ...lines.map((line) => el('li', {}, line))))];
}

/* ---------- Rezepte und Hinweiszeilen, auch in schon gebauten Ansichten ---------- */

let active: readonly EuGroup[] = [];
let recipeFoods = new Map<string, ReturnType<typeof ingredientFoods>>();

export function registerRecipes(recipes: readonly Recipe[], foods: readonly Food[]): void {
  recipeFoods = new Map(recipes.map((recipe) => [recipe.id, ingredientFoods(recipe.ingredients, foods)]));
}

function fill(element: Element): void {
  const id = element.getAttribute('data-mark') ?? '';
  // Nicht angemeldet heißt unbekannt, nie unbedenklich.
  const { foods, incomplete } = recipeFoods.get(id) ?? { foods: [], incomplete: true };
  element.replaceChildren(...filterWarning(foods, active, incomplete, element.getAttribute('data-einzeln') !== null));
}

function fillNote(element: HTMLElement): void {
  element.hidden = active.length === 0;
  element.textContent = active.length > 0 ? t('filter.hinweis', groupNames(active)) : '';
}

/** Platz für die Markierung eines Rezepts; `perFood` nennt die Zutaten. */
export function recipeMark(id: string, perFood = false): HTMLElement {
  const element = el('div', { 'data-mark': id, ...(perFood ? { 'data-einzeln': '' } : {}) });
  fill(element);
  return element;
}

/** Für Listen: Auch ohne Markierung sagt die App nichts über Spuren zu. */
export function filterNote(filter: readonly EuGroup[] = active): HTMLElement {
  const element = el('p', { class: 'filter-hinweis', 'data-mark-note': '' });
  element.hidden = filter.length === 0;
  element.textContent = filter.length > 0 ? t('filter.hinweis', groupNames(filter)) : '';
  return element;
}

/** Übernimmt den Filter auch in bereits gebaute, gerade nicht sichtbare Ansichten. */
export function showMarks(filter: readonly EuGroup[], ...roots: Node[]): void {
  active = [...filter];
  for (const root of roots) {
    if (!('querySelectorAll' in root)) continue;
    const element = root as Element;
    element.querySelectorAll('[data-mark]').forEach(fill);
    element.querySelectorAll<HTMLElement>('[data-mark-note]').forEach(fillNote);
  }
}
