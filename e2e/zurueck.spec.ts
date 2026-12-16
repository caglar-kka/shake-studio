/** Zurück rund um „Prüfen und speichern“. `goBack` entspricht der Zurück-Taste von Android. */
import { expect, test, type Page } from '@playwright/test';
import { gespeicherteShakes, mixe, speichereShake, starte, TESTFOTO } from './helfer';

const chips = (page: Page) => page.locator('.mixer-chip:visible');
const vorschau = (page: Page) => page.getByRole('img', { name: 'Vorschau deines Fotos' });
const titel = (page: Page, name: string) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible();

const WEGE: [string, (page: Page) => Promise<unknown>][] = [
  ['Pfeil oben', (page) => page.getByRole('link', { name: 'Zurück zum Shake-Mixer' }).click()],
  ['„Zutaten ändern“', (page) => page.getByRole('link', { name: 'Zutaten ändern' }).click()],
  ['Zurück-Taste', (page) => page.goBack()],
];

for (const [weg, zurueck] of WEGE) {
  test(`${weg}: zum Mixer, Eingaben und Foto bleiben, kein Sprung zurück`, async ({ page }) => {
    await starte(page);
    await page.getByRole('link', { name: 'Mixer', exact: true }).click();
    await mixe(page, 'Banane');
    await page.getByRole('button', { name: 'Weiter' }).click();
    await page.getByLabel('Name deines Shakes').fill('Halb fertig');
    const auswahl = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Aus Galerie wählen' }).click();
    await (await auswahl).setFiles(TESTFOTO);
    await expect(vorschau(page)).toBeVisible();

    await zurueck(page);
    await titel(page, 'Shake-Mixer');
    await expect(chips(page)).toHaveCount(1);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);

    await page.getByRole('button', { name: 'Weiter' }).click();
    await expect(page.getByLabel('Name deines Shakes')).toHaveValue('Halb fertig');
    await expect(vorschau(page)).toBeVisible();

    await zurueck(page);
    await titel(page, 'Shake-Mixer');
    // Ein weiteres Zurück verlässt den Mixer.
    await page.goBack();
    await titel(page, 'Hallo!');
    expect(await gespeicherteShakes(page)).toEqual([]);
  });
}

test('Nach dem Speichern führt Zurück nicht zu einem zweiten Speichern', async ({ page }) => {
  await starte(page);
  await page.getByRole('link', { name: 'Mixer', exact: true }).click();
  await mixe(page, 'Banane');
  await page.getByRole('button', { name: 'Weiter' }).click();
  // Der Umweg, der früher eine zweite Prüfseite im Verlauf hinterließ.
  await page.getByRole('link', { name: 'Zutaten ändern' }).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await titel(page, 'Mein Shake');

  await page.goBack();
  await titel(page, 'Shake-Mixer');
  await expect(chips(page)).toHaveCount(0);
  await page.goBack();
  await titel(page, 'Hallo!');
  await page.goForward();
  await page.goForward();
  await expect(page.getByRole('button', { name: 'Speichern', exact: true })).toHaveCount(0);
  expect(await gespeicherteShakes(page)).toHaveLength(1);
});

test('Auch aus „Bearbeiten“: erst zum Mixer, dann zum Shake; nichts wird gespeichert', async ({ page }) => {
  await starte(page);
  await speichereShake(page, 'Original', 'Banane');
  const vorher = await gespeicherteShakes(page);
  await page.locator('.shake-card').click();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByLabel('Name deines Shakes').fill('Neu');

  await page.goBack();
  await titel(page, 'Shake bearbeiten');
  await expect(chips(page)).toHaveCount(1);
  await page.goBack();
  await titel(page, 'Original');

  // Die Bearbeitung läuft weiter.
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await expect(page.getByLabel('Name deines Shakes')).toHaveValue('Neu');
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(await gespeicherteShakes(page)).toEqual(vorher);
});
