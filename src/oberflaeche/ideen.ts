/**
 * Shake-Ideen: Ansicht „Nach Geschmack“ und „Nach Zutaten“. Die Ideen kommen aus src/kern/generator.ts;
 * hier steht nur die Bedienung. Die Auswahl bleibt im Arbeitsspeicher und wird nicht gespeichert.
 */
import { ingredientFoods, isBlocked } from '../kern/allergenfilter';
import {
  caffeine,
  DIRECTIONS,
  generateIdeas,
  ideasPage,
  PAGE_SIZE,
  pageCount,
  parseWish,
  startAmounts,
  type Direction,
  type GeneratorData,
  type GeneratorResult,
  type Idea,
  type Problem,
  type TemplateData,
} from '../kern/generator';
import { needsHeating, safetyHints } from '../kern/hinweise';
import { MIXER_GROUPS, type EuGroup, type Food } from '../kern/lebensmittel';
import { mixIngredients } from '../kern/mixer';
import type { Prefs } from '../kern/vorlieben';
import { CANDIDATES_MAX, resolveToken, splitTokens, suggestFoods } from '../kern/zutatensuche';
import { frozenIfHintBox, hintBox, mixAllergens, nutrientRows } from './detail';
import { el, icon } from './dom';
import { infoLink } from './info-knopf';
import { CUSTOM_HREF, PREFS_HREF } from './routen';
import { tabs } from './tabs';
import { formatNumber, t, type TextKey } from './texte';
import { suggestionList } from './vorschlagsliste';
import { activeSummary } from './vorlieben';
import { assumptions, kcalText, nutritionOf } from './werte';

export interface IdeasOptions {
  data: GeneratorData;
  templates: TemplateData;
  foods: readonly Food[];
  filter: readonly EuGroup[];
  /** false: Der gespeicherte Allergenfilter ist nicht lesbar. */
  filterReadable: boolean;
  /** Unbekannte Zutat als eigene Zutat anlegen; danach geht es zu den Ideen zurück, die Zutat ist gewählt. */
  create(name: string): void;
  /** „Im Mixer anpassen“. */
  adjust(ingredients: { foodId: string; amount: number }[]): void;
  /** Geschmacksvorlieben; `prefsReadable` false: gespeichert, aber nicht lesbar. */
  prefs: Prefs;
  prefsReadable: boolean;
}

/** Zustand der Ansicht; bleibt beim Wechsel zwischen Seiten erhalten, wird nie gespeichert. */
const state = {
  tab: 0,
  directions: new Set<Direction>(),
  wish: '',
  text: '',
  chosen: new Set<string>(),
  result: null as GeneratorResult | null,
  page: 0,
};

/** Für Tests und „Daten löschen“: Die Auswahl beginnt von vorn. */
export function resetIdeas(): void {
  state.tab = 0;
  state.directions.clear();
  state.wish = '';
  state.text = '';
  state.chosen.clear();
  state.result = null;
  state.page = 0;
}

/** Wählt eine Zutat in „Nach Zutaten“ vor, zum Beispiel eine gerade angelegte eigene Zutat. */
export function chooseIdeaIngredient(id: string): void {
  state.tab = 1;
  state.result = null;
  state.chosen.add(id);
}

const shortName = (food: Food) => food.name.de;

function problemText(problem: Problem, data: GeneratorData, foods: readonly Food[]): string {
  const key = `ideen.problem.${problem.code}` as TextKey;
  const directions = (problem.directions ?? []).map((direction) => data.richtungen[direction].name).join(', ');
  const names = (problem.ids ?? []).map((id) => foods.find((food) => food.id === id)?.name.de ?? id).join(', ');
  return t(key, directions || names || undefined);
}

