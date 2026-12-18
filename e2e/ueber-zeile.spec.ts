/**
 * Info, „Über Shake-Studio“: Die Zeile „Konzept & Entwicklung: <Name>“ muss bei normaler Schrift auf Handys
 * (412 px wie ein Galaxy S24 Ultra, 360 px wie kleinere Geräte) in EINER Zeile stehen. Die Prüfung „maengel“
 * erkennt Umbrüche nicht, daher wird hier die Zeilenzahl gemessen.
 * Der Name ist erfunden und lang (23 Zeichen); der echte Name steht nie in den Tests (er kommt nur aus anbieter.txt).
 */
import { expect, test, type Page } from '@playwright/test';
import { starte } from './helfer';
import { grosseSchrift, maengel, skaliere, type Art } from './schrift';

const SHY = '\u00AD';
const LANGER_NAME = 'Maximilian Beispielmann';

test.setTimeout(120_000);

/** Öffnet Info und setzt einen langen, erfundenen Namen (der Build kennt nur „Max Beispiel“). */
async function oeffne(page: Page): Promise<void> {
  await starte(page, '#/info');
  await page.reload();
  await expect(page.locator('.ueber__urheber')).toBeVisible();
  await page.locator('.ueber__name').evaluate((name, text) => (name.textContent = text), LANGER_NAME);
  await page.evaluate(() => document.fonts.ready);
}

/** Höhe der Zeile und Höhe einer Einzelzeile mit denselben Stilen (Vergleichszeile gleicher Art im selben Behälter). */
function zeilenHoehen(page: Page): Promise<{ zeile: number; einzeln: number }> {
  return page.locator('.ueber__urheber').evaluate((zeile) => {
    const probe = zeile.cloneNode(false) as HTMLElement;
    probe.textContent = 'Mg';
    probe.style.whiteSpace = 'nowrap';
    zeile.after(probe);
    const einzeln = probe.getBoundingClientRect().height;
    probe.remove();
    return { zeile: zeile.getBoundingClientRect().height, einzeln };
  });
}

for (const breite of [412, 360]) {
  test(`${breite} px, normale Schrift: „Konzept & Entwicklung: Name“ steht in einer Zeile`, async ({ page }) => {
    await page.setViewportSize({ width: breite, height: 900 });
    await oeffne(page);
    const { zeile, einzeln } = await zeilenHoehen(page);
    expect(einzeln).toBeGreaterThan(10);
    expect(zeile, `Zeile ${zeile} px hoch, eine Zeile wäre ${einzeln} px`).toBeLessThanOrEqual(einzeln + 1);
    // Der Name hat keine weichen Trennstriche und ragt nicht aus der Karte.
    expect(await page.locator('.ueber__urheber').evaluate((e) => e.textContent)).not.toContain(SHY);
    expect(await page.locator('.ueber__urheber').evaluate((e) => e.textContent)).toBe(`Konzept & Entwicklung: ${LANGER_NAME}`);
    expect(await maengel(page)).toEqual([]);
    await page.locator('[data-ueber]').screenshot({ path: `test-results/ueber-zeile/${breite}.png` });
  });
}

test('Die Prüfung erkennt einen Umbruch: mit der alten, längeren Beschriftung ist die Zeile bei 412 px zwei Zeilen hoch', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 900 });
  await oeffne(page);
  await page.locator('.ueber__beschriftung').evaluate((e) => (e.textContent = 'Konzept und Entwicklung und mehr:'));
  const { zeile, einzeln } = await zeilenHoehen(page);
  expect(zeile).toBeGreaterThan(einzeln * 1.5);
});

/** Umbrüche der Zeile: Welche Wörter sind zerrissen, und steht der Name mit der Beschriftung in einer Zeile? */
function umbrueche(page: Page): Promise<{ zerrissen: string[]; gemeinsameZeile: boolean; namenZeilen: number }> {
  return page.locator('.ueber__urheber').evaluate((zeile) => {
    const zerrissen: string[] = [];
    const tops = (knoten: Text, von: number, bis: number): number[] => {
      const bereich = document.createRange();
      bereich.setStart(knoten, von);
      bereich.setEnd(knoten, bis);
      return [...new Set([...bereich.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)))];
    };
    const lauf = document.createTreeWalker(zeile, NodeFilter.SHOW_TEXT);
    for (let knoten = lauf.nextNode() as Text | null; knoten; knoten = lauf.nextNode() as Text | null) {
      for (const wort of knoten.data.matchAll(/\S+/g)) {
        if (tops(knoten, wort.index, wort.index + wort[0].length).length > 1) zerrissen.push(wort[0]);
      }
    }
    const rechtecke = (element: Element) => {
      const bereich = document.createRange();
      bereich.selectNodeContents(element);
      return [...bereich.getClientRects()].filter((r) => r.width > 0);
    };
    const beschriftung = rechtecke(zeile.querySelector('.ueber__beschriftung')!);
    const name = rechtecke(zeile.querySelector('.ueber__name')!);
    const letzteBeschriftungUnten = Math.max(...beschriftung.map((r) => r.bottom));
    const ersterNameOben = Math.min(...name.map((r) => r.top));
    return {
      zerrissen,
      // Gemeinsame Zeile: Der Name beginnt, bevor die Beschriftung zu Ende ist.
      gemeinsameZeile: ersterNameOben < letzteBeschriftungUnten - 1,
      namenZeilen: new Set(name.map((r) => Math.round(r.top))).size,
    };
  });
}

for (const art of ['browser', 'text'] as const satisfies Art[]) {
  test(`320 px, 200 % (${art}): Umbruch nur an den Wortgrenzen, der Name beginnt eine neue Zeile, nichts wird abgeschnitten`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await grosseSchrift(page, art);
    await oeffne(page);
    await skaliere(page, art);
    const funde = await umbrueche(page);
    expect(funde.zerrissen, 'zerrissene Wörter').toEqual([]);
    expect(funde.gemeinsameZeile, 'Beschriftung und Name in einer Zeile').toBe(false);
    expect(await page.locator('.ueber__urheber').evaluate((e) => e.textContent)).not.toContain(SHY);
    expect(await page.locator('.ueber__name').evaluate((e) => e.textContent)).toBe(LANGER_NAME);
    expect(await maengel(page), art).toEqual([]);
    await page.locator('[data-ueber]').screenshot({ path: `test-results/ueber-zeile/320-200-${art}.png` });
  });
}

test('Der Name hat keine weichen Trennstriche, auch nicht bei langem Namen und später eingesetztem Text', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 900 });
  await oeffne(page);
  await page.locator('.ueber__name').evaluate((e) => (e.textContent = 'Maximilian-Alexander Beispielmannsdorfer'));
  await page.waitForTimeout(100);
  expect(await page.locator('.ueber__urheber').evaluate((e) => e.textContent)).not.toContain(SHY);
});
