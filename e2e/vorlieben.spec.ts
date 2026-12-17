/** Vorlieben: Bedienung, Wirkung auf die Ideen, Allergenfilter, Sicherung, Löschen, 320 px bei 200 % Schrift. */
import { expect, test, type Page } from '@playwright/test';
import { starte } from './helfer';
import { grosseSchrift, maengel, skaliere, type Art } from './schrift';

type Liste = 'magich' | 'nichtVorschlagen';

const gespeichert = (page: Page) =>
  page.evaluate(() => {
    const raw = localStorage.getItem('shake-studio:vorlieben');
    if (raw === null) return null;
    const { magich, nichtVorschlagen } = JSON.parse(raw) as { magich: string[]; nichtVorschlagen: string[] };
    return { magich, nichtVorschlagen };
  });
const liste = (page: Page, name: Liste) => page.locator(`[data-vorlieben-liste="${name}"]`);
const feld = (page: Page, name: Liste) => page.locator(`[data-vorlieben-feld="${name}"]`);
const meldung = (page: Page) => page.locator('[data-vorlieben-meldung]');

async function fuegeHinzu(page: Page, name: Liste, text: string): Promise<void> {
  await feld(page, name).fill(text);
  await liste(page, name).locator('[data-vorlieben-hinzufuegen]').click();
}

/** Setzt die Vorlieben vor dem Start, aber nur einmal: Spätere Änderungen im Test bleiben erhalten. */
const vorlieben = (page: Page, inhalt: string) =>
  page.addInitScript((wert) => {
    if (localStorage.getItem('shake-studio:vorlieben') === null && sessionStorage.getItem('vorlieben-gesetzt') === null) {
      localStorage.setItem('shake-studio:vorlieben', wert);
      sessionStorage.setItem('vorlieben-gesetzt', '1');
    }
  }, inhalt);

const zeigen = (page: Page) => page.locator('[data-ideen-zeigen]').click();
const karten = (page: Page) => page.locator('[data-idee]');

test('Aus „Ideen“ öffnen, Zutaten wählen („Meintest du“), einzeln entfernen, alles zurücksetzen', async ({ page }) => {
  await starte(page, '#/ideen');
  await expect(page.locator('[data-ideen-vorlieben]')).toHaveCount(0);
  await page.locator('[data-ideen-vorlieben-link]').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Vorlieben' })).toBeVisible();
  await expect(page.locator('[data-vorlieben-satz]')).toHaveText('Das sind Geschmacksvorlieben. Für Allergien nutze den Allergenfilter.');
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Ideen' })).toHaveAttribute('aria-current', 'page');

  // Tippfehler: erst nachfragen, nichts still übernehmen.
  await fuegeHinzu(page, 'magich', 'Bannane');
  await expect(liste(page, 'magich').locator('[data-vorlieben-klaeren]')).toContainText('Meintest du');
  expect(await gespeichert(page)).toBeNull();
  await liste(page, 'magich').locator('[data-waehlen="banane"]').click();
  await expect(liste(page, 'magich').locator('[data-vorlieben-zutat="banane"]')).toBeVisible();
  await expect(meldung(page)).toContainText('ist hinzugefügt');

  await fuegeHinzu(page, 'nichtVorschlagen', 'Honig');
  await expect(liste(page, 'nichtVorschlagen').locator('[data-vorlieben-zutat="honig"]')).toBeVisible();
  expect(await gespeichert(page)).toEqual({ magich: ['banane'], nichtVorschlagen: ['honig'] });

  // Eine Zutat steht nie in beiden Listen; es wird nichts verschoben.
  await fuegeHinzu(page, 'nichtVorschlagen', 'Banane (ohne Schale)');
  await expect(meldung(page)).toHaveText('„Banane (ohne Schale)“ steht schon unter „Mag ich besonders“. Entferne sie dort zuerst.');
  expect(await gespeichert(page)).toEqual({ magich: ['banane'], nichtVorschlagen: ['honig'] });
  // Dieselbe Zutat noch einmal in dieselbe Liste: freundlicher Hinweis, nichts doppelt.
  await fuegeHinzu(page, 'magich', 'Banane (ohne Schale)');
  await expect(meldung(page)).toHaveText('„Banane (ohne Schale)“ steht schon in dieser Liste.');
  expect(await gespeichert(page)).toEqual({ magich: ['banane'], nichtVorschlagen: ['honig'] });

  // Bleibt nach dem Neuladen.
  await page.reload();
  await expect(liste(page, 'magich').locator('[data-vorlieben-zutat="banane"]')).toBeVisible();

  await liste(page, 'magich').getByRole('button', { name: 'Banane (ohne Schale) aus der Liste entfernen' }).click();
  await expect(liste(page, 'magich').locator('[data-vorlieben-zutat]')).toHaveCount(0);
  expect(await gespeichert(page)).toEqual({ magich: [], nichtVorschlagen: ['honig'] });

  // Alles zurücksetzen fragt nach; Abbrechen ändert nichts.
  await page.locator('[data-vorlieben-zuruecksetzen]').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Abbrechen' }).click();
  expect(await gespeichert(page)).toEqual({ magich: [], nichtVorschlagen: ['honig'] });
  await page.locator('[data-vorlieben-zuruecksetzen]').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Ja, zurücksetzen' }).click();
  await expect(meldung(page)).toHaveText('Die Vorlieben sind zurückgesetzt.');
  expect(await gespeichert(page)).toBeNull();
  await expect(page.locator('[data-vorlieben-zutat]')).toHaveCount(0);
});

