/**
 * Ansicht „Vorlieben“: zwei Listen, „Mag ich besonders“ und „Nicht vorschlagen“. Zutaten werden mit
 * der vorhandenen Suche gewählt („Meintest du …?“). Hier steht nur die Bedienung; die Regeln liegen in
 * src/kern/vorlieben.ts, die Wirkung in src/kern/generator.ts. Allergien gehören nicht hierher.
 */
import { isBlocked } from '../kern/allergenfilter';
import type { EuGroup, Food } from '../kern/lebensmittel';
import type { PrefsResult } from '../kern/nutzerdaten';
import type { PrefList, Prefs } from '../kern/vorlieben';
import { CANDIDATES_MAX, resolveToken, suggestFoods } from '../kern/zutatensuche';
import { el } from './dom';
import { t, type TextKey } from './texte';
import { suggestionList } from './vorschlagsliste';

export interface PrefsViewOptions {
  /** Zutaten der App, die die Ideen kennen (ohne eigene Zutaten). */
  foods: readonly Food[];
  filter: readonly EuGroup[];
  prefs: Prefs;
  /** false: gespeichert, aber nicht lesbar; dann bleibt nur „Alles zurücksetzen“. */
  readable: boolean;
  add(list: PrefList, id: string): Promise<PrefsResult>;
  remove(list: PrefList, id: string): Promise<PrefsResult>;
  /** Fragt nach und setzt zurück; null, wenn abgebrochen wurde. */
  reset(): Promise<boolean | null>;
}

const LISTS: Record<PrefList, { title: TextKey; hint: TextKey; field: TextKey; other: TextKey; clash: TextKey }> = {
  magich: { title: 'vorlieben.mag', hint: 'vorlieben.mag.hinweis', field: 'vorlieben.feld.mag', other: 'vorlieben.nicht', clash: 'vorlieben.andere.mag' },
  nichtVorschlagen: { title: 'vorlieben.nicht', hint: 'vorlieben.nicht.hinweis', field: 'vorlieben.feld.nicht', other: 'vorlieben.mag', clash: 'vorlieben.andere.nicht' },
};

/** „2 mag ich besonders, 1 nicht vorschlagen“; null, wenn keine Vorliebe gesetzt ist. */
export function activeSummary(prefs: Prefs): string | null {
  const parts = [
    ...(prefs.magich.length > 0 ? [t('vorlieben.aktiv.mag', prefs.magich.length)] : []),
    ...(prefs.nichtVorschlagen.length > 0 ? [t('vorlieben.aktiv.nicht', prefs.nichtVorschlagen.length)] : []),
  ];
  return parts.length > 0 ? parts.join(', ') : null;
}