function ideaCard(idea: Idea, position: number, options: IdeasOptions): HTMLElement {
  const { data, foods } = options;
  const byId = new Map(foods.map((food) => [food.id, food]));
  const scaled = mixIngredients(idea.ingredients, foods);
  // Unbekannte Nährwerte zählen nie als 0: Die Summen sind dann unvollständig („mind.“).
  const sums = nutritionOf(scaled);
  const assumed = assumptions(scaled);
  const allergy = ingredientFoods(idea.ingredients, foods);
  // Beeren mit Tiefkühl-Schalter: Die Idee legt nicht fest, ob sie gefroren sind, daher „Falls tiefgekühlt“.
  const heated = scaled.some(needsHeating);
  const maybeFrozen = !heated && scaled.some(({ food }) => food.frozenSwitch === true);
  const hints = [...safetyHints(scaled).map((hint) => hintBox(hint, 1, true)), ...(maybeFrozen ? [frozenIfHintBox()] : [])];
  const steps = [...(heated ? [t('schritt.tk_beere')] : maybeFrozen ? [t('schritt.tk_falls')] : []), ...idea.steps];
  const caf = caffeine(idea.ingredients, foods, data);

  const row = (entry: Idea['ingredients'][number]) => {
    const food = byId.get(entry.foodId);
    return el(
      'li',
      { class: 'ideen-zeile', 'data-idee-zutat': entry.foodId },
      el('span', {}, `${formatNumber(entry.amount)} ${entry.unit} ${food ? shortName(food) : entry.foodId}`),
    );
  };

  const adjust = el('button', { class: 'btn btn--primary btn--block', type: 'button', 'data-idee-anpassen': idea.key }, icon('blender'), t('ideen.anpassen'));
  adjust.addEventListener('click', () => options.adjust(idea.ingredients.map(({ foodId, amount }) => ({ foodId, amount }))));

  const heading = el('h2', { tabindex: '-1' }, idea.name);
  return el(
    'article',
    { class: 'card stack ideen-karte', 'data-idee': idea.key, 'aria-labelledby': `idee-${position}` },
    el('div', { class: 'ideen-kopf' }, Object.assign(heading, { id: `idee-${position}` }), el('span', { class: 'draft-mark' }, t('ideen.kennzeichen'))),
    el('ul', { class: 'mix-zutaten', 'aria-label': t('tab.zutaten') }, ...idea.ingredients.map(row)),
    el('p', { class: 'mix-summe' }, kcalText(sums.kcal)),
    el('h3', {}, t('tab.zubereitung')),
    el('ol', { class: 'bullets ideen-schritte' }, ...steps.map((step) => el('li', {}, step))),
    el('h3', {}, t('tab.naehrwerte')),
    el('dl', { class: 'nutrient-list' }, ...nutrientRows(sums, null)),
    el('p', { class: 'nutrient-note' }, t('naehrwert.fuer', t('portion.eins')), el('span', { class: 'draft-mark' }, t('daten.ungeprueft'))),
    ...(assumed.length > 0 ? [el('ul', { class: 'bullets nutrient-assumptions' }, ...assumed.map((entry) => el('li', {}, entry)))] : []),
    ...(caf.status === 'unbekannt'
      ? [el('p', { class: 'mix-limit', 'data-koffein': 'unbekannt' }, t('ideen.koffein.unbekannt', caf.ids.map((id) => byId.get(id)?.name.de ?? id).join(', ')))]
      : caf.status === 'summe'
        ? [el('p', { 'data-koffein': 'summe' }, t('ideen.koffein.summe', caf.mg))]
        : []),
    el('h3', {}, t('hinweise.ueberschrift')),
    ...(hints.length > 0 ? [el('div', { class: 'stack' }, ...hints)] : []),
    mixAllergens(allergy.foods, allergy.incomplete),
    adjust,
  );
}

