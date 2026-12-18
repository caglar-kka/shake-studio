/**
 * Untere Navigation (Rezepte, Mixer, Ideen, Favoriten) und „Info“ oben rechts:
 * Bedienung, Tastatur, Zurück von Android (goBack), Lesbarkeit bei 360 und 320 px und 200 % Schrift.
 */
import { expect, test, type Page } from '@playwright/test';
import { mixe, starte } from './helfer';
import { grosseSchrift, maengel, skaliere, type Art } from './schrift';

const nav = (page: Page) => page.getByRole('navigation', { name: 'Hauptnavigation' });
const navLink = (page: Page, name: string) => nav(page).getByRole('link', { name, exact: true });
const infoKnopf = (page: Page) => page.locator('main').getByRole('link', { name: 'Info', exact: true });

const HAUPTSEITEN: [string, string][] = [
  ['Rezepte', '#/'],
  ['Mixer', '#/mixer'],
  ['Ideen', '#/ideen'],
  ['Favoriten', '#/favoriten'],
];

test('Vier Punkte in fester Reihenfolge, „Ideen“ mit Glühbirne und Wort, „Info“ nicht darunter', async ({ page }) => {
  await starte(page);
  const namen = await nav(page).getByRole('link').evaluateAll((liste) => liste.map((e) => (e.textContent ?? '').replaceAll('\u00AD', '').trim()));
  expect(namen).toEqual(['Rezepte', 'Mixer', 'Ideen', 'Favoriten']);
  await expect(navLink(page, 'Info')).toHaveCount(0);
  const ideen = navLink(page, 'Ideen');
  await expect(ideen.locator('svg')).toHaveCount(1);
  await expect(ideen).toHaveAttribute('href', '#/ideen');
  // Dieselbe Zeichnung wie lightbulb.svg (Glühbirne), nicht das Info-Symbol.
  const glühbirne = await ideen.locator('svg').innerHTML();
  const info = await infoKnopf(page).locator('svg').innerHTML();
  expect(glühbirne).not.toEqual(info);
});

for (const [name, hash] of HAUPTSEITEN) {
  test(`${name}: aktiv markiert ist genau dieser Punkt, „Info“ steht oben rechts mit Wort`, async ({ page }) => {
    await starte(page, hash);
    for (const [anderer] of HAUPTSEITEN) {
      const link = navLink(page, anderer);
      if (anderer === name) await expect(link).toHaveAttribute('aria-current', 'page');
      else await expect(link).not.toHaveAttribute('aria-current', /.*/);
    }
    const knopf = infoKnopf(page);
    await expect(knopf).toBeVisible();
    await expect(knopf).toHaveText('Info');
    await expect(knopf.locator('svg')).toHaveCount(1);
    // Oben rechts: in der oberen Hälfte, rechts der Mitte, mindestens 44 px hoch.
    const kasten = (await knopf.boundingBox())!;
    const fenster = page.viewportSize()!;
    expect(kasten.y).toBeLessThan(fenster.height / 2);
    expect(kasten.x + kasten.width / 2).toBeGreaterThan(fenster.width / 2);
    expect(kasten.height).toBeGreaterThanOrEqual(43.5);
  });

  test(`${name}: „Info“ öffnet die Info-Seite, „Zurück“ führt hierher, Android-Zurück ebenso`, async ({ page }) => {
    await starte(page, hash);
    await infoKnopf(page).click();
    await expect(page).toHaveURL(/#\/info$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Info' })).toBeVisible();
    // Auf der Info-Seite ist kein Punkt der Navigation aktiv, und Info hat keinen zweiten Knopf.
    await expect(nav(page).locator('[aria-current="page"]')).toHaveCount(0);
    await expect(infoKnopf(page)).toHaveCount(0);

    await page.goBack();
    await expect(navLink(page, name)).toHaveAttribute('aria-current', 'page');

    await infoKnopf(page).click();
    await page.getByRole('link', { name: 'Zurück', exact: true }).click();
    await expect(navLink(page, name)).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveURL(new RegExp(`${hash === '#/' ? '#/$' : hash}$`));
  });
}

test('Info-Seite: Namen ändern, Sicherung, Löschen, Impressum und Datenschutz bleiben erreichbar', async ({ page }) => {
  await starte(page, '#/favoriten');
  await infoKnopf(page).click();
  await expect(page.getByLabel('Name für die Begrüßung')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Daten sichern' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Daten wiederherstellen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Meine Daten löschen' })).toBeVisible();
  // Impressum und Datenschutz gibt es nur, wenn anbieter.txt gültig ausgefüllt ist (sonst blendet der Build sie aus).
  if ((await page.locator('a[href="#/impressum"]').count()) > 0) {
    await expect(page.locator('a[href="#/impressum"]').first()).toBeVisible();
    await expect(page.locator('a[href="#/datenschutz"]').first()).toBeVisible();
    // Aus dem Impressum geht es zu Info, von dort mit „Zurück“ zur Ausgangsseite.
    await page.locator('a[href="#/impressum"]').first().click();
    await page.getByRole('link', { name: 'Zurück zu Info' }).click();
  }
  await page.getByRole('link', { name: 'Zurück', exact: true }).click();
  await expect(navLink(page, 'Favoriten')).toHaveAttribute('aria-current', 'page');
});

