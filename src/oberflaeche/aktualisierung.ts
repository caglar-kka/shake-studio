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
