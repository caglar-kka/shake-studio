/**
 * Startseite: Suche („Shake oder Zutat suchen“), Filterzeile mit „Meine“, keine Mixer-Karte mehr.
 * Bedienung, Tastatur, Layout bei 360 und 320 px und 200 % Schrift, Offline.
 */
import { expect, test, type Page } from '@playwright/test';
import { speichereShake, starte } from './helfer';
import { grosseSchrift, maengel, skaliere, type Art } from './schrift';

const suche = (page: Page) => page.getByRole('searchbox', { name: 'Shake oder Zutat suchen' });
const knopf = (page: Page, name: string) => page.getByRole('group', { name: 'Nach Zutat filtern' }).getByRole('button', { name, exact: true });
const karten = (page: Page) => page.locator('.recipe-card:visible');
const meineKarten = (page: Page) => page.locator('main .shake-card:visible');

async function mitShake(page: Page, name = 'Mein Mango', ...zutaten: string[]): Promise<void> {
  await starte(page);
  await speichereShake(page, name, ...(zutaten.length > 0 ? zutaten : ['Mango']));
  await page.goto('/#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Hallo!' })).toBeVisible();
}

test('Keine Mixer-Karte mehr; stattdessen ein Suchfeld, sonst sieht die Seite aus wie bisher', async ({ page }) => {
  await starte(page);
  await expect(page.locator('main a[href="#/mixer"]')).toHaveCount(0);
  await expect(page.getByText('Stell dir deinen eigenen Shake zusammen')).toHaveCount(0);
  await expect(suche(page)).toBeVisible();
  await expect(suche(page)).toHaveAttribute('placeholder', 'Shake oder Zutat suchen');
  await expect(page.getByRole('heading', { level: 2, name: 'Rezepte entdecken' })).toBeVisible();
  await expect(karten(page)).toHaveCount(12);
  await expect(page.locator('.suche-treffer')).toBeHidden();
  // Das Suchfeld sitzt zwischen Startbild und Rezepten.
  const lage = await page.evaluate(() => {
    const y = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().top;
    return [y('.hero'), y('.suche-start'), y('#entdecken')];
  });
  expect(lage[0]!).toBeLessThan(lage[1]!);
  expect(lage[1]!).toBeLessThan(lage[2]!);
  const hoehe = (await suche(page).boundingBox())!.height;
  expect(hoehe).toBeGreaterThanOrEqual(43.5);
});

test('Filterzeile: Alle, Frucht, Schoko, Nuss, Meine; die ersten vier zeigen nur Rezepte', async ({ page }) => {
  await mitShake(page);
  const namen = await page.getByRole('group', { name: 'Nach Zutat filtern' }).getByRole('button').allTextContents();
  expect(namen).toEqual(['Alle', 'Frucht', 'Schoko', 'Nuss', 'Meine']);
  await expect(knopf(page, 'Alle')).toHaveAttribute('aria-pressed', 'true');
  for (const name of ['Frucht', 'Schoko', 'Nuss', 'Alle']) {
    await knopf(page, name).click();
    await expect(knopf(page, name)).toHaveAttribute('aria-pressed', 'true');
    expect(await karten(page).count()).toBeGreaterThan(0);
    // Nie ein eigener Shake in diesen Listen.
    await expect(meineKarten(page)).toHaveCount(0);
  }
  await expect(karten(page)).toHaveCount(12);
});

