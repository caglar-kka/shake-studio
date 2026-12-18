/**
 * Manifest, Icons, Service Worker, Neuladen ohne Netz, keine fremden Anfragen und keine CSP-Verstöße mit der neuen Oberfläche.
 * Maskable-Icon: Alles Sichtbare liegt im Kreis der Sicherheitszone (Radius 40 % der Breite); Bilder der Zuschnitte entstehen zur Ansicht.
 */
import { expect, test, type Page } from '@playwright/test';
import { starte } from './helfer';

interface Eintrag {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

async function manifest(page: Page): Promise<{ icons: Eintrag[]; [schluessel: string]: unknown }> {
  const antwort = await page.request.get('/manifest.webmanifest');
  expect(antwort.ok()).toBe(true);
  return antwort.json();
}

test('Manifest: Name, Start, Anzeige, Farben und Symbole (192, 512, maskable)', async ({ page }) => {
  await page.goto('/');
  const daten = await manifest(page);
  expect(daten.name).toBe('Shake-Studio');
  expect(daten.start_url).toBe('/');
  expect(daten.scope).toBe('/');
  expect(daten.display).toBe('standalone');
  expect(daten.lang).toBe('de');
  expect(daten.theme_color).toMatch(/^#[0-9A-Fa-f]{6}$/);
  expect(daten.background_color).toMatch(/^#[0-9A-Fa-f]{6}$/);
  const wirkung = (zweck: string) => daten.icons.filter((icon) => (icon.purpose ?? 'any') === zweck).map((icon) => icon.sizes);
  expect(wirkung('any')).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(wirkung('maskable')).toEqual(expect.arrayContaining(['192x192', '512x512']));
  for (const icon of daten.icons) {
    const antwort = await page.request.get(`/${icon.src}`);
    expect(antwort.ok(), icon.src).toBe(true);
    expect(antwort.headers()['content-type'], icon.src).toContain('image/png');
    const [breite, hoehe] = icon.sizes.split('x').map(Number);
    const masse = await page.evaluate(
      async (adresse) =>
        new Promise<[number, number]>((fertig) => {
          const bild = new Image();
          bild.onload = () => fertig([bild.naturalWidth, bild.naturalHeight]);
          bild.src = adresse;
        }),
      `/${icon.src}`,
    );
    expect(masse, icon.src).toEqual([breite, hoehe]);
  }
  // Apple-Symbol: im Kopf der Seite, 180 x 180.
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  expect(apple).toBe('/icons/symbol-180.png');
  expect((await page.request.get(apple!)).ok()).toBe(true);
});

test('Maskable-Symbol: Das Motiv liegt ganz in der Sicherheitszone, Bilder von Kreis, abgerundetem Quadrat und Tropfen', async ({ page }) => {
  await page.goto('/');
  const daten = await manifest(page);
  for (const icon of daten.icons.filter((eintrag) => eintrag.purpose === 'maskable')) {
    const ergebnis = await page.evaluate(async (adresse) => {
      const bild = new Image();
      await new Promise((fertig) => {
        bild.onload = fertig;
        bild.src = adresse;
      });
      const flaeche = document.createElement('canvas');
      flaeche.width = bild.naturalWidth;
      flaeche.height = bild.naturalHeight;
      const stift = flaeche.getContext('2d')!;
      stift.drawImage(bild, 0, 0);
      const { data, width, height } = stift.getImageData(0, 0, flaeche.width, flaeche.height);
      const mitte = width / 2;
      let weitester = 0;
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          const i = (y * width + x) * 4;
          // Der Grund ist ein dunkler Violett-Verlauf (Rot höchstens 0x80); das Motiv ist hell (Weiß, helles Lila).
          if (data[i]! > 150 && data[i + 1]! > 100) weitester = Math.max(weitester, Math.hypot(x + 0.5 - mitte, y + 0.5 - mitte));
        }
      }
      return { breite: width, weitester };
    }, `/${icon.src}`);
    // Sicherheitszone: Kreis mit Radius 40 % der Breite.
    expect(ergebnis.weitester, `${icon.src}: Motiv reicht bis ${ergebnis.weitester.toFixed(1)} px, erlaubt ${ergebnis.breite * 0.4}`).toBeLessThanOrEqual(ergebnis.breite * 0.4);
  }

  // Ansicht der Zuschnitte (zum Ansehen, nicht automatisch bewertet).
  const quelle = daten.icons.find((eintrag) => eintrag.purpose === 'maskable' && eintrag.sizes === '512x512')!.src;
  await page.setViewportSize({ width: 760, height: 300 });
  // Gezeichnet auf einer Fläche (JavaScript): Die Content Security Policy erlaubt keine Stile im Text der Seite.
  await page.evaluate(async (adresse) => {
    const bild = new Image();
    await new Promise((fertig) => {
      bild.onload = fertig;
      bild.src = `/${adresse}`;
    });
    const flaeche = document.createElement('canvas');
    flaeche.width = 760;
    flaeche.height = 300;
    const stift = flaeche.getContext('2d')!;
    stift.fillStyle = '#dddddd';
    stift.fillRect(0, 0, 760, 300);
    const formen: ((x: number, y: number, s: number) => void)[] = [
      (x, y, s) => stift.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2),
      (x, y, s) => stift.roundRect(x, y, s, s, s * 0.22),
      (x, y, s) => stift.roundRect(x, y, s, s, [s / 2, s / 2, 0, s / 2]),
    ];
    formen.forEach((form, index) => {
      const x = 24 + index * 244;
      stift.save();
      stift.beginPath();
      form(x, 50, 200);
      stift.clip();
      stift.drawImage(bild, x, 50, 200, 200);
      stift.restore();
    });
    document.body.replaceChildren(flaeche);
  }, quelle);
  await page.screenshot({ path: 'test-results/icons/maskable-zuschnitte.png' });
});

