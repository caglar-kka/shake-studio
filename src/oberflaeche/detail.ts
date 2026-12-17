import { energyShares, type EnergyShare } from '../kern/energie';
import { allergenSummary, preparationSteps, safetyHints, type SafetyHint } from '../kern/hinweise';
import type { Allergen, Food, FoodTag } from '../kern/lebensmittel';
import { PORTIONS, scaleRecipe, type Portions, type ScaledIngredient } from '../kern/portion';
import { NUTRIENTS, type Nutrient, type Recipe } from '../kern/rezepte';
import { photo } from './bild';
import { el, icon, type IconName } from './dom';
import { heart } from './herz';
import { recipeMark } from './markierung';
import { ring, ringKey } from './ring';
import { OVERVIEW_HREF } from './routen';
import { tabs } from './tabs';
import { shareButton } from './teilen';
import { shareText } from './teilen-text';
import { formatNumber, t, type TextKey } from './texte';
import { assumptions, gramText, kcalEstimate, kcalText, knownValues, nutritionOf } from './werte';

const NUTRIENT_ICONS: Record<Nutrient, IconName> = {
  protein: 'dumbbell',
  fat: 'droplet',
  carbs: 'wheat',
  fiber: 'leaf',
  omega3: 'droplets',
};
const ALLERGEN_ICONS: Record<Allergen, IconName> = {
  milch: 'milk',
  hafer: 'wheat',
  weizen: 'wheat',
  soja: 'leaf',
  haselnuesse: 'nut',
  mandeln: 'nut',
  walnuesse: 'nut',
  cashew: 'nut',
  pistazie: 'nut',
  pekannuss: 'nut',
  macadamia: 'nut',
  erdnuesse: 'nut',
  ei: 'exclamation',
  sellerie: 'leaf',
  sesam: 'exclamation',
};
const TREE_NUTS: readonly Allergen[] = ['haselnuesse', 'mandeln', 'walnuesse', 'cashew', 'pistazie', 'pekannuss', 'macadamia'];
/** Zutaten mit diesen Markern sind in der Rezeptliste hervorgehoben. */
const ROW_FLAGS: Partial<Record<FoodTag, TextKey>> = {
  leinsamen_roh: 'zutat.leinsamen',
  tk_beere: 'zutat.tk_beere',
  zimt: 'zutat.zimt',
};

function portionLabel(portions: Portions): string {
  if (portions === 0.5) return t('portion.halbe');
  return portions === 1 ? t('portion.eins') : t('portion.viele', portions);
}

function ingredientRow({ food, amount, unit, measure }: ScaledIngredient): HTMLElement {
  const flags = food.tags.flatMap((tag) => {
    const key = ROW_FLAGS[tag];
    return key ? [t(key, amount)] : [];
  });
  const quantity = `${formatNumber(amount)} ${unit}${measure ? ` (${measure.de})` : ''}`;

  return el(
    'li',
    { class: flags.length > 0 ? 'ingredient-row ingredient-row--flagged' : 'ingredient-row' },
    el(
      'div',
      { class: 'photo photo--ingredient' },
      el('span', { class: 'photo__label' }, icon(food.icon), el('span', { class: 'visually-hidden' }, t('foto.folgt'))),
      el('span', { class: `photo__dot photo__dot--${food.dot}`, 'aria-hidden': 'true' }),
    ),
    el(
      'div',
      { class: 'ingredient-row__text' },
      el('span', { class: 'ingredient-row__name' }, food.name.de),
      el('span', { class: 'ingredient-row__amount' }, quantity),
      ...flags.map((flag) => el('span', { class: 'ingredient-row__flag' }, icon('warning', 'icon--sm'), flag)),
    ),
  );
}