test('Zurück führt dorthin, woher man kam: Ideen oder Info', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.locator('[data-ideen-vorlieben-link]').click();
  await page.getByRole('link', { name: 'Zurück zu den Ideen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Ideen' })).toBeVisible();

  await page.goto('/#/info');
  await page.locator('[data-info-vorlieben]').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Vorlieben' })).toBeVisible();
  await page.getByRole('link', { name: 'Zurück zu Info' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Info' })).toBeVisible();
});

test('Direkt geöffnet führt „Zurück“ zu den Ideen', async ({ page }) => {
  await starte(page, '#/vorlieben');
  await page.getByRole('link', { name: 'Zurück zu den Ideen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Ideen' })).toBeVisible();
});

test('Unbekanntes und Allergenfilter: verständliche Meldung, nichts wird gespeichert', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('shake-studio:allergenfilter', JSON.stringify({ schemaVersion: 1, gruppen: ['milch'] })));
  await starte(page, '#/vorlieben');
  await fuegeHinzu(page, 'magich', 'Drachenfrucht');
  await expect(liste(page, 'magich').locator('[data-vorlieben-klaeren]')).toContainText('kennt die App nicht');
  await fuegeHinzu(page, 'magich', 'Vollmilch');
  await expect(liste(page, 'magich').locator('[data-vorlieben-klaeren]')).toContainText('wegen deines Allergenfilters ausgeblendet');
  expect(await gespeichert(page)).toBeNull();
  // Leere Eingabe tut nichts.
  await fuegeHinzu(page, 'magich', '   ');
  expect(await gespeichert(page)).toBeNull();
});

test('Eine Vorliebe, die der Filter jetzt trifft, bleibt eingetragen und gekennzeichnet; die Ideen zeigen nie Milch', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('shake-studio:vorlieben', JSON.stringify({ schemaVersion: 1, magich: ['vollmilch-3-5'], nichtVorschlagen: [] }));
    localStorage.setItem('shake-studio:allergenfilter', JSON.stringify({ schemaVersion: 1, gruppen: ['milch'] }));
  });
  await starte(page, '#/vorlieben');
  await expect(liste(page, 'magich').locator('[data-vorlieben-zutat="vollmilch-3-5"]')).toContainText('Wegen deines Allergenfilters gerade nicht in den Ideen.');
  await page.goto('/#/ideen');
  await page.locator('[data-richtung="cremig"]').click();
  await zeigen(page);
  await expect(page.locator('[data-idee-zutat="vollmilch-3-5"]')).toHaveCount(0);
  await expect(page.locator('[data-ideen-problem="alle-ausgeschlossen"]')).toBeVisible();
});

test('„Nicht vorschlagen“ kommt in keiner Idee vor, „Mag ich“ steht vorn, und Ideen zeigt, dass Vorlieben aktiv sind', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.locator('[data-richtung="fruchtig"]').click();
  await zeigen(page);
  await expect(karten(page)).toHaveCount(3);
  // Eine ergänzte Zutat der ersten Idee.
  const ergaenzt = await karten(page).first().locator('.ideen-zeile:has(.ideen-kommtdazu)').first().getAttribute('data-idee-zutat');
  expect(ergaenzt).not.toBeNull();

  await page.evaluate((id) => localStorage.setItem('shake-studio:vorlieben', JSON.stringify({ schemaVersion: 1, magich: [], nichtVorschlagen: [id] })), ergaenzt);
  await page.reload();
  await expect(page.locator('[data-ideen-vorlieben="aktiv"]')).toContainText('Vorlieben aktiv: 1 nicht vorschlagen');
  await page.locator('[data-richtung="fruchtig"]').click();
  await zeigen(page);
  await expect(karten(page).first()).toBeVisible();
  for (let seite = 0; seite < 12; seite += 1) {
    await expect(page.locator(`[data-idee-zutat="${ergaenzt}"]`)).toHaveCount(0);
    const weiter = page.locator('[data-ideen-weitere]');
    if ((await weiter.count()) === 0) break;
    await weiter.click();
  }

  // „Mag ich“: Die Zutat steht in der ersten Idee, die Reihenfolge ist bei jedem Aufruf gleich.
  await page.evaluate(() => localStorage.setItem('shake-studio:vorlieben', JSON.stringify({ schemaVersion: 1, magich: ['mango'], nichtVorschlagen: [] })));
  await page.reload();
  await page.locator('[data-richtung="fruchtig"]').click();
  await zeigen(page);
  await expect(karten(page).first().locator('[data-idee-zutat="mango"]')).toHaveCount(1);
  const eins = await karten(page).evaluateAll((alle) => alle.map((e) => e.getAttribute('data-idee')!));
  await page.reload();
  await page.locator('[data-richtung="fruchtig"]').click();
  await zeigen(page);
  expect(await karten(page).evaluateAll((alle) => alle.map((e) => e.getAttribute('data-idee')!))).toEqual(eins);
});

