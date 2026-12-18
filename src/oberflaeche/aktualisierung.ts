import { isObject } from '../kern/pruefen';
import { el, icon } from './dom';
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

/** Beschreibung der neuen Version vom eigenen Host; ohne sie erscheint der Hinweis trotzdem. */
export async function loadVersionInfo(): Promise<VersionInfo | null> {
  try {
    const response = await fetch('/version.json', { cache: 'no-store' });
    return response.ok ? parseVersionInfo(await response.json()) : null;
  } catch {
    return null;
  }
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
 * „Später“ blendet sie nur aus; die App merkt es sich nicht, beim nächsten Öffnen kommt sie wieder.
 */
export function updateBar(onUpdate: () => void): UpdateBar {
  const message = el('p', { class: 'update-leiste__text', role: 'status' });
  const element = el('div', { class: 'update-leiste' }, message);
  let shown = false;

  const hide = (): void => {
    shown = false;
    message.textContent = '';
    element.replaceChildren(message);
    element.setAttribute('class', 'update-leiste');
  };

  const show = (): void => {
    if (shown) return;
    shown = true;
    const now = el('button', { class: 'btn btn--primary btn--small', type: 'button' }, t('update.jetzt'));
    const later = el('button', { class: 'btn btn--secondary btn--small', type: 'button' }, t('update.spaeter'));
    now.addEventListener('click', onUpdate);
    later.addEventListener('click', hide);
    element.setAttribute('class', 'update-leiste update-leiste--offen');
    element.append(el('div', { class: 'update-leiste__aktionen' }, now, later));
    message.textContent = t('update.titel');
  };

  return { element, show, hide, isShown: () => shown };
}

export function updateSheet(info: VersionInfo | null, onUpdate: () => void): HTMLElement {
  const now = el('button', { class: 'btn btn--primary', type: 'button' }, icon('refresh-cw'), t('update.jetzt'));
  const later = el('button', { class: 'btn btn--secondary', type: 'button' }, t('update.spaeter'));
  const sheet = el(
    'section',
    { class: 'sheet', role: 'dialog', 'aria-labelledby': 'update-titel' },
    el('h2', { class: 'sheet__title', id: 'update-titel' }, info ? t('update.titel.version', info.version) : t('update.titel')),
    el(
      'ul',
      { class: 'sheet__list' },
      ...(info?.aenderungen ?? []).map((entry) => el('li', {}, entry)),
      el('li', {}, t('update.daten')),
    ),
    el('div', { class: 'sheet__actions' }, now, later),
  );
  now.addEventListener('click', onUpdate);
  // „Später“: die alte Version läuft weiter, der Hinweis kommt beim nächsten Start wieder.
  later.addEventListener('click', () => sheet.remove());
  return sheet;
}
