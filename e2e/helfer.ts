import { expect, type Page } from '@playwright/test';

/** Überspringt den ersten Start und öffnet die Ansicht. Spätere Änderungen bleiben erhalten. */
export async function starte(page: Page, hash = '#/'): Promise<void> {
  await page.addInitScript(() => {
    if (localStorage.getItem('shake-studio:daten') === null) {
      localStorage.setItem(
        'shake-studio:daten',
        JSON.stringify({ schemaVersion: 1, favorites: [], name: '', welcomed: true }),
      );
    }
  });
  await page.goto(`/${hash}`);
  await expect(page.locator('h1').first()).toBeVisible();
}

/** Ein vorhandenes Bild der App dient als „Foto vom Handy“. */
export const TESTFOTO = 'src/bilder/rezepte/start.jpg';

/** Tippt Zutaten im Mixer an, über die Suche, damit keine Kategorie offen sein muss. */
export async function mixe(page: Page, ...namen: string[]): Promise<void> {
  const suche = page.getByRole('searchbox', { name: 'Zutat suchen' });
  for (const name of namen) {
    await suche.fill(name);
    await page.locator('.mixer-treffer .kachel', { hasText: name }).first().click();
  }
  await suche.fill('');
}

/** Gespeicherte Shakes direkt aus dem Speicher des Browsers. */
export function gespeicherteShakes(page: Page): Promise<{ id: string; name: string; ingredients: { foodId: string; amount: number }[] }[]> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('shake-studio:shakes') ?? '{"shakes":[]}').shakes);
}

export async function speichereShake(page: Page, name: string, ...zutaten: string[]): Promise<void> {
  await page.goto('/#/mixer');
  await mixe(page, ...zutaten);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByLabel('Name deines Shakes').fill(name);
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();
}
