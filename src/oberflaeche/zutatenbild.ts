/**
 * Zutaten- und Kategoriebilder aus den mitgelieferten Dateien (Fluent Emoji, MIT). Zur
 * Laufzeit wird nichts bei Dritten abgefragt.
 */
import { CREAM } from '../kern/mixer';
import { el } from './dom';

const FILES = import.meta.glob<string>('./assets/emoji/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });

export const imageUrl = (code: string): string | undefined => FILES[`./assets/emoji/${code}.webp`];

/** Bild, oder ein Farbkreis mit Anfangsbuchstaben, wenn es keines gibt. */
export function picture(code: string | undefined, name: string, color = CREAM): HTMLElement {
  const url = code ? imageUrl(code) : undefined;
  if (url) return el('img', { class: 'zutatenbild', src: url, alt: '', width: '40', height: '40' });
  const circle = el('span', { class: 'zutatenbild zutatenbild--kreis', 'aria-hidden': 'true' }, name.slice(0, 1).toUpperCase());
  circle.style.setProperty('--kreis', color);
  return circle;
}
