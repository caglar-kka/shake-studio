/**
 * Shake-Mixer: zusammenstellen, prüfen, speichern und gespeicherte Shakes ansehen.
 * Aufbau nach docs/shake-mixer-entwurf.html.
 */
import { blockedBy, isBlocked } from '../kern/allergenfilter';
import { needsHeating, safetyHints } from '../kern/hinweise';
import { MIXER_GROUPS, type EuGroup, type Food } from '../kern/lebensmittel';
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
import { NAME_MAX } from '../kern/name';
import type { ScaledIngredient } from '../kern/portion';
import type { SavedShake, ShakeIngredient } from '../kern/shakes';
import { searchFoods } from '../kern/zutatensuche';
import { hintBox, mixAllergens, nutrientRows } from './detail';
import { el, icon, type IconName } from './dom';
import { mixerGraphic } from './mixer-grafik';
import { MIXER_DONE_HREF, MIXER_HREF, shakeHref, SHAKES_HREF } from './routen';
import { tabs } from './tabs';
import { formatNumber, t, type TextKey } from './texte';
import { assumptions, gramText, kcalText, nutritionOf } from './werte';

/** Der gerade gemixte Shake; lebt nur, solange die App offen ist. */
export interface Draft {
  mix: Mix;
  /** Zutaten mit eingeschaltetem „tiefgekühlt“. */
  frozen: Set<string>;
  name: string;
  /** Zuletzt geöffnete Gruppe, damit „Zutaten ändern“ dort weitermacht. */
  group: number;
}

export const emptyDraft = (): Draft => ({ mix: new Map(), frozen: new Set(), name: '', group: 0 });

/** Alle Zutaten mit Mixer-Angaben. */
export const mixerFoods = (foods: readonly Food[]): Food[] => foods.filter((food) => food.mixer);

/** Deutliche Warnung, wenn eine Mischung ein gefiltertes Allergen enthält; sonst nichts. */
function filterWarning(
  ingredients: readonly ScaledIngredient[],
  filter: readonly EuGroup[],
  unknownIds = 0,
): HTMLElement[] {
  if (filter.length === 0) return [];
  const lines = ingredients.flatMap(({ food }) => {
    const { contains, unknown } = blockedBy(food, filter);
    const parts = [
      ...(contains.length > 0
        ? [t('filter.warnung.enthaelt', contains.map((entry) => t(`allergen.${entry}`)).join(', '))]
        : []),
      ...(unknown.length > 0
        ? [t('filter.warnung.unbekannt', unknown.map((group) => t(`gruppe.${group}`)).join(', '))]
        : []),
    ];
    return parts.length > 0 ? [`${food.name.de}: ${parts.join('; ')}`] : [];
  });
  if (unknownIds > 0) lines.push(t('filter.warnung.fremd'));
  if (lines.length === 0) return [];
  return [
    el(
      'div',
      { class: 'filter-warnung', role: 'alert' },
      el('strong', {}, t('filter.warnung.titel')),
      el('ul', {}, ...lines.map((line) => el('li', {}, line))),
    ),
  ];
}

const amountText = (food: Food, amount: number): string => {
  const measure = measureText(food, amount);
  return `${formatNumber(amount)} ${food.mixer?.unit ?? 'g'}${measure ? ` (${measure})` : ''}`;
};

const proteinText = (stored: ReturnType<typeof nutritionOf>): string =>
  `${t('naehrwert.protein')} ${gramText('protein', stored.protein) ?? t('naehrwert.fehlt')}`;

/** Violettes Kopfband, mit Zurück-Pfeil auf den Unterseiten. */
function head(title: string, back?: { href: string; label: TextKey }, ...extra: Node[]): HTMLElement {
  return el(
    'div',
    { class: 'mixer-kopf' },
    ...(back ? [el('a', { class: 'icon-btn', href: back.href, 'aria-label': t(back.label) }, icon('arrow-left'))] : []),
    el('div', { class: 'mixer-kopf__text' }, el('h1', { tabindex: '-1' }, title), el('p', {}, t('mixer.ungeprueft'))),
    ...extra,
  );
}

const body = (...content: Node[]) => el('div', { class: 'page page--top mixer-inhalt' }, ...content);

const button = (style: string, label: TextKey, name?: IconName) =>
  el('button', { class: `btn ${style}`, type: 'button' }, ...(name ? [icon(name)] : []), t(label));

