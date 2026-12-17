/** Ansichten für eigene Zutaten: Liste, Formular zum Anlegen und Bearbeiten, Rückfrage beim Löschen. */
import {
  CUSTOM_NUTRIENTS,
  type CustomFood,
  type CustomInput,
  type CustomNutrient,
} from '../kern/eigene-zutaten';
import { ALLERGENS, type Allergen, type Food } from '../kern/lebensmittel';
import { cleanName, NAME_MAX } from '../kern/name';
import type { Unit } from '../kern/rezepte';
import { checkIngredientName } from '../kern/zutatensuche';
import { el, icon } from './dom';
import { CUSTOM_NEW_HREF, customEditHref, MIXER_HREF } from './routen';
import { formatNumber, t, type TextKey } from './texte';

const NUTRIENT_KEYS = {
  kcal: 'eigen.wert.kcal',
  protein: 'eigen.wert.protein',
  fat: 'eigen.wert.fat',
  carbs: 'eigen.wert.carbs',
  fiber: 'eigen.wert.fiber',
} as const satisfies Record<CustomNutrient, TextKey>;

const mark = () => el('span', { class: 'draft-mark' }, t('eigen.kennzeichen'));

function head(title: string): HTMLElement {
  return el(
    'div',
    { class: 'mixer-kopf' },
    el('a', { class: 'icon-btn', href: MIXER_HREF, 'aria-label': t('eigen.zurueck') }, icon('arrow-left')),
    el('div', { class: 'mixer-kopf__text' }, el('h1', { tabindex: '-1' }, title), el('p', {}, t('eigen.kennzeichen'))),
  );
}

const body = (...content: Node[]) => el('div', { class: 'page page--top mixer-inhalt' }, ...content);

/** Eine Zeile pro Zutat: Name, Einheit, Werte oder „unbekannt“, Allergen-Markierung. */
function summary(custom: CustomFood): string {
  const values = CUSTOM_NUTRIENTS.flatMap((key) => {
    const value = custom.nutrition[key];
    return value === undefined ? [] : [`${t(NUTRIENT_KEYS[key])}: ${formatNumber(value)}`];
  });
  const nutrition = values.length > 0 ? `${t('eigen.je100', custom.unit)}: ${values.join(', ')}` : t('eigen.keinewerte');
  const allergens = custom.contains.length > 0 ? ` · ${t('eigen.enthaelt', custom.contains.map((a) => t(`allergen.${a}`)).join(', '))}` : '';
  return `${nutrition}${allergens}`;
}

export interface CustomListActions {
  remove(custom: CustomFood): void;
}

export function customListView(
  customs: readonly CustomFood[],
  actions: CustomListActions,
  problem?: TextKey,
  notice?: string,
): Node[] {
  const item = (custom: CustomFood) => {
    const remove = el('button', { class: 'btn btn--danger-outline btn--small', type: 'button', 'data-eigen-loeschen': custom.id }, t('eigen.loeschen'));
    remove.addEventListener('click', () => actions.remove(custom));
    return el(
      'li',
      { class: 'card stack', 'data-eigen': custom.id },
      el('strong', {}, custom.name),
      mark(),
      el('span', { class: 'muted' }, `${custom.unit} · ${summary(custom)}`),
      el(
        'div',
        { class: 'btn-row' },
        el('a', { class: 'btn btn--secondary btn--small', href: customEditHref(custom.id) }, t('eigen.bearbeiten')),
        remove,
      ),
    );
  };
  return [
    head(t('eigen.titel')),
    body(
      ...(problem ? [el('p', { class: 'mix-limit', role: 'alert' }, t(problem))] : []),
      ...(notice ? [el('p', { class: 'mix-limit', role: 'status' }, notice)] : []),
      el('p', {}, t('eigen.einleitung')),
      problem
        ? el('span', {})
        : el('a', { class: 'btn btn--primary btn--block', href: CUSTOM_NEW_HREF }, t('eigen.neu')),
      customs.length > 0
        ? el('ul', { class: 'stack', 'aria-label': t('eigen.titel') }, ...customs.map(item))
        : el('p', { class: 'muted' }, t('eigen.leer')),
    ),
  ];
}

