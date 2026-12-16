/**
 * Der Mixer nach docs/shake-mixer-entwurf.html: eine cremige Füllung mit Welle, Schlieren und
 * Bläschen, ohne Stücke und Bilder.
 */
import { el } from './dom';
import { t } from './texte';

const part = (name: string, ...children: Node[]) => el('div', { class: `mixer__${name}` }, ...children);

export function mixerGraphic(): { root: HTMLElement; show(level: number, color: string): void } {
  const liquid = part(
    'liq',
    part('welle'),
    part('schaum'),
    part('wirbel', part('schliere'), part('schliere'), part('schliere')),
    part('blase'),
    part('blase'),
    part('blase'),
  );
  const root = el(
    'div',
    { class: 'mixer', role: 'img' },
    part('deckel'),
    part('krug', part('innen', liquid, part('glanz'))),
    part('sockel', part('knopf')),
  );
  return {
    root,
    show(level, color) {
      const percent = Math.round(level * 100);
      root.setAttribute('aria-label', level > 0 ? t('mixer.bild.voll', percent) : t('mixer.bild.leer'));
      liquid.hidden = level === 0;
      // Wie im Entwurf: schon die erste Zutat ist gut sichtbar, oben bleibt Platz für die Welle.
      root.style.setProperty('--fuell', level === 0 ? '0%' : `${Math.round(26 + level * 62)}%`);
      root.style.setProperty('--mix', color);
    },
  };
}