test('Unter „Nach Zutaten“ eine ausgeschlossene Zutat gewählt: verständliche Meldung, nichts wird geändert', async ({ page }) => {
  await vorlieben(page, JSON.stringify({ schemaVersion: 1, magich: [], nichtVorschlagen: ['banane'] }));
  await starte(page, '#/ideen');
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  await page.getByLabel('Zutaten, getrennt durch Komma').fill('Banane (ohne Schale)');
  await zeigen(page);
  await expect(page.locator('[data-ideen-problem="gewaehlt-nicht-vorschlagen"]')).toContainText(
    'Banane (ohne Schale) hast du gewählt und zugleich unter „Nicht vorschlagen“ eingetragen',
  );
  await expect(karten(page)).toHaveCount(0);
  await expect(page.locator('[data-ideen-gewaehlt]')).toContainText('Banane');
  expect(await gespeichert(page)).toEqual({ magich: [], nichtVorschlagen: ['banane'] });
});

test('Nicht lesbare Vorlieben: keine Ideen, Hinweis, und „Alles zurücksetzen“ räumt auf', async ({ page }) => {
  await vorlieben(page, '{kaputt');
  await starte(page, '#/ideen');
  await expect(page.locator('[data-ideen-vorlieben="defekt"]')).toBeVisible();
  await page.locator('[data-richtung="fruchtig"]').click();
  await zeigen(page);
  await expect(karten(page)).toHaveCount(0);
  await expect(page.locator('[data-ideen-problem="vorlieben-defekt"]')).toBeVisible();
  await page.locator('[data-ideen-vorlieben-link]').click();
  await expect(page.locator('[data-vorlieben-defekt]')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('shake-studio:vorlieben'))).toBe('{kaputt');
  await page.locator('[data-vorlieben-zuruecksetzen]').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Ja, zurücksetzen' }).click();
  await expect(meldung(page)).toHaveText('Die Vorlieben sind zurückgesetzt.');
  expect(await gespeichert(page)).toBeNull();
});

test('Sicherung enthält die Vorlieben, Wiederherstellen bringt sie zurück, „Meine Daten löschen“ entfernt sie', async ({ page }) => {
  await vorlieben(page, JSON.stringify({ schemaVersion: 1, magich: ['mango'], nichtVorschlagen: ['honig'] }));
  await starte(page, '#/info');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Daten sichern' }).click();
  const heruntergeladen = await download;
  const datei = (await heruntergeladen.path())!;
  let text = '';
  const strom = (await heruntergeladen.createReadStream()) as unknown as AsyncIterable<Uint8Array>;
  const leser = new TextDecoder();
  for await (const stueck of strom) text += leser.decode(stueck, { stream: true });
  const inhalt = JSON.parse(text) as Record<string, unknown>;
  expect(inhalt.version).toBe(6);
  expect(inhalt.vorlieben).toEqual({ magich: ['mango'], nichtVorschlagen: ['honig'] });

  await page.getByRole('button', { name: 'Meine Daten löschen' }).click();
  await page.getByRole('button', { name: 'Ja, alles löschen' }).click();
  await expect(page.getByText('Alle Daten dieser App wurden gelöscht.')).toBeVisible();
  expect(await gespeichert(page)).toBeNull();
  await page.goto('/#/ideen');
  await expect(page.locator('[data-ideen-vorlieben]')).toHaveCount(0);

  await page.goto('/#/info');
  const auswahl = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Daten wiederherstellen' }).click();
  await (await auswahl).setFiles(datei);
  await expect(page.getByRole('alertdialog')).toContainText('Deine Vorlieben für die Shake-Ideen werden ersetzt: 1 mag ich besonders, 1 nicht vorschlagen.');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Ja, ersetzen' }).click();
  await expect(page.getByText('Daten wiederhergestellt.')).toBeVisible();
  expect(await gespeichert(page)).toEqual({ magich: ['mango'], nichtVorschlagen: ['honig'] });
});

