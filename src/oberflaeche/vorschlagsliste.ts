/**
 * Vorschlagsliste unter einem Textfeld: ab 2 Buchstaben bis zu 5 Vorschläge zum Antippen.
 * Bedienbar mit Tastatur (Pfeiltasten, Eingabe, Escape) und Screenreader (combobox/listbox).
 * Die Liste steht im Fluss unter dem Feld; der Aufrufer setzt sie dort ein.
 */
import { SUGGEST_MAX } from '../kern/zutatensuche';
import { el } from './dom';
import { t } from './texte';

export interface SuggestionOptions<T> {
  /** Eindeutiger Teil der Element-IDs. */
  id: string;
  /** Der Text, der gerade gesucht wird (bei Komma-Listen nur der letzte Teil). */
  query(): string;
  find(query: string): readonly T[];
  label(item: T): string;
  pick(item: T): void;
}

let counter = 0;

export function suggestionList<T>(input: HTMLInputElement, options: SuggestionOptions<T>): HTMLElement {
  counter += 1;
  const listId = `vorschlaege-${options.id}-${counter}`;
  const list = el('ul', { class: 'vorschlaege', role: 'listbox', id: listId, 'aria-label': t('vorschlaege.liste'), 'data-vorschlaege': options.id });
  const status = el('p', { class: 'visually-hidden', role: 'status' });
  const box = el('div', { class: 'vorschlaege-box' }, list, status);
  let items: readonly T[] = [];
  let active = -1;

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', listId);
  input.setAttribute('aria-expanded', 'false');

  const mark = (): void => {
    [...list.children].forEach((child, index) => {
      child.setAttribute('aria-selected', String(index === active));
      child.classList.toggle('vorschlag--aktiv', index === active);
    });
    if (active >= 0) input.setAttribute('aria-activedescendant', `${listId}-${active}`);
    else input.removeAttribute('aria-activedescendant');
  };
  const close = (): void => {
    items = [];
    active = -1;
    list.replaceChildren();
    box.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };
  const choose = (item: T): void => {
    close();
    status.textContent = '';
    options.pick(item);
  };
  const draw = (): void => {
    items = options.find(options.query()).slice(0, SUGGEST_MAX);
    active = -1;
    if (items.length === 0) {
      close();
      status.textContent = '';
      return;
    }
    list.replaceChildren(
      ...items.map((item, index) => {
        const option = el('li', { class: 'vorschlag', role: 'option', id: `${listId}-${index}`, 'aria-selected': 'false', 'data-vorschlag': options.label(item) }, options.label(item));
        // Der Fokus bleibt im Feld, damit die Tastatur offen bleibt.
        option.addEventListener('mousedown', (event) => event.preventDefault());
        option.addEventListener('click', () => choose(item));
        return option;
      }),
    );
    box.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    status.textContent = items.length === 1 ? t('vorschlaege.eins') : t('vorschlaege.viele', items.length);
  };

  box.hidden = true;
  input.addEventListener('input', draw);
  input.addEventListener('blur', () => window.setTimeout(close, 150));
  input.addEventListener('keydown', (event) => {
    if (items.length === 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      active = event.key === 'ArrowDown' ? (active + 1) % items.length : (active - 1 + items.length) % items.length;
      mark();
    } else if (event.key === 'Enter' && active >= 0) {
      // Vor allen anderen Eingabe-Regeln des Feldes: Der Vorschlag wird gewählt, sonst nichts.
      event.preventDefault();
      event.stopImmediatePropagation();
      choose(items[active] as T);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  });
  return box;
}
