/**
 * Installation: Geräteauswahl, Knopf bei beforeinstallprompt, Anleitung ohne das Ereignis, abgebrochener Dialog,
 * erster Start mit „Später“, installierte App, 200 % Schrift und 320 px.
 */
import { expect, test, type Page } from '@playwright/test';
import { starte } from './helfer';
import { grosseSchrift, maengel, skaliere, type Art } from './schrift';

test.setTimeout(120_000);

const SAFARI_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const CHROME_WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const SAFARI_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const OHNE_TOUCH = { hasTouch: false, isMobile: false };

async function oeffneInstallation(page: Page): Promise<void> {
  await starte(page, '#/info');
  await page.getByText('App installieren', { exact: true }).first().click();
  await expect(page.getByRole('radiogroup', { name: 'Gerät wählen' })).toBeVisible();
}

/** Wählt ein Gerät über seine Beschriftung (das Optionsfeld selbst ist unsichtbar, die Beschriftung ist die Fläche zum Tippen). */
async function waehle(page: Page, geraet: string): Promise<void> {
  await page.getByText(geraet, { exact: true }).click();
  await expect(page.getByRole('radio', { name: geraet })).toBeChecked();
}

/** Schickt das Ereignis der Chromium-Browser an die Seite. `ergebnis`: was der Dialog meldet. */
async function bieteAn(page: Page, ergebnis: 'accepted' | 'dismissed'): Promise<void> {
  await page.evaluate((outcome) => {
    const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
    let benutzt = false;
    (window as unknown as { __versuche: number }).__versuche = 0;
    event.prompt = async () => {
      (window as unknown as { __versuche: number }).__versuche += 1;
      if (benutzt) throw new DOMException('schon benutzt', 'InvalidStateError');
      benutzt = true;
    };
    event.userChoice = Promise.resolve({ outcome });
    window.dispatchEvent(event);
  }, ergebnis);
}

test('Gerät wird vorausgewählt: iPhone mit Safari', async ({ browser }) => {
  const kontext = await browser.newContext({ userAgent: SAFARI_IPHONE, viewport: { width: 360, height: 740 }, baseURL: 'http://localhost:4317' });
  const page = await kontext.newPage();
  await oeffneInstallation(page);
  await expect(page.getByRole('radio', { name: 'iPhone / iPad' })).toBeChecked();
  await expect(page.getByText('Zum Home-Bildschirm')).toBeVisible();
  await expect(page.getByText('Als Web-App öffnen')).toBeVisible();
  await kontext.close();
});

test('Fünf Geräte, per Tastatur wählbar, die Anleitung wechselt mit', async ({ browser }) => {
  const kontext = await browser.newContext({ userAgent: CHROME_WINDOWS, viewport: { width: 360, height: 740 }, baseURL: 'http://localhost:4317', ...OHNE_TOUCH });
  const page = await kontext.newPage();
  await oeffneInstallation(page);
  const gruppe = page.getByRole('radiogroup', { name: 'Gerät wählen' });
  await expect(gruppe.getByRole('radio')).toHaveCount(5);
  await expect(page.getByRole('radio', { name: 'Windows / Linux / Chromebook' })).toBeChecked();
  await expect(page.getByText('Installieren-Symbol').first()).toBeVisible();
  await page.getByRole('radio', { name: 'Windows / Linux / Chromebook' }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Mac' })).toBeChecked();
  await expect(page.getByText('Zum Dock hinzufügen')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Anderer Browser' })).toBeChecked();
  await expect(page.getByText('wissen wir nicht')).toBeVisible();
  await expect(page.getByText('Daten sichern').first()).toBeVisible();
  // Nur der Bereich des gewählten Geräts ist zu sehen.
  await expect(page.getByText('Zum Dock hinzufügen')).toBeHidden();
  await kontext.close();
});

test('Mac mit Safari: Mac vorausgewählt', async ({ browser }) => {
  const kontext = await browser.newContext({ userAgent: SAFARI_MAC, viewport: { width: 360, height: 740 }, baseURL: 'http://localhost:4317', ...OHNE_TOUCH });
  const page = await kontext.newPage();
  await oeffneInstallation(page);
  await expect(page.getByRole('radio', { name: 'Mac' })).toBeChecked();
  await kontext.close();
});

test('Ohne beforeinstallprompt: kein Knopf, die Anleitung steht da', async ({ page }) => {
  await oeffneInstallation(page);
  await expect(page.getByRole('button', { name: 'App installieren' })).toHaveCount(0);
  await expect(page.locator('.install-step:visible').first()).toBeVisible();
});

test('Mit beforeinstallprompt erscheint der Knopf auf jedem Gerät; Abbruch bleibt ohne Fehler, der Knopf bleibt', async ({ page }) => {
  await oeffneInstallation(page);
  await bieteAn(page, 'dismissed');
  const knopf = page.getByRole('button', { name: 'App installieren' });
  await expect(knopf).toBeVisible();
  // Auch beim Wechsel des Geräts bleibt der Knopf da.
  await waehle(page, 'Mac');
  await expect(knopf).toBeVisible();
  await knopf.click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __versuche: number }).__versuche)).toBe(1);
  await expect(knopf).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  // Zweiter Versuch mit demselben Ereignis: Der Browser lässt es nicht zu, die App sagt es ruhig und bleibt nutzbar.
  await knopf.click();
  await expect(page.getByText('lässt sich gerade nicht noch einmal öffnen')).toBeVisible();
  await expect(knopf).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('link', { name: 'Rezepte' }).click();
  await expect(page.locator('h1').first()).toBeVisible();
});