function nutrientRow(name: IconName, label: string, value: string | null, share?: EnergyShare): HTMLElement {
  return el(
    'div',
    { class: value === null ? 'nutrient-row nutrient-row--unknown' : 'nutrient-row' },
    ...(share ? [ringKey(share.macro)] : []),
    icon(name),
    el('dt', { class: 'nutrient-row__label' }, label),
    el('dd', { class: 'nutrient-row__value' }, value ?? t('naehrwert.fehlt')),
    ...(share ? [el('dd', { class: 'nutrient-row__share' }, t('ring.anteil', share.percent))] : []),
  );
}

export function nutrientRows(sums: ReturnType<typeof nutritionOf>, shares: readonly EnergyShare[] | null): HTMLElement[] {
  return [
    nutrientRow('flame', t('naehrwert.kcal'), kcalText(sums.kcal)),
    ...NUTRIENTS.map((key) => {
      const label = t(`naehrwert.${key}`);
      return nutrientRow(
        NUTRIENT_ICONS[key],
        sums[key].complete ? label : t('naehrwert.unvollstaendig', label),
        gramText(key, sums[key]),
        shares?.find((entry) => entry.macro === key),
      );
    }),
  ];
}

function notice(title: TextKey, ...body: Node[]): HTMLElement {
  return el(
    'div',
    { class: 'notice notice--safety notice--compact' },
    icon('warning', 'icon--lg notice__icon'),
    el(
      'div',
      { class: 'notice__body' },
      el('h3', { class: 'notice__title' }, t(title)),
      ...body,
    ),
  );
}

const noticeText = (...content: (Node | string)[]) => el('p', { class: 'notice__text' }, ...content);

/** Nur für Ideen: Beeren mit Tiefkühl-Schalter, bei denen offen ist, ob sie gefroren verwendet werden. */
export function frozenIfHintBox(): HTMLElement {
  return notice('beeren.falls.titel', noticeText(t('beeren.falls.text')));
}

/** `idea`: Die Texte sagen „Idee“ statt „Rezept“ bzw. „Rezeptsammlung“ (Inhalt gleich). */
export function hintBox(hint: SafetyHint, portions: Portions, idea = false): HTMLElement {
  if (hint.kind === 'tk_beere') return notice('beeren.titel', noticeText(t('beeren.text')));
  if (hint.kind === 'zimt') return notice('zimt.titel', noticeText(t(idea ? 'zimt.text.idee' : 'zimt.text', hint.grams)));
  if (hint.kind !== 'leinsamen') return notice(`${hint.kind}.titel`, noticeText(t(`${hint.kind}.text`)));

  // Menge zuerst, dann die Warnungen, danach die Einordnung.
  const warning =
    hint.level === 0
      ? []
      : [el('li', {}, el('strong', {}, t(hint.level === 1 ? 'leinsamen.stufe1' : 'leinsamen.stufe2')))];
  return notice(
    'leinsamen.titel',
    noticeText(
      t(idea ? 'leinsamen.anfang.idee' : 'leinsamen.anfang'),
      el('strong', {}, t('leinsamen.menge', hint.grams)),
      t('leinsamen.rest', portionLabel(portions)),
    ),
    el(
      'ul',
      { class: 'notice__points notice__text' },
      ...warning,
      ...(
        [
          'leinsamen.aufdruck',
          'leinsamen.bfr',
          idea ? 'leinsamen.regel.idee' : 'leinsamen.regel',
          'leinsamen.garantie',
          'leinsamen.erwachsene',
        ] as const
      ).map((key) => el('li', {}, t(key))),
    ),
  );
}

function allergenGroup(title: TextKey, name: IconName, ...content: Node[]): HTMLElement {
  return el(
    'div',
    { class: 'allergen-group' },
    el('h3', { class: 'allergen-group__title' }, icon(name, 'icon--brand icon--sm'), t(title)),
    ...content,
  );
}

