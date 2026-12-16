import { expect, test, type Page } from '@playwright/test';
import { gespeicherteShakes, mixe, speichereShake, starte, TESTFOTO } from './helfer';

/** Ein Shake mit Foto und Herz, geöffnet in seiner Ansicht. */
async function shakeMitFotoUndHerz(page: Page): Promise<void> {
  await starte(page);
  await speichereShake(page, 'Original', 'Banane', 'Haferflocken');
  await page.locator('.shake-card').click();
  await page.getByRole('button', { name: 'Original zu Favoriten hinzufügen' }).click();
  const auswahl = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Aus Galerie wählen' }).click();
  await (await auswahl).setFiles(TESTFOTO);
  await expect(page.getByText('Foto gespeichert.')).toBeVisible();
}

test('umbenennen und Zutaten ändern: ID, Foto und Favorit bleiben', async ({ page }) => {
  await shakeMitFotoUndHerz(page);
  const [vorher] = await gespeicherteShakes(page);
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByLabel('Name deines Shakes').fill('Neu benannt');
  await page.getByRole('link', { name: 'Zutaten ändern' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake bearbeiten' })).toBeVisible();
  await mixe(page, 'Honig');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Änderungen speichern' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Neu benannt' })).toBeVisible();
  await expect(page.locator('.eigenfoto__bild')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Neu benannt aus Favoriten entfernen' })).toBeVisible();
  const nachher = await gespeicherteShakes(page);
  expect(nachher).toHaveLength(1);
  expect(nachher[0]!.id).toBe(vorher!.id);
  expect(nachher[0]!.ingredients.map((entry) => entry.foodId)).toEqual(['banane', 'haferflocken', 'honig']);
});

test('Abbrechen ändert nichts, aus Mixer und aus Prüfansicht', async ({ page }) => {
  await shakeMitFotoUndHerz(page);
  const vorher = await gespeicherteShakes(page);

  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByLabel('Name deines Shakes').fill('Verworfen');
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Original' })).toBeVisible();

  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByRole('link', { name: 'Zutaten ändern' }).click();
  await mixe(page, 'Honig');
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Original' })).toBeVisible();
  expect(await gespeicherteShakes(page)).toEqual(vorher);
});

test('Als Kopie speichern: neuer Shake ohne Foto und Favorit, Original unverändert', async ({ page }) => {
  await shakeMitFotoUndHerz(page);
  const [vorher] = await gespeicherteShakes(page);
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByRole('button', { name: 'Als Kopie speichern' }).click();
  await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();

  const shakes = await gespeicherteShakes(page);
  expect(shakes).toHaveLength(2);
  expect(shakes[0]).toEqual(vorher);
  expect(shakes[1]!.name).toBe('Original (Kopie)');
  expect(shakes[1]!.id).not.toBe(vorher!.id);
  await page.locator('.shake-card').click();
  await expect(page.locator('.eigenfoto__bild')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Original (Kopie) zu Favoriten hinzufügen' })).toBeVisible();
});

test('Ist der Mixer nicht leer, wird vor dem Bearbeiten gefragt', async ({ page }) => {
  await starte(page);
  await speichereShake(page, 'Original', 'Banane');
  await page.getByRole('link', { name: 'Neuen Shake bauen' }).click();
  await mixe(page, 'Honig');
  await page.goto('/#/meine-shakes');
  await page.locator('.shake-card').click();

  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Mixer überschreiben?');
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await page.getByRole('link', { name: 'Mixer' }).click();
  await expect(page.locator('.mixer-chip:visible')).toHaveText(['Honig · 5 g']);

  await page.goto('/#/meine-shakes');
  await page.locator('.shake-card').click();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByRole('button', { name: 'Ja, ersetzen' }).click();
  await expect(page.getByLabel('Name deines Shakes')).toHaveValue('Original');
});