/** Zahl mit Punkt oder Komma; leer ist unbekannt (null), alles andere Ungültige undefined. */
export function parseAmountField(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  if (!/^\d{1,4}([.,]\d{1,2})?$/.test(trimmed)) return undefined;
  return Number(trimmed.replace(',', '.'));
}

export interface CustomFormOptions {
  existing?: CustomFood;
  /** Der Name, mit dem das Formular beginnt, zum Beispiel ein in der Suche nicht gefundener Begriff. */
  name?: string;
  /** Nach einer erfolglosen Suche: Die Person bestätigt erst hier, dass es angelegt werden soll. */
  fromUnknown?: boolean;
  /** Alle vorhandenen Zutaten (die 134 und die eigenen) für die Namensprüfung. */
  foods: readonly Food[];
  /** null: gespeichert; sonst der Grund. */
  save(input: CustomInput): Promise<TextKey | null>;
  /** Eine vorhandene Zutat statt einer neuen übernehmen. */
  useExisting(food: Food): void;
  cancel(): void;
}

export function customFormView(options: CustomFormOptions): Node[] {
  const { existing } = options;
  const title = t(existing ? 'eigen.form.bearbeiten' : 'eigen.form.neu');

  const name = el('input', {
    class: 'field__input',
    id: 'eigen-name',
    type: 'text',
    maxlength: String(NAME_MAX),
    autocomplete: 'off',
    'aria-describedby': 'eigen-name-hinweis',
  });
  name.value = existing?.name ?? cleanName(options.name ?? '');

  const unitInputs = (['g', 'ml'] as const).map((unit) => {
    const input = el('input', { type: 'radio', name: 'eigen-einheit', value: unit, id: `eigen-einheit-${unit}` });
    input.checked = (existing?.unit ?? 'g') === unit;
    return { unit, input, label: el('label', { class: 'allergen-wahl', for: `eigen-einheit-${unit}` }, input, el('span', {}, t(`eigen.einheit.${unit}`))) };
  });
  const unitNow = (): Unit => unitInputs.find(({ input }) => input.checked)?.unit ?? 'g';

  const valueFields = CUSTOM_NUTRIENTS.map((key) => {
    const input = el('input', {
      class: 'field__input',
      id: `eigen-wert-${key}`,
      type: 'text',
      inputmode: 'decimal',
      autocomplete: 'off',
      maxlength: '8',
    });
    const stored = existing?.nutrition[key];
    input.value = stored === undefined ? '' : String(stored).replace('.', ',');
    return { key, input, field: el('div', { class: 'field' }, el('label', { class: 'field__label', for: `eigen-wert-${key}` }, t(NUTRIENT_KEYS[key])), input) };
  });
  const valuesHint = el('p', { class: 'field__hint' }, t('eigen.werte.hinweis', unitNow()));
  for (const { input } of unitInputs) input.addEventListener('change', () => (valuesHint.textContent = t('eigen.werte.hinweis', unitNow())));

  const allergenBoxes = ALLERGENS.map((allergen: Allergen) => {
    const input = el('input', { type: 'checkbox', value: allergen, id: `eigen-allergen-${allergen}` });
    input.checked = existing?.contains.includes(allergen) ?? false;
    return { allergen, input, label: el('label', { class: 'allergen-wahl', for: `eigen-allergen-${allergen}` }, input, el('span', {}, t(`allergen.${allergen}`))) };
  });

  const message = el('p', { class: 'mix-limit', role: 'alert', tabindex: '-1' });
  message.hidden = true;
  const duplicate = el('div', { class: 'card stack', role: 'alert', tabindex: '-1', 'data-vorhanden': '' });
  duplicate.hidden = true;
  const submit = el('button', { class: 'btn btn--primary btn--block', type: 'submit' }, t(existing ? 'eigen.speichern' : options.fromUnknown ? 'eigen.anlegen' : 'eigen.speichern'));
  const cancel = el('button', { class: 'btn btn--ghost btn--block', type: 'button' }, t('abbrechen'));
  cancel.addEventListener('click', () => options.cancel());

  const fail = (text: string): void => {
    duplicate.hidden = true;
    message.textContent = text;
    message.hidden = false;
    message.focus?.();
  };

  const read = (): CustomInput | null => {
    const nutrition: CustomInput['nutrition'] = {};
    for (const { key, input } of valueFields) {
      const parsed = parseAmountField(input.value);
      if (parsed === undefined) {
        fail(t('eigen.fehler.wert'));
        input.focus?.();
        return null;
      }
      nutrition[key] = parsed;
    }
    return {
      name: name.value,
      unit: unitNow(),
      contains: allergenBoxes.filter(({ input }) => input.checked).map(({ allergen }) => allergen),
      nutrition,
    };
  };

  let busy = false;
  const store = async (input: CustomInput): Promise<void> => {
    if (busy) return;
    busy = true;
    try {
      const problem = await options.save(input);
      if (problem) fail(t(problem));
    } finally {
      busy = false;
    }
  };

  /** Zeigt vorhandene Zutaten; die Person nimmt eine davon oder legt ausdrücklich trotzdem neu an. */
  const askAboutExisting = (input: CustomInput, matches: readonly Food[], same: boolean): void => {
    message.hidden = true;
    duplicate.replaceChildren(
      el('h2', {}, t('eigen.vorhanden.titel')),
      el('p', {}, same ? t('eigen.vorhanden.gleich', cleanName(input.name)) : t('mixer.suche.meintest')),
      el(
        'div',
        { class: 'mixer-meintest' },
        ...matches.map((food) => {
          const use = el('button', { class: 'btn btn--secondary btn--small', type: 'button', 'data-vorhanden-nutzen': food.id }, food.name.de);
          use.addEventListener('click', () => options.useExisting(food));
          return use;
        }),
      ),
      (() => {
        const anyway = el('button', { class: 'btn btn--ghost btn--block', type: 'button', 'data-trotzdem': '' }, t(existing ? 'eigen.vorhanden.trotzdem.bearbeiten' : 'eigen.vorhanden.trotzdem'));
        anyway.addEventListener('click', () => {
          duplicate.hidden = true;
          void store(input);
        });
        return anyway;
      })(),
    );
    duplicate.hidden = false;
    duplicate.focus?.();
  };

  const form = el(
    'form',
    { class: 'stack', novalidate: '' },
    ...(options.fromUnknown && !existing ? [el('p', { class: 'mix-limit', role: 'status' }, t('eigen.unbekannt', cleanName(options.name ?? '')))] : []),
    message,
    el(
      'div',
      { class: 'field' },
      el('label', { class: 'field__label', for: 'eigen-name' }, t('eigen.name')),
      name,
      el('span', { class: 'field__hint', id: 'eigen-name-hinweis' }, t('eigen.name.hinweis', NAME_MAX)),
    ),
    el('fieldset', { class: 'stack' }, el('legend', { class: 'field__label' }, t('eigen.einheit')), ...unitInputs.map(({ label }) => label)),
    el('fieldset', { class: 'stack' }, el('legend', { class: 'field__label' }, t('eigen.werte.titel')), valuesHint, ...valueFields.map(({ field }) => field)),
    el(
      'fieldset',
      { class: 'stack' },
      el('legend', { class: 'field__label' }, t('eigen.allergene.titel')),
      el('p', { class: 'field__hint' }, t('eigen.allergene.hinweis')),
      ...allergenBoxes.map(({ label }) => label),
    ),
    duplicate,
    submit,
    cancel,
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = read();
    if (!input) return;
    if (cleanName(input.name) === '') return fail(t('eigen.fehler.name'));
    const unchanged = existing !== undefined && cleanName(input.name) === existing.name;
    const check = unchanged ? ({ status: 'frei' } as const) : checkIngredientName(options.foods, input.name, existing?.id);
    if (check.status === 'vorhanden') return askAboutExisting(input, check.matches, check.gleich);
    void store(input);
  });

  return [head(title), body(form)];
}
