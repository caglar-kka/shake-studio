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

/** Lage und Größe: klein, in der unteren Ecke des Bildes (links, oder rechts bei vermerkten Bildern). */
async function ecke(kennzeichen: Locator, bild: Locator, seite: 'links' | 'rechts'): Promise<void> {
  const [k, b, stil] = await Promise.all([
    kennzeichen.boundingBox(),
    bild.boundingBox(),
    kennzeichen.evaluate((e) => {
      const s = getComputedStyle(e);
      return { schrift: parseFloat(s.fontSize), wurzel: parseFloat(getComputedStyle(document.documentElement).fontSize), oben: parseFloat(s.paddingTop), seitlich: parseFloat(s.paddingLeft) };
    }),
  ]);
  // 11 px bei normaler Schrift (0,6875 rem).
  expect(stil.schrift).toBeCloseTo(stil.wurzel * 0.6875, 1);
  // Wenig Innenabstand.
  expect(stil.oben).toBeLessThanOrEqual(2);
  expect(stil.seitlich).toBeLessThanOrEqual(6);
  // Im unteren Viertel des Bildes und am jeweiligen Rand, nicht in der Mitte.
  expect(k!.y + k!.height / 2).toBeGreaterThan(b!.y + b!.height * 0.6);
  if (seite === 'links') expect(k!.x - b!.x).toBeLessThan(b!.width * 0.1);
  else expect(b!.x + b!.width - (k!.x + k!.width)).toBeLessThan(b!.width * 0.1);
  expect(k!.width).toBeLessThan(b!.width * 0.6);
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

test.describe('360x740: links unten, klein, für Screenreader vorhanden', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('Startbild, Rezeptkarten und Rezeptansicht', async ({ page }) => {
    await starte(page);
    await ecke(page.locator('.hero .photo__label--ai'), page.locator('.hero__photo'), 'links');
    await expect(page.locator('.recipe-card')).toHaveCount(12);
    for (const karte of await page.locator('.recipe-card').all()) {
      await karte.scrollIntoViewIfNeeded();
      const id = (await karte.locator('.recipe-card__title a').getAttribute('href'))!.replace('#/rezept/', '');
      const rechts = ['nuss-honig-shake', 'orientalischer-dattel-erdnuss-shake'].includes(id);
      await ecke(karte.locator('.photo__label--ai'), karte.locator('.photo'), rechts ? 'rechts' : 'links');
    }
    await page.goto('/#/rezept/schoko-avocado-shake');
    await ecke(page.locator('.detail-hero .photo__label--ai'), page.locator('.detail-hero .photo'), 'links');
    await page.goto('/#/rezept/nuss-honig-shake');
    await ecke(page.locator('.detail-hero .photo__label--ai'), page.locator('.detail-hero .photo'), 'rechts');
  });

  test('Screenreader: Text steht im Seitenbaum, nicht versteckt; Bild-Alternativtext nennt „KI-erzeugt“', async ({ page }) => {
    await starte(page, '#/rezept/dattel-zimt-shake');
    const kennzeichen = page.locator('.detail-hero .photo__label--ai');
    await expect(kennzeichen).toHaveText('KI-generiert');
    expect(await kennzeichen.evaluate((e) => !e.closest('[aria-hidden="true"]') && getComputedStyle(e).visibility === 'visible' && getComputedStyle(e).display !== 'none')).toBe(true);
    await expect(page.getByRole('img', { name: /KI-erzeugt/ })).toBeVisible();
    await expect(page.getByText('KI-generiert')).toBeVisible();
  });

  test('Es überdeckt weder Titel noch Herz noch Zurück-Pfeil in der Rezeptansicht', async ({ page }) => {
    for (const id of ['schoko-avocado-shake', 'orientalischer-dattel-erdnuss-shake', 'xxl-nuss-shake']) {
      await starte(page, `#/rezept/${id}`);
      const ueberlappt = await page.evaluate(() => {
        const k = document.querySelector('.detail-hero .photo__label--ai')!.getBoundingClientRect();
        const andere = ['.detail__title', '.detail-hero__bar .icon-btn', '.detail-hero__bar button'].flatMap((s) => [...document.querySelectorAll(s)]);
        return andere.some((e) => {
          const r = e.getBoundingClientRect();
          return Math.min(k.right, r.right) - Math.max(k.left, r.left) > 1 && Math.min(k.bottom, r.bottom) - Math.max(k.top, r.top) > 1;
        });
      });
      expect(ueberlappt, id).toBe(false);
    }
  });
});

test('320 px: auch beim gestapelten Startbild links unten, nicht abgeschnitten', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await starte(page);
  await ecke(page.locator('.hero .photo__label--ai'), page.locator('.hero__photo'), 'links');
  await lesbar(page.locator('.hero .photo__label--ai'));
});
