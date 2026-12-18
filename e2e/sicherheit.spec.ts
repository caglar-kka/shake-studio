/**
 * Sicherheit im echten Browser: Die Header aus public/_headers kommen an (vite preview setzt dieselben wie der Host),
 * die App läuft unter der Content Security Policy ohne einen einzigen Verstoß, es gehen weder online noch offline
 * Anfragen an fremde Adressen, und „Meine Daten löschen“ entfernt auch Vorlieben und Fotos.
 */
import { expect, test, type Page } from '@playwright/test';
import { mixe, speichereShake, starte, TESTFOTO } from './helfer';

const ADRESSEN = ['#/', '#/favoriten', '#/info', '#/mixer', '#/ideen', '#/vorlieben', '#/zutaten', '#/zutaten/neu', '#/meine-shakes', '#/rezept/dattel-zimt-shake'];

/** Merkt sich jeden Verstoß gegen die Content Security Policy und jede Anfrage. */
async function beobachte(page: Page): Promise<{ verstoesse: string[]; anfragen: string[]; fehlgeschlagen: string[] }> {
  const stand = { verstoesse: [] as string[], anfragen: [] as string[], fehlgeschlagen: [] as string[] };
  await page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      (window as unknown as { __csp: string[] }).__csp.push(`${event.violatedDirective}: ${event.blockedURI}`);
    });
  });
  page.on('request', (request) => stand.anfragen.push(request.url()));
  page.on('requestfailed', (request) => stand.fehlgeschlagen.push(request.url()));
  page.on('console', (nachricht) => {
    if (/Content Security Policy|Refused to/i.test(nachricht.text())) stand.verstoesse.push(nachricht.text());
  });
  return stand;
}

const gesammelt = (page: Page) => page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);
const fremd = (urls: string[], eigene: string) => urls.filter((url) => !url.startsWith('data:') && !url.startsWith('blob:') && new URL(url).origin !== eigene);

test('Das Manifest wird als application/manifest+json ausgeliefert, mit den Sicherheitsheadern', async ({ request }) => {
  const antwort = await request.get('/manifest.webmanifest');
  expect(antwort.status()).toBe(200);
  expect(antwort.headers()['content-type']).toMatch(/^application\/manifest\+json/);
  expect(antwort.headers()['content-security-policy']).toContain("default-src 'self'");
  expect(antwort.headers()['x-content-type-options']).toBe('nosniff');
});

test('Die Sicherheitsheader aus public/_headers kommen an', async ({ page }) => {
  const antwort = await page.goto('/');
  const header = antwort!.headers();
  const csp = header['content-security-policy'] ?? '';
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).not.toMatch(/unsafe-inline|unsafe-eval/);
  expect(header['x-content-type-options']).toBe('nosniff');
  expect(header['referrer-policy']).toBe('no-referrer');
  expect(header['x-frame-options']).toBe('DENY');
  // Auch die Dateien der App und die Versionsdatei tragen sie.
  const version = await page.request.get('/version.json');
  expect(version.headers()['content-security-policy']).toBe(csp);
});

test('Alle Ansichten, Fotos und Sicherung laufen unter der Policy ohne Verstoß, ohne fremde Anfragen', async ({ page, baseURL }) => {
  const stand = await beobachte(page);
  await starte(page, '#/');
  for (const adresse of ADRESSEN) {
    await page.goto(`/${adresse}`);
    await expect(page.locator('h1').first()).toBeVisible();
  }
  // Mit Foto (blob:), Sicherung (blob:-Download) und Teilen.
  await speichereShake(page, 'Policy-Test', 'Banane');
  await page.goto('/#/meine-shakes');
  await page.locator('.shake-card__name', { hasText: 'Policy-Test' }).click();
  const auswahl = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Aus Galerie wählen' }).click();
  await (await auswahl).setFiles(TESTFOTO);
  await expect(page.getByText('Foto gespeichert.')).toBeVisible();
  await expect(page.locator('img.eigenfoto__bild')).toBeVisible();
  await page.goto('/#/info');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Daten sichern' }).click();
  await download;

  expect(await gesammelt(page)).toEqual([]);
  expect(stand.verstoesse).toEqual([]);
  expect(fremd(stand.anfragen, new URL(baseURL!).origin)).toEqual([]);
});