/** Die Zusammenstellung. `bar` steht unten am Bildschirm. */
export function mixerView(
  draft: Draft,
  foods: readonly Food[],
  filter: readonly EuGroup[] = [],
): { content: Node[]; bar: HTMLElement } {
  // Gewähltes bleibt sichtbar, auch wenn der Filter es sonst ausblendet: Nichts verschwindet still.
  const shown = foods.filter((food) => !isBlocked(food, filter) || draft.mix.has(food.id));
  const warning = el('div', { class: 'mixer-warnung' });
  const graphic = mixerGraphic();
  const clear = button('btn--secondary', 'mixer.leeren');
  const next = button('btn--primary', 'mixer.weiter');
  const refreshers: (() => void)[] = [];

  const update = (): void => {
    const ingredients = mixIngredients(toStored(draft.mix, draft.frozen), foods);
    const empty = ingredients.length === 0;
    warning.replaceChildren(...filterWarning(ingredients, filter));
    graphic.show(fillLevel(ingredients), mixColor(ingredients));
    // aria-disabled statt disabled: der Tastaturfokus bleibt auf der Taste.
    clear.setAttribute('aria-disabled', String(empty));
    next.setAttribute('aria-disabled', String(empty));
    next.textContent = t(empty ? 'mixer.erst' : 'mixer.weiter');
    for (const refresh of refreshers) refresh();
  };

  const row = (food: Food): HTMLElement => {
    const value = el('span', { class: 'mix-row__amount' });
    const count = el('span', { class: 'mix-row__count', 'aria-live': 'polite' });
    const stepButton = (name: IconName, label: TextKey, direction: 1 | -1, style: string) => {
      const element = el(
        'button',
        { class: `mix-btn ${style}`, type: 'button', 'aria-label': t(label, food.name.de), 'data-step': String(direction), 'data-food': food.id },
        icon(name),
      );
      element.addEventListener('click', () => {
        draft.mix = changeAmount(draft.mix, food, direction, foods);
        update();
      });
      return element;
    };
    const less = stepButton('minus', 'mixer.weniger', -1, 'mix-btn--weniger');
    const more = stepButton('plus', 'mixer.mehr', 1, 'mix-btn--mehr');
    refreshers.push(() => {
      const amount = draft.mix.get(food.id) ?? 0;
      value.textContent = amount > 0 ? amountText(food, amount) : t('mixer.je', amountText(food, food.mixer?.step ?? 0));
      count.textContent = String(Math.round(amount / (food.mixer?.step ?? 1)));
      less.setAttribute('aria-disabled', String(amount === 0));
      more.setAttribute('aria-disabled', String(amount >= maxAmount(draft.mix, food, foods)));
    });
    return el(
      'li',
      { class: 'mix-row' },
      el(
        'div',
        { class: 'mix-row__text' },
        el('span', { class: 'mix-row__name' }, food.name.de),
        value,
        ...(food.frozenSwitch ? [frozenSwitch(draft, food, update)] : []),
      ),
      less,
      count,
      more,
    );
  };

  /** Hinweis, sobald die Höchstmenge Leinsamen erreicht ist, mit der Tagesmenge. */
  const linseedNote = (): HTMLElement => {
    // Bleibt bestehen, damit Screenreader den Hinweis ansagen.
    const note = el('p', { class: 'mix-limit', role: 'status' });
    refreshers.push(() => {
      const grams = mixIngredients(toStored(draft.mix), foods)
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

  const list = tabs(
    t('mixer.gruppen'),
    MIXER_GROUPS.map((group) => {
      const members = shown.filter((food) => food.mixer?.group === group);
      return {
        id: `gruppe-${group}`,
        label: t(`mixer.gruppe.${group}`),
        content: [
          el('ul', { class: 'mix-list' }, ...members.map(row)),
          ...(members.some((food) => food.tags.includes('leinsamen_roh')) ? [linseedNote()] : []),
        ],
      };
    }),
    { selected: draft.group, onSelect: (index) => (draft.group = index) },
  );
  list.setAttribute('class', 'stack mixer-liste');

  clear.addEventListener('click', () => {
    draft.mix = new Map();
    draft.frozen.clear();
    draft.name = '';
    update();
  });
  next.addEventListener('click', () => {
    if (draft.mix.size > 0) location.hash = MIXER_DONE_HREF;
  });

  // Suche über alle Gruppen: eigene Trefferliste, solange etwas im Feld steht.
  const input = el('input', {
    class: 'field__input mixer-suche',
    type: 'search',
    'aria-label': t('mixer.suche'),
    placeholder: t('mixer.suche'),
    autocomplete: 'off',
    enterkeyhint: 'search',
  });
  const rows = new Map(shown.map((food) => [food.id, row(food)]));
  const nothing = el('p', { class: 'mixer-treffer__leer', role: 'status' });
  const hiddenNote = el('p', { class: 'mixer-treffer__leer', role: 'status' });
  const hitNote = linseedNote();
  const hitList = el('ul', { class: 'mix-list' });
  const results = el('div', { class: 'mixer-treffer' }, nothing, hitList, hiddenNote, hitNote);
  const search = (): void => {
    const query = (input.value ?? '').trim();
    const { hits, hidden } = searchFoods(foods, query, filter);
    hitList.replaceChildren(...hits.flatMap((food) => rows.get(food.id) ?? []));
    list.hidden = query !== '';
    results.hidden = query === '';
    hitNote.hidden = !hits.some((food) => food.tags.includes('leinsamen_roh'));
    nothing.textContent = query !== '' && hits.length === 0 ? t('mixer.suche.leer') : '';
    hiddenNote.textContent = query !== '' && hidden > 0 ? t('mixer.suche.ausgeblendet', hidden) : '';
  };
  input.addEventListener('input', search);
  // „Suchen“ auf der Tastatur schließt sie; gefiltert ist schon beim Tippen.
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') input.blur();
  });

  update();
  search();

  const page = el(
    'div',
    { class: 'mixer-seite' },
    el(
      'div',
      { class: 'mixer-kopf mixer-kopf--flach' },
      el('h1', { tabindex: '-1' }, t('mixer.titel')),
      el('a', { href: SHAKES_HREF }, t('shakes.titel')),
    ),
    el('div', { class: 'mixer-suchfeld' }, input),
    warning,
    list,
    results,
  );
  const bar = el('div', { class: 'mixer-bar' }, el('div', { class: 'mixer-mini' }, graphic.root), clear, next);
  // Tasten nehmen dem Suchfeld den Fokus nicht: Die Tastatur bliebe sonst nicht offen, und das
  // wieder eingeblendete Menü würde die Taste unter dem Finger wegschieben.
  for (const area of [page, bar]) {
    area.addEventListener('mousedown', (event) => {
      if (document.activeElement === input && (event.target as Element).closest('button')) event.preventDefault();
    });
  }

  return { content: [page], bar };
}

/** Schalter „tiefgekühlt“ einer Zutat; beide Ansichten (Liste und Treffer) bleiben gleich. */
function frozenSwitch(draft: Draft, food: Food, changed: () => void): HTMLElement {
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
  return el('label', { class: 'mix-frost' }, input, el('span', {}, t('mixer.tiefgekuehlt')));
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
function shakeFacts(stored: readonly ShakeIngredient[], foods: readonly Food[], filter: readonly EuGroup[]): Node[] {
  const { ingredients, unknown, sums } = shakeSums(stored, foods);
  const assumed = assumptions(ingredients);
  const hints = safetyHints(ingredients).map((hint) => hintBox(hint, 1));

  const row = ({ food, amount, frozen }: ScaledIngredient) =>
    el('li', {}, `${amountText(food, amount)} ${food.name.de}${frozen ? ` (${t('mixer.tiefgekuehlt')})` : ''}`);
  const card = (...content: Node[]) => el('section', { class: 'card stack' }, ...content);

  return [
    ...filterWarning(ingredients, filter, unknown.length),
    ...(unknown.length > 0 ? [el('p', { class: 'mix-limit', role: 'alert' }, t('shakes.unbekannt'))] : []),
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
        el('span', { class: 'draft-mark' }, t('daten.ungeprueft')),
      ),
      ...(hints.length > 0 ? [el('div', { class: 'stack' }, ...hints)] : []),
      mixAllergens(ingredients.map(({ food }) => food), unknown.length > 0),
    ),
  ];
}

