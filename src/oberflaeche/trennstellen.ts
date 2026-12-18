import { ohneTrennstriche, trennbar, UMBRUCHSTELLE, WEICHER_STRICH } from '../kern/trennung';

/** In diesen Elementen steht Text, der nie verändert wird: Eingaben, Skripte, der Seitentitel, Namen von Personen („data-ohne-trennung“). */
const AUSGENOMMEN = 'textarea, input, select, option, script, style, title, noscript, [contenteditable], [data-ohne-trennung]';

/** Fügt einem Textknoten die weichen Trennstriche ein. Gibt es nichts zu ändern, bleibt er unberührt (sonst liefe der Beobachter im Kreis). */
function bearbeite(knoten: Text): void {
  const alt = knoten.data;
  if (alt.length < 9 && !alt.includes(WEICHER_STRICH) && !alt.includes(UMBRUCHSTELLE)) return;
  if (knoten.parentElement?.closest(AUSGENOMMEN)) return;
  const neu = trennbar(alt);
  if (neu !== alt) knoten.data = neu;
}

function durchlaufe(wurzel: Node): void {
  if (wurzel.nodeType === Node.TEXT_NODE) {
    bearbeite(wurzel as Text);
    return;
  }
  const lauf = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT);
  for (let knoten = lauf.nextNode(); knoten; knoten = lauf.nextNode()) bearbeite(knoten as Text);
}

/**
 * Fügt allen langen Wörtern im sichtbaren Text weiche Trennstriche ein, jetzt und bei jeder späteren Änderung der Seite.
 * Nur die Anzeige ändert sich: Daten, Suche, Namen, Sicherungen und Vorlagen enthalten die Striche nie.
 * Beim Kopieren werden sie wieder entfernt, damit die Zwischenablage den Text ohne unsichtbare Zeichen bekommt.
 */
export function trenneAnzeige(wurzel: HTMLElement = document.body): void {
  durchlaufe(wurzel);
  new MutationObserver((aenderungen) => {
    for (const aenderung of aenderungen) {
      if (aenderung.type === 'characterData') durchlaufe(aenderung.target);
      else for (const neu of aenderung.addedNodes) durchlaufe(neu);
    }
  }).observe(wurzel, { childList: true, characterData: true, subtree: true });

  document.addEventListener('copy', (ereignis) => {
    const auswahl = window.getSelection()?.toString() ?? '';
    if (!(auswahl.includes(WEICHER_STRICH) || auswahl.includes(UMBRUCHSTELLE)) || !ereignis.clipboardData) return;
    ereignis.clipboardData.setData('text/plain', ohneTrennstriche(auswahl));
    ereignis.preventDefault();
  });
}
