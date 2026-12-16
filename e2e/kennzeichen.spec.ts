import { expect, test, type Locator } from '@playwright/test';
import { starte } from './helfer';

/**
 * Kontrast der Schrift gegen ihren Hintergrund nach WCAG. Ein durchscheinender Hintergrund
 * wird mit dem ungünstigsten Bild darunter gerechnet: ganz schwarz und ganz weiß.
 */
function kontrast(kennzeichen: Locator): Promise<number> {
  return kennzeichen.evaluate((element) => {
    const farbe = (wert: string) => wert.match(/[\d.]+/g)!.map(Number);
    const hell = ([r, g, b]: number[]) => {
      const [x, y, z] = [r!, g!, b!].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!;
    };
    const stil = getComputedStyle(element);
    const schrift = hell(farbe(stil.color));
    const [r, g, b, deckung = 1] = farbe(stil.backgroundColor);
    return Math.min(
      ...[0, 255].map((bild) => {
        const grund = hell([r!, g!, b!].map((v) => v * deckung + bild * (1 - deckung)));
        return (Math.max(grund, schrift) + 0.05) / (Math.min(grund, schrift) + 0.05);
      }),
    );
  });
}

async function lesbar(kennzeichen: Locator): Promise<void> {
  await expect(kennzeichen).toHaveText('KI-generiert');
  await expect(kennzeichen).toBeInViewport();
  expect(await kontrast(kennzeichen)).toBeGreaterThanOrEqual(4.5);
  // Nicht von etwas anderem verdeckt.
  const frei = await kennzeichen.evaluate((element) => {
    const r = element.getBoundingClientRect();
    return [r.left + 2, r.left + r.width / 2, r.right - 2].every((x) => {
      const treffer = document.elementFromPoint(x, r.top + r.height / 2);
      // Die unsichtbare Klickfläche der Rezeptkarte liegt darüber, verdeckt aber nichts.
      return treffer === element || treffer?.matches('.recipe-card__title a');
    });
  });
  expect(frei).toBe(true);
}

test('KI-Kennzeichen auf Startbild, Karten und Rezept: lesbar, Kontrast mindestens 4,5:1', async ({ page }) => {
  await starte(page);
  await lesbar(page.locator('.hero .photo__label--ai'));
  await expect(page.locator('.recipe-card .photo__label--ai')).toHaveCount(12);
  const karte = page.locator('.recipe-card .photo__label--ai').first();
  await karte.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await lesbar(karte);

  await page.goto('/#/rezept/nuss-honig-shake');
  await lesbar(page.locator('.detail-hero .photo__label--ai'));
});