function allergenTags(allergens: readonly Allergen[], modifier: string): HTMLElement {
  const nuts = allergens.filter((allergen) => TREE_NUTS.includes(allergen));
  const tags: [IconName, string][] = [];
  for (const allergen of allergens) {
    if (!TREE_NUTS.includes(allergen)) tags.push([ALLERGEN_ICONS[allergen], t(`allergen.${allergen}`)]);
    else if (allergen === nuts[0]) {
      tags.push(['nut', t('allergen.schalenfruechte', nuts.map((entry) => t(`allergen.${entry}`)).join(', '))]);
    }
  }
  return el(
    'ul',
    { class: 'tag-list' },
    ...tags.map(([name, label]) => el('li', { class: `tag ${modifier}` }, icon(name, 'icon--sm'), label)),
  );
}

export function allergens(foods: readonly Food[], alternatives: readonly Food[]): HTMLElement {
  const { contains, mayContain, unknownNotes } = allergenSummary(foods);
  const extra = allergenSummary(alternatives).contains.filter((allergen) => !contains.includes(allergen));
  const text = (content: string) => el('p', { class: 'allergen-group__text' }, content);

  return el(
    'div',
    { class: 'allergens allergens--compact' },
    allergenGroup(
      'allergen.enthaelt',
      'exclamation',
      contains.length > 0 ? allergenTags(contains, 'tag--contains') : text(t('allergen.unbekannt')),
      ...(extra.length > 0
        ? [text(t('allergen.alternative', extra.map((allergen) => t(`allergen.${allergen}`)).join(', ')))]
        : []),
    ),
    allergenGroup(
      'allergen.spuren',
      'exclamation',
      mayContain.length > 0 ? allergenTags(mayContain, 'tag--trace') : text(t('allergen.spuren.keine')),
    ),
    allergenGroup(
      'allergen.unbekannt',
      'question',
      ...unknownNotes.map((note) => text(note.de)),
      text(t('allergen.unbekannt.rest')),
    ),
    el('p', { class: 'allergens__legal' }, t('allergen.pflicht')),
  );
}

/**
 * Allergene einer eigenen Mischung in drei Zuständen: enthalten, unbekannt, sonst laut
 * Rezeptur nicht enthalten. `incomplete`: Eine Zutat kennt die App nicht; dann gilt nichts
 * als „nicht enthalten“.
 */
export function mixAllergens(foods: readonly Food[], incomplete: boolean): HTMLElement {
  const { contains, mayContain, unknown, unknownNotes } = allergenSummary(foods);
  const text = (content: string) => el('p', { class: 'allergen-group__text' }, content);
  const hasUnknown = incomplete || unknown.length > 0 || unknownNotes.length > 0;

  return el(
    'div',
    { class: 'allergens allergens--compact' },
    allergenGroup(
      'allergen.enthaelt',
      'exclamation',
      contains.length > 0
        ? allergenTags(contains, 'tag--contains')
        : text(t(incomplete ? 'allergen.unbekannt' : 'allergen.mix.keine')),
    ),
    allergenGroup(
      'allergen.spuren',
      'exclamation',
      ...(mayContain.length > 0 ? [allergenTags(mayContain, 'tag--trace')] : []),
      text(t('allergen.mix.spuren')),
    ),
    ...(hasUnknown
      ? [
          allergenGroup(
            'allergen.unbekannt',
            'question',
            ...(unknown.length > 0 ? [text(unknown.map((group) => t(`gruppe.${group}`)).join(', '))] : []),
            ...unknownNotes.map((note) => text(note.de)),
            ...(incomplete ? [text(t('shakes.unbekannt'))] : []),
          ),
        ]
      : []),
    ...(incomplete ? [] : [allergenGroup('allergen.mix.nicht', 'question', text(t('allergen.mix.nicht.text')))]),
    el('p', { class: 'allergens__legal' }, t('allergen.pflicht')),
  );
}

