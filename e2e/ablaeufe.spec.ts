import { expect, test } from '@playwright/test';
import { gespeicherteShakes, speichereShake, starte, TESTFOTO } from './helfer';

test('Rezept ansehen und Portion ändern', async ({ page }) => {
  await starte(page);
  await page.getByRole('link', { name: 'Nuss-Honig-Shake' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Nuss-Honig-Shake' })).toBeVisible();

  const milch = page.locator('.ingredient-row', { hasText: 'Vollmilch' });
  await expect(milch).toContainText('250 ml');
  await page.getByRole('button', { name: 'Portion erhöhen' }).click();
  await expect(page.getByRole('heading', { name: 'Zutaten für 2 Portionen' })).toBeVisible();
  await expect(milch).toContainText('500 ml');
  await page.getByRole('button', { name: 'Portion verringern' }).click();
  await page.getByRole('button', { name: 'Portion verringern' }).click();
  await expect(milch).toContainText('125 ml');
});

test('mixen und speichern', async ({ page }) => {
  await starte(page);
  await speichereShake(page, 'Testshake', 'Banane', 'Haferflocken');

  const [shake] = await gespeicherteShakes(page);
  expect(shake?.name).toBe('Testshake');
  expect(shake?.ingredients).toEqual([
    { foodId: 'banane', amount: 50 },
    { foodId: 'haferflocken', amount: 5 },
  ]);
  await page.getByRole('link', { name: 'Meine Shakes' }).click();
  await expect(page.locator('.shake-card', { hasText: 'Testshake' })).toBeVisible();
});

test('Foto wählen, nach Neuladen noch da, wieder löschen', async ({ page }) => {
  await starte(page);
  await speichereShake(page, 'Mit Foto', 'Banane');
  await page.locator('.shake-card', { hasText: 'Mit Foto' }).click();

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Aus Galerie wählen' }).click();
  await (await chooser).setFiles(TESTFOTO);
  await expect(page.getByText('Foto gespeichert.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('img', { name: 'Dein Foto zu Mit Foto' })).toBeVisible();

  await page.getByRole('button', { name: 'Foto löschen' }).click();
  await page.getByRole('button', { name: 'Ja, löschen' }).click();
  await expect(page.getByText('Foto gelöscht.')).toBeVisible();
});

test('sichern, alles löschen, wiederherstellen', async ({ page }) => {
  await starte(page);
  await speichereShake(page, 'Sicher', 'Banane');
  await page.locator('.shake-card', { hasText: 'Sicher' }).click();
  await page.getByRole('button', { name: 'Sicher zu Favoriten hinzufügen' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Aus Galerie wählen' }).click();
  await (await chooser).setFiles(TESTFOTO);
  await expect(page.getByText('Foto gespeichert.')).toBeVisible();
  const vorher = await gespeicherteShakes(page);

  await page.goto('/#/info');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Daten sichern' }).click();
  const datei = await (await download).path();

  await page.getByRole('button', { name: 'Meine Daten löschen' }).click();
  await page.getByRole('button', { name: 'Ja, alles löschen' }).click();
  await expect(page.getByText('Alle Daten dieser App wurden gelöscht.')).toBeVisible();
  expect(await gespeicherteShakes(page)).toEqual([]);

  const auswahl = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Daten wiederherstellen' }).click();
  await (await auswahl).setFiles(datei);
  await page.getByRole('button', { name: 'Ja, ersetzen' }).click();
  await expect(page.getByText('Daten wiederhergestellt.')).toBeVisible();

  expect(await gespeicherteShakes(page)).toEqual(vorher);
  await page.goto('/#/favoriten');
  await expect(page.locator('.shake-card__bild')).toBeVisible();
});

test('läuft offline weiter, auch nach Neuladen', async ({ page, context }) => {
  await starte(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Erst nach einem Neuladen steuert der Service Worker die Seite.
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();

  await page.getByRole('link', { name: 'Mango-Mandel-Shake' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mango-Mandel-Shake' })).toBeVisible();
  const bild = page.locator('.detail-hero img');
  await expect.poll(() => bild.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await speichereShake(page, 'Offline', 'Banane');
});
