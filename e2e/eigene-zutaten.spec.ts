/** Zutatensuche mit „Meintest du …?“ und eigene Zutaten: anlegen, Duplikate, Allergenfilter, Löschen. */
import { expect, test, type Page } from '@playwright/test';
import { gespeicherteShakes, speichereShake, starte } from './helfer';

const eigene = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('shake-studio:eigene-zutaten') ?? '{"zutaten":[]}').zutaten as { id: string; name: string }[]);

test('Tippfehler fragt nach, statt still zu übernehmen', async ({ page }) => {
  await starte(page, '#/mixer');
  const suche = page.getByRole('searchbox', { name: 'Zutat suchen' });
  await suche.fill('Bannane');
  await expect(page.getByText('Meintest du:')).toBeVisible();
  await page.locator('[data-meintest="banane"]').click();
  await expect(suche).toHaveValue('Banane (ohne Schale)');
  await expect(page.locator('.mixer-treffer .kachel', { hasText: 'Banane' }).first()).toBeVisible();
});

test('Unbekanntes wird erst nach ausdrücklicher Bestätigung angelegt', async ({ page }) => {
  await starte(page, '#/mixer');
  await page.getByRole('searchbox', { name: 'Zutat suchen' }).fill('Drachenfrucht');
  await page.locator('[data-eigen-anlegen]').click();
  await expect(page.getByText('„Drachenfrucht“ steht nicht in der Zutatenliste.')).toBeVisible();
  // Noch nichts angelegt.
  expect(await eigene(page)).toEqual([]);
  await page.getByLabel('Energie (kcal)').fill('52,5');
  await page.getByLabel('Milch', { exact: false }).first().check();
  await page.getByRole('button', { name: 'Ja, als eigene Zutat anlegen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Mixer' })).toBeVisible();
  expect(await eigene(page)).toHaveLength(1);

  // Die neu angelegte Zutat ist gleich im Mixer ausgewählt.
  const id = (await eigene(page))[0]!.id;
  await expect(page.locator(`[data-chip="${id}"]`)).toHaveCount(1);
  await expect(page.locator(`[data-chip="${id}"]`)).toContainText('Drachenfrucht');
});

test('Vorhandener Name: übernehmen oder ausdrücklich trotzdem anlegen', async ({ page }) => {
  await starte(page, '#/zutaten/neu');
  await page.getByLabel('Name', { exact: true }).fill('Bannane');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ähnliche Zutat vorhanden' })).toBeVisible();
  expect(await eigene(page)).toEqual([]);
  await page.locator('[data-trotzdem]').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Eigene Zutaten' })).toBeVisible();
  expect(await eigene(page)).toHaveLength(1);

  // Dieselbe vorhandene Zutat übernehmen: kommt in den Mixer, nichts wird angelegt.
  await page.goto('/#/zutaten/neu');
  await page.getByLabel('Name', { exact: true }).fill('Mango');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await page.locator('[data-vorhanden-nutzen="mango"]').click();
  await expect(page.locator('[data-chip="mango"]')).toContainText('Mango');
  expect(await eigene(page)).toHaveLength(1);
});

test('Jeder Allergenfilter blendet eine eigene Zutat aus', async ({ page }) => {
  await starte(page, '#/zutaten/neu');
  await page.getByLabel('Name', { exact: true }).fill('Teigmasse');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Eigene Zutaten' })).toBeVisible();
  await page.goto('/#/mixer');
  const suche = page.getByRole('searchbox', { name: 'Zutat suchen' });
  await suche.fill('Teigmasse');
  await expect(page.locator('.mixer-treffer .kachel', { hasText: 'Teigmasse' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Allergene' }).click();
  await page.locator('input[data-group="sesam"]').check();
  await page.getByRole('button', { name: 'Fertig' }).click();
  await expect(page.locator('.mixer-treffer .kachel', { hasText: 'Teigmasse' })).toHaveCount(0);
});

test('Löschen einer benutzten Zutat lässt die Shakes unverändert', async ({ page }) => {
  await starte(page, '#/zutaten/neu');
  await page.getByLabel('Name', { exact: true }).fill('Teigmasse');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await speichereShake(page, 'Mit Teig', 'Teigmasse', 'Banane');
  const vorher = await gespeicherteShakes(page);
  expect(vorher[0]?.ingredients).toHaveLength(2);

  await page.goto('/#/zutaten');
  await page.locator('[data-eigen-loeschen]').click();
  await expect(page.getByText('Sie wird in einem gespeicherten Shake benutzt.')).toBeVisible();
  await page.getByRole('button', { name: 'Ja, löschen' }).click();
  await expect(page.getByText('Noch keine eigenen Zutaten.')).toBeVisible();
  expect(await gespeicherteShakes(page)).toEqual(vorher);
});
