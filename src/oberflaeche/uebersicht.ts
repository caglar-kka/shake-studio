import { KATEGORIEN_ANZEIGEN } from '../einstellungen';
import { filterRecipes, type Selection } from '../kern/filter';
import type { Collection, Recipe } from '../kern/rezepte';
import { photo } from './bild';
import { el, icon, type IconName } from './dom';
import { heart } from './herz';
import { filterNote, recipeMark } from './markierung';
import { MIXER_HREF, recipeHref } from './routen';
import { t } from './texte';
import { kcalEstimate, nutritionOf } from './werte';


function hero(): HTMLElement {
  return el(
    'section',
    { class: 'hero', 'aria-labelledby': 'hallo' },
    el(
      'div',
      {},
      el('h1', { class: 'hero__title', id: 'hallo' }, t('start.gruss')),
      el('p', { class: 'hero__text' }, t('start.frage')),
      el('p', { class: 'hero__tagline' }, t('start.motto')),
    ),
    photo('start', 'hero__photo', t('bild.alt.start')),
  );
}

function cardKcal(recipe: Recipe): string {
  const estimate = kcalEstimate(nutritionOf(recipe.ingredients).kcal);
  return estimate ? t('rezepte.kcal', `${estimate.prefix} ${estimate.value}`) : t('naehrwert.fehlt');
}

export function card(recipe: Recipe): HTMLElement {
  return el(
    'article',
    { class: 'recipe-card' },
    el('div', { class: 'recipe-card__fav' }, heart(recipe)),
    photo(recipe.id, `photo--card photo--${recipe.tone}`, t('bild.alt', recipe.title.de)),
    el(
      'div',
      { class: 'recipe-card__body' },
      el('h3', { class: 'recipe-card__title' }, el('a', { href: recipeHref(recipe.id) }, recipe.title.de)),
      el('p', { class: 'recipe-card__text' }, recipe.description.de),
      recipeMark(recipe.id),
      el(
        'p',
        { class: 'recipe-card__meta' },
        el('span', {}, icon('flame'), cardKcal(recipe)),
      ),
    ),
  );
}

interface Choice {
  id: string | null;
  content: (Node | string)[];
}

/** Gruppe von Umschaltern, von denen genau einer gedrückt ist. */
function toggleGroup(
  attributes: Record<string, string>,
  buttonClass: string,
  choices: Choice[],
  onSelect: (id: string | null) => void,
): HTMLElement {
  const buttons = choices.map(({ id, content }) => {
    const button = el('button', { class: buttonClass, type: 'button' }, ...content);
    button.setAttribute('aria-pressed', String(id === null));
    button.addEventListener('click', () => {
      for (const other of buttons) other.setAttribute('aria-pressed', String(other === button));
      onSelect(id);
    });
    return button;
  });
  return el('div', { role: 'group', ...attributes }, ...buttons);
}

export function overview(collection: Collection): Node[] {
  const selection: Selection = { categoryId: null, filterId: null };
  const count = el('span', { class: 'section-head__aside', 'aria-live': 'polite' });
  const grid = el('div', { class: 'recipe-grid' });
  const empty = el('p', { class: 'muted' }, t('rezepte.keine'));

  const update = (): void => {
    const visible = filterRecipes(collection.recipes, selection);
    count.textContent =
      visible.length === 1 ? t('rezepte.anzahl.eins') : t('rezepte.anzahl.viele', visible.length);
    grid.replaceChildren(...visible.map(card));
    empty.hidden = visible.length > 0;
  };

  const tile = (name: IconName, label: string): Node[] => [icon(name), el('span', {}, label)];

  const categories = toggleGroup(
    { class: 'shortcuts', 'aria-label': t('kategorien.label') },
    'shortcut',
    [
      { id: null, content: tile('layout-grid', t('kategorien.alle')) },
      ...collection.categories.map(({ id, icon: name, label }) => ({ id, content: tile(name, label.de) })),
    ],
    (id) => {
      selection.categoryId = id;
      update();
    },
  );

  const chips = toggleGroup(
    { class: 'chip-row chip-row--scroll', 'aria-label': t('filter.label') },
    'chip',
    [
      { id: null, content: [t('filter.alle')] },
      ...collection.filters.map(({ id, label }) => ({ id, content: [label.de] })),
    ],
    (id) => {
      selection.filterId = id;
      update();
    },
  );

  update();

  return [
    hero(),
    ...(KATEGORIEN_ANZEIGEN ? [categories] : []),
    el(
      'a',
      { class: 'mixer-einstieg', href: MIXER_HREF },
      icon('blender'),
      el('span', {}, el('strong', {}, t('mixer.titel')), el('span', {}, t('mixer.einstieg'))),
    ),
    el(
      'section',
      { class: 'filters', 'aria-labelledby': 'entdecken' },
      el(
        'div',
        { class: 'section-head' },
        el('h2', { id: 'entdecken' }, t('rezepte.ueberschrift')),
        count,
      ),
      chips,
      filterNote(),
      el('p', { class: 'draft-line', role: 'note' }, icon('info', 'icon--sm'), t('daten.hinweis')),
    ),
    empty,
    grid,
  ];
}

export function dataError(): Node[] {
  return [
    el(
      'div',
      { class: 'empty-state', role: 'alert' },
      el('span', { class: 'empty-state__icon' }, icon('warning', 'icon--xl')),
      el('h1', {}, t('fehler.titel')),
      el('p', {}, t('fehler.text')),
    ),
  ];
}

export function notFound(backHref: string): Node[] {
  return [
    el(
      'div',
      { class: 'empty-state' },
      el('span', { class: 'empty-state__icon' }, icon('question', 'icon--xl')),
      el('h1', { tabindex: '-1' }, t('fehlt.titel')),
      el('p', {}, t('fehlt.text')),
      el('a', { class: 'btn', href: backHref }, t('zurueck')),
    ),
  ];
}
