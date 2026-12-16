import { expect, test, type Page } from '@playwright/test';
import { gespeicherteShakes, mixe, speichereShake, starte } from './helfer';

const chips = (page: Page) => page.locator('.mixer-chip:visible');
const zwischenstand = (page: Page) => page.evaluate(() => localStorage.getItem('shake-studio:entwurf'));

test('Der ungespeicherte Shake übersteht Neuladen und Schließen; „Leeren“ entfernt ihn', async ({ page, context }) => {
  await starte(page, '#/mixer');
  await mixe(page, 'Banane', 'Honig');
  await page.reload();
  await expect(chips(page)).toHaveText(['Banane (ohne Schale) · 50 g', 'Honig · 5 g']);

  await page.close();
  const neu = await context.newPage();
  await starte(neu, '#/mixer');
  await expect(chips(neu)).toHaveCount(2);

  await neu.getByRole('button', { name: 'Weiter' }).click();
  await neu.getByLabel('Name deines Shakes').fill('Halb fertig');
  await neu.reload();
  await expect(neu.getByLabel('Name deines Shakes')).toHaveValue('Halb fertig');

  await neu.goto('/#/mixer');
  await neu.getByRole('button', { name: 'Leeren' }).click();
  expect(await zwischenstand(neu)).toBeNull();
  await neu.reload();
  await expect(chips(neu)).toHaveCount(0);
});

test('Speichern entfernt den Zwischenstand', async ({ page }) => {
  await starte(page);
  await speichereShake(page, 'Fertig', 'Banane');
  expect(await zwischenstand(page)).toBeNull();
  await page.goto('/#/mixer');
  await page.reload();
  await expect(chips(page)).toHaveCount(0);
});

test('Eine Bearbeitung bleibt nach dem Neuladen eine Bearbeitung', async ({ page }) => {
  await starte(page);
  await speichereShake(page, 'Original', 'Banane');
  await page.locator('.shake-card').click();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByLabel('Name deines Shakes').fill('Geändert');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake bearbeiten' })).toBeVisible();
  await page.getByRole('button', { name: 'Änderungen speichern' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Geändert' })).toBeVisible();
  expect(await gespeicherteShakes(page)).toHaveLength(1);
  expect(await zwischenstand(page)).toBeNull();
});

test('„Meine Daten löschen“ löscht ihn mit, auch für einen zweiten offenen Tab', async ({ page, context }) => {
  await starte(page, '#/mixer');
  await mixe(page, 'Banane');
  const zweiter = await context.newPage();
  await starte(zweiter, '#/info');
  await zweiter.getByRole('button', { name: 'Meine Daten löschen' }).click();
  await zweiter.getByRole('button', { name: 'Ja, alles löschen' }).click();
  await expect(zweiter.getByText('Alle Daten dieser App wurden gelöscht.')).toBeVisible();
  expect(await zwischenstand(zweiter)).toBeNull();
  await expect(chips(page)).toHaveCount(0);
  // Die nächste Änderung dort beginnt neu und bringt den gelöschten Entwurf nicht zurück.
  await mixe(page, 'Honig');
  await expect(chips(page)).toHaveText(['Honig · 5 g']);
});

test('Nach „Meine Daten löschen“ legt nichts den Entwurf neu an', async ({ page }) => {
  await starte(page, '#/mixer');
  await mixe(page, 'Banane');
  await page.goto('/#/info');
  await page.getByRole('button', { name: 'Meine Daten löschen' }).click();
  await page.getByRole('button', { name: 'Ja, alles löschen' }).click();
  await expect(page.getByText('Alle Daten dieser App wurden gelöscht.')).toBeVisible();
  // Mixer und Prüfseite zeichnen, ohne etwas zu bedienen.
  await page.goto('/#/mixer');
  await expect(chips(page)).toHaveCount(0);
  await page.goto('/#/mixer/fertig');
  await expect(page.getByRole('button', { name: 'Erst Zutat wählen' })).toBeVisible();
  expect(await zwischenstand(page)).toBeNull();
});

async function sicherung(page: Page): Promise<string> {
  await page.goto('/#/info');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Daten sichern' }).click();
  return (await (await download).path())!;
}

async function waehleDatei(page: Page, datei: Parameters<import('@playwright/test').FileChooser['setFiles']>[0]): Promise<void> {
  const auswahl = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Daten wiederherstellen' }).click();
  await (await auswahl).setFiles(datei);
}

test('Wiederherstellen: erst ein gelungener Import löscht den Entwurf', async ({ page }) => {
  await starte(page, '#/mixer');
  await mixe(page, 'Banane');
  const datei = await sicherung(page);
  const entwurf = await zwischenstand(page);
  expect(entwurf).not.toBeNull();

  // Abgebrochen.
  await waehleDatei(page, datei);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(await zwischenstand(page)).toBe(entwurf);

  // Unlesbare Datei.
  await waehleDatei(page, { name: 'kaputt.json', mimeType: 'application/json', buffer: Buffer.from('{') });
  await expect(page.locator('input[type="file"]')).toHaveValue('');
  expect(await zwischenstand(page)).toBe(entwurf);

  // Der Speicher nimmt die Daten nicht an.
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'shake-studio:daten') throw new DOMException('voll', 'QuotaExceededError');
      original.call(this, key, value);
    };
  });
  await waehleDatei(page, datei);
  await page.getByRole('button', { name: 'Ja, ersetzen' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByText('Daten wiederhergestellt.')).toHaveCount(0);
  expect(await zwischenstand(page)).toBe(entwurf);
  await page.getByRole('link', { name: 'Mixer' }).click();
  await expect(chips(page)).toHaveCount(1);

  // Gelungen.
  await page.reload();
  await page.goto('/#/info');
  await waehleDatei(page, datei);
  await page.getByRole('button', { name: 'Ja, ersetzen' }).click();
  await expect(page.getByText('Daten wiederhergestellt.')).toBeVisible();
  expect(await zwischenstand(page)).toBeNull();
  await page.getByRole('link', { name: 'Mixer' }).click();
  await expect(chips(page)).toHaveCount(0);
});

test('Wurde der bearbeitete Shake inzwischen geändert oder gelöscht, wird nichts überschrieben', async ({ page }) => {
  await starte(page);
  await speichereShake(page, 'Original', 'Banane');
  await page.locator('.shake-card').click();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByLabel('Name deines Shakes').fill('Mein Stand');

  const aendere = (aktion: 'umbenennen' | 'loeschen') =>
    page.evaluate((was) => {
      const stored = JSON.parse(localStorage.getItem('shake-studio:shakes')!);
      if (was === 'loeschen') stored.shakes = [];
      else stored.shakes[0].name = 'Anderswo geändert';
      localStorage.setItem('shake-studio:shakes', JSON.stringify(stored));
    }, aktion);

  await aendere('umbenennen');
  await page.reload();
  await page.getByRole('button', { name: 'Änderungen speichern' }).click();
  await expect(page.locator('.status-line')).not.toBeEmpty();
  expect((await gespeicherteShakes(page)).map((shake) => shake.name)).toEqual(['Anderswo geändert']);

  await aendere('loeschen');
  await page.getByRole('button', { name: 'Änderungen speichern' }).click();
  await expect(page.locator('.status-line')).not.toBeEmpty();
  expect(await gespeicherteShakes(page)).toEqual([]);
});