test('„Meine“ zeigt alle eigenen Shakes und keine Rezepte; Herz und Allergenfilter wie in den Listen', async ({ page }) => {
  await mitShake(page, 'Mein Mango', 'Mango');
  await speichereShake(page, 'Zweiter', 'Banane');
  await page.goto('/#/');
  await knopf(page, 'Meine').click();
  await expect(knopf(page, 'Meine')).toHaveAttribute('aria-pressed', 'true');
  await expect(karten(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'Meine Shakes' })).toBeVisible();
  // Neueste zuerst.
  await expect(page.locator('main .shake-card__name:visible')).toHaveText(['Zweiter', 'Mein Mango']);
  await page.getByRole('button', { name: /Zweiter zu Favoriten/ }).click();
  await expect(page.getByRole('button', { name: /Zweiter aus Favoriten/ })).toBeVisible();
  // Zurück zu „Alle“: wieder die zwölf Rezepte.
  await knopf(page, 'Alle').click();
  await expect(karten(page)).toHaveCount(12);
  await expect(meineKarten(page)).toHaveCount(0);

  // Allergenfilter: Der Shake mit Milch wird markiert.
  await page.evaluate(() => localStorage.setItem('shake-studio:allergenfilter', JSON.stringify({ schemaVersion: 1, gruppen: ['milch'] })));
  await speichereShake(page, 'Mit Milch', 'Vollmilch');
  await page.goto('/#/');
  await knopf(page, 'Meine').click();
  await expect(page.locator('main .shake-item:visible', { hasText: 'Mit Milch' }).locator('.filter-warnung')).toBeVisible();
  await expect(page.locator('main .shake-item:visible', { hasText: 'Mein Mango' }).locator('.filter-warnung')).toHaveCount(0);
});