/** Zweiter Schritt: benennen, prüfen, speichern. */
export function summaryView(
  draft: Draft,
  foods: readonly Food[],
  save: () => Promise<void>,
  filter: readonly EuGroup[] = [],
): Node[] {
  const input = el('input', {
    class: 'field__input',
    id: 'shake-name',
    type: 'text',
    maxlength: String(NAME_MAX),
    autocomplete: 'off',
    placeholder: t('shakes.standardname'),
  });
  input.value = draft.name;
  input.addEventListener('input', () => (draft.name = input.value));
  const facts = el('div', { class: 'stack' });
  const refresh = () => facts.replaceChildren(...shakeFacts(toStored(draft.mix, draft.frozen), foods, filter));
  refresh();
  // Schalter auch hier: Wer das Blatt nicht geöffnet hat, sieht ihn vor dem Speichern.
  const switches = mixIngredients(toStored(draft.mix), foods)
    .filter(({ food }) => food.frozenSwitch)
    .map(({ food }) =>
      el('li', { class: 'mix-row' }, el('span', { class: 'mix-row__name mix-row__text' }, food.name.de), frozenSwitch(draft, food, refresh)),
    );
  const form = el(
    'form',
    { class: 'stack' },
    el('div', { class: 'field' }, el('label', { class: 'field__label', for: 'shake-name' }, t('mixer.name')), input),
    ...(switches.length > 0 ? [el('ul', { class: 'mix-list' }, ...switches)] : []),
    facts,
    el('button', { class: 'btn btn--primary btn--block', type: 'submit' }, t('name.speichern')),
    el('a', { class: 'btn btn--ghost btn--block', href: MIXER_HREF }, t('mixer.aendern')),
  );
  let busy = false;
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy) return; // Doppeltes Tippen speichert nicht doppelt.
    busy = true;
    void save().finally(() => (busy = false));
  });
  return [head(t('mixer.pruefen'), { href: MIXER_HREF, label: 'mixer.zurueck' }), body(form)];
}