test('Alt: Das bisherige Symbol (volle Fläche) würde als maskable abgeschnitten', async ({ page }) => {
  await page.goto('/');
  const weitester = await page.evaluate(async () => {
    const bild = new Image();
    await new Promise((fertig) => {
      bild.onload = fertig;
      bild.src = '/icons/symbol-512.png';
    });
    const flaeche = document.createElement('canvas');
    flaeche.width = 512;
    flaeche.height = 512;
    const stift = flaeche.getContext('2d')!;
    stift.drawImage(bild, 0, 0);
    const { data } = stift.getImageData(0, 0, 512, 512);
    let weit = 0;
    for (let y = 0; y < 512; y += 1) for (let x = 0; x < 512; x += 1) {
      const i = (y * 512 + x) * 4;
      if (data[i]! > 150 && data[i + 1]! > 100) weit = Math.max(weit, Math.hypot(x + 0.5 - 256, y + 0.5 - 256));
    }
    return weit;
  });
  // Belegt, warum es eine eigene maskable-Fassung gibt: Das Motiv reicht über den Kreis von 204,8 px hinaus.
  expect(weitester).toBeGreaterThan(204.8);
});

test('Service Worker, Neuladen ohne Netz, keine Anfragen an fremde Adressen und keine CSP-Verstöße (Info mit Anleitung und Über-Bereich)', async ({ page, context, baseURL }) => {
  const fremd: string[] = [];
  const verstoesse: string[] = [];
  page.on('request', (anfrage) => {
    if (anfrage.url().startsWith('http') && new URL(anfrage.url()).origin !== new URL(baseURL!).origin) fremd.push(anfrage.url());
  });
  page.on('console', (nachricht) => {
    if (/Content Security Policy|Refused to/i.test(nachricht.text())) verstoesse.push(nachricht.text());
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (ereignis) => {
      console.error(`Content Security Policy: ${ereignis.violatedDirective} ${ereignis.blockedURI}`);
    });
  });
  await starte(page, '#/info');
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Der Service Worker übernimmt nach dem ersten Neuladen.
  await page.reload();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByText('App installieren', { exact: true }).first().click();
  await expect(page.getByRole('radiogroup', { name: 'Gerät wählen' })).toBeVisible();
  await expect(page.locator('[data-ueber]')).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('h1').first()).toHaveText('Info');
  await page.getByText('App installieren', { exact: true }).first().click();
  await expect(page.getByRole('radiogroup', { name: 'Gerät wählen' })).toBeVisible();
  await expect(page.locator('[data-ueber]')).toContainText('Version');
  await page.getByRole('link', { name: 'Rezepte' }).click();
  await expect(page.locator('h1').first()).toBeVisible();
  await context.setOffline(false);

  expect(fremd, 'Anfragen an fremde Adressen').toEqual([]);
  expect(verstoesse, 'CSP-Verstöße').toEqual([]);
});
