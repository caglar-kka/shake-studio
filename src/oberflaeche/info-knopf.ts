import { el, icon } from './dom';
import { INFO_HREF } from './routen';
import { t } from './texte';

/** „Info“ oben rechts auf jeder Hauptseite: Symbol und sichtbares Wort. */
export function infoLink(): HTMLElement {
  return el('a', { class: 'info-link', href: INFO_HREF }, icon('info'), el('span', {}, t('nav.info')));
}
