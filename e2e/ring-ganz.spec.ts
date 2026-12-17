/**
 * Kalorienring bei 200 % Schrift und 320 px, hell und dunkel: Nichts ist abgeschnitten.
 * Gemessen werden die Maße jedes Kennbuchstabens, seines Kreises und des Ringsegments innerhalb des Behälters (.nutrient-ring)
 * und aller Vorfahren, die etwas abschneiden würden (overflow nicht „visible“). Dazu die Tinte des Buchstabens im Kreis.
 */
import { expect, test, type Page } from '@playwright/test';
import { starte } from './helfer';
import { grosseSchrift, skaliere, type Art } from './schrift';

test.setTimeout(120_000);

interface Messung {
  ringe: number;
  funde: string[];
  buchstaben: { buchstabe: string; kreis: number; tinte: number }[];
}

async function messe(page: Page): Promise<Messung> {
  return page.evaluate(() => {
    const funde: string[] = [];
    const buchstaben: { buchstabe: string; kreis: number; tinte: number }[] = [];
    const ringe = [...document.querySelectorAll<HTMLElement>('.nutrient-ring')];
    /** Liegt a ganz in b (mit 0,5 px Toleranz für Rundung)? */
    const drin = (a: DOMRect, b: { left: number; right: number; top: number; bottom: number }) =>
      a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;
    /** Alle Vorfahren, die den Inhalt abschneiden würden. */
    const schneidendeVorfahren = (element: Element): Element[] => {
      const liste: Element[] = [];
      for (let oben = element.parentElement; oben; oben = oben.parentElement) {
        const stil = getComputedStyle(oben);
        if (stil.overflowX !== 'visible' || stil.overflowY !== 'visible' || stil.clipPath !== 'none') liste.push(oben);
      }
      return liste;
    };
    for (const ring of ringe) {
      const svg = ring.querySelector('svg')!;
      const massstab = svg.getBoundingClientRect().width / 124;
      const teile = [...ring.querySelectorAll('.nutrient-ring__segment, .nutrient-ring__key circle, .nutrient-ring__key text')];
      for (const teil of teile) {
        const kasten = teil.getBoundingClientRect();
        const bezeichnung = `${teil.tagName}.${teil.getAttribute('class') ?? ''}${teil.textContent ? ` „${teil.textContent}“` : ''}`;
        const breite = document.documentElement.clientWidth;
        if (kasten.left < -0.5 || kasten.right > breite + 0.5) funde.push(`ragt seitlich aus dem Bildschirm: ${bezeichnung}`);
        for (const oben of schneidendeVorfahren(teil)) {
          if (oben.contains(ring) || oben === ring) {
            // Der Behälter selbst (Ring) und alles darüber: das Teil muss ganz hineinpassen.
            if (!drin(kasten, oben.getBoundingClientRect())) funde.push(`wird von .${[...oben.classList].join('.') || oben.tagName} abgeschnitten: ${bezeichnung}`);
          }
        }
        // Auch der Ring selbst: Hat er ein overflow, muss alles hinein.
        const ringStil = getComputedStyle(ring);
        if ((ringStil.overflowX !== 'visible' || ringStil.overflowY !== 'visible') && !drin(kasten, ring.getBoundingClientRect())) {
          funde.push(`wird vom Ring abgeschnitten: ${bezeichnung}`);
        }
      }
      // Der Svg-Rahmen darf ebenfalls nicht abschneiden.
      if (getComputedStyle(svg).overflow !== 'visible') funde.push('svg schneidet ab (overflow nicht visible)');
      // Tinte des Buchstabens im Kreis: gemessen mit der Zeichenfläche, in Bildschirmpixeln.
      for (const gruppe of ring.querySelectorAll('.nutrient-ring__key')) {
        const kreis = gruppe.querySelector('circle')!.getBoundingClientRect();
        const text = gruppe.querySelector('text')!;
        const stil = getComputedStyle(text);
        const px = parseFloat(stil.fontSize) * massstab;
        const stift = document.createElement('canvas').getContext('2d')!;
        stift.font = `${stil.fontWeight} ${px}px ${stil.fontFamily}`;
        const m = stift.measureText(text.textContent ?? '');
        const tinte = Math.max(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
        buchstaben.push({ buchstabe: text.textContent ?? '', kreis: Math.round(kreis.width * 10) / 10, tinte: Math.round(tinte * 10) / 10 });
        // Mittelpunkt des Buchstabens liegt im Kreis.
        const t = text.getBoundingClientRect();
        const mx = (t.left + t.right) / 2;
        const my = (t.top + t.bottom) / 2;
        const kx = (kreis.left + kreis.right) / 2;
        const ky = (kreis.top + kreis.bottom) / 2;
        if (Math.hypot(mx - kx, my - ky) > kreis.width / 2) funde.push(`Buchstabe ${text.textContent} sitzt nicht im Kreis`);
      }
    }
    return { ringe: ringe.length, funde, buchstaben };
  });
}

for (const schema of ['light', 'dark'] as const) {
  for (const art of ['normal', 'browser', 'text'] as Art[]) {
    test(`Kalorienring (${schema}, ${art}) bei 320 px: nichts abgeschnitten, Buchstaben passen in ihren Kreis`, async ({ browser }) => {
      const kontext = await browser.newContext({ viewport: { width: 320, height: 640 }, colorScheme: schema, baseURL: 'http://localhost:4317', locale: 'de-DE' });
      const page = await kontext.newPage();
      await grosseSchrift(page, art);
      await starte(page, '#/rezept/dattel-zimt-shake');
      await page.getByRole('tab', { name: 'Nährwerte' }).click();
      await skaliere(page, art);
      await page.locator('.nutrient-ring').first().scrollIntoViewIfNeeded();
      const messung = await messe(page);
      expect(messung.ringe, 'Ringe gefunden').toBeGreaterThan(0);
      expect(messung.funde, `${schema}/${art}`).toEqual([]);
      expect(messung.buchstaben.length).toBeGreaterThan(0);
      for (const { buchstabe, kreis, tinte } of messung.buchstaben) {
        // Die Tinte des Buchstabens bleibt klar innerhalb des Kreises (mit etwas Rand).
        expect(tinte, `${art}: ${buchstabe} (Kreis ${kreis} px)`).toBeLessThanOrEqual(kreis * 0.8);
      }
      // Bild mit Rand um den Ring, ohne Ausschnitt an der Kante: Ein angeschnittener Buchstabe fiele auf.
      const kasten = (await page.locator('.nutrient-ring').first().boundingBox())!;
      const rand = 16;
      await page.screenshot({
        path: `test-results/ring/${schema}-${art}-ring.png`,
        clip: { x: Math.max(0, kasten.x - rand), y: Math.max(0, kasten.y - rand), width: kasten.width + 2 * rand, height: kasten.height + 2 * rand },
      });
      await kontext.close();
    });
  }
}
