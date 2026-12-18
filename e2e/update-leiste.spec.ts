/**
 * Update-Leiste ganz oben. Eine „neue Version“ wird nachgestellt: Der Browser bekommt beim nächsten Prüfen
 * einen um einen Kommentar veränderten sw.js. Er installiert ihn, er wartet, und die App meldet es (wie bei einem echten Upload).
 * Alle Angaben in den Tests sind erfunden.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { mixe, starte } from './helfer';
import { grosseSchrift, maengel, skaliere, type Art } from './schrift';

test.setTimeout(120_000);

/**
 * Der Browser holt sw.js bei der Prüfung selbst; Playwright kann diese Anfrage nicht umleiten.
 * Darum wird die Datei im Build-Ordner wirklich verändert (wie bei einem Upload) und nach jedem Test zurückgesetzt.
 * Deshalb läuft diese Datei in einem eigenen Projekt nach allen anderen Tests und nacheinander (siehe playwright.config.ts).
 */
type Dateien = {
  readFileSync(pfad: string, kodierung: 'utf8'): string;
  writeFileSync(pfad: string, inhalt: string): void;
};
const SW_DATEI = 'dist/sw.js';
let urspruenglich: string | null = null;

async function dateien(): Promise<Dateien> {
  // Das Projekt hat keine Node-Typen; die Angabe als Ausdruck hält den Typprüfer heraus.
  return (await import('node:' + 'fs')) as unknown as Dateien;
}

/** Ab jetzt liefert der Host einen veränderten sw.js (= neue Version). */
async function neueVersionBereitstellen(): Promise<void> {
  const fs = await dateien();
  urspruenglich ??= fs.readFileSync(SW_DATEI, 'utf8');
  fs.writeFileSync(SW_DATEI, `${urspruenglich}\n// neue Version ${Date.now()}\n`);
}

test.describe.configure({ mode: 'serial' });
test.afterEach(async () => {
  if (urspruenglich !== null) (await dateien()).writeFileSync(SW_DATEI, urspruenglich);
});

/** Öffnet die App, wartet auf den aktiven Service Worker und stößt die Prüfung auf eine neue Version an. */
async function mitWartenderVersion(page: Page, _context: BrowserContext, hash = '#/'): Promise<void> {
  await starte(page, hash);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await neueVersionBereitstellen();
  await page.evaluate(async () => {
    const registrierung = await navigator.serviceWorker.ready;
    await registrierung.update();
  });
}

const leiste = (page: Page) => page.locator('.update-leiste--offen');

test('Die Leiste erscheint ganz oben, sperrt nichts und nimmt keinen Fokus', async ({ page, context }) => {
  const fremde: string[] = [];
  const eigene = 'http://localhost:4317';
  page.on('request', (anfrage) => {
    if (!anfrage.url().startsWith(eigene) && !anfrage.url().startsWith('blob:') && !anfrage.url().startsWith('data:')) fremde.push(anfrage.url());
  });
  await mitWartenderVersion(page, context);
  await expect(leiste(page)).toBeVisible();
  await expect(leiste(page).locator('[role="status"]')).toHaveText('Neue Version verfügbar');

  // Ganz oben, vor Kopfzeile und Überschrift; nichts liegt darunter oder wird überdeckt.
  const lage = await page.evaluate(() => {
    const rechteck = (selektor: string) => document.querySelector(selektor)!.getBoundingClientRect();
    const leiste = rechteck('.update-leiste--offen');
    const kopf = rechteck('.app-header');
    return { leisteOben: leiste.top, leisteUnten: leiste.bottom, kopfOben: kopf.top, hoehe: leiste.height };
  });
  expect(lage.leisteOben).toBeLessThanOrEqual(1);
  expect(lage.leisteUnten).toBeLessThanOrEqual(lage.kopfOben + 1);
  expect(lage.hoehe).toBeLessThan(160);
  await expect(page.locator('h1').first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Info' })).toBeVisible();
  await expect(page.getByRole('navigation')).toBeVisible();

  // Kein Dialog, kein Fokusraub: Der Fokus liegt nicht in der Leiste, und die App bleibt bedienbar.
  expect(await page.locator('dialog[open], [aria-modal="true"]').count()).toBe(0);
  expect(await page.evaluate(() => document.activeElement?.closest('.update-leiste') ?? null)).toBeNull();
  await page.getByRole('link', { name: 'Mixer' }).click();
  await expect(page.getByRole('combobox', { name: 'Zutat suchen' })).toBeVisible();

  // Beide Knöpfe sind mindestens 44 px hoch und breit.
  for (const name of ['Jetzt aktualisieren', 'Später']) {
    const kasten = await leiste(page).getByRole('button', { name }).boundingBox();
    expect(kasten!.height, name).toBeGreaterThanOrEqual(44);
    expect(kasten!.width, name).toBeGreaterThanOrEqual(44);
  }
  await page.screenshot({ path: 'test-results/update-leiste/oben.png' });
  // Keine neuen Anfragen an fremde Adressen.
  expect(fremde).toEqual([]);
});

test('„Später“ blendet die Leiste aus; nach dem nächsten Öffnen ist sie wieder da', async ({ page, context }) => {
  await mitWartenderVersion(page, context);
  await expect(leiste(page)).toBeVisible();
  await leiste(page).getByRole('button', { name: 'Später' }).click();
  await expect(leiste(page)).toHaveCount(0);
  // Die Höhe ist wieder weg: Der Inhalt rückt nach oben.
  expect(await page.evaluate(() => document.querySelector('.update-leiste')!.getBoundingClientRect().height)).toBe(0);
  // Nichts wird aktualisiert: Die neue Version wartet weiter.
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).waiting !== null)).toBe(true);

  await page.reload();
  await expect(leiste(page)).toBeVisible();
});

