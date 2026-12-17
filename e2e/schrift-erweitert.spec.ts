/**
 * 200 % Schrift und 320 px Breite, zweite Runde: Ideen, Vorlieben, eigene Zutaten, offene Vorschlagslisten,
 * große Überschriften in allen Ansichten und der lange Shake-Name. Gemessen wird mit e2e/schrift.ts.
 */
import { expect, test, type Page } from '@playwright/test';
import { gespeicherteShakes, mixe, starte } from './helfer';
import { grosseSchrift, maengel, skaliere, type Art } from './schrift';

test.use({ viewport: { width: 320, height: 640 } });
test.setTimeout(180_000);

const LANGER_NAME = 'ÄpfelÖlÜberäöüßGrünkohlMüsliXY';

async function pruefe(page: Page, art: Art, ansicht: string): Promise<void> {
  await skaliere(page, art);
  await page.screenshot({ path: `test-results/schrift/${art}-${ansicht}.png`, fullPage: true });
  const funde = await maengel(page);
  const streng = art === 'normal' ? funde.filter((fund) => /ragt|breiter|abgeschnitten/.test(fund)) : funde;
  expect.soft(streng, `${art}: ${ansicht}`).toEqual([]);
}

async function oeffne(page: Page, hash: string): Promise<void> {
  await page.goto(`/${hash}`);
  await page.reload();
  await expect(page.locator('h1').first()).toBeVisible();
}

const VORLIEBEN = { schemaVersion: 1, magich: ['mango', 'banane'], nichtVorschlagen: ['honig', 'haferflocken'] };

for (const art of ['browser', 'text', 'normal'] as const) {
  test(`200 % (${art}): Ideen und Vorlieben`, async ({ page }) => {
    await grosseSchrift(page, art);
    await page.addInitScript((vorlieben) => {
      if (localStorage.getItem('shake-studio:vorlieben') === null) localStorage.setItem('shake-studio:vorlieben', JSON.stringify(vorlieben));
    }, VORLIEBEN);
    await starte(page, '#/ideen');
    await pruefe(page, art, 'ideen-geschmack');

    // Ergebnis mit Karten
    await page.locator('[data-richtung]').first().click();
    await page.locator('[data-ideen-zeigen]').click();
    await expect(page.locator('[data-idee]').first()).toBeVisible();
    await pruefe(page, art, 'ideen-ergebnis');

    // Nach Zutaten mit offener Vorschlagsliste und unbekannter Zutat
    await oeffne(page, '#/ideen');
    await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
    await page.getByLabel('Zutaten, getrennt durch Komma').fill('Mango, ba');
    await expect(page.locator('[data-vorschlaege="ideen"] [role="option"]').first()).toBeVisible();
    await pruefe(page, art, 'ideen-zutaten-vorschlaege');
    await page.getByLabel('Zutaten, getrennt durch Komma').fill('Teigmasse');
    await page.locator('[data-ideen-zeigen]').click();
    await expect(page.locator('[data-eigen-anlegen]')).toBeVisible();
    await pruefe(page, art, 'ideen-zutaten-unbekannt');

    await oeffne(page, '#/vorlieben');
    await pruefe(page, art, 'vorlieben');
    await page.locator('[data-vorlieben-feld="magich"]').fill('ho');
    await expect(page.locator('[data-vorschlaege] [role="option"]').first()).toBeVisible();
    await pruefe(page, art, 'vorlieben-vorschlaege');
  });

  test(`200 % (${art}): Mixer mit Vorschlägen, Startseite, eigene Zutaten`, async ({ page }) => {
    await grosseSchrift(page, art);
    await starte(page, '#/mixer');
    await page.getByRole('combobox', { name: 'Zutat suchen' }).fill('ba');
    await expect(page.locator('[data-vorschlaege="mixer"] [role="option"]').first()).toBeVisible();
    await pruefe(page, art, 'mixer-vorschlaege');
    await page.getByRole('combobox', { name: 'Zutat suchen' }).fill('Teigmasse');
    await pruefe(page, art, 'mixer-unbekannt');

    await oeffne(page, '#/');
    await page.getByRole('combobox', { name: 'Shake oder Zutat suchen' }).fill('ma');
    await expect(page.locator('[data-vorschlaege="start"] [role="option"]').first()).toBeVisible();
    await pruefe(page, art, 'start-vorschlaege');

    await oeffne(page, '#/zutaten');
    await pruefe(page, art, 'zutaten-leer');
    await oeffne(page, '#/zutaten/neu');
    await pruefe(page, art, 'zutaten-neu');
  });

  test(`200 % (${art}): langer Shake-Name`, async ({ page }) => {
    await grosseSchrift(page, art);
    await starte(page, '#/mixer');
    await mixe(page, 'Banane');
    await page.getByRole('button', { name: 'Weiter' }).click();
    const feld = page.getByLabel('Name deines Shakes');
    await feld.pressSequentially(LANGER_NAME);
    await expect(feld).toHaveValue(LANGER_NAME);
    await skaliere(page, art);
    // Vollständig lesbar: nichts ist im Feld nach unten oder zur Seite weggeschnitten, es gibt keinen Bildlauf im Feld.
    const sicht = await feld.evaluate((element: HTMLTextAreaElement) => ({
      hoch: element.scrollHeight - element.clientHeight,
      breit: element.scrollWidth - element.clientWidth,
    }));
    expect(sicht.hoch, `${art}: Feld zu niedrig`).toBeLessThanOrEqual(1);
    expect(sicht.breit, `${art}: Feld zu schmal`).toBeLessThanOrEqual(1);
    await pruefe(page, art, 'name-lang');

    // Verlustfrei bearbeitbar: in der Mitte ändern, Schreibmarke bleibt dort.
    // Strg+Pos1: Anfang des ganzen Namens (Pos1 allein ginge nur zum Anfang der Zeile, der Name bricht um).
    await feld.press('Control+Home');
    for (let i = 0; i < 10; i += 1) await feld.press('ArrowRight');
    await feld.press('Backspace');
    await feld.pressSequentially('Ö');
    const erwartet = `${LANGER_NAME.slice(0, 9)}Ö${LANGER_NAME.slice(10)}`;
    await expect(feld).toHaveValue(erwartet);
    expect(await feld.evaluate((element: HTMLTextAreaElement) => element.selectionStart)).toBe(10);
    // Die Eingabetaste speichert, sie fügt keinen Zeilenumbruch in den Namen ein.
    await feld.press('Enter');
    await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();
    expect((await gespeicherteShakes(page)).map((shake) => shake.name)).toEqual([erwartet]);
  });
}

