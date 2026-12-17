/**
 * Shake-Mixer: zusammenstellen, prüfen, speichern und gespeicherte Shakes ansehen.
 * Zutaten als Kacheln in aufklappbaren Kategorien, Mengen in einem Blatt von unten.
 */
import { ingredientFoods, isBlocked } from '../kern/allergenfilter';
import type { Photo } from '../kern/foto';
import { needsHeating, safetyHints } from '../kern/hinweise';
import { EU_GROUPS, MIXER_GROUPS, type EuGroup, type Food, type MixerGroup } from '../kern/lebensmittel';
import {
  changeAmount,
  fillLevel,
  LINSEED_MAX,
  maxAmount,
  measureText,
  mixColor,
  mixIngredients,
  toStored,
  type Mix,
} from '../kern/mixer';
import { loadIntoMixer, mergeEdit, type Gap } from '../kern/uebernehmen';
import { NAME_MAX } from '../kern/name';
import type { ScaledIngredient } from '../kern/portion';
import type { SavedShake, ShakeIngredient } from '../kern/shakes';
import { lookupFood, suggestFoods } from '../kern/zutatensuche';
import { frozenIfHintBox, hintBox, mixAllergens, nutrientRows } from './detail';
import { el, icon, type IconName } from './dom';
import { discardPhoto, photoChoice, photoImage, type PhotoChoice } from './foto';
import { heart } from './herz';
import { filterNote as listNote, filterWarning, groupNames, statusLines } from './markierung';
import { mixerGraphic } from './mixer-grafik';
import { infoLink } from './info-knopf';
import { CUSTOM_HREF, MIXER_DONE_HREF, MIXER_HREF, shakeHref, SHAKES_HREF } from './routen';
import { shareButton } from './teilen';
import { shareText } from './teilen-text';
import { formatNumber, t, type TextKey } from './texte';
import { suggestionList } from './vorschlagsliste';
import { assumptions, gramText, kcalText, nutritionOf } from './werte';
import { picture } from './zutatenbild';

/** Der gerade gemixte Shake; bis auf Foto und offene Kategorien als Zwischenstand gespeichert. */
export interface Draft extends PhotoChoice {
  mix: Mix;
  /** Zutaten mit eingeschaltetem „tiefgekühlt“. */
  frozen: Set<string>;
  name: string;
  /** Aufgeklappte Kategorien, damit „Zutaten ändern“ dort weitermacht. */
  open: Set<MixerGroup>;
  /** Gesetzt, solange ein gespeicherter Shake bearbeitet wird. */
  edit?: { original: SavedShake; loaded: Mix };
  /** Was beim Laden nicht oder nicht ganz in den Mixer kam. */
  gaps?: Gap[];
  /** Was in den Mixer geladen wurde; `portion`: 1 Portion eines Rezepts. */
  source?: { name: string; portion: boolean };
}

/** Die Zutaten, die beim Speichern geschrieben würden. */
export const draftIngredients = (draft: Draft, foods: readonly Food[]): ShakeIngredient[] =>
  draft.edit
    ? mergeEdit(draft.edit.original.ingredients, draft.edit.loaded, draft.mix, draft.frozen, foods)
    : toStored(draft.mix, draft.frozen);

/** Entwurf zum Bearbeiten eines gespeicherten Shakes. */
export function editDraft(shake: SavedShake, foods: readonly Food[]): Draft {
  const { mix, frozen, gaps } = loadIntoMixer(shake.ingredients, foods);
  return { ...emptyDraft(), mix, frozen, name: shake.name, edit: { original: shake, loaded: new Map(mix) }, gaps };
}

/**
 * Entwurf aus einem Rezept (1 Portion) oder eigenen Shake. Das Original bleibt unberührt;
 * was der Filter ausschließt oder die Höchstmenge kürzt, steht in `gaps`.
 */
export function loadDraft(
  ingredients: readonly ShakeIngredient[],
  foods: readonly Food[],
  filter: readonly EuGroup[],
  source?: Draft['source'],
): Draft {
  const { mix, frozen, gaps } = loadIntoMixer(ingredients, foods, filter);
  return { ...emptyDraft(), mix, frozen, gaps, ...(source ? { source } : {}) };
}

/** Nennt jede Zutat, die nicht oder nicht ganz im Mixer ist, mit Grund. */
function gapNotice(draft: Draft, foods: readonly Food[]): HTMLElement[] {
  if (!draft.gaps?.length) return [];
  const editing = draft.edit !== undefined;
  const lines = draft.gaps.map(({ foodId, reason, from, to, blocked }) => {
    const food = foods.find((entry) => entry.id === foodId);
    if (!food) return t(editing ? 'uebernahme.unbekannt.bleibt' : 'uebernahme.unbekannt', foodId);
    const amount = (value: number) => `${formatNumber(value)} ${food.mixer?.unit ?? 'g'}`;
    if (reason === 'filter') {
      const why = blocked ? statusLines(blocked) : [];
      return `${food.name.de}: ${t('uebernahme.filter', why.join('; '))}`;
    }
    if (editing) {
      return `${food.name.de}: ${t('uebernahme.hoechstmenge.bleibt', amount(from))} ${t('uebernahme.imMixer', amount(to))}`;
    }
    if (to === 0) return `${food.name.de}: ${t('uebernahme.hoechstmenge.ohne')}`;
    return `${food.name.de}: ${t('uebernahme.hoechstmenge', amount(to))} ${t('uebernahme.statt', amount(from))}`;
  });
  return [
    el(
      'div',
      { class: 'mix-limit uebernahme', role: editing ? 'status' : 'alert' },
      el('strong', {}, t(editing ? 'uebernahme.titel.bearbeiten' : 'uebernahme.titel')),
      el('ul', {}, ...lines.map((line) => el('li', {}, line))),
    ),
  ];
}

export const emptyDraft = (): Draft => ({ mix: new Map(), frozen: new Set(), name: '', open: new Set() });

/** Alle Zutaten mit Mixer-Angaben. */
export const mixerFoods = (foods: readonly Food[]): Food[] => foods.filter((food) => food.mixer);

