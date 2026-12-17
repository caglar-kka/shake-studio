/** Teilen: Vorschau, Teilen-Menü, Kopieren, Abbrechen; Rezepte und eigene Shakes; 320 px und 200 % Schrift. */
import { expect, test, type Page } from '@playwright/test';
import { speichereShake, starte } from './helfer';
import { grosseSchrift, maengel, skaliere, type Art } from './schrift';

type Fenster = { __geteilt?: { title: string; text: string }[] };

/** Das Gerät bietet das Teilen-Menü an; es merkt sich, was geteilt wurde. */
async function mitTeilenMenue(page: Page, verhalten: 'ok' | 'abbruch' | 'fehler' = 'ok'): Promise<void> {
  await page.addInitScript((art) => {
    const fenster = window as unknown as Fenster;
    fenster.__geteilt = [];
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (daten: { title: string; text: string }) => {
        if (art === 'abbruch') throw new DOMException('zu', 'AbortError');
        if (art === 'fehler') throw new Error('kaputt');
        fenster.__geteilt!.push(daten);
      },
    });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
  }, verhalten);
}

async function ohneTeilenMenue(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined });
  });
}

const dialog = (page: Page) => page.locator('dialog[data-teilen]');
const vorschau = (page: Page) => dialog(page).getByRole('textbox', { name: 'Text zum Teilen' });

test('Rezept: Vorschau zeigt genau den geteilten Text, mit den gewählten Portionen', async ({ page }) => {
  await mitTeilenMenue(page);
  await starte(page, '#/rezept/dattel-zimt-shake');
  await page.getByRole('button', { name: 'Portion erhöhen' }).click();
  await page.locator('[data-teilen-knopf]').click();
  await expect(dialog(page)).toBeVisible();
  const text = await vorschau(page).inputValue();
  expect(text).toContain('Dattel-Zimt-Shake');
  expect(text).toContain('Zutaten für 2 Portionen');
  expect(text).not.toContain('Portionen: ');
  expect(text).toContain('Prüfe die Packungen.');
  expect(text).toContain('Shakes ergänzen die normalen Mahlzeiten. Sie ersetzen sie nicht.');
  expect(text).toContain('Hinweis zu Zimt');
  expect(text).toContain('Unbekannt bedeutet nicht frei.');

  await dialog(page).getByRole('button', { name: 'Teilen' }).click();
  await expect(dialog(page)).toBeHidden();
  const geteilt = await page.evaluate(() => (window as unknown as Fenster).__geteilt);
  expect(geteilt).toEqual([{ title: 'Dattel-Zimt-Shake', text }]);
  // Fokus kehrt zum Knopf zurück.
  await expect(page.locator('[data-teilen-knopf]')).toBeFocused();
});

test('Rezept: Abbrechen und Esc schließen, ohne etwas zu teilen; abgebrochenes Teilen-Menü meldet keinen Fehler', async ({ page }) => {
  await mitTeilenMenue(page, 'abbruch');
  await starte(page, '#/rezept/dattel-zimt-shake');
  await page.locator('[data-teilen-knopf]').click();
  await dialog(page).getByRole('button', { name: 'Abbrechen' }).click();
  await expect(dialog(page)).toBeHidden();
  await page.locator('[data-teilen-knopf]').click();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await page.locator('[data-teilen-knopf]').click();
  await dialog(page).getByRole('button', { name: 'Teilen' }).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).locator('[data-teilen-meldung]')).toHaveText('');
});

test('Teilen-Menü schlägt fehl: verständliche Meldung, Kopieren bleibt möglich', async ({ page }) => {
  await mitTeilenMenue(page, 'fehler');
  await starte(page, '#/rezept/dattel-zimt-shake');
  await page.locator('[data-teilen-knopf]').click();
  await dialog(page).getByRole('button', { name: 'Teilen' }).click();
  await expect(dialog(page).locator('[data-teilen-meldung]')).toHaveText('Teilen hat nicht geklappt. Du kannst den Text kopieren.');
  await expect(dialog(page).getByRole('button', { name: 'Kopieren' })).toBeVisible();
});

test('ohne Teilen-Funktion gibt es nur Kopieren; der Text landet in der Zwischenablage', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ohneTeilenMenue(page);
  await starte(page, '#/rezept/dattel-zimt-shake');
  await page.locator('[data-teilen-knopf]').click();
  await expect(dialog(page).getByRole('button', { name: 'Teilen' })).toHaveCount(0);
  await dialog(page).getByRole('button', { name: 'Kopieren' }).click();
  await expect(dialog(page).locator('[data-teilen-meldung]')).toHaveText('Der Text ist kopiert.');
  // Windows hängt in der Zwischenablage Wagenrückläufe an die Zeilenumbrüche an.
  const kopiert = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');
  expect(kopiert).toBe(await vorschau(page).inputValue());
});