test('Kopie einer Kopie mit langem Namen hat nie denselben Namen', async ({ page }) => {
  await starte(page, '#/mixer');
  await mixe(page, 'Banane');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByLabel('Name deines Shakes').fill(LANGER_NAME);
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();
  for (let runde = 0; runde < 3; runde += 1) {
    await page.goto('/#/meine-shakes');
    // Immer die zuletzt gespeicherte Kopie kopieren (die Liste ist nach Speicherreihenfolge in gespeicherteShakes).
    const zuletzt = (await gespeicherteShakes(page)).at(-1)!.name;
    await page.locator('.shake-card', { has: page.getByText(zuletzt, { exact: true }) }).click();
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await page.getByRole('button', { name: 'Als Kopie speichern' }).click();
    await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();
  }
  const namen = (await gespeicherteShakes(page)).map((shake) => shake.name);
  expect(namen).toHaveLength(4);
  expect(new Set(namen).size).toBe(4);
  for (const name of namen) expect(Array.from(name).length).toBeLessThanOrEqual(30);
});

test('200 %: Überschriften aller Ansichten wachsen auf das Doppelte (h1, h2, h3)', async ({ page, browser }) => {
  const groessen = (seite: Page) =>
    seite.locator('h1, h2, h3, .brand').evaluateAll((liste) => liste.map((element) => `${element.tagName}:${parseFloat(getComputedStyle(element).fontSize)}`));
  const gross = await (await browser.newContext({ viewport: { width: 320, height: 640 }, baseURL: 'http://localhost:4317' })).newPage();
  await grosseSchrift(gross, 'browser');
  for (const seite of [page, gross]) {
    await seite.addInitScript((vorlieben) => {
      if (localStorage.getItem('shake-studio:vorlieben') === null) localStorage.setItem('shake-studio:vorlieben', JSON.stringify(vorlieben));
    }, VORLIEBEN);
  }
  const hashes = ['#/', '#/favoriten', '#/info', '#/mixer', '#/ideen', '#/vorlieben', '#/zutaten', '#/zutaten/neu', '#/meine-shakes', '#/rezept/dattel-zimt-shake', '#/impressum', '#/datenschutz'];
  for (const hash of hashes) {
    await starte(page, hash);
    await starte(gross, hash);
    const normal = await groessen(page);
    const erwartet = normal.map((eintrag) => {
      const [tag, wert] = eintrag.split(':');
      return `${tag}:${Number(wert) * 2}`;
    });
    expect(await groessen(gross), hash).toEqual(erwartet);
  }
  await gross.context().close();
});