const CATEGORY_IMAGES: Record<MixerGroup, string> = {
  fluessig: '1f95b',
  joghurt: '1f963',
  obst: '1f353',
  gemuese: '1f955',
  nuesse: '1f95c',
  getreide: '1f33e',
  suesse: '1f36f',
  extras: '1f368',
};

const foodPicture = (food: Food) => picture(food.image, food.name.de, food.color);

const amountText = (food: Food, amount: number): string => {
  const measure = measureText(food, amount);
  return `${formatNumber(amount)} ${food.mixer?.unit ?? 'g'}${measure ? ` (${measure})` : ''}`;
};

const proteinText = (stored: ReturnType<typeof nutritionOf>): string =>
  `${t('naehrwert.protein')} ${gramText('protein', stored.protein) ?? t('naehrwert.fehlt')}`;

/** Violettes Kopfband, mit Zurück-Pfeil auf den Unterseiten. */
function head(
  title: string,
  back?: { href: string; label: TextKey; click?: (event: Event) => void },
  ...extra: Node[]
): HTMLElement {
  const arrow = back && el('a', { class: 'icon-btn', href: back.href, 'aria-label': t(back.label) }, icon('arrow-left'));
  if (back?.click) arrow?.addEventListener('click', back.click);
  return el(
    'div',
    { class: 'mixer-kopf' },
    ...(arrow ? [arrow] : []),
    el('div', { class: 'mixer-kopf__text' }, el('h1', { tabindex: '-1' }, title)),
    ...extra,
  );
}

const body = (...content: Node[]) => el('div', { class: 'page page--top mixer-inhalt' }, ...content);

const button = (style: string, label: TextKey, name?: IconName) =>
  el('button', { class: `btn ${style}`, type: 'button' }, ...(name ? [icon(name)] : []), t(label));

/** Schalter „tiefgekühlt“ einer Zutat. */
function frozenSwitch(draft: Draft, food: Food, changed: () => void): { label: HTMLElement; input: HTMLInputElement } {
  const input = el('input', {
    type: 'checkbox',
    role: 'switch',
    'data-frozen': food.id,
    'aria-label': t('mixer.tiefgekuehlt.schalter', food.name.de),
  });
  input.checked = draft.frozen.has(food.id);
  input.addEventListener('change', () => {
    if (input.checked) draft.frozen.add(food.id);
    else draft.frozen.delete(food.id);
    changed();
  });
  return { label: el('label', { class: 'mix-frost' }, input, el('span', {}, t('mixer.tiefgekuehlt'))), input };
}

/** Blatt von unten. „Fertig“ und Esc schließen es. */
function sheet(id: string, title: TextKey, ...content: Node[]) {
  const done = button('btn--primary btn--small', 'mixer.fertig');
  const dialog = el(
    'dialog',
    { class: 'blatt', id, 'aria-labelledby': `${id}-titel` },
    el('div', { class: 'blatt__kopf' }, el('h2', { id: `${id}-titel` }, t(title)), done),
    el('div', { class: 'blatt__inhalt' }, ...content),
  );
  done.addEventListener('click', () => dialog.close?.());
  // Tipp auf den abgedunkelten Hintergrund.
  dialog.addEventListener('click', (event) => {
    if (event?.target === dialog) dialog.close?.();
  });
  return dialog;
}

export interface MixerOptions {
  filter?: readonly EuGroup[];
  /** Zuletzt benutzte Zutaten, neueste zuerst. */
  recent?: readonly string[];
  /** Die Auswahl im Allergen-Blatt hat sich geändert. */
  onFilter?: (groups: EuGroup[]) => void;
  /** Die Mischung wurde durch eine Bedienung geändert. */
  onChange?: () => void;
  /** Eine Zutat wurde in die Mischung genommen. */
  onUsed?: (foodId: string) => void;
  /** „Abbrechen“ beim Bearbeiten. */
  onCancelEdit?: () => void;
  /** Die Person will den gesuchten, unbekannten Begriff als eigene Zutat anlegen (erst im Formular bestätigt). */
  onCreate?: (name: string) => void;
  /** Gespeicherte Daten, die nicht lesbar sind: Der Mixer sagt es, damit „Speichern“ nicht überrascht. */
  problems?: readonly ('mixer.problem.eigene' | 'mixer.problem.shakes')[];
}

