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
  // Sichtbar nur „KI“, der volle Text steht für Screenreader daneben.
  await expect(kennzeichen.locator('[aria-hidden="true"]')).toHaveText('KI');
  await expect(kennzeichen.locator('.visually-hidden')).toHaveText('KI-generiert');
  await expect(kennzeichen).toBeInViewport();
  expect(await kontrast(kennzeichen)).toBeGreaterThanOrEqual(4.5);
  // Nicht von etwas anderem verdeckt.
  const frei = await kennzeichen.evaluate((element) => {
    const r = element.getBoundingClientRect();
    return [r.left + 2, r.left + r.width / 2, r.right - 2].every((x) => {
      const treffer = document.elementFromPoint(x, r.top + r.height / 2);
      // Die unsichtbare Klickfläche der Rezeptkarte liegt darüber, verdeckt aber nichts.
      return (treffer !== null && element.contains(treffer)) || treffer?.matches('.recipe-card__title a');
    });
  });
  expect(frei).toBe(true);
}

/** Lage und Größe: klein, auf jedem Bild einheitlich in der Ecke unten rechts. */
async function ecke(kennzeichen: Locator, bild: Locator): Promise<void> {
  const [k, b, stil] = await Promise.all([
    kennzeichen.boundingBox(),
    bild.boundingBox(),
    kennzeichen.evaluate((e) => {
      const s = getComputedStyle(e);
      return { schrift: parseFloat(s.fontSize), wurzel: parseFloat(getComputedStyle(document.documentElement).fontSize), oben: parseFloat(s.paddingTop), seitlich: parseFloat(s.paddingLeft) };
    }),
  ]);
  // 10 px bei normaler Schrift (0,625 rem).
  expect(stil.schrift).toBeCloseTo(stil.wurzel * 0.625, 1);
  // Sehr wenig Innenabstand.
  expect(stil.oben).toBeLessThanOrEqual(1);
  expect(stil.seitlich).toBeLessThanOrEqual(4);
  // Direkt in der unteren Ecke, mit überall gleichem kleinem Abstand zum Rand.
  const unten = b!.y + b!.height - (k!.y + k!.height);
  const seitlich = b!.x + b!.width - (k!.x + k!.width);
  expect(unten).toBeGreaterThanOrEqual(0);
  expect(unten).toBeLessThanOrEqual(9);
  expect(seitlich).toBeGreaterThanOrEqual(0);
  expect(seitlich).toBeLessThanOrEqual(9);
  expect(Math.abs(unten - seitlich)).toBeLessThan(0.6);
  // Klein: nur „KI“.
  expect(k!.width).toBeLessThan(30);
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

test.describe('360x740: klein in der Ecke, für Screenreader vorhanden', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('Startbild, Rezeptkarten und Rezeptansicht', async ({ page }) => {
    await starte(page);
    await ecke(page.locator('.hero .photo__label--ai'), page.locator('.hero__photo'));
    await expect(page.locator('.recipe-card')).toHaveCount(12);
    for (const karte of await page.locator('.recipe-card').all()) {
      await karte.scrollIntoViewIfNeeded();
      await ecke(karte.locator('.photo__label--ai'), karte.locator('.photo'));
    }
    for (const id of ['schoko-avocado-shake', 'nuss-honig-shake']) {
      await page.goto(`/#/rezept/${id}`);
      await ecke(page.locator('.detail-hero .photo__label--ai'), page.locator('.detail-hero .photo'));
    }
  });

  test('Screenreader: Text steht im Seitenbaum, nicht versteckt; Bild-Alternativtext nennt „KI-erzeugt“', async ({ page }) => {
    await starte(page, '#/rezept/dattel-zimt-shake');
    const kennzeichen = page.locator('.detail-hero .photo__label--ai');
    await expect(kennzeichen.locator('.visually-hidden')).toHaveText('KI-generiert');
    await expect(kennzeichen.locator('[aria-hidden="true"]')).toHaveText('KI');
    // Der Kennzeichen-Block selbst ist nicht versteckt; nur die sichtbare Kurzform ist für Screenreader stumm.
    expect(await kennzeichen.evaluate((e) => !e.closest('[aria-hidden="true"]') && getComputedStyle(e).visibility === 'visible' && getComputedStyle(e).display !== 'none')).toBe(true);
    await expect(page.getByRole('img', { name: /KI-erzeugt/ })).toBeVisible();
    await expect(page.getByText('KI-generiert')).toHaveCount(1);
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

test('320 px: auch beim gestapelten Startbild rechts unten, nicht abgeschnitten', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await starte(page);
  await ecke(page.locator('.hero .photo__label--ai'), page.locator('.hero__photo'));
  await lesbar(page.locator('.hero .photo__label--ai'));
});

test('Rezeptansicht: Kennzeichen hat kräftigeren Grund und feinen Rand, bleibt gleich groß', async ({ page }) => {
  await starte(page, '#/rezept/schoko-avocado-shake');
  const stil = (ort: string) =>
    page.locator(ort).evaluate((e) => {
      const s = getComputedStyle(e);
      return { deckung: Number(s.backgroundColor.match(/[\d.]+/g)![3] ?? 1), rand: s.boxShadow, schrift: s.fontSize, breite: e.getBoundingClientRect().width };
    });
  const detail = await stil('.detail-hero .photo__label--ai');
  await starte(page);
  const karte = await stil('.recipe-card .photo__label--ai >> nth=0');
  expect(detail.deckung).toBeGreaterThan(karte.deckung);
  expect(detail.rand).not.toBe('none');
  expect(detail.schrift).toBe(karte.schrift);
  expect(Math.abs(detail.breite - karte.breite)).toBeLessThan(0.6);
});

for (const breite of [360, 320]) {
  test(`${breite} px: alle 12 Rezepte, Karte und Ansicht, Kennzeichen lesbar, in der Ecke, ohne Überdeckung`, async ({ page }) => {
    await page.setViewportSize({ width: breite, height: 740 });
    await starte(page);
    await expect(page.locator('.recipe-card')).toHaveCount(12);
    const ids: string[] = [];
    for (const karte of await page.locator('.recipe-card').all()) {
      await karte.scrollIntoViewIfNeeded();
      const id = (await karte.locator('.recipe-card__title a').getAttribute('href'))!.replace('#/rezept/', '');
      ids.push(id);
      await ecke(karte.locator('.photo__label--ai'), karte.locator('.photo'));
      await lesbar(karte.locator('.photo__label--ai'));
    }
    expect(ids).toHaveLength(12);
    for (const id of ids) {
      await starte(page, `#/rezept/${id}`);
      const kennzeichen = page.locator('.detail-hero .photo__label--ai');
      await ecke(kennzeichen, page.locator('.detail-hero .photo'));
      await lesbar(kennzeichen);
      const ueberlappt = await page.evaluate(() => {
        const k = document.querySelector('.detail-hero .photo__label--ai')!.getBoundingClientRect();
        const andere = ['.detail__title', '.detail__lead', '.detail-hero__bar .icon-btn', '.detail-hero__bar button'].flatMap((s) => [...document.querySelectorAll(s)]);
        return andere.some((e) => {
          const r = e.getBoundingClientRect();
          return Math.min(k.right, r.right) - Math.max(k.left, r.left) > 0 && Math.min(k.bottom, r.bottom) - Math.max(k.top, r.top) > 0;
        });
      });
      expect(ueberlappt, id).toBe(false);
    }
  });
}
