/** Lange Shake-Namen: höchstens 30 Zeichen, mit Umlauten und ohne Leerzeichen, ohne Verlust. */
import { expect, test, type Page } from '@playwright/test';
import { gespeicherteShakes, mixe, speichereShake, starte } from './helfer';

const NAME = 'ÄpfelÖlÜberäöüßGrünkohlMüsliXY';
const namen = async (page: Page) => (await gespeicherteShakes(page)).map((shake) => shake.name);

/** Ersetzt das Zeichen vor der Stelle 10 und prüft, dass die Schreibmarke dort bleibt. */
async function aendereInDerMitte(page: Page, zeichen: string): Promise<void> {
  const feld = page.getByLabel('Name deines Shakes');
  await feld.press('Home');
  for (let i = 0; i < 10; i += 1) await feld.press('ArrowRight');
  await feld.press('Backspace');
  await feld.pressSequentially(zeichen);
  expect(await feld.evaluate((element: HTMLInputElement) => element.selectionStart)).toBe(10);
}

const ersetzt = (name: string, zeichen: string) => name.slice(0, 9) + zeichen + name.slice(10);

/** Legt Text in die Zwischenablage und fügt ihn mit Strg+V in das Namensfeld ein. */
async function fuegeEin(page: Page, text: string): Promise<void> {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate((inhalt) => navigator.clipboard.writeText(inhalt), text);
  await page.getByLabel('Name deines Shakes').focus();
  await page.keyboard.press('Control+V');
}

async function zumNamen(page: Page): Promise<void> {
  await starte(page, '#/mixer');
  await mixe(page, 'Banane');
  await page.getByRole('button', { name: 'Weiter' }).click();
}

test('Eingefügter Text mit Zeilenumbruch und über 30 Zeichen: Umbruch wird Leerzeichen, höchstens 30 Zeichen, kein Leerzeichen am Rand', async ({ page }) => {
  await zumNamen(page);
  const feld = page.getByLabel('Name deines Shakes');
  await fuegeEin(page, '\nErdbeer\nBanane Mandel und noch viel mehr Text\n');
  const wert = await feld.inputValue();
  expect(wert).not.toMatch(/[\r\n]/);
  expect(Array.from(wert).length).toBeLessThanOrEqual(30);
  expect(wert.trim()).toMatch(/^Erdbeer Banane/);
  await feld.press('Enter');
  await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();
  const [gespeichert] = await namen(page);
  expect(gespeichert).toBe(gespeichert!.trim());
  expect(gespeichert).not.toMatch(/\s{2,}|[\r\n]/);
  expect(Array.from(gespeichert!).length).toBeLessThanOrEqual(30);
  expect(gespeichert).toMatch(/^Erdbeer Banane/);
});

test('Ein Name nur aus Leerzeichen und Umbrüchen wird nicht als Name gespeichert, es gilt der Standardname', async ({ page }) => {
  await zumNamen(page);
  await fuegeEin(page, '  \n \n   ');
  expect(await page.getByLabel('Name deines Shakes').inputValue()).not.toMatch(/[\r\n]/);
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();
  // Wie bei einem leeren Namen: der Standardname, nie Leerraum.
  expect(await namen(page)).toEqual(['Mein Shake']);
});

test('Ein selbst getippter Name, den es schon gibt, bleibt beim Speichern und Umbenennen unverändert; die Kopie wird eindeutig', async ({ page }) => {
  await starte(page);
  await speichereShake(page, 'Doppelt', 'Banane');
  await speichereShake(page, 'doppelt', 'Honig');
  expect(await namen(page)).toEqual(['Doppelt', 'doppelt']);

  const zweiteId = (await gespeicherteShakes(page))[1]!.id;
  await page.goto(`/#/meine-shakes/${encodeURIComponent(zweiteId)}`);
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByLabel('Name deines Shakes').fill('DOPPELT');
  await page.getByRole('button', { name: 'Änderungen speichern' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'DOPPELT' })).toBeVisible();
  expect(await namen(page)).toEqual(['Doppelt', 'DOPPELT']);

  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByLabel('Name deines Shakes').fill('doppelt');
  await page.getByRole('button', { name: 'Als Kopie speichern' }).click();
  await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();
  expect((await namen(page)).slice(2)).toEqual(['doppelt (Kopie)']);
});

test('Eingeben, in der Mitte ändern, umbenennen, kopieren, sichern, wiederherstellen', async ({ page }) => {
  expect(NAME).toHaveLength(30);
  await starte(page, '#/mixer');
  await mixe(page, 'Banane');
  await page.getByRole('button', { name: 'Weiter' }).click();
  const feld = page.getByLabel('Name deines Shakes');
  await feld.pressSequentially(`${NAME}zuviel`);
  await expect(feld).toHaveValue(NAME);
  await aendereInDerMitte(page, 'Ö');
  const gespeichert = ersetzt(NAME, 'Ö');
  await expect(feld).toHaveValue(gespeichert);
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();
  expect(await namen(page)).toEqual([gespeichert]);

  await page.locator('.shake-card').click();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await expect(feld).toHaveValue(gespeichert);
  await aendereInDerMitte(page, 'Ü');
  const umbenannt = ersetzt(gespeichert, 'Ü');
  await page.getByRole('button', { name: 'Änderungen speichern' }).click();
  await expect(page.getByRole('heading', { level: 1, name: umbenannt })).toBeVisible();
  expect(await namen(page)).toEqual([umbenannt]);

  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByRole('button', { name: 'Als Kopie speichern' }).click();
  await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();
  // Die Kopie macht Platz für den Zusatz; das Original bleibt ganz.
  const kopie = `${umbenannt.slice(0, 22)} (Kopie)`;
  expect(await namen(page)).toEqual([umbenannt, kopie]);
  const vorher = await gespeicherteShakes(page);

  await page.goto('/#/info');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Daten sichern' }).click();
  const datei = await (await download).path();
  await page.getByRole('button', { name: 'Meine Daten löschen' }).click();
  await page.getByRole('button', { name: 'Ja, alles löschen' }).click();
  await expect(page.getByText('Alle Daten dieser App wurden gelöscht.')).toBeVisible();
  const auswahl = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Daten wiederherstellen' }).click();
  await (await auswahl).setFiles(datei);
  await page.getByRole('button', { name: 'Ja, ersetzen' }).click();
  await expect(page.getByText('Daten wiederhergestellt.')).toBeVisible();
  expect(await gespeicherteShakes(page)).toEqual(vorher);
});