test('Info-Seite direkt geöffnet: „Zurück“ führt zu den Rezepten', async ({ page }) => {
  await starte(page, '#/info');
  await page.getByRole('link', { name: 'Zurück', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Hallo!' })).toBeVisible();
  await expect(navLink(page, 'Rezepte')).toHaveAttribute('aria-current', 'page');
});

const zurueck = (page: Page) => page.getByRole('link', { name: 'Zurück', exact: true });
const eintraege = (page: Page) => page.evaluate(() => history.length);

for (const [name, hash] of HAUPTSEITEN) {
  test(`${name}: „Zurück“ auf Info erzeugt keinen Verlaufseintrag; Android-Zurück führt danach nicht auf Info`, async ({ page }) => {
    // Ein Schritt davor, damit es ein „Davor“ gibt, das nicht Info ist.
    await starte(page, '#/favoriten');
    await page.goto(`/${hash}`);
    await expect(navLink(page, name)).toHaveAttribute('aria-current', 'page');
    const vorher = await eintraege(page);
    await infoKnopf(page).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Info' })).toBeVisible();
    expect(await eintraege(page)).toBe(vorher + 1);
    await zurueck(page).click();
    await expect(navLink(page, name)).toHaveAttribute('aria-current', 'page');
    // Kein zusätzlicher Eintrag: Info bleibt nur als „Vorwärts“ liegen.
    expect(await eintraege(page)).toBe(vorher + 1);
    await page.goBack();
    await expect(page).not.toHaveURL(/#\/info$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Info' })).toHaveCount(0);
    if (hash !== '#/favoriten') await expect(navLink(page, 'Favoriten')).toHaveAttribute('aria-current', 'page');
  });
}

test('Info mehrfach geöffnet und verlassen: der Verlauf wächst nicht mit', async ({ page }) => {
  await starte(page, '#/ideen');
  const start = await eintraege(page);
  for (let i = 0; i < 3; i += 1) {
    await infoKnopf(page).click();
    await zurueck(page).click();
    await expect(navLink(page, 'Ideen')).toHaveAttribute('aria-current', 'page');
  }
  // Jedes neue Öffnen verwirft den Vorwärts-Eintrag und setzt genau einen.
  expect(await eintraege(page)).toBe(start + 1);
});

test('Info direkt geöffnet (Lesezeichen, Neuladen): „Zurück“ ersetzt den Eintrag, kein zusätzlicher Eintrag', async ({ page }) => {
  await starte(page, '#/info');
  const vorher = await eintraege(page);
  await zurueck(page).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Hallo!' })).toBeVisible();
  await expect(navLink(page, 'Rezepte')).toHaveAttribute('aria-current', 'page');
  expect(await eintraege(page)).toBe(vorher);
  // Die Zurück-Taste landet nicht auf Info.
  await page.goBack();
  await expect(page).not.toHaveURL(/#\/info$/);
});

test('Info neu geladen: „Zurück“ geht weiter einen Schritt zurück', async ({ page }) => {
  await starte(page, '#/ideen');
  await infoKnopf(page).click();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Info' })).toBeVisible();
  const vorher = await eintraege(page);
  await zurueck(page).click();
  await expect(navLink(page, 'Ideen')).toHaveAttribute('aria-current', 'page');
  expect(await eintraege(page)).toBe(vorher);
});

test('Info per Tastatur verlassen (Enter auf „Zurück“)', async ({ page }) => {
  await starte(page, '#/mixer');
  await infoKnopf(page).click();
  await zurueck(page).focus();
  await page.keyboard.press('Enter');
  await expect(navLink(page, 'Mixer')).toHaveAttribute('aria-current', 'page');
  await expect(zurueck(page)).toHaveCount(0);
});

test('Impressum → „Zurück zu Info“ → „Zurück“: kein Eintrag zu viel', async ({ page }) => {
  await starte(page, '#/mixer');
  await infoKnopf(page).click();
  // Erst auf Info warten, dann muss der Link da sein: Die Browsertests bauen immer mit der vollständigen
  // Beispieldatei e2e/anbieter-beispiel.txt (playwright.config.ts). Kein Überspringen.
  await expect(page.getByRole('heading', { level: 1, name: 'Info' })).toBeVisible();
  await expect(page.locator('a[href="#/impressum"]').first()).toBeVisible();
  const bei_info = await eintraege(page);
  await page.locator('a[href="#/impressum"]').first().click();
  await page.getByRole('link', { name: 'Zurück zu Info' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Info' })).toBeVisible();
  expect(await eintraege(page)).toBe(bei_info + 1);
  await zurueck(page).click();
  await expect(navLink(page, 'Mixer')).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Info' })).toHaveCount(0);
});

test('Mixer: kein Textlink „Shake-Ideen“ mehr, „Eigene Zutaten“ bleibt', async ({ page }) => {
  await starte(page, '#/mixer');
  await expect(page.getByRole('link', { name: 'Eigene Zutaten' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Shake-Ideen' })).toHaveCount(0);
  await expect(page.locator('main a[href="#/ideen"]')).toHaveCount(0);
});

test('Ideen: Überschrift „Shake-Ideen“ bleibt, kein Zurück-Pfeil mehr', async ({ page }) => {
  await starte(page, '#/ideen');
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Ideen' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Zurück zum Shake-Mixer' })).toHaveCount(0);
  await expect(page.locator('main a[href="#/mixer"]')).toHaveCount(0);
  await expect(page).toHaveTitle(/Shake-Ideen/);
});

test('Nicht gespeicherter Shake bleibt beim Wechsel zu „Ideen“ und zurück erhalten', async ({ page }) => {
  await starte(page, '#/mixer');
  await mixe(page, 'Banane', 'Haferflocken');
  const chips = page.locator('.mixer-chip:visible');
  await expect(chips).toHaveCount(2);

  await navLink(page, 'Ideen').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Ideen' })).toBeVisible();
  await navLink(page, 'Mixer').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Mixer' })).toBeVisible();
  await expect(chips).toHaveCount(2);

  // Auch über Android-Zurück und über „Info“.
  await navLink(page, 'Ideen').click();
  await page.goBack();
  await expect(chips).toHaveCount(2);
  await infoKnopf(page).click();
  await page.getByRole('link', { name: 'Zurück', exact: true }).click();
  await expect(chips).toHaveCount(2);
  // Und nach einem Neuladen (der Zwischenstand liegt im Speicher).
  await page.reload();
  await expect(chips).toHaveCount(2);
});

test('Ideen: Wechsel über die Navigation setzt die Auswahl der Ideen nicht zurück, Mixer-Entwurf bleibt unberührt', async ({ page }) => {
  await starte(page, '#/mixer');
  await mixe(page, 'Banane');
  await navLink(page, 'Ideen').click();
  await page.locator('[data-richtung="tropisch"]').click();
  await page.locator('[data-ideen-zeigen]').click();
  await expect(page.locator('[data-idee]').first()).toBeVisible();
  await navLink(page, 'Favoriten').click();
  await navLink(page, 'Ideen').click();
  await expect(page.locator('[data-richtung="tropisch"]')).toHaveAttribute('aria-pressed', 'true');
  await navLink(page, 'Mixer').click();
  await expect(page.locator('.mixer-chip:visible')).toHaveCount(1);
});

test('Tastatur: Info ist per Tab erreichbar, Fokus sichtbar, Enter öffnet; Navigation per Tab und Enter', async ({ page }) => {
  await starte(page, '#/');
  const knopf = infoKnopf(page);
  await knopf.focus();
  await expect(knopf).toBeFocused();
  const umriss = await knopf.evaluate((e) => {
    const stil = getComputedStyle(e);
    return { breite: parseFloat(stil.outlineWidth), art: stil.outlineStyle };
  });
  expect(umriss.art).not.toBe('none');
  expect(umriss.breite).toBeGreaterThan(0);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Info' })).toBeVisible();

  await navLink(page, 'Ideen').focus();
  await expect(navLink(page, 'Ideen')).toBeFocused();
  const nav_umriss = await navLink(page, 'Ideen').evaluate((e) => ({ breite: parseFloat(getComputedStyle(e).outlineWidth), art: getComputedStyle(e).outlineStyle }));
  expect(nav_umriss.art).not.toBe('none');
  expect(nav_umriss.breite).toBeGreaterThan(0);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Ideen' })).toBeVisible();
});

test('Screenreader-Namen: Navigation und Info heißen, wie sie sichtbar sind', async ({ page }) => {
  await starte(page, '#/ideen');
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  for (const name of ['Rezepte', 'Mixer', 'Ideen', 'Favoriten']) {
    await expect(page.getByRole('link', { name, exact: true })).toHaveCount(1);
  }
  // Das Symbol ist Schmuck: Der Name kommt allein aus dem Wort.
  for (const link of await page.locator('.bottom-nav__item, .info-link').all()) {
    const sichtbar = ((await link.textContent()) ?? '').trim();
    expect(await link.getAttribute('aria-label')).toBeNull();
    expect(sichtbar.length).toBeGreaterThan(0);
    await expect(link.locator('svg').first()).toHaveAttribute('aria-hidden', 'true');
  }
});

test.describe('Bilder zur Abnahme (360x740, sichtbarer Ausschnitt)', () => {
  test.use({ viewport: { width: 360, height: 740 } });
  for (const [name, hash] of [['rezepte', '#/'], ['ideen', '#/ideen']] as const) {
    test(`Ansicht ${name}`, async ({ page }) => {
      await starte(page, hash);
      await page.screenshot({ path: `test-results/abnahme/${name}-360x740.png` });
    });
  }
});

/** Zwei Kinder derselben Kopfzeile dürfen sich nicht überdecken. */
function ueberlappungen(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const funde: string[] = [];
    for (const kopf of document.querySelectorAll<HTMLElement>('.app-header, .mixer-kopf')) {
      if (!kopf.checkVisibility()) continue;
      const kinder = [...kopf.children].filter((kind) => kind.checkVisibility());
      for (let a = 0; a < kinder.length; a += 1) {
        for (let b = a + 1; b < kinder.length; b += 1) {
          const x = kinder[a]!.getBoundingClientRect();
          const y = kinder[b]!.getBoundingClientRect();
          const breite = Math.min(x.right, y.right) - Math.max(x.left, y.left);
          const hoehe = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
          if (breite > 1 && hoehe > 1) funde.push(`${kinder[a]!.className} überdeckt ${kinder[b]!.className}`);
        }
      }
    }
    return funde;
  });
}

for (const [breite, hoehe] of [[360, 740], [320, 640]] as const) {
  test.describe(`${breite} px Breite`, () => {
    test.use({ viewport: { width: breite, height: hoehe } });
    test.setTimeout(180_000);

    for (const art of ['normal', 'browser', 'text'] as const satisfies readonly Art[]) {
      test(`Vier Punkte lesbar, Info und Seitenkopf ohne Überlappung (${art})`, async ({ page }) => {
        await grosseSchrift(page, art);
        await starte(page);
        for (const [name, hash] of HAUPTSEITEN) {
          await page.goto(`/${hash}`);
          await page.reload();
          await expect(page.locator('h1').first()).toBeVisible();
          await skaliere(page, art);
          const nachricht = `${art} ${breite}px ${name}`;

          // Alle vier Punkte sichtbar, ganz im Bild, Wort nicht abgeschnitten.
          for (const [punkt] of HAUPTSEITEN) {
            const link = navLink(page, punkt);
            await expect(link, nachricht).toBeVisible();
            const lage = await link.evaluate((e) => {
              const wort = e.querySelector('span:not(.nav-pill)')!;
              const r = e.getBoundingClientRect();
              const w = wort.getBoundingClientRect();
              return {
                links: r.left, rechts: r.right, breite: document.documentElement.clientWidth,
                wortLinks: w.left, wortRechts: w.right, abgeschnitten: wort.scrollWidth > wort.clientWidth + 1,
              };
            });
            expect(lage.links, nachricht).toBeGreaterThanOrEqual(-0.5);
            expect(lage.rechts, nachricht).toBeLessThanOrEqual(lage.breite + 0.5);
            expect(lage.wortLinks, nachricht).toBeGreaterThanOrEqual(lage.links - 0.5);
            expect(lage.wortRechts, nachricht).toBeLessThanOrEqual(lage.rechts + 0.5);
            expect(lage.abgeschnitten, `${nachricht} ${punkt}`).toBe(false);
          }
          // Die Schrift der Navigation wird nicht verkleinert, damit sie passt.
          const schrift = await navLink(page, 'Favoriten').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
          const wurzel = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
          expect(schrift, nachricht).toBeGreaterThanOrEqual(wurzel * 0.8125 - 0.5);

          await expect(infoKnopf(page), nachricht).toBeVisible();
          expect(await ueberlappungen(page), nachricht).toEqual([]);
          const funde = await maengel(page);
          const streng = art === 'normal' ? funde.filter((fund) => /ragt|breiter|abgeschnitten/.test(fund)) : funde;
          expect.soft(streng, nachricht).toEqual([]);
          await page.screenshot({ path: `test-results/navigation/${breite}-${art}-${name.toLowerCase()}.png`, fullPage: true });
        }
      });
    }
  });
}
