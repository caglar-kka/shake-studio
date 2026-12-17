import { el } from './dom';
import { t } from './texte';

/**
 * „Über Shake-Studio“: normaler, immer sichtbarer Text wie die übrigen Karten unter Info (kein Aufklappen).
 * Ohne Namen (er kommt zur Build-Zeit aus anbieter.txt) nur App-Name und Version.
 */
export function aboutLines(version: string, name: string): string[] {
  const author = name.trim();
  return [t('ueber.name'), t('ueber.version', version), ...(author === '' ? [] : [t('ueber.urheber', author)])];
}

export function aboutSection(version: string, name: string): HTMLElement {
  return el(
    'section',
    { class: 'card info-card', 'data-ueber': '' },
    el('div', { class: 'info-card__head' }, el('h2', {}, t('ueber.titel'))),
    ...aboutLines(version, name).map((line) => el('p', { class: 'ueber__zeile' }, line)),
  );
}