export function detail(
  recipe: Recipe,
  foods: readonly Food[],
  back = { href: OVERVIEW_HREF, label: t('zurueck') },
  /** „In den Mixer laden“: immer 1 Portion, unabhängig vom Portionswähler. */
  load?: () => void,
): HTMLElement {
  let index = PORTIONS.indexOf(1);
  const toMixer = el(
    'button',
    { class: 'btn btn--secondary btn--block', type: 'button' },
    icon('blender'),
    t('laden.rezept'),
  );
  toMixer.addEventListener('click', () => load?.());
  // Der Text entsteht erst beim Klick, mit den gerade gewählten Portionen.
  const share = shareButton(
    () => recipe.title.de,
    () => {
      const portions = PORTIONS[index] ?? 1;
      const scaled = scaleRecipe(recipe, foods, portions);
      return shareText({
        name: recipe.title.de,
        portions,
        ingredients: scaled.ingredients,
        steps: preparationSteps(recipe.steps, scaled.ingredients, portions, t('schritt.tk_beere')),
        alternatives: foods.filter((food) => recipe.alternativeFoodIds?.includes(food.id)),
      });
    },
  );

  const heading = el('h3', { id: 'portion-kopf' });
  const value = el('span', { class: 'stepper__value', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const list = el('ul', { class: 'ingredient-list' });
  const nutrients = el('dl', { class: 'nutrient-list' });
  const nutrientNote = el('span', {});
  const nutrition = el('div', { class: 'nutrition' });
  const ringMissing = el(
    'div',
    { class: 'notice notice--info notice--compact' },
    icon('info', 'icon--lg notice__icon'),
    el('div', { class: 'notice__body' }, el('p', { class: 'notice__text' }, t('ring.fehlt'))),
  );
  const source = () => el('p', { class: 'nutrient-explain' }, t('naehrwert.quelle'));
  // Die Werte skalieren linear: ob es einen Ring gibt, hängt nicht von der Portion ab.
  const hasRing = energyShares(knownValues(nutritionOf(recipe.ingredients))) !== null;
  const assumed = assumptions(recipe.ingredients);
  const assumptionList =
    assumed.length > 0
      ? [
          el('h3', {}, t('naehrwert.annahmen')),
          el('ul', { class: 'bullets nutrient-assumptions' }, ...assumed.map((entry) => el('li', {}, entry))),
        ]
      : [];
  const explanation = hasRing
    ? [
        el('p', { class: 'nutrient-explain' }, t('ring.erklaerung')),
        el(
          'details',
          { class: 'details' },
          el('summary', {}, el('span', {}, t('ring.frage')), icon('chevron-down', 'details__chevron')),
          el('p', {}, `${t('ring.antwort')} ${t('naehrwert.quelle')}`),
        ),
      ]
    : [source()];
  const kcalChip = el('span', {});
  const yieldChip = el('span', {});
  const steps = el('ol', { class: 'steps' });
  // Bleibt bestehen, damit Screenreader eine neue Warnstufe ansagen.
  const hints = el('div', { class: 'stack', 'aria-live': 'polite' });

  const stepButton = (name: IconName, label: TextKey, step: number): HTMLButtonElement => {
    const button = el('button', { class: 'stepper__btn', type: 'button', 'aria-label': t(label) }, icon(name));
    button.addEventListener('click', () => {
      if (PORTIONS[index + step] === undefined) return;
      index += step;
      update();
    });
    return button;
  };
  const less = stepButton('minus', 'portion.weniger', -1);
  const more = stepButton('plus', 'portion.mehr', 1);

  const update = (): void => {
    const portions = PORTIONS[index] ?? 1;
    const scaled = scaleRecipe(recipe, foods, portions);
    const label = portionLabel(portions);

    heading.textContent = t('portion.kopf', label);
    value.textContent = portions === 0.5 ? '½' : String(portions);
    // aria-disabled statt disabled: der Tastaturfokus bleibt auf der Taste.
    less.setAttribute('aria-disabled', String(index === 0));
    more.setAttribute('aria-disabled', String(index === PORTIONS.length - 1));
    list.replaceChildren(...scaled.ingredients.map(ingredientRow));
    const sums = nutritionOf(scaled.ingredients);
    const shares = energyShares(knownValues(sums));
    nutrients.replaceChildren(...nutrientRows(sums, shares));
    nutrition.replaceChildren(...(shares ? [ring(shares, kcalEstimate(sums.kcal))] : []), nutrients);
    nutrientNote.textContent = t('naehrwert.fuer', label);
    kcalChip.textContent = kcalText(sums.kcal);
    steps.replaceChildren(
      ...preparationSteps(recipe.steps, scaled.ingredients, portions, t('schritt.tk_beere')).map((step) =>
        el('li', { class: 'step' }, el('p', {}, step)),
      ),
    );
    yieldChip.textContent = t('detail.fuellmenge', Math.round(scaled.yieldMl));
    hints.replaceChildren(...safetyHints(scaled.ingredients).map((hint) => hintBox(hint, portions)));
    hints.hidden = hints.childElementCount === 0;
  };
  update();

  const tip = recipe.tip
    ? [
        el(
          'div',
          { class: 'notice notice--info' },
          icon('lightbulb', 'icon--lg notice__icon'),
          el(
            'div',
            { class: 'notice__body' },
            el('h3', { class: 'notice__title' }, t('tipp.titel')),
            el('p', { class: 'notice__text' }, recipe.tip.de),
          ),
        ),
      ]
    : [];

  const panelTitle = (key: TextKey) => el('h2', { class: 'visually-hidden' }, t(key));

  return el(
    'article',
    { class: 'detail' },
    el(
      'div',
      { class: 'detail-hero' },
      el(
        'div',
        { class: 'detail-hero__bar' },
        el('a', { class: 'icon-btn', href: back.href, 'aria-label': back.label }, icon('arrow-left')),
        heart(recipe),
      ),
      photo(recipe.id, `photo--hero photo--${recipe.tone}`, t('bild.alt', recipe.title.de)),
      el('div', { class: 'detail-hero__fade' }),
    ),
    el(
      'div',
      { class: 'detail__title-block' },
      el('h1', { class: 'detail__title', tabindex: '-1' }, recipe.title.de),
      el('p', { class: 'detail__lead' }, recipe.description.de),
      el(
        'div',
        { class: 'meta-row' },
        el('span', { class: 'meta-chip' }, icon('flame'), kcalChip),
        el('span', { class: 'meta-chip' }, icon('cup-soda'), yieldChip),
      ),
    ),
    el(
      'div',
      { class: 'detail__content' },
      recipeMark(recipe.id, true),
      tabs(t('detail.bereiche'), [
        {
          id: 'zutaten',
          label: t('tab.zutaten'),
          content: [
            panelTitle('tab.zutaten'),
            el(
              'div',
              { class: 'portion-head' },
              heading,
              el('div', { class: 'stepper', role: 'group', 'aria-labelledby': 'portion-kopf' }, less, value, more),
            ),
            list,
          ],
        },
        {
          id: 'naehrwerte',
          label: t('tab.naehrwerte'),
          content: [
            panelTitle('tab.naehrwerte'),
            ...(hasRing ? [] : [ringMissing]),
            nutrition,
            el('p', { class: 'nutrient-note' }, nutrientNote, el('span', { class: 'draft-mark' }, t('daten.ungeprueft'))),
            ...explanation,
            ...assumptionList,
          ],
        },
        {
          id: 'zubereitung',
          label: t('tab.zubereitung'),
          content: [
            panelTitle('tab.zubereitung'),
            steps,
            ...tip,
          ],
        },
      ]),
      ...(load ? [toMixer] : []),
      share,
      el(
        'section',
        { class: 'detail__section', 'aria-labelledby': 'hinweise' },
        el(
          'div',
          { class: 'section-head' },
          el('h2', { id: 'hinweise' }, t('hinweise.ueberschrift')),
          el('span', { class: 'draft-mark' }, t('daten.ungeprueft')),
        ),
        hints,
        allergens(
          scaleRecipe(recipe, foods, 1).ingredients.map(({ food }) => food),
          foods.filter((food) => recipe.alternativeFoodIds?.includes(food.id)),
        ),
      ),
      el('p', { class: 'draft-line', role: 'note' }, icon('info', 'icon--sm'), t('daten.hinweis')),
    ),
  );
}
