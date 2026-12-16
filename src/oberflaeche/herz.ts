import type { Recipe } from '../kern/rezepte';
import { el, icon } from './dom';
import { t } from './texte';

let favorites: ReadonlySet<string> = new Set();

function apply(button: Element): void {
  const active = favorites.has(button.getAttribute('data-favorite') ?? '');
  const title = button.getAttribute('data-title') ?? '';
  button.setAttribute('aria-pressed', String(active));
  button.setAttribute('aria-label', t(active ? 'favorit.entfernen' : 'favorit.hinzufuegen', title));
}

/** Herz-Schalter. Den Klick verarbeitet main.ts über data-favorite. */
export function heart(recipe: Pick<Recipe, 'id'> & { title: { de: string } }): HTMLButtonElement {
  const button = el(
    'button',
    { class: 'icon-btn icon-btn--favorite', type: 'button', 'data-favorite': recipe.id, 'data-title': recipe.title.de },
    icon('heart'),
  );
  apply(button);
  return button;
}

/** Übernimmt den Stand auch in bereits gebaute, gerade nicht sichtbare Ansichten. */
export function showFavorites(ids: readonly string[], ...roots: Node[]): void {
  favorites = new Set(ids);
  for (const root of roots) {
    if (root instanceof Element) root.querySelectorAll('[data-favorite]').forEach(apply);
  }
}
