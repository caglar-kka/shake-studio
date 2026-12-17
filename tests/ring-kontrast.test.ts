/**
 * Kalorienring: Die Segmente erreichen mindestens 3:1 Kontrast zum Hintergrund (WCAG 2.x, Bedienelemente und
 * Grafiken), die Kennbuchstaben mindestens 4,5:1 zum Segment. Gerechnet wird mit den echten Farben aus tokens.css.
 * Dunkle Hintergründe stehen für abdunkelnde Browser wie Samsung Internet (dort lässt sich die Umrechnung
 * nicht genau vorhersagen, daher mehrere übliche Dunkeltöne und Schwarz).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Vitest ersetzt CSS-Dateien beim Import durch leeren Text; daher direkt lesen.
const read = (name: string): string => readFileSync(new URL(`../src/oberflaeche/css/${name}`, import.meta.url), 'utf8');
const tokens = read('tokens.css');
const components = read('components.css');

function palette(name: string): string {
  const match = new RegExp(`--palette-${name}:\\s*(#[0-9A-Fa-f]{6})\\s*;`).exec(tokens);
  if (!match) throw new Error(`Palettenwert fehlt: ${name}`);
  return match[1]!;
}

const channel = (value: number): number => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** Relative Leuchtdichte nach WCAG. */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** Kontrastverhältnis nach WCAG. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const SEGMENTS = {
  protein: palette('ring-protein'),
  fat: palette('ring-fat'),
  carbs: palette('ring-carbs'),
};

const BACKGROUNDS = {
  weiß: palette('white'),
  seite: palette('surface'),
  karte: palette('card'),
  'Trennfarbe des Rings': palette('chart-separator'),
  'abgedunkelt #202020': '#202020',
  'abgedunkelt #121212': '#121212',
  schwarz: '#000000',
};

describe('Rechnung nach WCAG', () => {
  it('Schwarz auf Weiß ist 21:1, gleiche Farben 1:1', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrast('#808080', '#808080')).toBeCloseTo(1, 5);
  });
});

describe('Kalorienring: Kontrast der Segmente', () => {
  for (const [macro, color] of Object.entries(SEGMENTS)) {
    for (const [name, background] of Object.entries(BACKGROUNDS)) {
      it(`${macro} (${color}) zu ${name} (${background}): mindestens 3:1`, () => {
        expect(contrast(color, background)).toBeGreaterThanOrEqual(3);
      });
    }
  }

  it('Kennbuchstabe zum Segment: mindestens 4,5:1', () => {
    const letter = palette('ring-letter');
    for (const color of Object.values(SEGMENTS)) expect(contrast(letter, color)).toBeGreaterThanOrEqual(4.5);
  });

  it('Buchstaben und Zeilenpunkt nutzen die Buchstabenfarbe, Segmente die Ringfarben', () => {
    expect(components).toMatch(/\.nutrient-ring__key text \{ fill: var\(--color-ring-letter\)/);
    expect(components).toMatch(/\.ring-key \{[^}]*color: var\(--color-ring-letter\)/);
    expect(components).toMatch(/\.ring-segment--protein \{ stroke: var\(--color-ring-protein\)/);
    expect(tokens).toMatch(/--color-ring-letter: var\(--palette-ring-letter\)/);
  });
});
