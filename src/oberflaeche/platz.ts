/**
 * Die Textskalierung am Handy vergrößert die Schrift, ohne dass Media Queries es merken.
 * Deshalb wird gemessen: Nähme die untere Leiste mehr als diesen Anteil des Bildschirms ein,
 * scrollt sie mit, statt den Inhalt zu verdecken.
 */
const HOECHSTER_ANTEIL = 0.45;

/**
 * Liegt ein Feld beim Öffnen zum Teil hinter der festen Fußleiste, wird gerade so weit gescrollt, dass es ganz zu sehen ist.
 * Liegt es ganz darunter (noch nicht im Bild) oder ganz darüber, bleibt alles, wie es ist.
 */
export function revealAboveBar(target: HTMLElement, bar: HTMLElement): void {
  if (typeof requestAnimationFrame === 'undefined') return;
  const start = window.scrollY;
  let moved = start;
  const work = (): void => {
    // Hat die Person inzwischen selbst gescrollt, bleibt es dabei; ebenso, wenn das Feld nicht mehr da ist.
    if (!target.isConnected || window.scrollY !== moved) return;
    const sticky = getComputedStyle(bar).position === 'sticky';
    const limit = sticky ? bar.getBoundingClientRect().top : document.documentElement.clientHeight;
    const box = target.getBoundingClientRect();
    if (box.top >= limit || box.bottom <= 0) return;
    const hidden = box.bottom - limit;
    // Nie so weit, dass die Oberkante des Feldes aus dem Bild geschoben wird.
    if (hidden <= 0) return;
    window.scrollBy(0, Math.min(hidden + 1, box.top));
    moved = window.scrollY;
  };
  // Nach dem Zeichnen und noch einmal, wenn die Schriften geladen sind: Dann ändern sich die Maße.
  requestAnimationFrame(() => requestAnimationFrame(work));
  void document.fonts?.ready.then(() => requestAnimationFrame(work));
}

export function watchSpace(shell: Element, bottom: HTMLElement): void {
  if (typeof ResizeObserver === 'undefined') return;
  const check = () => {
    const eng = bottom.offsetHeight > window.innerHeight * HOECHSTER_ANTEIL;
    shell.toggleAttribute('data-eng', eng);
    // Springt der Fokus zu einem Feld oder Knopf, bleibt er über der festen Leiste (scroll-padding-bottom in layout.css).
    // Eine mitscrollende Leiste verdeckt nichts.
    document.documentElement.style.setProperty('--leiste-hoehe', eng ? '0px' : `${bottom.offsetHeight}px`);
  };
  new ResizeObserver(check).observe(bottom);
  window.addEventListener('resize', check);
}