export function prefsView(options: PrefsViewOptions): Node[] {
  const { foods, filter, readable } = options;
  let prefs = options.prefs;
  const byId = new Map(foods.map((food) => [food.id, food]));
  const message = el('p', { role: 'status', 'aria-live': 'polite', 'data-vorlieben-meldung': '' });
  const say = (text: string): void => {
    message.textContent = text;
  };
  const failure = (result: Extract<PrefsResult, { ok: false }>, list: PrefList, name: string): string => {
    if (result.reason === 'andere') return t(LISTS[list].clash, name);
    if (result.reason === 'voll') return t('vorlieben.voll');
    if (result.reason === 'platz') return t('speicher.voll');
    return t(result.reason === 'defekt' ? 'vorlieben.defekt' : 'vorlieben.fehler');
  };

  const sections = (['magich', 'nichtVorschlagen'] as const).map((list) => {
    const config = LISTS[list];
    const listBox = el('ul', { class: 'stack', 'aria-labelledby': `vorlieben-${list}` });
    const clarify = el('div', { class: 'stack', 'data-vorlieben-klaeren': list });
    const input = el('input', {
      class: 'field__input',
      id: `vorlieben-feld-${list}`,
      type: 'text',
      autocomplete: 'off',
      'aria-describedby': `vorlieben-hinweis-${list}`,
      'data-vorlieben-feld': list,
    });

    const paint = (): void => {
      const items = prefs[list].map((id) => {
        const food = byId.get(id);
        const name = food?.name.de ?? t('vorlieben.fremd');
        const remove = el('button', { class: 'btn btn--ghost btn--small', type: 'button', 'aria-label': t('vorlieben.entfernen.label', name), 'data-vorlieben-entfernen': id }, t('vorlieben.entfernen'));
        remove.addEventListener('click', () => {
          void options.remove(list, id).then((result) => {
            if (!result.ok) return say(failure(result, list, name));
            prefs = result.prefs;
            say(t('vorlieben.entfernt', name));
            repaint();
          });
        });
        return el(
          'li',
          { class: 'card vorlieben-zeile', 'data-vorlieben-zutat': id },
          el(
            'span',
            { class: 'vorlieben-zeile__text' },
            el('span', {}, name),
            ...(food && isBlocked(food, filter) ? [el('span', { class: 'muted' }, t('vorlieben.gefiltert'))] : []),
          ),
          remove,
        );
      });
      listBox.replaceChildren(...(items.length > 0 ? items : [el('li', { class: 'muted' }, t('vorlieben.leer'))]));
    };

    const take = (food: Food): void => {
      clarify.replaceChildren();
      if (prefs[list].includes(food.id)) return say(t('vorlieben.schon', food.name.de));
      void options.add(list, food.id).then((result) => {
        if (!result.ok) return say(failure(result, list, food.name.de));
        prefs = result.prefs;
        input.value = '';
        say(t('vorlieben.hinzugefuegt', food.name.de));
        repaint();
        input.focus();
      });
    };

    const chips = (candidates: readonly Food[]) =>
      el(
        'div',
        { class: 'chip-row' },
        ...candidates.slice(0, CANDIDATES_MAX).map((food) => {
          const chip = el('button', { class: 'chip', type: 'button', 'data-waehlen': food.id }, food.name.de);
          chip.addEventListener('click', () => take(food));
          return chip;
        }),
      );

    const submit = (): void => {
      clarify.replaceChildren();
      say('');
      const query = input.value.trim();
      if (query === '') return;
      const found = resolveToken(foods, query, filter);
      if (found.status === 'gefunden') return take(found.food);
      if (found.status === 'mehrere') clarify.append(el('div', { class: 'stack mix-limit', role: 'alert' }, el('p', {}, t('vorlieben.mehrere', query)), chips(found.candidates)));
      else if (found.status === 'meintest') clarify.append(el('div', { class: 'stack mix-limit', role: 'alert' }, el('p', {}, t('vorlieben.aehnlich', query)), chips(found.suggestions)));
      else if (found.status === 'ausgeblendet') clarify.append(el('p', { class: 'mix-limit', role: 'alert' }, t('vorlieben.ausgeblendet', query)));
      else clarify.append(el('p', { class: 'mix-limit', role: 'alert' }, t('vorlieben.unbekannt', query)));
    };

    const suggestions = suggestionList(input, {
      id: `vorlieben-${list}`,
      query: () => input.value,
      find: (text) => suggestFoods(foods, text, filter),
      label: (food) => food.name.de,
      pick: take,
    });
    const form = el(
      'form',
      { class: 'stack', novalidate: '' },
      el('div', { class: 'field' }, el('label', { class: 'field__label', for: `vorlieben-feld-${list}` }, t(config.field)), input, el('p', { class: 'field__hint', id: `vorlieben-hinweis-${list}` }, t('vorlieben.feld.hinweis')), suggestions),
      el('button', { class: 'btn btn--secondary btn--block', type: 'submit', 'data-vorlieben-hinzufuegen': list }, t('vorlieben.hinzufuegen')),
      clarify,
    );
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      submit();
    });

    const section = el('section', { class: 'card stack', 'data-vorlieben-liste': list }, el('h2', { id: `vorlieben-${list}`, tabindex: '-1' }, t(config.title)), el('p', { class: 'muted' }, t(config.hint)), listBox, form);
    return { section, paint };
  });

  // Oben beide Listen mit Anzahl: „Nicht vorschlagen“ wurde sonst unter der ersten Liste übersehen.
  const jumps = (['magich', 'nichtVorschlagen'] as const).map((list, index) => {
    const button = el('button', { class: 'btn btn--secondary btn--block', type: 'button', 'data-vorlieben-sprung': list });
    button.addEventListener('click', () => {
      const section = sections[index]?.section;
      section?.scrollIntoView?.({ block: 'start' });
      section?.querySelector<HTMLElement>('h2')?.focus?.();
    });
    return { list, button };
  });
  const overview = el('div', { class: 'stack', 'data-vorlieben-uebersicht': '' }, ...jumps.map(({ button }) => button));
  const repaint = (): void => {
    sections.forEach(({ paint }) => paint());
    for (const { list, button } of jumps) button.textContent = `${t(LISTS[list].title)}: ${prefs[list].length}`;
  };
  repaint();

  const resetButton = el('button', { class: 'btn btn--danger-outline btn--block', type: 'button', 'data-vorlieben-zuruecksetzen': '' }, t('vorlieben.zuruecksetzen'));
  resetButton.addEventListener('click', () => {
    void options.reset().then((done) => {
      if (done === null) return;
      if (!done) return say(t('vorlieben.fehler'));
      prefs = { magich: [], nichtVorschlagen: [] };
      say(t('vorlieben.zurueckgesetzt'));
      repaint();
    });
  });

  return [
    el('h1', { tabindex: '-1' }, t('vorlieben.titel')),
    el('p', {}, t('vorlieben.einleitung')),
    el('p', { class: 'vorlieben-satz', role: 'note', 'data-vorlieben-satz': '' }, t('vorlieben.satz')),
    el('p', { class: 'muted' }, t('vorlieben.wirkung')),
    ...(readable ? [overview] : []),
    ...(readable ? sections.map(({ section }) => section) : [el('p', { class: 'mix-limit', role: 'alert', 'data-vorlieben-defekt': '' }, t('vorlieben.defekt'))]),
    message,
    resetButton,
  ];
}