/** Die Zusammenstellung. `bar` steht unten am Bildschirm. */
export function mixerView(
  draft: Draft,
  foods: readonly Food[],
  { filter: initialFilter = [], recent = [], onFilter, onUsed, onChange, onCancelEdit, onCreate, problems = [] }: MixerOptions = {},
): { content: Node[]; bar: HTMLElement } {
  let filter = [...initialFilter];
  const graphic = mixerGraphic();
  const clear = button('btn--secondary', 'mixer.leeren');
  const amounts = button('btn--secondary', 'mixer.mengen');
  amounts.setAttribute('aria-haspopup', 'dialog');
  const next = button('btn--primary', 'mixer.weiter');
  const refreshers: (() => void)[] = [];
  const ingredientsNow = () => mixIngredients(toStored(draft.mix, draft.frozen), foods);

  const update = (): void => {
    const ingredients = ingredientsNow();
    const empty = ingredients.length === 0;
    graphic.show(fillLevel(ingredients), mixColor(ingredients));
    // aria-disabled statt disabled: der Tastaturfokus bleibt auf der Taste.
    clear.setAttribute('aria-disabled', String(empty));
    next.setAttribute('aria-disabled', String(empty));
    next.textContent = t(empty ? 'mixer.erst' : 'mixer.weiter');
    amounts.hidden = empty;
    chips.hidden = empty;
    for (const refresh of refreshers) refresh();
  };

  /** Nach jeder Änderung an der Mischung. */
  const changed = (): void => {
    update();
    onChange?.();
  };

  /** Kachel: tippen nimmt die Zutat mit einem Schritt, nochmals tippen nimmt sie heraus. */
  const tile = (food: Food): HTMLElement => {
    const check = el('span', { class: 'kachel__haken', 'aria-hidden': 'true' }, icon('check', 'icon--sm'));
    const element = el(
      'button',
      { class: 'kachel', type: 'button', 'data-tile': food.id },
      foodPicture(food),
      el('span', { class: 'kachel__name' }, food.name.de),
      check,
    );
    element.addEventListener('click', () => {
      if (draft.mix.has(food.id)) {
        const next = new Map(draft.mix);
        next.delete(food.id);
        draft.mix = next;
        draft.frozen.delete(food.id);
      } else {
        draft.mix = changeAmount(draft.mix, food, 1, foods);
        if (draft.mix.has(food.id)) onUsed?.(food.id);
      }
      changed();
    });
    const item = el('li', {}, element);
    refreshers.push(() => {
      element.setAttribute('aria-pressed', String(draft.mix.has(food.id)));
      item.hidden = isBlocked(food, filter);
    });
    return item;
  };

  /** Hinweis, sobald die Höchstmenge Leinsamen erreicht ist, mit der Tagesmenge. */
  const linseedNote = (): HTMLElement => {
    // Bleibt bestehen, damit Screenreader den Hinweis ansagen.
    const note = el('p', { class: 'mix-limit', role: 'status' });
    refreshers.push(() => {
      const grams = ingredientsNow()
        .filter(({ food }) => food.tags.includes('leinsamen_roh'))
        .reduce((sum, { amount }) => sum + amount, 0);
      const text = grams >= LINSEED_MAX ? `${t('mixer.leinsamen.max', LINSEED_MAX)} ${t('leinsamen.bfr')}` : '';
      const appeared = text !== '' && note.textContent === '';
      note.textContent = text;
      // Der Hinweis steht unter der Liste und läge sonst außerhalb des sichtbaren Bereichs.
      if (appeared) note.scrollIntoView?.({ block: 'nearest' });
    });
    return note;
  };

  /* ---------- Mengen-Blatt ---------- */
  const amountRows = foods.map((food) => {
    const unit = food.mixer?.unit ?? 'g';
    const measure = el('span', { class: 'mix-row__amount' });
    // Textfeld mit Zahlentastatur: type="number" ließe auch Komma, Minus und „e“ zu.
    const field = el('input', {
      class: 'mix-menge__feld',
      type: 'text',
      inputmode: 'numeric',
      pattern: '[0-9]*',
      maxlength: '5',
      autocomplete: 'off',
      enterkeyhint: 'done',
      'aria-label': t('mixer.menge', `${food.name.de} (${unit})`),
      'data-amount': food.id,
    });
    const limit = el('p', { class: 'mix-row__grenze', role: 'status' });
    let limitTimer: ReturnType<typeof setTimeout> | undefined;
    const showLimit = (max: number): void => {
      clearTimeout(limitTimer);
      limit.textContent = max > 0 ? t('mixer.menge.begrenzt', `${formatNumber(max)} ${unit}`) : '';
      limitTimer = setTimeout(() => (limit.textContent = ''), 5000);
    };
    /** Getippt, aber noch nicht übernommen. */
    let typed = false;
    const typedNumber = (): number => (/^\d+$/.test(field.value.trim()) ? Number(field.value.trim()) : 0);
    // Schon beim Tippen begrenzen: Beim Verlassen über „Fertig“ sähe man den Hinweis nicht mehr.
    field.addEventListener('input', () => {
      typed = true;
      const max = maxAmount(draft.mix, food, foods);
      if (typedNumber() <= max) return;
      // Ist nichts mehr frei (Leinsamen), bleibt der alte Wert.
      if (max > 0) field.value = String(max);
      showLimit(max);
    });
    /** Leer, 0 oder keine ganze Zahl: Der alte Wert kommt zurück, nichts wird entfernt. */
    const commit = (): void => {
      if (!typed) return;
      typed = false;
      const amount = Math.min(typedNumber(), maxAmount(draft.mix, food, foods));
      if (amount > 0) draft.mix = new Map(draft.mix).set(food.id, amount);
      changed();
    };
    field.addEventListener('change', commit);
    field.addEventListener('blur', commit);
    // Antippen markiert den Wert, damit die neue Zahl ihn ersetzt.
    field.addEventListener('focus', () => field.select?.());
    field.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') field.blur();
    });
    const stepButton = (name: IconName, label: TextKey, direction: 1 | -1, style: string) => {
      const element = el(
        'button',
        {
          class: `mix-btn ${style}`,
          type: 'button',
          'aria-label': t(label, food.name.de),
          'data-step': String(direction),
          'data-food': food.id,
        },
        icon(name),
      );
      element.addEventListener('click', () => {
        // Nicht jeder Browser verlässt das Feld beim Tippen auf eine Taste.
        commit();
        limit.textContent = '';
        draft.mix = changeAmount(draft.mix, food, direction, foods);
        changed();
      });
      return element;
    };
    const less = stepButton('minus', 'mixer.weniger', -1, 'mix-btn--weniger');
    const more = stepButton('plus', 'mixer.mehr', 1, 'mix-btn--mehr');
    const frost = food.frozenSwitch ? frozenSwitch(draft, food, changed) : null;
    refreshers.push(() => {
      const amount = draft.mix.get(food.id) ?? 0;
      measure.textContent = measureText(food, amount) ?? '';
      if (!typed) field.value = String(amount);
      less.setAttribute('aria-disabled', String(amount === 0));
      more.setAttribute('aria-disabled', String(amount >= maxAmount(draft.mix, food, foods)));
      if (frost) frost.input.checked = draft.frozen.has(food.id);
    });
    const element = el(
      'li',
      { class: 'mix-row', 'data-row': food.id },
      foodPicture(food),
      el(
        'div',
        { class: 'mix-row__text' },
        el('span', { class: 'mix-row__name' }, food.name.de),
        measure,
        ...(frost ? [frost.label] : []),
      ),
      el(
        'div',
        { class: 'mix-menge' },
        less,
        el('label', { class: 'mix-menge__wert' }, field, el('span', { 'aria-hidden': 'true' }, unit)),
        more,
      ),
      limit,
    );
    return { food, element, commit };
  });
  /** Beim Bearbeiten bleiben Zutaten erhalten, die diese Version nicht kennt. */
  const unknownKept = draft.edit?.original.ingredients.some(({ foodId }) => !foods.some((food) => food.id === foodId)) ?? false;
  const mixWarning = () =>
    stillInside(filterWarning(ingredientsNow().map(({ food }) => food), filter, unknownKept, true), draft.mix, foods, filter);
  const sheetWarning = el('div', {});
  refreshers.push(() => sheetWarning.replaceChildren(...mixWarning()));
  const amountSheet = sheet(
    'blatt-mengen',
    'mixer.mengen',
    sheetWarning,
    el('ul', { class: 'mix-list' }, ...amountRows.map(({ element }) => element)),
    linseedNote(),
  );
  let opener: HTMLElement | null = null;
  const openAmounts = (from: HTMLElement) => {
    if (draft.mix.size === 0) return;
    opener = from;
    // Nur beim Öffnen: Eine auf 0 verringerte Zeile bleibt stehen, bis das Blatt zu ist.
    for (const { food, element } of amountRows) element.hidden = !draft.mix.has(food.id);
    amountSheet.showModal?.();
  };
  // Ist der Auslöser inzwischen verschwunden, bekommt die Weiter-Taste den Fokus.
  amountSheet.addEventListener('close', () => {
    // Esc schließt, ohne dass das Feld vorher verlassen wird.
    for (const { commit } of amountRows) commit();
    if (opener?.hidden) next.focus?.();
  });
  amounts.addEventListener('click', () => openAmounts(amounts));

  /* ---------- Gewählte Zutaten in der Leiste ---------- */
  const chips = el(
    'ul',
    { class: 'mixer-gewaehlt', 'aria-label': t('mixer.gewaehlte') },
    ...foods.map((food) => {
      const text = el('span', {});
      const chip = el('button', { class: 'mixer-chip', type: 'button', 'data-chip': food.id, 'aria-haspopup': 'dialog' }, text);
      chip.addEventListener('click', () => openAmounts(chip));
      const item = el('li', {}, chip);
      refreshers.push(() => {
        const amount = draft.mix.get(food.id);
        const blocked = amount !== undefined && isBlocked(food, filter);
        item.hidden = amount === undefined;
        chip.setAttribute('class', blocked ? 'mixer-chip mixer-chip--gefiltert' : 'mixer-chip');
        text.textContent =
          amount === undefined
            ? ''
            : `${blocked ? `⚠ ${t('filter.markiert')}: ` : ''}${food.name.de} · ${formatNumber(amount)} ${food.mixer!.unit}`;
      });
      return item;
    }),
  );

  /* ---------- Was geladen wurde, mit den Mengen ---------- */
  const loaded = el('div', { class: 'mix-geladen', role: 'status' });
  refreshers.push(() => {
    const entries = draft.source ? ingredientsNow() : [];
    loaded.hidden = entries.length === 0;
    if (!draft.source || entries.length === 0) return loaded.replaceChildren();
    const title = draft.source.portion ? 'geladen.portion' : 'geladen.titel';
    loaded.replaceChildren(
      el('strong', {}, t(title, draft.source.name)),
      el('ul', {}, ...entries.map(({ food, amount }) => el('li', {}, `${food.name.de} ${formatNumber(amount)} ${food.mixer!.unit}`))),
    );
  });

  /* ---------- Kategorien ---------- */
  const categories = MIXER_GROUPS.map((group) => {
    const members = foods.filter((food) => food.mixer?.group === group);
    const chosen = el('span', { class: 'kategorie__zahl' });
    const empty = el('p', { class: 'kategorie__leer' }, t('filter.kategorie.leer'));
    const content = el(
      'div',
      { class: 'kategorie__inhalt', id: `kategorie-${group}` },
      el('ul', { class: 'kacheln' }, ...members.map(tile)),
      empty,
    );
    const toggle = el(
      'button',
      { class: 'kategorie__kopf', type: 'button', 'aria-controls': `kategorie-${group}`, 'data-group': group },
      picture(CATEGORY_IMAGES[group], t(`mixer.gruppe.${group}`)),
      el('span', { class: 'kategorie__name' }, t(`mixer.gruppe.${group}`)),
      chosen,
      icon('chevron-down', 'kategorie__pfeil'),
    );
    const show = () => {
      const open = draft.open.has(group);
      toggle.setAttribute('aria-expanded', String(open));
      content.hidden = !open;
    };
    toggle.addEventListener('click', () => {
      if (!draft.open.delete(group)) draft.open.add(group);
      show();
    });
    show();
    refreshers.push(() => {
      const count = members.filter((food) => draft.mix.has(food.id)).length;
      chosen.textContent = count > 0 ? t('mixer.gewaehlt', count) : '';
      empty.hidden = !members.every((food) => isBlocked(food, filter));
    });
    return el('section', { class: 'kategorie' }, el('h2', {}, toggle), content);
  });

  /* ---------- Zuletzt benutzt ---------- */
  const recentFoods = recent.flatMap((id) => foods.find((food) => food.id === id) ?? []);
  const recentRow = el(
    'section',
    { class: 'zuletzt' },
    el('h2', {}, t('mixer.zuletzt')),
    el('ul', { class: 'zuletzt__reihe' }, ...recentFoods.map(tile)),
  );
  refreshers.push(() => (recentRow.hidden = recentFoods.every((food) => isBlocked(food, filter))));
  const list = el('div', { class: 'mixer-liste' }, recentRow, ...categories);

  /* ---------- Suche ---------- */
  // Suche über alle Kategorien: eigene Treffer, solange etwas im Feld steht.
  const input = el('input', {
    class: 'field__input mixer-suche',
    type: 'search',
    'aria-label': t('mixer.suche'),
    placeholder: t('mixer.suche'),
    autocomplete: 'off',
    enterkeyhint: 'search',
  });
  const hitTiles = new Map(foods.map((food) => [food.id, tile(food)]));
  const nothing = el('p', { class: 'mixer-treffer__leer', role: 'status' });
  const hiddenNote = el('p', { class: 'mixer-treffer__leer', role: 'status' });
  const hitList = el('ul', { class: 'kacheln' });
  // „Meintest du …?“: nur bei Tippfehlern, nie für etwas, das der Allergenfilter ausblendet.
  const didYouMean = el('div', { class: 'mixer-meintest', role: 'status' });
  // Nichts wird still angelegt: Die Taste führt nur zum Formular, das erst noch bestätigt wird.
  const createOwn = el('button', { class: 'btn btn--secondary btn--block', type: 'button', 'data-eigen-anlegen': '' });
  createOwn.hidden = true;
  createOwn.addEventListener('click', () => onCreate?.((input.value ?? '').trim()));
  const results = el('div', { class: 'mixer-treffer' }, didYouMean, nothing, hitList, hiddenNote, createOwn);
  const search = (): void => {
    const query = (input.value ?? '').trim();
    const lookup = lookupFood(foods, query, filter);
    createOwn.hidden = !onCreate || query === '' || !(lookup.status === 'unbekannt' || lookup.status === 'meintest');
    createOwn.textContent = t('mixer.suche.eigene', query);
    const hits = lookup.status === 'treffer' ? lookup.hits : [];
    const hidden = lookup.status === 'unbekannt' ? 0 : lookup.hidden;
    hitList.replaceChildren(...hits.flatMap((food) => hitTiles.get(food.id) ?? []));
    list.hidden = query !== '';
    results.hidden = query === '';
    if (query !== '' && lookup.status === 'meintest') {
      didYouMean.replaceChildren(
        el('span', {}, t('mixer.suche.meintest')),
        ...lookup.suggestions.map((food) => {
          const suggestion = el('button', { class: 'btn btn--secondary btn--small', type: 'button', 'data-meintest': food.id }, food.name.de);
          suggestion.addEventListener('click', () => {
            input.value = food.name.de;
            search();
          });
          return suggestion;
        }),
      );
    } else didYouMean.replaceChildren();
    nothing.textContent = query !== '' && hits.length === 0 && lookup.status !== 'meintest' ? t('mixer.suche.leer') : '';
    hiddenNote.textContent = query !== '' && hidden > 0 ? t('mixer.suche.ausgeblendet', hidden) : '';
  };
  input.addEventListener('input', search);
  // Vorschläge zum Antippen wie auf der Startseite; der Allergenfilter blendet auch hier aus.
  // `filter` wird beim Ändern des Filters ersetzt, daher bei jeder Suche neu gelesen.
  const suggestions = suggestionList(input, {
    id: 'mixer',
    query: () => input.value ?? '',
    find: (text) => suggestFoods(foods, text, filter),
    label: (food) => food.name.de,
    pick: (food) => {
      input.value = food.name.de;
      search();
    },
  });
  // „Suchen“ auf der Tastatur schließt sie; gefiltert ist schon beim Tippen.
  // Die Vorschlagsliste hängt ihren Tastendruck zuerst an und fängt Eingabe bei gewähltem Vorschlag ab.
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') input.blur();
  });

  /* ---------- Allergenfilter ---------- */
  const filterButton = el('button', { class: 'allergen-knopf', type: 'button', 'aria-haspopup': 'dialog' });
  const warning = el('div', { class: 'mixer-warnung' });
  const filterNote = el('p', { class: 'filter-aktiv' });
  const boxes = EU_GROUPS.map((group) => {
    const box = el('input', { type: 'checkbox', 'data-group': group });
    box.checked = filter.includes(group);
    box.addEventListener('change', () => {
      applyFilter(EU_GROUPS.filter((entry) => (entry === group ? box.checked : filter.includes(entry))));
    });
    return { box, item: el('li', {}, el('label', { class: 'allergen-wahl' }, box, el('span', {}, t(`gruppe.${group}`)))) };
  });
  const reset = button('btn--secondary btn--block', 'allergenblatt.aufheben');
  const filterSheet = sheet(
    'blatt-allergene',
    'allergenblatt.titel',
    el('p', { class: 'blatt__erklaerung' }, t('allergenblatt.erklaerung')),
    el('ul', { class: 'allergen-liste' }, ...boxes.map(({ item }) => item)),
    reset,
  );
  filterButton.addEventListener('click', () => filterSheet.showModal?.());
  refreshers.push(() => {
    filterButton.textContent =
      filter.length > 0 ? t('mixer.allergene.anzahl', filter.length) : t('mixer.allergene');
    filterNote.textContent = filter.length > 0 ? t('filter.aktiv', groupNames(filter)) : '';
    warning.replaceChildren(...mixWarning());
  });
  const applyFilter = (groups: EuGroup[]): void => {
    filter = groups;
    boxes.forEach(({ box }, index) => (box.checked = filter.includes(EU_GROUPS[index]!)));
    onFilter?.([...filter]);
    update();
    search();
  };
  reset.addEventListener('click', () => applyFilter([]));

  clear.addEventListener('click', () => {
    draft.mix = new Map();
    draft.frozen.clear();
    // Beim Bearbeiten bleiben Name und Hinweise: Sie gehören zum gespeicherten Shake.
    if (!draft.edit) {
      draft.name = '';
      delete draft.gaps;
      delete draft.source;
      notice.replaceChildren(loaded);
    }
    discardPhoto(draft);
    changed();
  });
  next.addEventListener('click', () => {
    if (draft.mix.size > 0) location.hash = MIXER_DONE_HREF;
  });

  update();
  search();

  const notice = el('div', { class: 'mixer-hinweis' }, loaded, ...gapNotice(draft, foods));
  const cancel = el('button', { class: 'mixer-kopf__abbrechen', type: 'button' }, t('abbrechen'));
  cancel.addEventListener('click', () => onCancelEdit?.());
  const page = el(
    'div',
    { class: 'mixer-seite' },
    el(
      'div',
      { class: 'mixer-kopf mixer-kopf--flach' },
      el('h1', { tabindex: '-1' }, t(draft.edit ? 'bearbeiten.titel' : 'mixer.titel')),
      draft.edit ? cancel : el('a', { href: SHAKES_HREF }, t('shakes.titel')),
      infoLink(),
    ),
    el('div', { class: 'mixer-suchfeld' }, input, filterButton),
    suggestions,
    el('p', { class: 'mixer-links' }, el('a', { href: CUSTOM_HREF }, t('eigen.titel'))),
    ...problems.map((key) => el('p', { class: 'mix-limit', role: 'alert', 'data-mixer-problem': key }, t(key))),
    filterNote,
    notice,
    warning,
    list,
    results,
    filterSheet,
    amountSheet,
  );
  const bar = el(
    'div',
    { class: 'mixer-bar' },
    chips,
    el('div', { class: 'mixer-bar__tasten' }, el('div', { class: 'mixer-mini' }, graphic.root), clear, amounts, next),
  );
  // Tasten nehmen dem Suchfeld den Fokus nicht: Die Tastatur bliebe sonst nicht offen, und das
  // wieder eingeblendete Menü würde die Taste unter dem Finger wegschieben.
  for (const area of [page, bar]) {
    area.addEventListener('mousedown', (event) => {
      if (document.activeElement === input && (event.target as Element).closest('button')) event.preventDefault();
    });
  }

  return { content: [page], bar };
}

