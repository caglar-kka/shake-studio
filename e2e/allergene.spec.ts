/** Allergenfilter im echten Browser: Markierung, beschädigter Filter, Neuberechnung. */
import { expect, test, type Page } from '@playwright/test';
import { mixe, speichereShake, starte } from './helfer';
import { grosseSchrift, maengel } from './schrift';

const KEY = 'shake-studio:allergenfilter';
const setzeFilter = (page: Page, inhalt: string) =>
  page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [KEY, inhalt]);
const gespeichert = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY);
const filter = (...gruppen: string[]) => JSON.stringify({ schemaVersion: 1, gruppen });

async function lade(page: Page, hash: string): Promise<void> {
  await page.goto(`/${hash}`);
  await page.reload();
  await expect(page.locator('h1').first()).toBeVisible();
}

const ANSICHTEN = ['#/', '#/rezept/nuss-honig-shake', '#/favoriten', '#/mixer', '#/meine-shakes', '#/info'];

test('nie gesetzter Filter: keine Warnung, keine Markierung', async ({ page }) => {
  await starte(page);
  for (const hash of ANSICHTEN) {
    await lade(page, hash);
    await expect(page.locator('.filter-defekt'), hash).toBeHidden();
    await expect(page.locator('.filter-warnung'), hash).toHaveCount(0);
  }
});

for (const [fall, inhalt] of [
  ['kein JSON', '{kaputt'],
  ['unbekannte Gruppe', filter('mondstaub')],
  ['neuere Fassung', JSON.stringify({ schemaVersion: 2, gruppen: [] })],
  ['falscher Aufbau', '[]'],
]) {
  test(`beschädigter Filter (${fall}): Warnung in jeder Ansicht, nichts überschrieben`, async ({ page }) => {
    const fehler: Error[] = [];
    page.on('pageerror', (error) => fehler.push(error));
    await starte(page);
    await setzeFilter(page, inhalt!);
    for (const hash of ANSICHTEN) {
      await lade(page, hash);
      await expect(page.locator('.filter-defekt'), hash).toBeVisible();
      // Ein vollständiger Satz, nicht mitten im Wort abgebrochen.
      await expect(page.locator('.filter-defekt'), hash).toContainText('Bitte wähle den Filter im Mixer unter „Allergene“ neu.');
    }
    expect(await gespeichert(page)).toBe(inhalt);
    expect(fehler).toEqual([]);
  });
}

test('Markierung in allen Ansichten; nichts verschwindet', async ({ page }) => {
  await starte(page);
  await speichereShake(page, 'Nussig', 'Haselnüsse', 'Banane');
  await page.goto('/#/rezept/nuss-honig-shake');
  await page.getByRole('button', { name: /zu Favoriten/ }).click();
  await lade(page, '#/');
  const karten = await page.locator('.recipe-card').count();
  await setzeFilter(page, filter('milch', 'schalenfruechte'));

  await lade(page, '#/');
  await expect(page.locator('.recipe-card')).toHaveCount(karten);
  const karte = page.locator('.recipe-card', { hasText: 'Nuss-Honig-Shake' });
  await expect(karte.locator('.filter-warnung')).toContainText('enthält Milch, Haselnüsse');

  await lade(page, '#/rezept/nuss-honig-shake');
  await expect(page.locator('.detail__content .filter-warnung')).toContainText('Haselnüsse');

  await lade(page, '#/favoriten');
  await expect(page.locator('.recipe-card .filter-warnung')).toContainText('Milch');

  await lade(page, '#/meine-shakes');
  await expect(page.locator('.shake-card .filter-warnung')).toContainText('Haselnüsse');
});

