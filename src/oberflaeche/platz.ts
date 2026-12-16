/**
 * Die Textskalierung am Handy vergrößert die Schrift, ohne dass Media Queries es merken.
 * Deshalb wird gemessen: Nähme die untere Leiste mehr als diesen Anteil des Bildschirms ein,
 * scrollt sie mit, statt den Inhalt zu verdecken.
 */
const HOECHSTER_ANTEIL = 0.45;

export function watchSpace(shell: Element, bottom: HTMLElement): void {
  if (typeof ResizeObserver === 'undefined') return;
  const check = () =>
    shell.toggleAttribute('data-eng', bottom.offsetHeight > window.innerHeight * HOECHSTER_ANTEIL);
  new ResizeObserver(check).observe(bottom);
  window.addEventListener('resize', check);
}
