import { el } from './dom';
import { t } from './texte';

/**
 * „Über Shake-Studio“: normaler, immer sichtbarer Text wie die übrigen Karten unter Info (kein Aufklappen).
 * Ohne Namen (er kommt zur Build-Zeit aus anbieter.txt) nur App-Name und Version.
 */
export function aboutLines(version: string, name: string): string[] {
  const author = name.trim();
  return [t('ueber.name'), t('ueber.version', version), ...(author === '' ? [] : [`${t('ueber.urheber.beschriftung')} ${author}`])];
}

export function aboutSection(version: string, name: string): HTMLElement {
  const author = name.trim();
  const [appName, versionLine] = aboutLines(version, name);
  return el(
    'section',
    { class: 'card info-card', 'data-ueber': '' },
    el('div', { class: 'info-card__head' }, el('h2', {}, t('ueber.titel'))),
    el('p', { class: 'ueber__zeile' }, appName!),
    el('p', { class: 'ueber__zeile' }, versionLine!),
    // Beschriftung und Name als zwei Stücke: Umbrochen wird nur dazwischen, der Name wird nie getrennt
    // und bekommt keine weichen Trennstriche (data-ohne-trennung, siehe trennstellen.ts).
    ...(author === ''
      ? []
      : [
          el(
            'p',
            { class: 'ueber__zeile ueber__urheber', 'data-ohne-trennung': '' },
            el('span', { class: 'ueber__beschriftung' }, t('ueber.urheber.beschriftung')),
            ' ',
            el('span', { class: 'ueber__name' }, author),
          ),
        ]),
  );
}