/** Ergänzt die Warnung, wenn eine gefilterte Zutat schon in der Mischung ist. Entfernt wird nichts. */
function stillInside(warnings: HTMLElement[], mix: Mix, foods: readonly Food[], filter: readonly EuGroup[]): HTMLElement[] {
  const count = foods.filter((food) => mix.has(food.id) && isBlocked(food, filter)).length;
  if (count > 0) warnings[0]?.append(el('p', {}, t(count === 1 ? 'filter.drin.eine' : 'filter.drin.mehrere')));
  return warnings;
}

/** Zutaten und Summen eines Shakes, für Liste und Detailansicht gleich berechnet. */
function shakeSums(stored: readonly ShakeIngredient[], foods: readonly Food[]) {
  const ingredients = mixIngredients(stored, foods);
  const unknown = stored.filter(({ foodId }) => !foods.some((food) => food.id === foodId));
  // Unbekannte Zutaten machen die Summen unvollständig („mind.“), statt still zu fehlen.
  const sums = nutritionOf([...ingredients, ...unknown.map((entry) => ({ ...entry, unit: 'g' as const }))]);
  return { ingredients, unknown, sums };
}

/** Zutaten, Nährwerte mit Annahmen, Allergene und Hinweise. */
function shakeFacts(
  stored: readonly ShakeIngredient[],
  foods: readonly Food[],
  filter: readonly EuGroup[],
  /** Steht nach den Warnungen, vor den Zutaten. */
  photo: readonly Node[] = [],
  /** Nur bei der noch offenen Mischung: Was darin ist, lässt sich entfernen. */
  mix: Mix = new Map(),
): Node[] {
  const { ingredients, unknown, sums } = shakeSums(stored, foods);
  const assumed = assumptions(ingredients);
  const allergy = ingredientFoods(stored, foods);
  // Beeren mit Tiefkühl-Schalter, Schalter aus: Der Erhitzungshinweis bleibt als „Falls tiefgekühlt“ sichtbar.
  const maybeFrozen = !ingredients.some(needsHeating) && ingredients.some(({ food }) => food.frozenSwitch === true);
  const hints = [...safetyHints(ingredients).map((hint) => hintBox(hint, 1)), ...(maybeFrozen ? [frozenIfHintBox()] : [])];

  const row = ({ food, amount, frozen }: ScaledIngredient) =>
    el('li', {}, `${amountText(food, amount)} ${food.name.de}${frozen ? ` (${t('mixer.tiefgekuehlt')})` : ''}`);
  const card = (...content: Node[]) => el('section', { class: 'card stack' }, ...content);

  return [
    // Ungekürzt: Auch eine über der Höchstmenge liegende Zutat zählt bei den Allergenen.
    ...stillInside(filterWarning(allergy.foods, filter, allergy.incomplete, true), mix, foods, filter),
    ...(unknown.length > 0 ? [el('p', { class: 'mix-limit', role: 'alert' }, t('shakes.unbekannt'))] : []),
    ...photo,
    el(
      'section',
      { class: 'card' },
      el('h2', { class: 'visually-hidden' }, t('tab.zutaten')),
      el('ul', { class: 'mix-zutaten' }, ...ingredients.map(row)),
      el('p', { class: 'mix-summe' }, `${kcalText(sums.kcal)} · ${proteinText(sums)}`),
    ),
    ...(ingredients.some(needsHeating)
      ? [card(el('h2', {}, t('tab.zubereitung')), el('p', {}, t('schritt.tk_beere')))]
      : []),
    card(
      el('h2', {}, t('tab.naehrwerte')),
      el('dl', { class: 'nutrient-list' }, ...nutrientRows(sums, null)),
      el('p', { class: 'nutrient-note' }, t('naehrwert.fuer', t('portion.eins')), el('span', { class: 'draft-mark' }, t('daten.ungeprueft'))),
      el('p', { class: 'nutrient-explain' }, t('naehrwert.quelle')),
      ...(assumed.length > 0
        ? [
            el('h3', {}, t('naehrwert.annahmen')),
            el('ul', { class: 'bullets nutrient-assumptions' }, ...assumed.map((entry) => el('li', {}, entry))),
          ]
        : []),
    ),
    el(
      'section',
      { class: 'detail__section' },
      el(
        'div',
        { class: 'section-head' },
        el('h2', {}, t('hinweise.ueberschrift')),
      ),
      ...(hints.length > 0 ? [el('div', { class: 'stack' }, ...hints)] : []),
      mixAllergens(allergy.foods, allergy.incomplete),
    ),
  ];
}

