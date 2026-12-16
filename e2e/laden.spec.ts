import { expect, test, type Page } from '@playwright/test';
import { gespeicherteShakes, mixe, speichereShake, starte } from './helfer';

const chips = (page: Page) => page.locator('.mixer-chip:visible');
const laden = (page: Page) => page.getByRole('button', { name: '1 Portion in den Mixer laden' }).click();

test('Rezept laden: 1 Portion, auch wenn 2 eingestellt sind', async ({ page }) => {
  await starte(page, '#/rezept/nuss-honig-shake');
  await page.getByRole('button', { name: 'Portion erhöhen' }).click();
  await laden(page);
  await expect(chips(page)).toHaveCount(6);
  await expect(chips(page).first()).toHaveText('Vollmilch 3,5 % · 250 ml');
  await expect(page.locator('.uebernahme')).toHaveCount(0);
  await expect(page.locator('.mix-geladen')).toContainText('Geladen: Nuss-Honig-Shake (1 Portion)');
  await expect(page.locator('.mix-geladen')).toContainText('Vollmilch 3,5 % 250 ml');
  // Das Rezept selbst bleibt, wie es ist.
  await page.goto('/#/rezept/nuss-honig-shake');
  await expect(page.locator('.ingredient-row', { hasText: 'Vollmilch' })).toContainText('250 ml');
});

test('Allergenfilter: ausgeschlossene Zutaten werden genannt', async ({ page }) => {
  await starte(page, '#/mixer');
  await page.getByRole('button', { name: 'Allergene' }).click();
  await page.getByRole('checkbox', { name: 'Milch' }).check();
  await page.getByRole('button', { name: 'Fertig' }).click();
  await page.goto('/#/rezept/nuss-honig-shake');
  await laden(page);
  await expect(page.getByRole('alert')).toContainText('Vollmilch 3,5 %: nicht übernommen wegen deines Allergenfilters');
  await expect(chips(page)).toHaveCount(5);
});

test('Ist der Mixer nicht leer, wird vor dem Laden gefragt', async ({ page }) => {
  await starte(page, '#/mixer');
  await mixe(page, 'Honig');
  await page.goto('/#/rezept/nuss-honig-shake');
  await laden(page);
  await expect(page.getByRole('alertdialog')).toContainText('Mixer überschreiben?');
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Nuss-Honig-Shake' })).toBeVisible();
  await page.getByRole('link', { name: 'Mixer' }).click();
  await expect(chips(page)).toHaveText(['Honig · 5 g']);

  await page.goto('/#/rezept/nuss-honig-shake');
  await laden(page);
  await page.getByRole('button', { name: 'Ja, ersetzen' }).click();
  await expect(chips(page)).toHaveCount(6);
});

test('Eigenen Shake laden und als neuen speichern: Original unverändert', async ({ page }) => {
  await starte(page);
  await speichereShake(page, 'Original', 'Banane');
  const vorher = await gespeicherteShakes(page);
  await page.locator('.shake-card').click();
  await page.getByRole('button', { name: 'In den Mixer laden' }).click();
  await expect(chips(page)).toHaveText(['Banane (ohne Schale) · 50 g']);
  await mixe(page, 'Honig');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();
  const nachher = await gespeicherteShakes(page);
  expect(nachher).toHaveLength(2);
  expect(nachher[0]).toEqual(vorher[0]);
});