test('Neuberechnung: hinzufügen, Menge ändern, entfernen, bearbeiten, kopieren, laden', async ({ page }) => {
  await starte(page, '#/mixer');
  await setzeFilter(page, filter('schalenfruechte'));
  await lade(page, '#/mixer');
  await page.getByRole('button', { name: /^Allergene/ }).click();
  await page.getByRole('checkbox', { name: 'Schalenfrüchte' }).uncheck();
  await page.getByRole('button', { name: 'Fertig' }).click();
  const warnung = page.locator('.mixer-warnung .filter-warnung');
  await mixe(page, 'Banane', 'Haselnüsse');
  await expect(warnung).toHaveCount(0);

  // Filter nach dem Mischen setzen: Die gewählte Zutat wird sofort gemeldet.
  const waehle = async () => {
    await page.getByRole('button', { name: /^Allergene/ }).click();
    await page.getByRole('checkbox', { name: 'Schalenfrüchte' }).check();
    await page.getByRole('button', { name: 'Fertig' }).click();
  };
  await waehle();
  await expect(warnung).toContainText('Haselnüsse');
  await page.getByRole('button', { name: 'Mengen' }).click();
  await page.getByRole('button', { name: /Mehr.*Haselnüsse|Haselnüsse.*mehr/i }).click();
  await expect(page.locator('#blatt-mengen .filter-warnung')).toContainText('Haselnüsse');
  await page.getByRole('button', { name: /Weniger.*Haselnüsse|Haselnüsse.*weniger/i }).click();
  await page.getByRole('button', { name: /Weniger.*Haselnüsse|Haselnüsse.*weniger/i }).click();
  await expect(page.locator('#blatt-mengen .filter-warnung')).toHaveCount(0);
  await page.getByRole('button', { name: 'Fertig' }).click();
  await expect(warnung).toHaveCount(0);

  // Speichern, bearbeiten, kopieren.
  await page.getByRole('button', { name: /^Allergene/ }).click();
  await page.getByRole('button', { name: 'Filter aufheben' }).click();
  await page.getByRole('button', { name: 'Fertig' }).click();
  await page.getByRole('button', { name: 'Leeren' }).click();
  await speichereShake(page, 'Wechsel', 'Banane');
  await setzeFilter(page, filter('schalenfruechte'));
  await lade(page, '#/meine-shakes');
  await expect(page.locator('.shake-card .filter-warnung')).toHaveCount(0);
  await setzeFilter(page, filter());
  await lade(page, '#/meine-shakes');
  await page.locator('.shake-card').click();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  // Ein neu geladener Stand kann noch eine Mischung im Mixer haben.
  await page.getByRole('link', { name: 'Zutaten ändern' }).click();
  await mixe(page, 'Haselnüsse');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Änderungen speichern' }).click();
  await setzeFilter(page, filter('schalenfruechte'));
  await lade(page, '#/meine-shakes');
  await expect(page.locator('.shake-card .filter-warnung')).toContainText('Haselnüsse');
  await page.locator('.shake-card').click();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByRole('button', { name: 'Als Kopie speichern' }).click();
  await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();
  await expect(page.locator('.shake-card .filter-warnung')).toContainText('Haselnüsse');

  // Laden in den Mixer: ausgeschlossene Zutat wird genannt, nicht übernommen.
  await lade(page, '#/meine-shakes');
  await page.locator('.shake-card').first().click();
  await page.getByRole('button', { name: 'In den Mixer laden' }).click();
  await expect(page.locator('.uebernahme')).toContainText('Haselnüsse');
  await expect(page.locator('.mixer-chip:visible')).toHaveCount(1);
});

test('Wiederherstellen rechnet die Markierungen neu, auch in der schon gebauten Übersicht', async ({ page }) => {
  await starte(page);
  await setzeFilter(page, filter('milch'));
  await lade(page, '#/info');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Daten sichern' }).click();
  const datei = await (await download).path();
  await setzeFilter(page, filter());
  await lade(page, '#/');
  await expect(page.locator('.filter-warnung')).toHaveCount(0);
  await page.getByRole('link', { name: 'Info' }).click();
  const auswahl = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Daten wiederherstellen' }).click();
  await (await auswahl).setFiles(datei);
  await page.getByRole('button', { name: 'Ja, ersetzen' }).click();
  await expect(page.getByText('Daten wiederhergestellt.')).toBeVisible();
  await page.getByRole('link', { name: 'Rezepte', exact: true }).click();
  await expect(page.locator('.recipe-card .filter-warnung').first()).toContainText('Milch');
});

test('Filter aus einem zweiten Tab gilt sofort in Übersicht und Rezept', async ({ page, context }) => {
  await starte(page);
  const zweiter = await context.newPage();
  await starte(zweiter, '#/info');
  await setzeFilter(zweiter, filter('milch'));
  await expect(page.locator('.recipe-card .filter-warnung').first()).toContainText('Milch');
  await setzeFilter(zweiter, '{kaputt');
  await expect(page.locator('.filter-defekt')).toBeVisible();
});

test('200 % bei 320 px: Markierungen mit allen 14 Gruppen bleiben lesbar', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await grosseSchrift(page, 'browser');
  await starte(page);
  await setzeFilter(
    page,
    filter('gluten', 'krebstiere', 'eier', 'fische', 'erdnuesse', 'soja', 'milch', 'schalenfruechte', 'sellerie', 'senf', 'sesam', 'sulfite', 'lupinen', 'weichtiere'),
  );
  for (const hash of ['#/', '#/rezept/dattel-zimt-shake']) {
    await lade(page, hash);
    await page.screenshot({ path: `test-results/schrift/markiert-${hash.length}.png`, fullPage: true });
    expect(await maengel(page), hash).toEqual([]);
  }
  await setzeFilter(page, '{kaputt');
  await lade(page, '#/');
  expect(await maengel(page), 'defekt').toEqual([]);
});
