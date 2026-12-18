import { isObject } from '../kern/pruefen';
import { el } from './dom';
import { t } from './texte';

export interface VersionInfo {
  version: string;
  aenderungen: string[];
}

export function parseVersionInfo(value: unknown): VersionInfo | null {
  if (!isObject(value)) return null;
  const { version, aenderungen } = value;
  if (typeof version !== 'string' || !Array.isArray(aenderungen)) return null;
  return { version, aenderungen: aenderungen.filter((entry): entry is string => typeof entry === 'string') };
}

/** So lange steht der Text nach „Später“ in der Leiste. */
export const LATER_NOTICE_MS = 6000;

export interface UpdateState {
  /** Wartet eine neue Version darauf, angewendet zu werden? Gilt bis zum Neuladen, auch nach „Später“. */
  waiting: () => boolean;
  markWaiting: () => void;
  /** Meldet, sobald eine neue Version wartet (zum Einblenden des Eintrags auf der Info-Seite). */
  watch: (listener: () => void) => void;
}

/** Merkt sich die Meldung des Service Workers; die Erkennung selbst bleibt unverändert. */
export function updateState(): UpdateState {
  let waiting = false;
  const listeners: (() => void)[] = [];
  return {
    waiting: () => waiting,
    markWaiting: () => {
      if (waiting) return;
      waiting = true;
      for (const listener of listeners) listener();
    },
    watch: (listener) => void listeners.push(listener),
  };
}

export interface UpdateBar {
  /** Steht dauerhaft ganz oben in der App; ohne Hinweis ist sie leer und ohne Höhe. */
  element: HTMLElement;
  /** Zeigt den Hinweis (mehrfaches Aufrufen ändert nichts). Nimmt dem Inhalt nie den Fokus. */
  show: () => void;
  hide: () => void;
  isShown: () => boolean;
}

/**
 * Schmale Leiste ganz oben: „Neue Version verfügbar“ mit „Jetzt aktualisieren“ und „Später“.
 * Sie schiebt den Inhalt nach unten (kein Dialog, keine Sperre). Der Meldetext steht in einem Bereich
 * (role="status"), der von Anfang an im Dokument ist: So sagen Sprachausgaben ihn an, ohne dass der Fokus springt.
 * „Später“ zeigt etwa 6 Sekunden lang, wo man die Aktualisierung findet, und blendet die Leiste dann aus;
 * die App merkt es sich nicht, beim nächsten Öffnen kommt sie wieder.
 */
export function updateBar(onUpdate: () => void): UpdateBar {
  const message = el('p', { class: 'update-leiste__text', role: 'status' });
  const element = el('div', { class: 'update-leiste' }, message);
  let shown = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const hide = (): void => {
    clearTimeout(timer);
    shown = false;
    message.textContent = '';
    element.replaceChildren(message);
    element.setAttribute('class', 'update-leiste');
  };

  const postpone = (): void => {
    shown = false;
    element.replaceChildren(message);
    message.textContent = t('update.spaeter.hinweis');
    timer = setTimeout(hide, LATER_NOTICE_MS);
  };

  const show = (): void => {
    if (shown) return;
    clearTimeout(timer);
    shown = true;
    const now = el('button', { class: 'btn btn--primary btn--small', type: 'button' }, t('update.jetzt'));
    const later = el('button', { class: 'btn btn--secondary btn--small', type: 'button' }, t('update.spaeter'));
    now.addEventListener('click', onUpdate);
    later.addEventListener('click', postpone);
    element.setAttribute('class', 'update-leiste update-leiste--offen');
    element.replaceChildren(message, el('div', { class: 'update-leiste__aktionen' }, now, later));
    message.textContent = t('update.titel');
  };

  return { element, show, hide, isShown: () => shown };
}
