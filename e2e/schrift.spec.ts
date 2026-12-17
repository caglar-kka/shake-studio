import { expect, test, type Page } from '@playwright/test';
import { mixe, speichereShake, starte, TESTFOTO } from './helfer';
import { grosseSchrift, maengel, skaliere, type Art } from './schrift';

test.use({ viewport: { width: 320, height: 640 } });
// Jede Messung liest jedes Zeichen einzeln; der Mixer hat viele.
test.setTimeout(180_000);

async function pruefe(page: Page, art: Art, ansicht: string): Promise<void> {
  await skaliere(page, art);
  await page.screenshot({ path: `test-results/schrift/${art}-${ansicht}.png`, fullPage: true });
  // Bei 100 % sind Chips im Mixer und Kacheltexte bewusst gekürzt bzw. eng; geprüft wird,
  // dass nichts aus dem Bildschirm ragt.
  const funde = await maengel(page);
  const streng = art === 'normal' ? funde.filter((fund) => /ragt|breiter|abgeschnitten/.test(fund)) : funde;
  expect.soft(streng, `${art}: ${ansicht}`).toEqual([]);
}

async function oeffne(page: Page, hash: string): Promise<void> {
  await page.goto(`/${hash}`);
  // Neu laden, damit keine verdoppelte Schrift aus der vorigen Ansicht stehen bleibt.
  await page.reload();
  await expect(page.locator('h1').first()).toBeVisible();
}

