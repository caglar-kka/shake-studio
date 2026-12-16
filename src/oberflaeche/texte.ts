import texte from '../inhalte/texte.de.json';
import { roundForDisplay } from '../kern/hinweise';

export type TextKey = keyof typeof texte;

const numbers = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1, useGrouping: false });

/** Rundung nur für die Anzeige. */
export function formatNumber(value: number): string {
  return numbers.format(roundForDisplay(value));
}

const oneDecimal = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false });

/** Omega-3 immer mit genau einer Dezimale. */
export function formatOmega3(grams: number): string {
  return oneDecimal.format(roundForDisplay(grams));
}

export function t(key: TextKey, n?: number | string): string {
  // Ersetzung per Funktion: Zeichen wie „$&“ in einem Namen bleiben unverändert.
  return n === undefined ? texte[key] : texte[key].replace('{n}', () => (typeof n === 'number' ? formatNumber(n) : n));
}