export interface EditActions {
  copy(): Promise<void>;
  cancel(): void;
}

/** Zweiter Schritt: benennen, prüfen, speichern. Mit `draft.edit`: Änderungen speichern. */
export function summaryView(
  draft: Draft,
  foods: readonly Food[],
  save: () => Promise<void>,
  filter: readonly EuGroup[] = [],
  edit?: EditActions,
  /** Name oder „tiefgekühlt“ wurde geändert. */
  onChange?: () => void,
  /** Zurück in den Mixer über den Verlauf; ohne Angabe folgen die Links ihrer Adresse. */
  onBack?: () => void,
): Node[] {
  const original = draft.edit?.original;
  let left = false;
  const goBack = (): void => {
    if (left) return;
    left = true;
    if (onBack) onBack();
    else location.hash = MIXER_HREF;
  };
  const follow = (event: Event): void => {
    if (!onBack) return;
    event.preventDefault();
    goBack();
  };
  const change = el('a', { class: 'btn btn--ghost btn--block', href: MIXER_HREF }, t('mixer.aendern'));
  change.addEventListener('click', follow);
  // Mehrzeilig statt einzeilig: Ein langer Name bricht um und bleibt ganz lesbar und bearbeitbar (kein Verdecken am Rand).
  const input = el('textarea', {
    class: 'field__input field__input--name',
    id: 'shake-name',
    rows: '1',
    maxlength: String(NAME_MAX),
    autocomplete: 'off',
    autocapitalize: 'sentences',
    enterkeyhint: 'done',
    spellcheck: 'false',
    'aria-describedby': 'shake-name-hinweis shake-name-grenze',
    // Ein leer gelassener Name ändert beim Bearbeiten nichts.
    placeholder: original?.name ?? t('shakes.standardname'),
  });
  input.value = draft.name;
  // Wächst mit dem Inhalt: per CSS (field-sizing), sonst von Hand.
  const grow = (): void => {
    if (globalThis.CSS?.supports?.('field-sizing', 'content')) return;
    input.style.height = 'auto';
    if (input.scrollHeight > 0) input.style.height = `${input.scrollHeight + (input.offsetHeight - input.clientHeight)}px`;
  };
  globalThis.requestAnimationFrame?.(grow);
  globalThis.addEventListener?.('resize', grow);
  // Die Grenze steht immer da; erreicht oder überschritten wird sie zusätzlich gemeldet, nie still.
  const limitHint = el('span', { class: 'field__hint', id: 'shake-name-hinweis' }, t('mixer.name.hinweis', NAME_MAX));
  const limitNote = el('span', { class: 'field__hint', id: 'shake-name-grenze', role: 'status', 'data-name-grenze': '' });
  let pastedTooLong = false;
  const showLimit = (): void => {
    if (pastedTooLong) limitNote.textContent = t('mixer.name.zulang', NAME_MAX);
    // Wie maxlength in UTF-16-Einheiten gezählt: Das Feld nimmt dann nichts mehr an, auch bei Emoji.
    else limitNote.textContent = input.value.length >= NAME_MAX ? t('mixer.name.grenze', NAME_MAX) : '';
  };
  showLimit();
  input.addEventListener('paste', (event) => {
    const pasted = (event as ClipboardEvent).clipboardData?.getData('text') ?? '';
    const selected = (input.selectionEnd ?? 0) - (input.selectionStart ?? 0);
    pastedTooLong = input.value.length - selected + pasted.length > NAME_MAX;
  });
  // Eine Zeilenschaltung ist kein Zeichen des Namens: Eingabe speichert wie im einzeiligen Feld, Eingefügtes wird zum Leerzeichen.
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    (input.form ?? null)?.requestSubmit?.();
  });
  input.addEventListener('input', () => {
    if (/[\r\n]/.test(input.value)) {
      const caret = input.selectionStart;
      input.value = input.value.replace(/[\r\n]+/g, ' ');
      if (caret !== null && caret !== undefined) input.setSelectionRange?.(caret, caret);
    }
    draft.name = input.value;
    showLimit();
    grow();
    pastedTooLong = false;
    onChange?.();
  });
  const facts = el('div', { class: 'stack' });
  const refresh = () => facts.replaceChildren(...shakeFacts(draftIngredients(draft, foods), foods, filter, [], draft.mix));
  refresh();
  // Schalter auch hier: Wer das Mengen-Blatt nicht geöffnet hat, sieht ihn vor dem Speichern.
  const switches = mixIngredients(toStored(draft.mix), foods)
    .filter(({ food }) => food.frozenSwitch)
    .map(({ food }) =>
      el(
        'li',
        { class: 'mix-row' },
        el('span', { class: 'mix-row__name mix-row__text' }, food.name.de),
        frozenSwitch(draft, food, () => {
          refresh();
          onChange?.();
        }).label,
      ),
    );
  const submit = el(
    'button',
    { class: 'btn btn--primary btn--block', type: 'submit' },
    t(original ? 'bearbeiten.speichern' : 'name.speichern'),
  );
  // Beim Bearbeiten bleibt das Foto beim Shake; geändert wird es in dessen Ansicht.
  // aria-disabled statt disabled: der Tastaturfokus bleibt auf der Taste.
  const photo = original ? null : photoChoice(draft, (value) => submit.setAttribute('aria-disabled', String(value)));
  const copy = button('btn--secondary btn--block', 'bearbeiten.kopie');
  const cancel = button('btn--ghost btn--block', 'abbrechen');
  cancel.addEventListener('click', () => {
    if (original) return edit?.cancel();
    discardPhoto(draft);
    draft.name = '';
    onChange?.();
    goBack();
  });
  const form = el(
    'form',
    { class: 'stack' },
    ...gapNotice(draft, foods),
    el('div', { class: 'field' }, el('label', { class: 'field__label', for: 'shake-name' }, t('mixer.name')), input, limitHint, limitNote),
    ...(photo ? [photo] : []),
    ...(switches.length > 0 ? [el('ul', { class: 'mix-list' }, ...switches)] : []),
    facts,
    submit,
    ...(original ? [copy] : []),
    change,
    cancel,
  );
  let busy = false;
  const once = (action: () => Promise<void>): void => {
    // Doppeltes Tippen speichert nicht doppelt; ein Foto in Arbeit ginge sonst verloren.
    if (busy || draft.pending) return;
    busy = true;
    void action().finally(() => (busy = false));
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    once(save);
  });
  copy.addEventListener('click', () => once(async () => edit?.copy()));
  const title = t(original ? 'bearbeiten.titel' : 'mixer.pruefen');
  return [head(title, { href: MIXER_HREF, label: 'mixer.zurueck', click: follow }), body(form)];
}

