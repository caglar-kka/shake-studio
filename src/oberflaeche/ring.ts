import type { EnergyShare, Macro } from '../kern/energie';
import { el, svg } from './dom';
import { t } from './texte';
import type { Estimate } from './werte';

/** Kennbuchstabe: ordnet Ringsegment und Listenzeile auch ohne Farbe zu. */
export function ringKey(macro: Macro): HTMLElement {
  return el('span', { class: `ring-key ring-key--${macro}`, 'aria-hidden': 'true' }, t(`ring.buchstabe.${macro}`));
}

/** Maße im viewBox-Raster: 124 entspricht der vollen Ringgröße (--ring-size) in Pixeln. */
const SIZE = 124;
const CENTER = SIZE / 2;
const THICKNESS = 12.8;
const RADIUS = CENTER - THICKNESS / 2;
const KEY_RADIUS = 9.2;
/** Trennlinie am Ende jedes Segments, in Prozent des Umfangs. */
const GAP = 1.4;

const round = (value: number) => String(Math.round(value * 100) / 100);

const circle = (name: string, x: number, y: number, r: number, attributes: Record<string, string> = {}) =>
  svg('circle', { class: name, cx: round(x), cy: round(y), r: round(r), ...attributes });

/**
 * Der Ring ist gezeichnet (SVG) statt ein CSS-Verlauf: Browser, die die App selbst abdunkeln,
 * ließen den Verlauf fast verschwinden.
 */
function drawing(shares: readonly EnergyShare[]): SVGElement {
  const segments: SVGElement[] = [];
  const keys: SVGElement[] = [];
  let start = 0;
  for (const { macro, share } of shares) {
    const length = share * 100 - GAP;
    if (length > 0) {
      segments.push(
        circle(`nutrient-ring__segment ring-segment--${macro}`, CENTER, CENTER, RADIUS, {
          pathLength: '100',
          'stroke-dasharray': `${round(length)} ${round(100 - length)}`,
          'stroke-dashoffset': round(-start * 100),
          transform: `rotate(-90 ${CENTER} ${CENTER})`,
        }),
      );
    }
    if (share > 0) {
      const angle = (start + share / 2) * 2 * Math.PI;
      const x = CENTER + RADIUS * Math.sin(angle);
      const y = CENTER - RADIUS * Math.cos(angle);
      const letter = svg(
        'text',
        { x: round(x), y: round(y), dy: '0.35em', 'text-anchor': 'middle' },
        t(`ring.buchstabe.${macro}`),
      );
      keys.push(svg('g', { class: `nutrient-ring__key ring-key--${macro}` }, circle('', x, y, KEY_RADIUS), letter));
    }
    start += share;
  }
  return svg(
    'svg',
    { viewBox: `0 0 ${SIZE} ${SIZE}`, 'aria-hidden': 'true', focusable: 'false' },
    // Grund in der Trennfarbe: Er scheint als Rand und zwischen den Segmenten durch.
    circle('nutrient-ring__base', CENTER, CENTER, RADIUS),
    ...segments,
    ...keys,
  );
}

export function ring(shares: readonly EnergyShare[], kcal: Estimate | null): HTMLElement {
  const parts = shares.map(({ macro, percent }) => `${t(`naehrwert.${macro}`)} ${t('ring.prozent', percent)}`);
  const element = el('div', { class: 'nutrient-ring', role: 'img', 'aria-label': t('ring.beschriftung', parts.join(', ')) });

  element.append(
    drawing(shares),
    el(
      'div',
      { class: 'nutrient-ring__center' },
      ...(kcal
        ? [
            el('span', { class: 'nutrient-ring__unit' }, kcal.prefix),
            el('span', { class: 'nutrient-ring__value' }, kcal.value),
            el('span', { class: 'nutrient-ring__unit' }, t('ring.einheit')),
          ]
        : []),
    ),
  );
  return element;
}
