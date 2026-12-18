/**
 * Kalorienring: Die Buchstaben E, F, K im Ring sind nur Zusatzmarken (feste 11 Einheiten im Ring, aria-hidden).
 * Die Information selbst steht daneben: ausgeschriebene Namen und Prozentwerte, mit der Schrift skalierend und gut lesbar.
 */
import { expect, test, type Page } from '@playwright/test';
import { starte } from './helfer';
import { grosseSchrift, skaliere, type Art } from './schrift';

test.use({ viewport: { width: 320, height: 640 } });

interface Messung {
  zeilen: { name: string; anteil: string; groesseName: number; groesseAnteil: number; kontrastName: number; kontrastAnteil: number }[];
  beschriftung: string;
  ringBreite: number;
  buchstabenVersteckt: boolean;
}

async function messe(page: Page): Promise<Messung> {
  return page.evaluate(() => {
    const kanal = (wert: number) => {
      const s = wert / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const leuchtdichte = ([r, g, b]: number[]) => 0.2126 * kanal(r!) + 0.7152 * kanal(g!) + 0.0722 * kanal(b!);
    const rgb = (farbe: string) => (farbe.match(/[\d.]+/g) ?? []).map(Number);
    /** Der erste deckende Hintergrund über dem Element. */
    const grund = (element: Element): number[] => {
      for (let e: Element | null = element; e; e = e.parentElement) {
        const farbe = rgb(getComputedStyle(e).backgroundColor);
        if (farbe.length >= 3 && (farbe[3] ?? 1) === 1) return farbe;
      }
      return [255, 255, 255];
    };
    const kontrast = (element: Element) => {
      const a = leuchtdichte(rgb(getComputedStyle(element).color));
      const b = leuchtdichte(grund(element));
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    const groesse = (element: Element) => parseFloat(getComputedStyle(element).fontSize);
    const ring = document.querySelector<HTMLElement>('.nutrient-ring')!;
    const zeilen = [...document.querySelectorAll('.nutrient-row')]
      .filter((zeile) => zeile.querySelector('.nutrient-row__share'))
      .map((zeile) => {
        const name = zeile.querySelector('.nutrient-row__label')!;
        const anteil = zeile.querySelector('.nutrient-row__share')!;
        return {
          name: name.textContent!.replaceAll('\u00AD', '').trim(),
          anteil: anteil.textContent!.trim(),
          groesseName: groesse(name),
          groesseAnteil: groesse(anteil),
          kontrastName: kontrast(name),
          kontrastAnteil: kontrast(anteil),
        };
      });
    return {
      zeilen,
      beschriftung: ring.getAttribute('aria-label') ?? '',
      ringBreite: ring.getBoundingClientRect().width,
      buchstabenVersteckt: [...document.querySelectorAll('.nutrient-ring svg, .ring-key')].every((e) => e.closest('[aria-hidden="true"]') !== null),
    };
  });
}

async function nuetzlicheZeilen(page: Page, art: Art): Promise<Messung> {
  await grosseSchrift(page, art);
  await starte(page, '#/rezept/dattel-zimt-shake');
  await page.getByRole('tab', { name: 'Nährwerte' }).click();
  await expect(page.locator('.nutrient-ring')).toBeVisible();
  await skaliere(page, art);
  return messe(page);
}

test('Namen und Prozentwerte stehen neben dem Ring, skalieren mit und sind gut lesbar', async ({ page, browser, baseURL }) => {
  const normal = await nuetzlicheZeilen(page, 'normal');
  expect(normal.zeilen.map((zeile) => zeile.name)).toEqual(expect.arrayContaining(['Eiweiß', 'Fett', 'Kohlenhydrate']));
  for (const zeile of normal.zeilen) expect(zeile.anteil, zeile.name).toMatch(/\d+\s*%/);
  expect(normal.buchstabenVersteckt).toBe(true);
  // Auch ohne Ring bekommt ein Screenreader alle Namen und Prozentwerte in einem Satz.
  expect(normal.beschriftung).toMatch(/Eiweiß \d+ Prozent/);
  expect(normal.beschriftung).toMatch(/Fett \d+ Prozent/);
  expect(normal.beschriftung).toMatch(/Kohlenhydrate \d+ Prozent/);

  for (const art of ['browser', 'text'] as const) {
    const kontext = await browser.newContext({ viewport: { width: 320, height: 640 }, baseURL });
    const gross = await nuetzlicheZeilen(await kontext.newPage(), art);
    expect(gross.zeilen.map((zeile) => zeile.name), art).toEqual(normal.zeilen.map((zeile) => zeile.name));
    gross.zeilen.forEach((zeile, i) => {
      // Die Schrift der Namen und Prozentwerte wächst auf das Doppelte.
      expect(zeile.groesseName / normal.zeilen[i]!.groesseName, `${art}: ${zeile.name}`).toBeCloseTo(2, 1);
      expect(zeile.groesseAnteil / normal.zeilen[i]!.groesseAnteil, `${art}: ${zeile.name} Anteil`).toBeCloseTo(2, 1);
    });
    await kontext.close();
  }

  // Kontrast der Texte neben dem Ring: mindestens 4,5 : 1 (WCAG AA für normale Schrift).
  for (const zeile of normal.zeilen) {
    expect(zeile.kontrastName, `${zeile.name} (Name)`).toBeGreaterThanOrEqual(4.5);
    expect(zeile.kontrastAnteil, `${zeile.name} (Anteil)`).toBeGreaterThanOrEqual(4.5);
  }
});
