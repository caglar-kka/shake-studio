import type { EnergyShare, Macro } from '../kern/energie';
import { el } from './dom';
import { t } from './texte';
import type { Estimate } from './werte';

/** Kennbuchstabe: ordnet Ringsegment und Listenzeile auch ohne Farbe zu. */
export function ringKey(macro: Macro): HTMLElement {
  return el('span', { class: `ring-key ring-key--${macro}`, 'aria-hidden': 'true' }, t(`ring.buchstabe.${macro}`));
}

export function ring(shares: readonly EnergyShare[], kcal: Estimate | null): HTMLElement {
  const parts = shares.map(({ macro, percent }) => `${t(`naehrwert.${macro}`)} ${t('ring.prozent', percent)}`);
  const element = el('div', { class: 'nutrient-ring', role: 'img', 'aria-label': t('ring.beschriftung', parts.join(', ')) });

  let start = 0;
  for (const { macro, share } of shares) {
    if (macro !== 'carbs') element.style.setProperty(`--ring-${macro}`, `${(share * 100).toFixed(2)}%`);
    if (share > 0) {
      const key = ringKey(macro);
      key.style.setProperty('--a', `${((start + share / 2) * 360).toFixed(1)}deg`);
      element.append(key);
    }
    start += share;
  }

  element.append(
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
