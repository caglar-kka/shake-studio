/** Tiefkühl-Schalter: Ist er aus, bleibt der Erhitzungshinweis als „Falls tiefgekühlt“ sichtbar. */
import { expect, test, type Page } from '@playwright/test';
import { mixe, speichereShake, starte } from './helfer';

const falls = (page: Page) => page.locator('.notice__text', { hasText: 'Falls tiefgekühlt: ' });
const fest = (page: Page) => page.locator('.notice__text', { hasText: 'Tiefkühlbeeren gleichmäßig' }).filter({ hasNotText: 'Falls tiefgekühlt' });
const schalter = (page: Page) => page.locator('[data-frozen="erdbeeren"]');

async function pruefeSchalter(page: Page): Promise<void> {
  // Schalter aus: nur „Falls tiefgekühlt“.
  await expect(falls(page)).toHaveCount(1);
  await expect(fest(page)).toHaveCount(0);
  // Schalter an: wie bisher, der feste Hinweis, kein „Falls tiefgekühlt“.
  await schalter(page).check();
  await expect(falls(page)).toHaveCount(0);
  await expect(fest(page)).toHaveCount(1);
  // Wieder aus: „Falls tiefgekühlt“ kommt zurück.
  await schalter(page).uncheck();
  await expect(falls(page)).toHaveCount(1);
  await expect(fest(page)).toHaveCount(0);
}

test('Von Hand hinzugefügte Erdbeeren: Schalter aus, an, aus', async ({ page }) => {
  await starte(page, '#/mixer');
  await mixe(page, 'Erdbeeren');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await pruefeSchalter(page);
});

test('Idee mit Erdbeeren im Mixer: Schalter aus, an, aus', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  const box = page.locator('[data-zutat="erdbeeren"]');
  const gruppe = page.locator('details', { has: box });
  if ((await gruppe.getAttribute('open')) === null) await gruppe.locator('summary').click();
  await box.check();
  await page.locator('[data-ideen-zeigen]').click();
  await page.locator('[data-idee]').first().getByRole('button', { name: 'Im Mixer anpassen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Mixer' })).toBeVisible();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await pruefeSchalter(page);
});

test('Ohne Beeren mit Schalter kein „Falls tiefgekühlt“', async ({ page }) => {
  await starte(page, '#/mixer');
  await mixe(page, 'Banane');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(falls(page)).toHaveCount(0);
  await expect(fest(page)).toHaveCount(0);
});

test('Gespeicherter Shake mit Erdbeeren (Schalter aus) zeigt „Falls tiefgekühlt“', async ({ page }) => {
  await starte(page);
  await speichereShake(page, 'Beerenshake', 'Erdbeeren');
  await page.getByRole('link', { name: 'Meine Shakes' }).click();
  await page.locator('.shake-card', { hasText: 'Beerenshake' }).click();
  await expect(falls(page)).toHaveCount(1);
  await expect(fest(page)).toHaveCount(0);
});

test('Gespeicherter Shake mit Erdbeeren (Schalter an) zeigt wie bisher den festen Hinweis', async ({ page }) => {
  await starte(page, '#/mixer');
  await mixe(page, 'Erdbeeren');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await schalter(page).check();
  await page.getByLabel('Name deines Shakes').fill('Frostshake');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();
  await page.getByRole('link', { name: 'Meine Shakes' }).click();
  await page.locator('.shake-card', { hasText: 'Frostshake' }).click();
  await expect(falls(page)).toHaveCount(0);
  await expect(fest(page)).toHaveCount(1);
});
