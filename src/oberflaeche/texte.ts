import texte from '../inhalte/texte.de.json';
import { roundForDisplay } from '../kern/hinweise';

export type TextKey = keyof typeof texte;

const numbers = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1, useGrouping: false });

/** Rundung nur für die Anzeige. */
export function formatNumber(value: number): string {
  return numbers.format(roundForDisplay(value));
}

const oneDecimal = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false });

/** Omega-3 mit genau einer Dezimale; null Gramm wie bei den anderen Werten als „0“. */
export function formatOmega3(grams: number): string {
  const rounded = roundForDisplay(grams);
  return rounded === 0 ? '0' : oneDecimal.format(rounded);
}

export function t(key: TextKey, n?: number | string): string {
  // Ersetzung per Funktion: Zeichen wie „$&“ in einem Namen bleiben unverändert.
  return n === undefined ? texte[key] : texte[key].replace('{n}', () => (typeof n === 'number' ? formatNumber(n) : n));
}