const shakeKcal = (shake: SavedShake, foods: readonly Food[]) =>
  kcalText(shakeSums(shake.ingredients, foods).sums.kcal);

/** Kurze Warnung auf der Karte eines Shakes in Liste und Bestätigung. */
function shakeWarning(shake: SavedShake, foods: readonly Food[], filter: readonly EuGroup[]): HTMLElement[] {
  const { ingredients, unknown } = shakeSums(shake.ingredients, foods);
  const blocked = ingredients.some(({ food }) => isBlocked(food, filter));
  if (!blocked && !(filter.length > 0 && unknown.length > 0)) return [];
  return [el('span', { class: 'filter-warnung' }, t(blocked ? 'filter.warnung.titel' : 'filter.warnung.fremd'))];
}

/** Dritter Schritt: Bestätigung nach dem Speichern. */
export function savedView(shake: SavedShake, foods: readonly Food[], filter: readonly EuGroup[] = []): Node[] {
  return [
    head(shake.name),
    body(
      el('h2', {}, t('mixer.gespeichert')),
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

export function shakesView(
  shakes: readonly SavedShake[],
  foods: readonly Food[],
  filter: readonly EuGroup[] = [],
): Node[] {
  const item = (shake: SavedShake) =>
    el(
      'li',
      {},
      el(
        'a',
        { class: 'card shake-card', href: shakeHref(shake.id) },
        el('span', { class: 'shake-card__name' }, shake.name),
        el('span', { class: 'muted' }, `${shakeKcal(shake, foods)} · ${new Date(shake.created).toLocaleDateString('de-DE')}`),
        ...shakeWarning(shake, foods, filter),
      ),
    );
  return [
    head(t('shakes.titel'), { href: MIXER_HREF, label: 'mixer.zurueck' }),
    body(
      shakes.length > 0
        ? el('ul', { class: 'stack' }, ...[...shakes].reverse().map(item))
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
): Node[] {
  const trash = button('btn--danger-outline btn--block', 'shakes.loeschen', 'trash');
  trash.addEventListener('click', remove);
  // Nur die Anzeige ist begrenzt, der gespeicherte Shake bleibt, wie er ist.
  const shown = mixIngredients(shake.ingredients, foods);
  const limited = shake.ingredients.some(
    ({ foodId, amount }) =>
      foods.some((food) => food.id === foodId) && (shown.find((entry) => entry.foodId === foodId)?.amount ?? 0) < amount,
  );
  return [
    head(shake.name, { href: SHAKES_HREF, label: 'shakes.zurueck' }),
    body(
      ...(limited ? [el('p', { class: 'mix-limit', role: 'alert' }, t('shakes.begrenzt'))] : []),
      ...shakeFacts(shake.ingredients, foods, filter),
      trash,
    ),
  ];
}

export function shakesProblem(key: TextKey): Node[] {
  return [head(t('shakes.titel'), { href: MIXER_HREF, label: 'mixer.zurueck' }), body(el('p', { role: 'alert' }, t(key)))];
}