export function ideasView(options: IdeasOptions): Node[] {
  const { data, foods, filter } = options;
  const results = el('div', { class: 'stack', 'aria-live': 'polite', 'data-ideen-ergebnis': '' });

  /* ---------- Nach Geschmack ---------- */
  const chips = DIRECTIONS.map((direction) => {
    const name = data.richtungen[direction].name;
    const chip = el('button', { class: 'chip', type: 'button', 'aria-pressed': String(state.directions.has(direction)), 'data-richtung': direction }, name);
    chip.addEventListener('click', () => {
      if (state.directions.has(direction)) state.directions.delete(direction);
      else state.directions.add(direction);
      chip.setAttribute('aria-pressed', String(state.directions.has(direction)));
    });
    return chip;
  });
  const wishInput = el('input', { class: 'field__input', id: 'ideen-wunsch', type: 'text', autocomplete: 'off', 'aria-describedby': 'ideen-wunsch-hinweis ideen-wunsch-erkannt' });
  wishInput.value = state.wish;
  const recognised = el('p', { class: 'muted', id: 'ideen-wunsch-erkannt', 'aria-live': 'polite' });
  const showWish = (): void => {
    const wish = parseWish(state.wish, data);
    const lines = [
      ...(wish.directions.length > 0 ? [t('ideen.erkannt', wish.directions.map((direction) => data.richtungen[direction].name).join(', '))] : []),
      ...(wish.without.length > 0 ? [t('ideen.erkannt.ohne', wish.without.join(', '))] : []),
      ...(wish.unknown.length > 0 ? [t('ideen.nicht.verstanden', wish.unknown.join(', '))] : []),
    ];
    recognised.textContent = lines.join(' · ');
  };
  wishInput.addEventListener('input', () => {
    state.wish = wishInput.value;
    showWish();
  });
  showWish();

  /* ---------- Nach Zutaten ---------- */
  const textInput = el('input', { class: 'field__input', id: 'ideen-zutaten', type: 'text', autocomplete: 'off', 'aria-describedby': 'ideen-zutaten-hinweis' });
  textInput.value = state.text;
  textInput.addEventListener('input', () => (state.text = textInput.value));
  // Vorschläge zum Antippen für den Begriff nach dem letzten Komma; gewählt wird gleich die Zutat.
  const suggestions = suggestionList(textInput, {
    id: 'ideen',
    query: () => textInput.value.split(/[,;\n]/).pop() ?? '',
    find: (text) => suggestFoods(foods, text, filter),
    label: shortName,
    pick: (food) => {
      state.chosen.add(food.id);
      const parts = textInput.value.split(/[,;\n]/);
      parts.pop();
      textInput.value = parts.map((part) => part.trim()).filter(Boolean).join(', ');
      state.text = textInput.value;
      showChosen();
      textInput.focus();
    },
  });
  const chosenLine = el('p', { class: 'muted', 'aria-live': 'polite', 'data-ideen-gewaehlt': '' });
  const clarify = el('div', { class: 'stack', 'data-ideen-klaeren': '' });
  const boxes = new Map<string, HTMLInputElement>();
  const showChosen = (): void => {
    const names = [...state.chosen].map((id) => foods.find((food) => food.id === id)?.name.de ?? id);
    chosenLine.textContent = names.length > 0 ? t('ideen.zutaten.gewaehlt', names.join(', ')) : t('ideen.zutaten.keine');
    for (const [id, box] of boxes) box.checked = state.chosen.has(id);
  };
  const choose = (id: string, on: boolean): void => {
    if (on) state.chosen.add(id);
    else state.chosen.delete(id);
    showChosen();
  };
  const categories = MIXER_GROUPS.flatMap((group) => {
    const members = foods.filter((food) => food.mixer?.group === group && !isBlocked(food, filter));
    if (members.length === 0) return [];
    const items = members.map((food) => {
      const box = el('input', { type: 'checkbox', 'data-zutat': food.id });
      boxes.set(food.id, box);
      box.addEventListener('change', () => choose(food.id, box.checked));
      return el('li', {}, el('label', { class: 'ideen-check' }, box, el('span', {}, shortName(food))));
    });
    return [el('details', { class: 'ideen-gruppe' }, el('summary', {}, t(`mixer.gruppe.${group}` as TextKey)), el('ul', { class: 'ideen-liste' }, ...items))];
  });
  showChosen();

  /** Liest den Kommatext. Gibt es noch Unklares, wird nichts erzeugt, sondern gefragt. */
  const resolveText = (): boolean => {
    clarify.replaceChildren();
    let clear = true;
    const rest: string[] = [];
    for (const token of splitTokens(state.text)) {
      const found = resolveToken(foods, token, filter);
      if (found.status === 'gefunden') {
        state.chosen.add(found.food.id);
        continue;
      }
      clear = false;
      rest.push(token);
      const pick = (list: readonly Food[]) =>
        el(
          'div',
          { class: 'chip-row' },
          ...list.slice(0, CANDIDATES_MAX).map((food) => {
            const button = el('button', { class: 'chip', type: 'button', 'data-waehlen': food.id }, shortName(food));
            button.addEventListener('click', () => {
              state.chosen.add(food.id);
              state.text = splitTokens(state.text).filter((entry) => entry.toLowerCase() !== token.toLowerCase()).join(', ');
              textInput.value = state.text;
              showChosen();
              void show();
            });
            return button;
          }),
        );
      if (found.status === 'mehrere') clarify.append(el('div', { class: 'stack mix-limit', role: 'alert' }, el('p', {}, t('ideen.zutaten.mehrere', token)), pick(found.candidates)));
      else if (found.status === 'meintest') clarify.append(el('div', { class: 'stack mix-limit', role: 'alert' }, el('p', {}, t('ideen.zutaten.aehnlich', token)), pick(found.suggestions)));
      else if (found.status === 'ausgeblendet') clarify.append(el('p', { class: 'mix-limit', role: 'alert' }, t('ideen.zutaten.ausgeblendet', token)));
      else {
        // Nichts wird still angelegt: Die Taste führt zum Formular, das erst noch bestätigt wird; danach geht es hierher zurück.
        const create = el('button', { class: 'btn btn--secondary btn--block', type: 'button', 'data-eigen-anlegen': '' }, t('mixer.suche.eigene', token));
        create.addEventListener('click', () => {
          state.text = splitTokens(state.text).filter((entry) => entry.toLowerCase() !== token.toLowerCase()).join(', ');
          options.create(token);
        });
        clarify.append(
          el('div', { class: 'stack mix-limit', role: 'alert' }, el('p', {}, t('ideen.zutaten.unbekannt', token), ' ', el('a', { href: CUSTOM_HREF }, t('eigen.titel'))), create),
        );
      }
    }
    state.text = rest.join(', ');
    textInput.value = state.text;
    showChosen();
    return clear;
  };

  /* ---------- Ergebnis ---------- */
  const paint = (): void => {
    const result = state.result;
    if (!result) {
      results.replaceChildren();
      return;
    }
    const total = result.ideas.length;
    const shown = ideasPage(result.pages, state.page);
    const lines: Node[] = [];
    if (total > 0) {
      lines.push(el('p', { role: 'status', 'data-ideen-anzahl': '' }, total === 1 ? t('ideen.anzahl.eine') : t('ideen.anzahl', total)));
    }
    if (result.excluded > 0) lines.push(el('p', { class: 'mix-limit', 'data-ideen-ausgeschlossen': '' }, t('ideen.ausgeschlossen', result.excluded)));
    for (const problem of result.problems) {
      lines.push(el('p', { class: 'mix-limit', role: 'alert', 'data-ideen-problem': problem.code }, problemText(problem, data, foods)));
      // Keine Vorlage mit allen gewählten Zutaten: Die Person kann genau diese Zutaten im Mixer mischen.
      if (problem.code === 'keine-vorlage' && (problem.ids ?? []).length > 0) {
        const mix = el('button', { class: 'btn btn--primary btn--block', type: 'button', 'data-ideen-mischen': '' }, icon('blender'), t('ideen.mischen'));
        mix.addEventListener('click', () => options.adjust(startAmounts(problem.ids ?? [], foods)));
        lines.push(mix);
      }
    }
    if (total === 0 && result.problems.length === 0) lines.push(el('p', { class: 'mix-limit', role: 'alert' }, t('ideen.problem.leer')));
    lines.push(...shown.map((idea, index) => ideaCard(idea, index + 1, options)));
    if (total > PAGE_SIZE || result.pages.length > 1) {
      if (state.page >= pageCount(result.pages)) lines.push(el('p', { class: 'muted' }, t('ideen.wiederholt')));
      const more = el('button', { class: 'btn btn--secondary btn--block', type: 'button', 'data-ideen-weitere': '' }, t('ideen.weitere'));
      more.addEventListener('click', () => {
        state.page += 1;
        paint();
        results.querySelector<HTMLElement>('article h2')?.focus?.();
        results.firstElementChild?.scrollIntoView?.({ block: 'start' });
      });
      lines.push(more);
    }
    results.replaceChildren(...lines);
  };

  const show = async (): Promise<void> => {
    const byTaste = state.tab === 0;
    let chosen: string[] = [];
    if (!byTaste) {
      if (!resolveText()) {
        state.result = null;
        paint();
        return;
      }
      chosen = [...state.chosen];
    } else clarify.replaceChildren();
    const wish = byTaste ? parseWish(state.wish, data) : null;
    const directions = byTaste ? DIRECTIONS.filter((direction) => state.directions.has(direction) || wish?.directions.includes(direction)) : [];
    state.result = generateIdeas({
      data,
      templates: options.templates,
      foods,
      directions,
      chosen,
      without: wish?.without ?? [],
      filter,
      filterReadable: options.filterReadable,
      prefs: options.prefs,
      prefsReadable: options.prefsReadable,
    });
    state.page = 0;
    paint();
    results.querySelector<HTMLElement>('[role="status"], [role="alert"]')?.scrollIntoView?.({ block: 'nearest' });
  };

  const showButton = el('button', { class: 'btn btn--primary btn--block', type: 'button', 'data-ideen-zeigen': '' }, t('ideen.zeigen'));
  showButton.addEventListener('click', () => void show());
  for (const input of [wishInput, textInput]) {
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      void show();
    });
  }

  const byTaste = [
    el('h2', { id: 'ideen-richtungen' }, t('ideen.richtungen')),
    el('p', { class: 'muted' }, t('ideen.richtungen.hinweis')),
    el('div', { class: 'chip-row', role: 'group', 'aria-labelledby': 'ideen-richtungen' }, ...chips),
    el('div', { class: 'field' }, el('label', { class: 'field__label', for: 'ideen-wunsch' }, t('ideen.freitext')), wishInput, el('p', { class: 'field__hint', id: 'ideen-wunsch-hinweis' }, t('ideen.freitext.hinweis')), recognised),
  ];
  const byIngredients = [
    el('div', { class: 'field' }, el('label', { class: 'field__label', for: 'ideen-zutaten' }, t('ideen.zutaten.feld')), textInput, el('p', { class: 'field__hint', id: 'ideen-zutaten-hinweis' }, t('ideen.zutaten.hinweis')), suggestions),
    clarify,
    chosenLine,
    el('h2', {}, t('ideen.zutaten.liste')),
    ...categories,
  ];

  const tabView = tabs(
    t('ideen.tabs'),
    [
      { id: 'ideen-geschmack', label: t('ideen.tab.geschmack'), content: byTaste },
      { id: 'ideen-zutaten-tab', label: t('ideen.tab.zutaten'), content: byIngredients },
    ],
    {
      selected: state.tab,
      onSelect: (index) => {
        if (index === state.tab) return;
        state.tab = index;
        state.result = null;
        paint();
        clarify.replaceChildren();
      },
    },
  );

  const head = el(
    'div',
    { class: 'mixer-kopf' },
    el('div', { class: 'mixer-kopf__text' }, el('h1', { tabindex: '-1' }, t('ideen.titel')), el('p', {}, t('ideen.kennzeichen'))),
    infoLink(),
  );
  paint();
  // Sichtbar, solange Vorlieben wirken: Sonst wundert sich die Person über die Reihenfolge.
  const summary = options.prefsReadable ? activeSummary(options.prefs) : null;
  const prefsLink = (label: TextKey, quiet: boolean) =>
    el('a', { class: `btn ${quiet ? 'btn--ghost' : 'btn--secondary'} btn--small`, href: PREFS_HREF, 'data-ideen-vorlieben-link': '' }, t(label));
  const prefsBox =
    summary !== null || !options.prefsReadable
      ? el(
          'div',
          { class: 'ideen-vorlieben', 'data-ideen-vorlieben': options.prefsReadable ? 'aktiv' : 'defekt' },
          el('span', { class: 'ideen-vorlieben__text', role: 'status' }, options.prefsReadable ? t('vorlieben.aktiv', summary ?? '') : t('vorlieben.defekt')),
          prefsLink('vorlieben.aendern', false),
        )
      : prefsLink('vorlieben.festlegen', true);
  return [
    head,
    el(
      'div',
      { class: 'page page--top mixer-inhalt' },
      el('p', {}, t('ideen.einleitung')),
      prefsBox,
      tabView,
      showButton,
      results,
      el('p', { class: 'muted' }, t('ideen.datenhinweis')),
    ),
  ];
}