test('„Jetzt aktualisieren“ wendet die neue Version an, lädt neu und behält den Mixer-Entwurf', async ({ page, context }) => {
  await mitWartenderVersion(page, context, '#/mixer');
  await mixe(page, 'Banane', 'Honig');
  await expect(page.locator('.mixer-chip:visible')).toHaveCount(2);
  await expect(leiste(page)).toBeVisible();

  // Von selbst passiert nichts: Die neue Version wartet, bis jemand zustimmt.
  await page.waitForTimeout(500);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).waiting !== null)).toBe(true);

  await page.evaluate(() => ((window as unknown as { marke: boolean }).marke = true));
  await leiste(page).getByRole('button', { name: 'Jetzt aktualisieren' }).click();
  // Die Seite lädt neu: Die Marke ist weg, die Leiste ist weg, nichts wartet mehr.
  await page.waitForFunction(() => (window as unknown as { marke?: boolean }).marke === undefined, undefined, { timeout: 30_000 });
  await expect(page.locator('h1').first()).toBeVisible();
  await expect(leiste(page)).toHaveCount(0);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).waiting)).toBeNull();
  // Der Entwurf ist noch da.
  await expect(page.locator('.mixer-chip:visible')).toHaveText(['Banane (ohne Schale) · 50 g', 'Honig · 5 g']);
});

for (const art of ['normal', 'browser', 'text'] as const satisfies Art[]) {
  for (const breite of art === 'normal' ? [360] : [320]) {
    test(`${breite} px, Schrift ${art === 'normal' ? '100' : '200'} % (${art}): Leiste lesbar, nichts verdeckt oder abgeschnitten`, async ({ page, context }) => {
      await page.setViewportSize({ width: breite, height: 700 });
      await grosseSchrift(page, art);
      await mitWartenderVersion(page, context);
      await expect(leiste(page)).toBeVisible();
      await skaliere(page, art);

      expect(await maengel(page), art).toEqual([]);
      const lage = await page.evaluate(() => {
        const rechteck = (selektor: string) => document.querySelector(selektor)!.getBoundingClientRect();
        const leiste = rechteck('.update-leiste--offen');
        const kopf = rechteck('.app-header');
        const knoepfe = [...document.querySelectorAll('.update-leiste button')].map((knopf) => {
          const r = knopf.getBoundingClientRect();
          return { w: r.width, h: r.height, links: r.left, rechts: r.right };
        });
        return { leisteUnten: leiste.bottom, kopfOben: kopf.top, breite: document.documentElement.clientWidth, knoepfe };
      });
      // Die Leiste verdeckt die Kopfzeile nicht, ragt nicht seitlich hinaus, und die Knöpfe bleiben groß genug.
      expect(lage.leisteUnten).toBeLessThanOrEqual(lage.kopfOben + 1);
      expect(lage.knoepfe).toHaveLength(2);
      for (const knopf of lage.knoepfe) {
        expect(knopf.h).toBeGreaterThanOrEqual(44);
        expect(knopf.w).toBeGreaterThanOrEqual(44);
        expect(knopf.links).toBeGreaterThanOrEqual(0);
        expect(knopf.rechts).toBeLessThanOrEqual(lage.breite + 0.5);
      }
      await expect(page.locator('h1').first()).toBeVisible();
      await expect(page.getByRole('link', { name: 'Info' })).toBeVisible();
      await page.screenshot({ path: `test-results/update-leiste/${breite}-${art}.png` });
    });
  }
}