test('Installiert (appinstalled): der Knopf verschwindet', async ({ page }) => {
  await oeffneInstallation(page);
  await bieteAn(page, 'accepted');
  await expect(page.getByRole('button', { name: 'App installieren' })).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(page.getByRole('button', { name: 'App installieren' })).toHaveCount(0);
});

test('Erster Start: „Später“ überspringt, danach nie wieder eine Erinnerung', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Willkommen!' })).toBeVisible();
  await page.getByRole('button', { name: 'Überspringen' }).click();
  await expect(page.getByRole('heading', { name: 'App installieren' })).toBeVisible();
  await page.getByRole('button', { name: 'Später' }).click();
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'App installieren' })).toHaveCount(0);
  for (const hash of ['#/', '#/mixer', '#/ideen', '#/favoriten']) {
    await page.goto(`/${hash}`);
    await page.reload();
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'App installieren' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'App installieren' })).toHaveCount(0);
  }
});

test('Installierte App: kein Installationsschritt, Info zeigt nur den Satz', async ({ page }) => {
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query: string) =>
      query.includes('display-mode: standalone')
        ? ({ matches: true, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false } as MediaQueryList)
        : original(query);
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Willkommen!' })).toBeVisible();
  await page.getByRole('button', { name: 'Überspringen' }).click();
  // Gleich zur Startseite, ohne Installationsschritt.
  await expect(page.getByRole('heading', { name: 'App installieren' })).toHaveCount(0);
  await page.goto('/#/info');
  await page.reload();
  await expect(page.getByText('Du nutzt die App bereits als App.')).toBeVisible();
  await expect(page.getByRole('radiogroup')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'App installieren' })).toHaveCount(0);
  // Auch ein Ereignis des Browsers ändert daran nichts.
  await bieteAn(page, 'accepted');
  await expect(page.getByRole('button', { name: 'App installieren' })).toHaveCount(0);
});

test('Info: „Über Shake-Studio“ ist immer sichtbarer Text mit Name und Version, ohne ©', async ({ page }) => {
  await starte(page, '#/info');
  const bereich = page.locator('[data-ueber]');
  await expect(bereich).toBeVisible();
  await expect(bereich.getByRole('heading', { name: 'Über Shake-Studio' })).toBeVisible();
  await expect(bereich).toContainText('Version 0.');
  // Der Name stammt aus e2e/anbieter-beispiel.txt (erfunden), siehe playwright.config.ts.
  await expect(bereich).toContainText('Konzept und Entwicklung: Max Beispiel');
  await expect(bereich.locator('details, summary, button, a')).toHaveCount(0);
  await expect(bereich).not.toContainText(/©|Alle Rechte|Erstveröffentlichung/);
});

for (const art of ['browser', 'text', 'normal'] as Art[]) {
  test(`200 % (${art}) bei 320 px: Installationsauswahl und Info mit „Über“-Bereich`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await grosseSchrift(page, art);
    await oeffneInstallation(page);
    for (const geraet of ['iPhone / iPad', 'Android', 'Windows / Linux / Chromebook', 'Mac', 'Anderer Browser']) {
      await waehle(page, geraet);
      await skaliere(page, art);
      expect(await maengel(page), `${art}: ${geraet}`).toEqual([]);
    }
    await bieteAn(page, 'dismissed');
    await skaliere(page, art);
    expect(await maengel(page), `${art}: mit Knopf`).toEqual([]);
    await page.screenshot({ path: `test-results/installation/auswahl-${art}.png`, fullPage: true });
    await starte(page, '#/info');
    await page.locator('h2', { hasText: 'Über Shake-Studio' }).scrollIntoViewIfNeeded();
    await skaliere(page, art);
    expect(await maengel(page), `${art}: Info`).toEqual([]);
    await page.screenshot({ path: `test-results/installation/info-${art}.png`, fullPage: true });
  });
}