test('Eigener Shake: Name, Zutaten und Hinweise; nie Anzeigename, Foto, Favoriten oder Allergenfilter', async ({ page }) => {
  await mitTeilenMenue(page);
  await starte(page);
  await page.evaluate(() => {
    localStorage.setItem('shake-studio:daten', JSON.stringify({ schemaVersion: 1, favorites: [], name: 'Zorro Geheimname', welcomed: true }));
    localStorage.setItem('shake-studio:allergenfilter', JSON.stringify({ schemaVersion: 1, gruppen: ['erdnuesse'] }));
  });
  await speichereShake(page, 'Bananen-Frühstück', 'Banane', 'Haferflocken');
  await page.goto('/#/meine-shakes');
  await page.locator('.shake-card__name', { hasText: 'Bananen-Frühstück' }).click();
  await page.getByRole('button', { name: /zu Favoriten/ }).click();
  await page.locator('[data-teilen-knopf]').click();
  const text = await vorschau(page).inputValue();
  expect(text.startsWith('Bananen-Frühstück\nZutaten für 1 Portion')).toBe(true);
  expect(text).toContain('Banane');
  expect(text).toContain('Haferflocken');
  expect(text).toContain('Hafer (glutenhaltiges Getreide)');
  expect(text).toMatch(/Unbekannt: /);
  expect(text).not.toMatch(/Zorro|Geheimname|Favorit|Allergenfilter|Foto/);
});

test('Eigene Zutat wird als „Eigene Angabe, nicht aus der App“ gekennzeichnet; unbekannte Werte stehen nie als 0', async ({ page }) => {
  await starte(page, '#/mixer');
  await page.getByRole('searchbox', { name: 'Zutat suchen' }).fill('Drachenfrucht');
  await page.locator('[data-eigen-anlegen]').click();
  await page.getByLabel('Energie (kcal)').fill('60');
  await page.getByRole('button', { name: 'Ja, als eigene Zutat anlegen' }).click();
  // Die neu angelegte Zutat ist im Mixer schon ausgewählt.
  await speichereShake(page, 'Drachen-Shake');
  await page.goto('/#/meine-shakes');
  await page.locator('.shake-card__name', { hasText: 'Drachen-Shake' }).click();
  await page.locator('[data-teilen-knopf]').click();
  const text = await vorschau(page).inputValue();
  expect(text).toContain('Drachenfrucht (Eigene Angabe, nicht aus der App)');
  expect(text).toContain('Eiweiß: keine Angabe');
  expect(text).not.toMatch(/: (ca\. |mind\. )?0 g/);
});

for (const art of ['browser', 'text'] as const satisfies Art[]) {
  test.describe(`320 px, 200 % (${art})`, () => {
    test.use({ viewport: { width: 320, height: 640 } });
    test.setTimeout(120_000);

    for (const [name, mitMenue] of [['mit-teilen', true], ['nur-kopieren', false]] as const) {
      test(`Vorschau ${name}`, async ({ page }) => {
        await grosseSchrift(page, art);
        if (mitMenue) await mitTeilenMenue(page);
        else await ohneTeilenMenue(page);
        await starte(page, '#/rezept/dattel-zimt-shake');
        await page.locator('[data-teilen-knopf]').scrollIntoViewIfNeeded();
        await page.locator('[data-teilen-knopf]').click();
        await expect(dialog(page)).toBeVisible();
        await skaliere(page, art);
        await page.screenshot({ path: `test-results/teilen/vorschau-${name}-${art}.png` });
        expect(await maengel(page), `${art} ${name}`).toEqual([]);
        // Alle Knöpfe bleiben im Fenster erreichbar (Dialog scrollt).
        const abbrechen = dialog(page).getByRole('button', { name: 'Abbrechen' });
        await abbrechen.scrollIntoViewIfNeeded();
        await expect(abbrechen).toBeInViewport();
      });
    }
  });
}

test('Ansichten bei 360 px: Rezept und eigener Shake mit Teilen-Knopf', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await mitTeilenMenue(page);
  await starte(page, '#/rezept/dattel-zimt-shake');
  await page.locator('[data-teilen-knopf]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/teilen/rezept-360.png' });
  expect(await maengel(page)).toEqual([]);
  await page.locator('[data-teilen-knopf]').click();
  await page.screenshot({ path: 'test-results/teilen/vorschau-360.png' });
  expect(await maengel(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await speichereShake(page, 'Bananen-Frühstück', 'Banane', 'Haferflocken');
  await page.goto('/#/meine-shakes');
  await page.locator('.shake-card__name', { hasText: 'Bananen-Frühstück' }).click();
  await page.locator('[data-teilen-knopf]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/teilen/shake-360.png' });
  expect(await maengel(page)).toEqual([]);
});