test('„Meine“ ohne Shakes: kurzer Satz mit Links zu Mixer und Ideen', async ({ page }) => {
  await starte(page);
  await knopf(page, 'Meine').click();
  const leer = page.locator('[data-meine-leer]');
  await expect(leer).toBeVisible();
  await expect(leer).toContainText('noch keinen eigenen Shake gespeichert');
  await expect(leer.getByRole('link', { name: 'Zum Mixer' })).toHaveAttribute('href', '#/mixer');
  await expect(leer.getByRole('link', { name: 'Zu den Ideen' })).toHaveAttribute('href', '#/ideen');
  for (const link of await leer.getByRole('link').all()) expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  await leer.getByRole('link', { name: 'Zum Mixer' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Mixer' })).toBeVisible();
});

test('Suche: Rezepte zuerst, darunter „Meine Shakes“; nach Name und Zutat, auch gespeicherte Shakes', async ({ page }) => {
  await mitShake(page, 'Sonnen-Mix', 'Mango');
  await suche(page).fill('Mango');
  const treffer = page.locator('.suche-treffer');
  await expect(treffer).toBeVisible();
  await expect(treffer.getByRole('heading', { level: 2, name: 'Rezepte' })).toBeVisible();
  await expect(treffer.getByRole('heading', { level: 2, name: 'Meine Shakes' })).toBeVisible();
  await expect(treffer.getByRole('link', { name: 'Mango-Mandel-Shake' })).toBeVisible();
  await expect(treffer.locator('.shake-card__name')).toHaveText(['Sonnen-Mix']);
  // Reihenfolge auf der Seite: Rezepte vor den eigenen Shakes.
  const oben = await page.evaluate(() => {
    const y = (text: string) => [...document.querySelectorAll('.suche-treffer h2')].find((h) => h.textContent === text)!.getBoundingClientRect().top;
    return [y('Rezepte'), y('Meine Shakes')];
  });
  expect(oben[0]!).toBeLessThan(oben[1]!);
  await expect(treffer.getByRole('status').first()).toContainText('Treffer');
  // Die gewöhnliche Liste ist währenddessen weg; leeres Feld bringt sie zurück.
  await expect(page.getByRole('heading', { level: 2, name: 'Rezepte entdecken' })).toBeHidden();
  await suche(page).fill('');
  await expect(treffer).toBeHidden();
  await expect(page.getByRole('heading', { level: 2, name: 'Rezepte entdecken' })).toBeVisible();
  await expect(karten(page)).toHaveCount(12);

  // Nach Name des eigenen Shakes, ohne Rezepte.
  await suche(page).fill('sonnen');
  await expect(treffer.locator('.shake-card__name')).toHaveText(['Sonnen-Mix']);
  await expect(treffer.getByRole('heading', { level: 2, name: 'Rezepte' })).toBeHidden();
  // Ein Treffer führt zum Shake, Zurück bringt die Suche wieder.
  await treffer.locator('.shake-card').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sonnen-Mix' })).toBeVisible();
});

test('Suche: Tippfehler → „Meintest du …?“, keine Treffer → verständlicher Hinweis', async ({ page }) => {
  await starte(page);
  await suche(page).fill('Mnago');
  const vorschlag = page.locator('[data-meintest]').first();
  await expect(page.getByText('Meintest du:')).toBeVisible();
  await expect(vorschlag).toBeVisible();
  await vorschlag.click();
  await expect(suche(page)).not.toHaveValue('Mnago');
  await expect(page.locator('.suche-treffer a[href^="#/rezept/"]').first()).toBeVisible();

  await suche(page).fill('xyzxyz');
  await expect(page.locator('.suche-treffer')).toContainText('Keine Treffer für „xyzxyz“');
  await expect(page.locator('.suche-treffer a[href^="#/rezept/"]')).toHaveCount(0);
});

test('Suche: Allergenfilter markiert Treffer, blendet nichts aus', async ({ page }) => {
  await starte(page);
  await page.evaluate(() => localStorage.setItem('shake-studio:allergenfilter', JSON.stringify({ schemaVersion: 1, gruppen: ['milch'] })));
  await page.reload();
  await suche(page).fill('Vollmilch');
  const treffer = page.locator('.suche-treffer');
  expect(await treffer.locator('.recipe-card:visible').count()).toBeGreaterThan(0);
  await expect(treffer.locator('.filter-warnung').first()).toBeVisible();
  await expect(treffer.locator('.filter-hinweis')).toBeVisible();
});

test('Tastatur: Suchfeld und Filterknöpfe per Tab erreichbar, Leertaste und Enter schalten, Fokus sichtbar', async ({ page }) => {
  await starte(page);
  await suche(page).focus();
  await page.keyboard.type('nuss');
  await expect(page.locator('.suche-treffer')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(suche(page)).not.toBeFocused();
  await suche(page).fill('');
  await suche(page).focus();
  // Nächster Tab-Halt nach dem Suchfeld ist der Filter „Alle“.
  await page.keyboard.press('Tab');
  await expect(knopf(page, 'Alle')).toBeFocused();
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Tab');
  await expect(knopf(page, 'Meine')).toBeFocused();
  const umriss = await knopf(page, 'Meine').evaluate((e) => parseFloat(getComputedStyle(e).outlineWidth));
  expect(umriss).toBeGreaterThan(0);
  await page.keyboard.press('Space');
  await expect(knopf(page, 'Meine')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(knopf(page, 'Nuss')).toHaveAttribute('aria-pressed', 'true');
});

test('Offline: Suche und „Meine“ arbeiten mit den lokalen Daten', async ({ page, context }) => {
  await mitShake(page, 'Offline-Mix', 'Mango');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await suche(page).fill('Offline');
  await expect(page.locator('.suche-treffer .shake-card__name')).toHaveText(['Offline-Mix']);
  await suche(page).fill('');
  await knopf(page, 'Meine').click();
  await expect(page.locator('main .shake-card__name:visible')).toHaveText(['Offline-Mix']);
});

/* ---------- Layout ---------- */

/** Lage von Suchfeld und Filterzeile. */
function zeile(page: Page) {
  return page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
    const feld = box('.suche-start');
    const reihe = box('.chip-row--fill');
    const chips = [...document.querySelectorAll<HTMLElement>('.chip-row--fill .chip')].map((chip) => {
      const r = chip.getBoundingClientRect();
      return { links: r.left, rechts: r.right, oben: Math.round(r.top), hoehe: r.height, schrift: parseFloat(getComputedStyle(chip).fontSize), text: chip.textContent };
    });
    return {
      feldLinks: feld.left, feldRechts: feld.right, reiheLinks: reihe.left, reiheRechts: reihe.right,
      chips, wurzel: parseFloat(getComputedStyle(document.documentElement).fontSize),
    };
  });
}

test.describe('360x740', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('Filterzeile in einer Zeile, füllt die Breite des Suchfelds, Schrift unverändert, mindestens 44 px hoch', async ({ page }) => {
    await starte(page);
    const z = await zeile(page);
    expect(new Set(z.chips.map((c) => c.oben)).size).toBe(1);
    expect(z.chips[0]!.links).toBeCloseTo(z.feldLinks, 0);
    expect(z.chips.at(-1)!.rechts).toBeCloseTo(z.feldRechts, 0);
    expect(z.reiheLinks).toBeCloseTo(z.feldLinks, 0);
    for (const chip of z.chips) {
      expect(chip.hoehe, chip.text!).toBeGreaterThanOrEqual(43.5);
      expect(chip.schrift, chip.text!).toBeCloseTo(z.wurzel * 0.9375, 1);
    }
    // Lücken zwischen den Knöpfen sind gleich groß.
    const luecken = z.chips.slice(1).map((chip, i) => Math.round((chip.links - z.chips[i]!.rechts) * 10) / 10);
    expect(Math.max(...luecken) - Math.min(...luecken)).toBeLessThan(0.6);
    expect(await maengel(page)).toEqual([]);
  });

  test('Abnahmebilder', async ({ page }) => {
    await mitShake(page, 'Sonnen-Mix', 'Mango');
    await page.screenshot({ path: 'test-results/abnahme/startseite-360x740.png' });
    await suche(page).fill('Mango');
    await expect(page.locator('.suche-treffer .shake-card')).toBeVisible();
    await page.locator('.suche-treffer').scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'test-results/abnahme/suche-treffer-360x740.png', fullPage: true });
    await suche(page).fill('');
    await knopf(page, 'Meine').click();
    await expect(page.locator('main .shake-card:visible')).toBeVisible();
    await page.screenshot({ path: 'test-results/abnahme/meine-360x740.png' });
    await knopf(page, 'Alle').click();
    await page.locator('.recipe-card').nth(2).scrollIntoViewIfNeeded();
    await page.screenshot({ path: 'test-results/abnahme/rezeptkarten-360x740.png' });
    await page.goto('/#/rezept/schoko-avocado-shake');
    await expect(page.locator('.detail-hero img')).toBeVisible();
    await page.screenshot({ path: 'test-results/abnahme/rezeptansicht-360x740.png' });
  });
});

