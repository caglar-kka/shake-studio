/**
 * Ideen: Das Freitextfeld („Nach Geschmack“) liegt nie teilweise hinter der festen Fußleiste mit Navigation,
 * weder beim Laden noch nach dem Fokussieren. Gemessen bei 360x740, bei 412x823 (Größe der Lighthouse-Messung)
 * und bei 200 % Schrift.
 */
import { expect, test, type Page } from '@playwright/test';
import { starte } from './helfer';
import { grosseSchrift, skaliere, type Art } from './schrift';

test.setTimeout(120_000);

/** Abstand des Feldes zur Fußleiste: teilweise verdeckt, ganz sichtbar oder ganz außerhalb des Bildschirms. */
async function lage(page: Page, auswahl: string): Promise<'verdeckt' | 'sichtbar' | 'unten' | 'oben'> {
  return page.evaluate((selector) => {
    const feld = document.querySelector(selector)!.getBoundingClientRect();
    const leiste = document.querySelector('.app-bottom')!.getBoundingClientRect();
    const hoehe = document.documentElement.clientHeight;
    const unterkante = Math.min(leiste.top, hoehe);
    if (feld.bottom <= 0) return 'oben';
    if (feld.top >= unterkante) return 'unten';
    return feld.top >= 0 && feld.bottom <= unterkante + 0.5 ? 'sichtbar' : 'verdeckt';
  }, auswahl);
}

const GROESSEN = [
  { breite: 360, hoehe: 740 },
  { breite: 412, hoehe: 823 },
];

const VORLIEBEN = { schemaVersion: 1, magich: ['mango', 'banane'], nichtVorschlagen: ['honig', 'haferflocken'] };
const FELD = '#ideen-wunsch';

for (const { breite, hoehe } of GROESSEN) {
  for (const art of ['normal', 'browser', 'text'] as Art[]) {
    for (const mitVorlieben of [false, true]) {
      test(`Ideen-Freitextfeld ${breite}x${hoehe} (${art}, ${mitVorlieben ? 'mit' : 'ohne'} Vorlieben): beim Laden nie halb verdeckt, nach dem Fokussieren ganz sichtbar`, async ({ page }) => {
        await page.setViewportSize({ width: breite, height: hoehe });
        await grosseSchrift(page, art);
        if (mitVorlieben) {
          await page.addInitScript((vorlieben) => {
            if (localStorage.getItem('shake-studio:vorlieben') === null) localStorage.setItem('shake-studio:vorlieben', JSON.stringify(vorlieben));
          }, VORLIEBEN);
        }
        await starte(page, '#/ideen');
        await expect(page.locator(FELD)).toHaveCount(1);
        // Beim Laden. Die Textskalierung wird hier erst nachträglich nachgestellt (e2e/schrift.ts); dann gibt es keinen neuen Ladevorgang, der prüfbar wäre.
        if (art !== 'text') {
          await expect.poll(() => lage(page, FELD), { message: 'beim Laden' }).not.toBe('verdeckt');
          await page.reload();
          await expect(page.locator('h1').first()).toBeVisible();
          await expect.poll(() => lage(page, FELD), { message: 'beim Neuladen' }).not.toBe('verdeckt');
        }
        await skaliere(page, art);
        await page.locator(FELD).focus();
        await expect.poll(() => lage(page, FELD), { message: 'nach dem Fokussieren' }).toBe('sichtbar');
        await page.locator(FELD).pressSequentially('schoko');
        expect(await lage(page, FELD), 'nach dem Tippen').toBe('sichtbar');
      });
    }
  }
}