test('Offline: Die App läuft weiter und stellt keine Anfrage an fremde Adressen', async ({ page, context, baseURL }) => {
  const eigene = new URL(baseURL!).origin;
  const stand = await beobachte(page);
  await starte(page, '#/');
  // Warten, bis der Service Worker die App im Speicher hat.
  await page.evaluate(async () => {
    const registrierung = await navigator.serviceWorker.ready;
    if (!registrierung.active) throw new Error('Kein aktiver Service Worker');
  });
  await page.reload();
  await expect(page.locator('h1').first()).toBeVisible();
  const onlineAnfragen = stand.anfragen.length;
  expect(onlineAnfragen).toBeGreaterThan(0);
  expect(fremd(stand.anfragen, eigene)).toEqual([]);

  await context.setOffline(true);
  stand.anfragen.length = 0;
  stand.fehlgeschlagen.length = 0;
  await page.reload();
  await expect(page.locator('h1').first()).toBeVisible();
  for (const adresse of ADRESSEN) {
    await page.goto(`/${adresse}`);
    await expect(page.locator('h1').first()).toBeVisible();
  }
  await page.goto('/#/mixer');
  await mixe(page, 'Banane');
  // Nichts von fremden Adressen, auch nicht als gescheiterter Versuch. Die Versionsabfrage darf offline scheitern, die App läuft trotzdem.
  expect(fremd(stand.anfragen, eigene)).toEqual([]);
  expect(fremd(stand.fehlgeschlagen, eigene)).toEqual([]);
  expect(stand.verstoesse).toEqual([]);
  expect(await gesammelt(page)).toEqual([]);
  await context.setOffline(false);
});

test('„Meine Daten löschen“ entfernt Vorlieben, Shakes und Fotos', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('shake-studio:vorlieben') === null) {
      localStorage.setItem('shake-studio:vorlieben', JSON.stringify({ schemaVersion: 1, magich: ['mango'], nichtVorschlagen: ['honig'] }));
    }
  });
  await starte(page, '#/');
  await speichereShake(page, 'Löschprobe', 'Banane');
  await page.goto('/#/meine-shakes');
  await page.locator('.shake-card__name', { hasText: 'Löschprobe' }).click();
  const auswahl = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Aus Galerie wählen' }).click();
  await (await auswahl).setFiles(TESTFOTO);
  await expect(page.getByText('Foto gespeichert.')).toBeVisible();

  const fotoZahl = () =>
    page.evaluate(
      () =>
        new Promise<number>((resolve, reject) => {
          const open = indexedDB.open('shake-studio:fotos', 1);
          open.onupgradeneeded = () => open.result.createObjectStore('fotos');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const count = open.result.transaction('fotos').objectStore('fotos').count();
            count.onsuccess = () => {
              open.result.close();
              resolve(count.result);
            };
          };
        }),
    );
  const schluessel = () => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('shake-studio:')));
  expect(await fotoZahl()).toBe(1);
  expect(await schluessel()).toEqual(expect.arrayContaining(['shake-studio:vorlieben', 'shake-studio:shakes']));

  await page.goto('/#/info');
  await page.getByRole('button', { name: 'Meine Daten löschen' }).click();
  await page.getByRole('button', { name: 'Ja, alles löschen' }).click();
  await expect(page.getByText('Alle Daten dieser App wurden gelöscht.')).toBeVisible();

  expect(await fotoZahl()).toBe(0);
  const uebrig = await schluessel();
  expect(uebrig).not.toContain('shake-studio:vorlieben');
  expect(uebrig).not.toContain('shake-studio:shakes');
  expect(uebrig).not.toContain('shake-studio:eigene-zutaten');
});