const shakeKcal = (shake: SavedShake, foods: readonly Food[]) =>
  kcalText(shakeSums(shake.ingredients, foods).sums.kcal);

/** Kurze Warnung auf der Karte eines Shakes in Liste und Bestätigung. */
function shakeWarning(shake: SavedShake, foods: readonly Food[], filter: readonly EuGroup[]): HTMLElement[] {
  const allergy = ingredientFoods(shake.ingredients, foods);
  return filterWarning(allergy.foods, filter, allergy.incomplete);
}

/** Dritter Schritt: Bestätigung nach dem Speichern. */
export function savedView(
  shake: SavedShake,
  foods: readonly Food[],
  filter: readonly EuGroup[] = [],
  problem?: TextKey,
): Node[] {
  return [
    head(shake.name),
    body(
      el('h2', {}, t('mixer.gespeichert')),
      ...(problem ? [el('p', { class: 'mix-limit', role: 'alert' }, t(problem))] : []),
      el(
        'a',
        { class: 'card shake-card', href: shakeHref(shake.id) },
        el('span', { class: 'shake-card__name' }, shake.name),
        el('span', { class: 'muted' }, `${shakeKcal(shake, foods)} · ${t('mixer.lokal')}`),
        ...shakeWarning(shake, foods, filter),
      ),
      el('a', { class: 'btn btn--primary btn--block', href: MIXER_HREF }, t('mixer.neu')),
      el('a', { class: 'btn btn--ghost btn--block', href: SHAKES_HREF }, t('shakes.titel')),
    ),
  ];
}