test('Ein zweiter Tab sieht Änderungen der Vorlieben sofort', async ({ page, context }) => {
  await starte(page, '#/ideen');
  const zweiter = await context.newPage();
  await starte(zweiter, '#/vorlieben');
  await fuegeHinzu(zweiter, 'magich', 'Mango');
  await expect(page.locator('[data-ideen-vorlieben="aktiv"]')).toContainText('1 mag ich besonders');
});

test('Rezepte und Mixer bleiben unverändert', async ({ page }) => {
  await vorlieben(page, JSON.stringify({ schemaVersion: 1, magich: [], nichtVorschlagen: ['banane', 'honig'] }));
  await starte(page, '#/');
  expect(await page.locator('a[href^="#/rezept/"]').count()).toBeGreaterThanOrEqual(12);
  await page.goto('/#/rezept/vanille-bananen-shake');
  await expect(page.locator('.ingredient-row__name', { hasText: 'Banane' })).toBeVisible();
  await page.goto('/#/mixer');
  await page.getByRole('searchbox', { name: 'Zutat suchen' }).fill('Banane');
  await expect(page.locator('.mixer-treffer .kachel', { hasText: 'Banane' }).first()).toBeVisible();
});

test('Tippflächen sind mindestens 44 px hoch', async ({ page }) => {
  await vorlieben(page, JSON.stringify({ schemaVersion: 1, magich: ['mango'], nichtVorschlagen: ['honig'] }));
  await starte(page, '#/vorlieben');
  const zuKlein = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main button, main a, main input[type="text"]')]
      .filter((e) => e.checkVisibility() && !e.closest('.visually-hidden'))
      .filter((e) => e.getBoundingClientRect().height < 43.5)
      .map((e) => `${e.tagName} ${(e.textContent ?? '').trim().slice(0, 30)} ${Math.round(e.getBoundingClientRect().height)}`),
  );
  expect(zuKlein).toEqual([]);
});

test.describe('320 px und 200 % Schrift', () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test.setTimeout(180_000);

  for (const art of ['browser', 'text', 'normal'] as const satisfies readonly Art[]) {
    test(`Vorlieben (${art})`, async ({ page }) => {
      await grosseSchrift(page, art);
      await vorlieben(page, JSON.stringify({ schemaVersion: 1, magich: ['mango', 'erdnussmus'], nichtVorschlagen: ['honig'] }));
      await starte(page, '#/ideen');
      const pruefe = async (name: string) => {
        await skaliere(page, art);
        await page.screenshot({ path: `test-results/vorlieben/${art}-${name}.png`, fullPage: true });
        const funde = await maengel(page);
        const streng = art === 'normal' ? funde.filter((fund) => /ragt|breiter|abgeschnitten/.test(fund)) : funde;
        expect.soft(streng, `${art}: ${name}`).toEqual([]);
      };
      await pruefe('ideen-mit-vorlieben');
      await page.goto('/#/vorlieben');
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: 'Vorlieben' })).toBeVisible();
      await pruefe('vorlieben');
      await fuegeHinzu(page, 'magich', 'Bannane');
      await expect(liste(page, 'magich').locator('[data-vorlieben-klaeren]')).toBeVisible();
      await pruefe('rueckfrage');
      await fuegeHinzu(page, 'nichtVorschlagen', 'Mango');
      await expect(meldung(page)).toContainText('steht schon unter „Mag ich besonders“');
      await pruefe('schon-in-anderer-liste');
      await page.locator('[data-vorlieben-zuruecksetzen]').click();
      await pruefe('zuruecksetzen-frage');
      await page.getByRole('alertdialog').getByRole('button', { name: 'Abbrechen' }).click();
      await page.goto('/#/info');
      await page.reload();
      await pruefe('info-mit-vorlieben');
    });
  }
});

test('Ansichten bei 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await vorlieben(page, JSON.stringify({ schemaVersion: 1, magich: ['mango'], nichtVorschlagen: ['honig'] }));
  await starte(page, '#/ideen');
  await page.screenshot({ path: 'test-results/vorlieben/360-ideen.png', fullPage: true });
  expect(await maengel(page)).toEqual([]);
  await page.goto('/#/vorlieben');
  await page.screenshot({ path: 'test-results/vorlieben/360-vorlieben.png', fullPage: true });
  expect(await maengel(page)).toEqual([]);
  await page.goto('/#/info');
  await page.screenshot({ path: 'test-results/vorlieben/360-info.png', fullPage: true });
  expect(await maengel(page)).toEqual([]);
});