test.describe('320 px und große Schrift', () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test.setTimeout(180_000);

  for (const art of ['normal', 'browser', 'text'] as const satisfies readonly Art[]) {
    test(`Filterzeile bricht sauber um, nichts ragt heraus (${art})`, async ({ page }) => {
      await grosseSchrift(page, art);
      await mitShake(page);
      await skaliere(page, art);
      let z = await zeile(page);
      expect(z.chips.every((c) => c.links >= z.feldLinks - 0.6 && c.rechts <= z.feldRechts + 0.6), art).toBe(true);
      for (const chip of z.chips) {
        expect(chip.hoehe, chip.text!).toBeGreaterThanOrEqual(43.5);
        // Die Schrift wird nicht verkleinert, damit es passt.
        if (art !== 'text') expect(chip.schrift, chip.text!).toBeGreaterThanOrEqual(z.wurzel * 0.9375 - 0.5);
      }
      // Jede Zeile bis an den Rand gefüllt: der letzte Knopf je Zeile endet am rechten Rand des Suchfelds.
      const zeilen = new Map<number, number[]>();
      for (const chip of z.chips) zeilen.set(chip.oben, [...(zeilen.get(chip.oben) ?? []), chip.rechts]);
      for (const rechts of zeilen.values()) expect(Math.max(...rechts), art).toBeCloseTo(z.feldRechts, 0);
      const funde = await maengel(page);
      expect.soft(art === 'normal' ? funde.filter((f) => /ragt|breiter|abgeschnitten/.test(f)) : funde, art).toEqual([]);

      // Auch mit Suchergebnissen und „Meine“.
      await suche(page).fill('Mango');
      await skaliere(page, art);
      const sucheFunde = await maengel(page);
      expect.soft(art === 'normal' ? sucheFunde.filter((f) => /ragt|breiter|abgeschnitten/.test(f)) : sucheFunde, `${art} Suche`).toEqual([]);
      await suche(page).fill('');
      await knopf(page, 'Meine').click();
      await skaliere(page, art);
      z = await zeile(page);
      expect(z.chips.every((c) => c.rechts <= z.feldRechts + 0.6), art).toBe(true);
      await page.screenshot({ path: `test-results/startseite/${art}-320.png`, fullPage: true });
    });
  }
});