const shakeHeart = (shake: SavedShake) => heart({ id: shake.id, title: { de: shake.name } });

/**
 * Karten eigener Shakes mit Herz, neueste zuerst; auch für die Favoriten.
 * `inOrder`: genau in der übergebenen Reihenfolge (zum Beispiel nach Treffern der Suche).
 */
export function shakeList(
  shakes: readonly SavedShake[],
  foods: readonly Food[],
  filter: readonly EuGroup[] = [],
  photos: ReadonlyMap<string, Photo> = new Map(),
  inOrder = false,
): HTMLElement {
  const item = (shake: SavedShake) => {
    const favorite = shakeHeart(shake);
    favorite.classList?.add('shake-item__herz');
    const photo = photos.get(shake.id);
    const text = [
      el('span', { class: 'shake-card__name' }, shake.name),
      el('span', { class: 'muted' }, `${shakeKcal(shake, foods)} · ${new Date(shake.created).toLocaleDateString('de-DE')}`),
      ...shakeWarning(shake, foods, filter),
    ];
    // Das Herz liegt neben dem Link, nicht darin.
    return el(
      'li',
      { class: 'shake-item' },
      el(
        'a',
        { class: photo ? 'card shake-card shake-card--foto' : 'card shake-card', href: shakeHref(shake.id) },
        ...(photo
          ? [
              // Der Name steht daneben; das Bild braucht keinen eigenen Text.
              photoImage(photo, 'shake-card__bild', ''),
              el('span', { class: 'shake-card__text' }, ...text),
            ]
          : text),
      ),
      favorite,
    );
  };
  return el('ul', { class: 'stack' }, ...(inOrder ? [...shakes] : [...shakes].reverse()).map(item));
}

