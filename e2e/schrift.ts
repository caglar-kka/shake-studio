/**
 * 320 px Breite und 200 % Schrift: Messung dessen, was abgeschnitten oder zerrissen ist.
 * Überlappungen erkennt sie nicht; dafür liegen Bilder in test-results/schrift.
 */
import type { Page } from '@playwright/test';

/**
 * Zwei Wege zu 200 %: „browser“ verdoppelt die Standardschrift (rem und Media Queries),
 * „text“ wie die Textskalierung am Handy nur die Schrift jedes Elements.
 * „normal“ ist die Gegenprobe bei 100 %.
 */
export type Art = 'browser' | 'text' | 'normal';

export async function grosseSchrift(page: Page, art: Art): Promise<void> {
  if (art === 'browser') {
    const sitzung = await page.context().newCDPSession(page);
    await sitzung.send('Page.enable');
    await sitzung.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
  }
}

/** Nach jedem Neuzeichnen: in der Art „text“ jede Schrift verdoppeln. */
export async function skaliere(page: Page, art: Art): Promise<void> {
  if (art !== 'text') return;
  await page.evaluate(() => {
    const elemente = [...document.querySelectorAll<HTMLElement>('body, body *')].filter(
      (element) => element instanceof HTMLElement,
    );
    // Erst zurücksetzen, dann alle lesen, dann schreiben: Neue Elemente erben sonst schon
    // Verdoppeltes und würden ein zweites Mal verdoppelt.
    for (const element of elemente) element.style.removeProperty('font-size');
    const groessen = elemente.map((element) => parseFloat(getComputedStyle(element).fontSize));
    elemente.forEach((element, index) => (element.style.fontSize = `${groessen[index]! * 2}px`));
  });
}

/** Liste der Fehler; leer, wenn alles lesbar ist. */
export function maengel(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const funde = new Set<string>();
    const wurzel = document.querySelector('dialog[open]') ?? document.body;
    const name = (element: Element) =>
      `${element.tagName.toLowerCase()}.${[...element.classList].join('.')} „${(element.textContent ?? '').trim().slice(0, 30)}“`;

    // Nicht innerWidth: Ragt etwas heraus, verkleinert der mobile Browser die Seite und meldet mehr.
    const breite = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > breite) funde.add('Seite ist breiter als der Bildschirm');

    /** Absichtlich seitlich scrollbare Reihen: ihr Inhalt darf über den Rand reichen. */
    const inReihe = (element: Element | null): boolean =>
      element !== null &&
      (element.matches('.zuletzt__reihe, .mixer-gewaehlt') || inReihe(element.parentElement));

    const sichtbar = (element: Element) =>
      element.checkVisibility({ visibilityProperty: true }) && !element.closest('.visually-hidden');

    for (const element of wurzel.querySelectorAll<HTMLElement>('*')) {
      if (!sichtbar(element) || element.closest('svg') || element.closest('.mixer')) continue;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || inReihe(element)) continue;
      const text = [...element.childNodes].filter((node) => node.nodeType === 3 && node.textContent!.trim() !== '');
      const bedienbar = element.matches('a, button, input, select, summary, img');
      if (text.length === 0 && !bedienbar) continue;

      if (rect.left < -0.5 || rect.right > breite + 0.5) funde.add(`ragt aus dem Bildschirm: ${name(element)}`);
      // Von einem Vorfahren mit overflow abgeschnitten?
      for (let oben = element.parentElement; oben && oben !== document.body; oben = oben.parentElement) {
        const stil = getComputedStyle(oben);
        const kasten = oben.getBoundingClientRect();
        if (stil.overflowX !== 'visible' && (rect.left < kasten.left - 1 || rect.right > kasten.right + 1)) {
          funde.add(`seitlich abgeschnitten: ${name(element)}`);
        }
        if ((stil.overflowY === 'hidden' || stil.overflowY === 'clip') && (rect.top < kasten.top - 1 || rect.bottom > kasten.bottom + 1)) {
          funde.add(`oben oder unten abgeschnitten: ${name(element)}`);
        }
      }
      // Nur der Platzhalter: Eingegebener Text läuft in einem einzeiligen Feld seitlich weiter.
      if (element.matches('input[type="search"], input[type="text"]') && !(element as HTMLInputElement).value) {
        const eingabe = element as HTMLInputElement;
        const stil = getComputedStyle(eingabe);
        const stift = document.createElement('canvas').getContext('2d')!;
        stift.font = `${stil.fontWeight} ${getComputedStyle(eingabe, '::placeholder').fontSize} ${stil.fontFamily}`;
        const innen = eingabe.clientWidth - parseFloat(stil.paddingLeft) - parseFloat(stil.paddingRight);
        // Beim Bearbeiten ist der Platzhalter der bisherige Name, bis zu 30 Zeichen lang.
        if (eingabe.id !== 'shake-name' && stift.measureText(eingabe.placeholder).width > innen + 1) {
          funde.add(`Feldtext abgeschnitten: ${eingabe.placeholder}`);
        }
      }
      if (getComputedStyle(element).textOverflow === 'ellipsis' && element.scrollWidth > element.clientWidth) {
        funde.add(`mit … gekürzt: ${name(element)}`);
      }

      // Kurze Wörter bleiben ganz. Lange dürfen über Zeilen gehen (Silbentrennung),
      // aber in keinem Stück mit weniger als 3 Buchstaben. Weiche Trennstriche (U+00AD) zählen nicht als Buchstaben.
      for (const node of text) {
        for (const treffer of node.textContent!.matchAll(/[^\s\-/–]+/g)) {
          const zeilen = new Map<number, number>();
          // Zeile und Breite jedes Zeichens.
          const rects = [...treffer[0]].map((_, stelle) => {
            const bereich = document.createRange();
            bereich.setStart(node, treffer.index + stelle);
            bereich.setEnd(node, treffer.index + stelle + 1);
            return [...bereich.getClientRects()].find((r) => r.width > 0);
          });
          for (let stelle = 0; stelle < treffer[0].length; stelle += 1) {
            if (treffer[0][stelle] === '\u00AD') continue;
            let zeile = rects[stelle];
            // Messfehler von Chromium: Das Zeichen nach einem sichtbaren Trennstrich (der Umbruch fand dort statt)
            // wird der Zeile davor zugerechnet. Es steht aber schon in der nächsten; deren zweites Zeichen zeigt es.
            if (treffer[0][stelle - 1] === '\u00AD' && rects[stelle - 1]) zeile = rects[stelle + 1] ?? zeile;
            if (zeile) zeilen.set(Math.round(zeile.top), (zeilen.get(Math.round(zeile.top)) ?? 0) + 1);
          }
          const buchstaben = treffer[0].replaceAll('\u00AD', '').length;
          if (zeilen.size > 1 && (buchstaben < 9 || Math.min(...zeilen.values()) < 3)) {
            funde.add(`Wort zerrissen: „${treffer[0]}“ in ${name(element)}`);
          }
        }
      }
    }
    return [...funde];
  });
}