for (const art of ['browser', 'text', 'normal'] as const) {
  test(`200 % (${art}): Hauptansichten`, async ({ page }) => {
    await grosseSchrift(page, art);
    await starte(page);
    await pruefe(page, art, 'uebersicht');
    await oeffne(page, '#/favoriten');
    await pruefe(page, art, 'favoriten-leer');
    await oeffne(page, '#/ideen');
    await pruefe(page, art, 'ideen-kopf');
    await oeffne(page, '#/info');
    for (const titel of await page.locator('summary').all()) await titel.click();
    await pruefe(page, art, 'info');
    for (const [name, hash] of [['impressum', '#/impressum'], ['datenschutz', '#/datenschutz'], ['unbekannt', '#/rezept/gibt-es-nicht']]) {
      await oeffne(page, hash!);
      await pruefe(page, art, name!);
    }
  });

  test(`200 % (${art}): Rezept`, async ({ page }) => {
    await grosseSchrift(page, art);
    await starte(page, '#/rezept/dattel-zimt-shake');
    for (const tab of ['Zutaten', 'Nährwerte', 'Zubereitung']) {
      await oeffne(page, '#/rezept/dattel-zimt-shake');
      await page.getByRole('tab', { name: tab }).click();
      await pruefe(page, art, `rezept-${tab}`);
    }
    // Mit Allergenfilter geladen: Die Liste der ausgeschlossenen Zutaten steht im Mixer.
    await page.evaluate(() =>
      localStorage.setItem('shake-studio:allergenfilter', JSON.stringify({ schemaVersion: 1, gruppen: ['milch'] })),
    );
    await oeffne(page, '#/rezept/dattel-zimt-shake');
    await page.getByRole('button', { name: '1 Portion in den Mixer laden' }).click();
    await expect(page.locator('.uebernahme')).toBeVisible();
    await pruefe(page, art, 'geladen-mixer');
    await page.getByRole('button', { name: 'Weiter' }).click();
    await pruefe(page, art, 'geladen-pruefen');
  });

  test(`200 % (${art}): Mixer und eigene Shakes`, async ({ page }) => {
    await grosseSchrift(page, art);
    await starte(page, '#/mixer');
    await pruefe(page, art, 'mixer');

    await oeffne(page, '#/mixer');
    await mixe(page, 'Banane', 'Leinsamen, geschrotet');
    await page.getByRole('button', { name: 'Mengen' }).click();
    await pruefe(page, art, 'mixer-mengen');
    await page.getByRole('button', { name: 'Fertig' }).click();
    await page.getByRole('button', { name: /^Allergene/ }).click();
    await pruefe(page, art, 'mixer-allergene');
    await page.getByRole('checkbox', { name: 'Milch' }).check();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await mixe(page, 'Haferflocken');
    await pruefe(page, art, 'mixer-gefiltert');
    // Der Entwurf übersteht das Neuladen; der nächste Shake beginnt leer.
    await page.getByRole('button', { name: 'Leeren' }).click();

    await oeffne(page, '#/mixer');
    await speichereShake(page, 'Bananen-Frühstück', 'Banane', 'Haferflocken');
    await pruefe(page, art, 'gespeichert');

    await oeffne(page, '#/meine-shakes');
    await page.locator('.shake-card__name', { hasText: 'Bananen-Frühstück' }).click();
    await page.getByRole('button', { name: /zu Favoriten/ }).click();
    const auswahl = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Aus Galerie wählen' }).click();
    await (await auswahl).setFiles(TESTFOTO);
    await expect(page.getByText('Foto gespeichert.')).toBeVisible();
    await pruefe(page, art, 'shake');
    await page.getByRole('button', { name: 'Shake löschen' }).click();
    await pruefe(page, art, 'shake-loeschen');
    await page.getByRole('button', { name: 'Abbrechen' }).click();

    await oeffne(page, '#/meine-shakes');
    await page.locator('.shake-card__name', { hasText: 'Bananen-Frühstück' }).click();
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await expect(page.getByRole('button', { name: 'Als Kopie speichern' })).toBeVisible();
    await pruefe(page, art, 'bearbeiten-pruefen');
    await page.getByRole('link', { name: 'Zutaten ändern' }).click();
    await pruefe(page, art, 'bearbeiten-mixer');
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await oeffne(page, '#/meine-shakes');
    await page.locator('.shake-card__name', { hasText: 'Bananen-Frühstück' }).click();
    await oeffne(page, '#/meine-shakes');
    await pruefe(page, art, 'meine-shakes');
    await oeffne(page, '#/favoriten');
    await expect(page.locator('.shake-card')).toBeVisible();
    await pruefe(page, art, 'favoriten');

    await oeffne(page, '#/mixer');
    await mixe(page, 'Banane');
    await page.getByRole('button', { name: 'Weiter' }).click();
    const vorschau = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Aus Galerie wählen' }).click();
    await (await vorschau).setFiles(TESTFOTO);
    await expect(page.getByRole('img', { name: 'Vorschau deines Fotos' })).toBeVisible();
    await pruefe(page, art, 'pruefen');
  });

  test(`200 % (${art}): erster Start`, async ({ page }) => {
    await grosseSchrift(page, art);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Willkommen!' })).toBeVisible();
    await pruefe(page, art, 'willkommen');
    await page.getByRole('button', { name: 'Überspringen' }).click();
    await page.reload();
    await oeffne(page, '#/info');
    await pruefe(page, art, 'installieren-info');
  });
}

test('200 %: große Überschriften wachsen auf das Doppelte', async ({ page, browser }) => {
  const groessen = (seite: Page) =>
    seite.locator('h1, h2, .brand').evaluateAll((liste) => liste.map((element) => parseFloat(getComputedStyle(element).fontSize)));
  const gross = await (await browser.newContext({ viewport: { width: 320, height: 640 }, baseURL: 'http://localhost:4317' })).newPage();
  await grosseSchrift(gross, 'browser');
  for (const hash of ['#/', '#/favoriten', '#/info', '#/mixer', '#/rezept/dattel-zimt-shake']) {
    await starte(page, hash);
    await starte(gross, hash);
    const normal = await groessen(page);
    expect(await groessen(gross), hash).toEqual(normal.map((wert) => wert * 2));
  }
  await gross.context().close();
});