export function shakesView(
  shakes: readonly SavedShake[],
  foods: readonly Food[],
  filter: readonly EuGroup[] = [],
  photos: ReadonlyMap<string, Photo> = new Map(),
  problem?: TextKey,
): Node[] {
  return [
    head(t('shakes.titel'), { href: MIXER_HREF, label: 'mixer.zurueck' }),
    body(
      ...(problem ? [el('p', { class: 'mix-limit', role: 'alert' }, t(problem))] : []),
      ...(shakes.length > 0 ? [listNote(filter)] : []),
      shakes.length > 0
        ? shakeList(shakes, foods, filter, photos)
        : el(
            'div',
            { class: 'empty-state' },
            el('h2', {}, t('shakes.leer')),
            el('a', { class: 'btn btn--primary', href: MIXER_HREF }, t('mixer.titel')),
          ),
    ),
  ];
}

export function shakeView(
  shake: SavedShake,
  foods: readonly Food[],
  remove: () => void,
  filter: readonly EuGroup[] = [],
  back: { href: string; label: TextKey } = { href: SHAKES_HREF, label: 'shakes.zurueck' },
  photo?: Node,
  actions?: { edit(): void; load(): void },
): Node[] {
  const trash = button('btn--danger-outline btn--block', 'shakes.loeschen', 'trash');
  trash.addEventListener('click', remove);
  const change = button('btn--secondary btn--block', 'bearbeiten.knopf');
  change.addEventListener('click', () => actions?.edit());
  const load = button('btn--secondary btn--block', 'laden.knopf', 'blender');
  load.addEventListener('click', () => actions?.load());
  const share = shareButton(
    () => shake.name,
    () => {
      const { ingredients, unknown } = shakeSums(shake.ingredients, foods);
      return shareText({
        name: shake.name,
        portions: 1,
        ingredients,
        unknown,
        steps: ingredients.some(needsHeating) ? [t('schritt.tk_beere')] : [],
        maybeFrozenHint: true,
      });
    },
  );
  // Nur die Anzeige ist begrenzt, der gespeicherte Shake bleibt, wie er ist.
  const shown = mixIngredients(shake.ingredients, foods);
  const limited = shake.ingredients.some(
    ({ foodId, amount }) =>
      foods.some((food) => food.id === foodId) && (shown.find((entry) => entry.foodId === foodId)?.amount ?? 0) < amount,
  );
  return [
    head(shake.name, back, shakeHeart(shake)),
    body(
      ...(limited ? [el('p', { class: 'mix-limit', role: 'alert' }, t('shakes.begrenzt'))] : []),
      ...shakeFacts(shake.ingredients, foods, filter, photo ? [photo] : []),
      share,
      change,
      load,
      trash,
    ),
  ];
}

export function shakesProblem(key: TextKey): Node[] {
  return [head(t('shakes.titel'), { href: MIXER_HREF, label: 'mixer.zurueck' }), body(el('p', { role: 'alert' }, t(key)))];
}
