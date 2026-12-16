import { expect, test, type Page } from '@playwright/test';
import { gespeicherteShakes, mixe, starte, TESTFOTO } from './helfer';

async function zumSpeichern(page: Page): Promise<void> {
  await starte(page, '#/mixer');
  await mixe(page, 'Banane');
  await page.getByRole('button', { name: 'Weiter' }).click();
}

async function waehle(page: Page, taste: string): Promise<void> {
  const auswahl = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: taste }).click();
  await (await auswahl).setFiles(TESTFOTO);
  await expect(page.getByRole('img', { name: 'Vorschau deines Fotos' })).toBeVisible();
}

const speichern = (page: Page) => page.getByRole('button', { name: 'Speichern', exact: true }).click();

test('Foto aufnehmen und mit dem Shake speichern', async ({ page }) => {
  await zumSpeichern(page);
  await waehle(page, 'Foto aufnehmen');
  await speichern(page);
  await page.locator('.shake-card').click();
  await expect(page.locator('.eigenfoto__bild')).toBeVisible();
});

test('Foto wieder entfernen: Shake ohne Foto', async ({ page }) => {
  await zumSpeichern(page);
  await waehle(page, 'Aus Galerie wählen');
  await page.getByRole('button', { name: 'Foto entfernen' }).click();
  await expect(page.getByRole('img', { name: 'Vorschau deines Fotos' })).toHaveCount(0);
  await speichern(page);
  await page.locator('.shake-card').click();
  await expect(page.getByRole('button', { name: 'Aus Galerie wählen' })).toBeVisible();
  await expect(page.locator('.eigenfoto__bild')).toHaveCount(0);
});

test('Abbrechen speichert nichts und verwirft das Foto, die Zutaten bleiben', async ({ page }) => {
  await zumSpeichern(page);
  await waehle(page, 'Aus Galerie wählen');
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.locator('.mixer-chip:visible')).toHaveCount(1);
  expect(await gespeicherteShakes(page)).toEqual([]);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(page.getByRole('img', { name: 'Vorschau deines Fotos' })).toHaveCount(0);
});

test('Scheitert das Foto, bleibt der Shake und es erscheint eine Meldung', async ({ page }) => {
  // Voller Fotospeicher: Schreiben in IndexedDB schlägt fehl.
  await page.addInitScript(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('voll', 'QuotaExceededError');
    };
  });
  await zumSpeichern(page);
  await waehle(page, 'Aus Galerie wählen');
  await speichern(page);
  await expect(page.getByRole('alert')).toContainText('gespeichert, aber ohne Foto');
  expect(await gespeicherteShakes(page)).toHaveLength(1);
});
