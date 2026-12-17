import { KATEGORIEN_ANZEIGEN } from '../einstellungen';
import { filterRecipes, type Selection } from '../kern/filter';
import type { Food } from '../kern/lebensmittel';
import type { Collection, Recipe } from '../kern/rezepte';
import type { SavedShake } from '../kern/shakes';
import { searchStart, suggestStart } from '../kern/startsuche';
import { photo } from './bild';
import { el, icon, type IconName } from './dom';
import { heart } from './herz';
import { filterNote, recipeMark } from './markierung';
import { IDEAS_HREF, MIXER_HREF, recipeHref } from './routen';
import { t } from './texte';
import { suggestionList } from './vorschlagsliste';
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

/** 	itleTag: Steht die Karte direkt unter der Seitenüberschrift (h1), ist der Titel eine h2, sonst eine h3. */
export function card(recipe: Recipe, titleTag: 'h2' | 'h3' = 'h3'): HTMLElement {
  return el(
    'article',
    { class: 'recipe-card' },
    el('div', { class: 'recipe-card__fav' }, heart(recipe)),
    photo(recipe.id, `photo--card photo--${recipe.tone}`, t('bild.alt', recipe.title.de)),
    el(
      'div',
      { class: 'recipe-card__body' },
      el(titleTag, { class: 'recipe-card__title' }, el('a', { href: recipeHref(recipe.id) }, recipe.title.de)),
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

/** Die selbst gespeicherten Shakes für „Meine“ und die Suche; frisch aus dem Speicher geladen. */
export interface OwnShakes {
  /** false, wenn die gespeicherten Shakes nicht lesbar sind; dann gibt es keine Treffer und keine Liste. */
  readable: boolean;
  /** In der Reihenfolge des Speichers, die ältesten zuerst. */
  shakes: readonly SavedShake[];
  /** Alle bekannten Zutaten für die Suche, auch die eigenen. */
  foods: readonly Food[];
  /** Karten mit Herz, Hinweisen zum Allergenfilter und Foto; `inOrder`: genau in dieser Reihenfolge. */
  list(shakes: readonly SavedShake[], inOrder: boolean): HTMLElement;
}

export interface Overview {
  nodes: Node[];
  /** Die Liste „Meine“ und die Suche beim nächsten Bedarf neu aus dem Speicher laden. */
  refreshOwn(): void;
  /** Allergenfilter oder Herzen haben sich geändert: gebaute Listen der eigenen Shakes neu zeichnen. */
  redrawOwn(): void;
}

const OWN = 'meine';

const ownCount = (n: number): string => (n === 1 ? t('meine.anzahl.eins') : t('meine.anzahl.viele', n));

/** `foods`: die mitgelieferten Zutaten, damit die Suche auch Rezepte nach Zutat findet, bevor die eigenen geladen sind. */
export function overview(collection: Collection, foods: readonly Food[], source: { load(): Promise<OwnShakes> }): Overview {
  const selection: Selection = { categoryId: null, filterId: null };
  /** Ausgewählter Knopf der Filterzeile: null = „Alle“, sonst Filter-ID oder OWN. */
  let chosen: string | null = null;
  let own: OwnShakes | null = null;
  /** Die eigenen Shakes sind beim Öffnen der Seite noch nicht neu gelesen. */
  let stale = true;
  let loads = 0;
  const count = el('span', { class: 'section-head__aside', 'aria-live': 'polite' });
  const heading = el('h2', { id: 'entdecken' }, t('rezepte.ueberschrift'));
  const grid = el('div', { class: 'recipe-grid' });
  const empty = el('p', { class: 'muted' }, t('rezepte.keine'));
  const ownList = el('div', { class: 'stack', 'data-meine': '' });

  /* ---------- Suche ---------- */
  const input = el('input', {
    class: 'field__input suche-start',
    type: 'search',
    'aria-label': t('suche.start'),
    placeholder: t('suche.start'),
    autocomplete: 'off',
    enterkeyhint: 'search',
  });
  const searchCount = el('p', { class: 'section-head__aside', role: 'status' });
  const didYouMean = el('div', { class: 'mixer-meintest', role: 'status' });
  const hitGrid = el('div', { class: 'recipe-grid' });
  const hitRecipes = el('section', { class: 'stack', 'aria-labelledby': 'suche-rezepte' }, el('h2', { id: 'suche-rezepte' }, t('suche.start.rezepte')), hitGrid);
  const hitOwn = el('div', { class: 'stack' });
  const hitShakes = el('section', { class: 'stack', 'aria-labelledby': 'suche-meine' }, el('h2', { id: 'suche-meine' }, t('shakes.titel')), hitOwn);
  const results = el(
    'div',
    { class: 'stack suche-treffer' },
    searchCount,
    didYouMean,
    hitRecipes,
    hitShakes,
    filterNote(),
    el('p', { class: 'draft-line', role: 'note' }, icon('info', 'icon--sm'), t('daten.hinweis')),
  );
  results.hidden = true;
  const ownEmpty = el(
    'div',
    { class: 'stack', 'data-meine-leer': '' },
    el('p', { class: 'muted' }, t('meine.leer')),
    el(
      'div',
      { class: 'btn-row' },
      el('a', { class: 'btn btn--secondary btn--small', href: MIXER_HREF }, t('meine.leer.mixer')),
      el('a', { class: 'btn btn--secondary btn--small', href: IDEAS_HREF }, t('meine.leer.ideen')),
    ),
  );
  const ownProblem = el('p', { role: 'alert' }, t('shakes.defekt'));

  const query = (): string => (input.value ?? '').trim();
  const needsOwn = (): boolean => query() !== '' || chosen === OWN;

  const drawSearch = (): void => {
    const wanted = query();
    results.hidden = wanted === '';
    sections.hidden = wanted !== '';
    if (wanted === '') return;
    const found = searchStart(collection.recipes, own?.readable ? own.shakes : [], own?.foods ?? foods, wanted);
    const hits = found.status === 'treffer' ? found : { recipes: [], shakes: [] };
    const total = hits.recipes.length + hits.shakes.length;
    // Solange die eigenen Shakes noch laden, steht „keine Treffer“ noch nicht fest.
    const loading = own === null;
    searchCount.textContent =
      found.status === 'treffer'
        ? total === 1 ? t('suche.start.anzahl.eins') : t('suche.start.anzahl.viele', total)
        : found.status === 'keine' && !loading ? t('suche.start.keine', wanted) : '';
    didYouMean.replaceChildren(
      ...(found.status === 'meintest' && !loading
        ? [
            el('span', {}, t('suche.start.meintest')),
            ...found.suggestions.map((term) => {
              const suggestion = el('button', { class: 'btn btn--secondary btn--small', type: 'button', 'data-meintest': term }, term);
              suggestion.addEventListener('click', () => {
                input.value = term;
                drawSearch();
              });
              return suggestion;
            }),
          ]
        : []),
    );
    hitGrid.replaceChildren(...hits.recipes.map((recipe) => card(recipe)));
    hitRecipes.hidden = hits.recipes.length === 0;
    hitOwn.replaceChildren(...(own && hits.shakes.length > 0 ? [own.list(hits.shakes, true)] : []));
    hitShakes.hidden = hits.shakes.length === 0;
  };

  const drawOwn = (): void => {
    const showing = chosen === OWN;
    ownList.hidden = !showing;
    if (!showing) return;
    if (own === null) {
      ownList.replaceChildren();
    } else if (!own.readable) {
      ownList.replaceChildren(ownProblem);
    } else if (own.shakes.length === 0) {
      ownList.replaceChildren(ownEmpty);
    } else {
      ownList.replaceChildren(own.list(own.shakes, false));
    }
    count.textContent = own?.readable && own.shakes.length > 0 ? ownCount(own.shakes.length) : '';
  };

  /** Lädt die eigenen Shakes, wenn sie gebraucht werden und nicht schon frisch da sind. */
  const ensureOwn = (): void => {
    if ((own !== null && !stale) || !needsOwn()) return;
    loads += 1;
    const current = loads;
    void source.load().then((loaded) => {
      if (current !== loads) return;
      own = loaded;
      stale = false;
      drawOwn();
      drawSearch();
    });
  };

  const update = (): void => {
    const showingOwn = chosen === OWN;
    const visible = showingOwn ? [] : filterRecipes(collection.recipes, selection);
    heading.textContent = showingOwn ? t('shakes.titel') : t('rezepte.ueberschrift');
    grid.hidden = showingOwn;
    count.textContent = showingOwn
      ? ''
      : visible.length === 1 ? t('rezepte.anzahl.eins') : t('rezepte.anzahl.viele', visible.length);
    grid.replaceChildren(...visible.map((recipe) => card(recipe)));
    empty.hidden = showingOwn || visible.length > 0;
    drawOwn();
    ensureOwn();
  };

  // Vorschläge zum Antippen: Namen und Zutaten, ab 2 Buchstaben, höchstens 5.
  const suggestions = suggestionList(input, {
    id: 'start',
    query: () => input.value ?? '',
    find: (text) => suggestStart(collection.recipes, own?.readable ? own.shakes : [], own?.foods ?? foods, text),
    label: (term) => term,
    pick: (term) => {
      input.value = term;
      ensureOwn();
      drawSearch();
    },
  });
  input.addEventListener('input', () => {
    ensureOwn();
    drawSearch();
  });
  // „Suchen“ auf der Tastatur schließt sie; gesucht wird schon beim Tippen.
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') input.blur();
  });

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

  // Eine Zeile, die sich gleichmäßig füllt; erst wenn es nicht mehr passt, bricht sie um.
  const chips = toggleGroup(
    { class: 'chip-row chip-row--fill', 'aria-label': t('filter.label') },
    'chip',
    [
      { id: null, content: [t('filter.alle')] },
      ...collection.filters.map(({ id, label }) => ({ id, content: [label.de] })),
      { id: OWN, content: [t('filter.meine')] },
    ],
    (id) => {
      chosen = id;
      selection.filterId = id === OWN ? null : id;
      update();
    },
  );

  const sections = el(
    'div',
    { class: 'stack' },
    el(
      'section',
      { class: 'filters', 'aria-labelledby': 'entdecken' },
      el('div', { class: 'section-head' }, heading, count),
      chips,
      filterNote(),
      el('p', { class: 'draft-line', role: 'note' }, icon('info', 'icon--sm'), t('daten.hinweis')),
    ),
    empty,
    grid,
    ownList,
  );

  update();

  return {
    nodes: [hero(), ...(KATEGORIEN_ANZEIGEN ? [categories] : []), el('div', { class: 'suche-start-zeile' }, input, suggestions), results, sections],
    refreshOwn: () => {
      stale = true;
      ensureOwn();
    },
    redrawOwn: () => {
      drawOwn();
      drawSearch();
    },
  };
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
