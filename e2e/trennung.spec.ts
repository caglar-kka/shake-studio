/**
 * Weiche Trennstellen (src/kern/trennung.ts, src/oberflaeche/trennstellen.ts):
 * Lange Wörter brechen an sinnvollen Stellen um, ohne dass der Browser ein Silbentrennungs-Wörterbuch hat.
 * Gespeichert, kopiert und vorgelesen wird nichts davon.
 */
import { expect, test, type Page } from '@playwright/test';
import { speichereShake, starte } from './helfer';
import { grosseSchrift, maengel, skaliere, type Art } from './schrift';

const SHY = '\u00AD';

test.use({ viewport: { width: 320, height: 640 } });
test.setTimeout(180_000);

/** Fehlt das Wörterbuch ganz: Der Browser trennt nur noch an weichen Trennstrichen. */
async function ohneWoerterbuch(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.body.style.hyphens = 'manual';
    document.body.style.setProperty('-webkit-hyphens', 'manual');
  });
}

async function oeffne(page: Page, hash: string): Promise<void> {
  await page.goto(`/${hash}`);
  await page.reload();
  await expect(page.locator('h1').first()).toBeVisible();
  await ohneWoerterbuch(page);
}

test.describe('Prüfung „Wort zerrissen“ selbst', () => {
  /** 13 Zeichen breit: „Datensicherung“ (14 Zeichen) muss umbrechen. Die Breite ist in „ch“ angegeben, hängt also nicht vom Gerät ab. */
  const seite = (inhalt: string) =>
    `<main style="font: 20px monospace; width: 13ch; overflow-wrap: ${inhalt.includes(SHY) ? 'break-word' : 'anywhere'}; hyphens: manual"><p>${inhalt}</p></main>`;

  test('erkennt ein Wort, das ohne Trennstelle mitten durchbricht', async ({ page }) => {
    await page.setContent(seite('Datensicherung'));
    expect((await maengel(page)).join('\n')).toMatch(/Wort zerrissen: „Datensicherung“/);
  });

  test('lässt ein Wort gelten, das an weichen Trennstrichen umbricht', async ({ page }) => {
    await page.setContent(seite(`Daten${SHY}siche${SHY}rung`));
    // Es bricht wirklich um: Das Wort füllt mehr als eine Zeile.
    expect(await page.locator('p').evaluate((p) => p.getBoundingClientRect().height > parseFloat(getComputedStyle(p).fontSize) * 1.15 * 1.5)).toBe(true);
    expect(await maengel(page)).toEqual([]);
  });

  test('erkennt weiterhin ein Stück unter drei Buchstaben, auch mit Trennstrichen im Wort', async ({ page }) => {
    // Trennstelle nach zwei Buchstaben: Ein Umbruch dort ließe „Da“ allein stehen.
    await page.setContent(
      `<main style="font: 20px monospace; width: 3ch; overflow-wrap: break-word; hyphens: manual"><p>Da${SHY}tensicherung</p></main>`,
    );
    expect((await maengel(page)).join('\n')).toMatch(/Wort zerrissen/);
  });
});

for (const art of ['browser', 'text'] as const satisfies Art[]) {
  test(`200 % (${art}) ohne Wörterbuch: nichts wird mitten im Wort zerrissen oder ragt heraus`, async ({ page }) => {
    await grosseSchrift(page, art);
    await starte(page);
    const ansichten: [string, string][] = [
      ['uebersicht', '#/'],
      ['mixer', '#/mixer'],
      ['ideen', '#/ideen'],
      ['vorlieben', '#/vorlieben'],
      ['zutaten-neu', '#/zutaten/neu'],
      ['impressum', '#/impressum'],
      ['datenschutz', '#/datenschutz'],
      ['rezept', '#/rezept/dattel-zimt-shake'],
      ['info', '#/info'],
    ];
    for (const [name, hash] of ansichten) {
      await oeffne(page, hash);
      if (name === 'info') for (const titel of await page.locator('summary').all()) await titel.click();
      await skaliere(page, art);
      expect.soft(await maengel(page), `${art}: ${name}`).toEqual([]);
    }
  });
}

for (const art of ['browser', 'text'] as const satisfies Art[]) {
  test(`200 % (${art}): ein Name ohne jede Trennstelle ragt nirgends heraus`, async ({ page }) => {
    // 30 gleiche Buchstaben (die Höchstlänge): Es gibt keine Silbe, an der man trennen könnte.
    const name = 'W'.repeat(30);
    await grosseSchrift(page, art);
    await starte(page, '#/mixer');
    await speichereShake(page, name, 'Banane', 'Haferflocken');
    for (const hash of ['#/meine-shakes', '#/favoriten', '#/']) {
      await oeffne(page, hash);
      await skaliere(page, art);
      const funde = (await maengel(page)).filter((fund) => /ragt|breiter|abgeschnitten/.test(fund));
      expect.soft(funde, `${art}: ${hash}`).toEqual([]);
    }
  });
}

test('Die weichen Trennstriche stehen nur in der Anzeige: Kopieren, Namen, Speicher', async ({ page }) => {
  await starte(page, '#/info');
  const ueberschrift = page.getByRole('heading', { name: 'Datensicherung' });
  await expect(ueberschrift).toBeVisible();
  // Angezeigt: mit Trennstrichen.
  expect(await ueberschrift.evaluate((e) => e.textContent)).toContain(SHY);

  // Kopieren: Die Zwischenablage bekommt den Text ohne Trennstriche.
  const kopiert = await ueberschrift.evaluate((e) => {
    const bereich = document.createRange();
    bereich.selectNodeContents(e);
    const auswahl = getSelection()!;
    auswahl.removeAllRanges();
    auswahl.addRange(bereich);
    const daten = new DataTransfer();
    document.dispatchEvent(new ClipboardEvent('copy', { clipboardData: daten, bubbles: true, cancelable: true }));
    return { text: daten.getData('text/plain'), roh: auswahl.toString() };
  });
  expect(kopiert.roh).toContain(SHY);
  expect(kopiert.text).toBe('Datensicherung');

  // Vorgelesen: Bildschirmleser bekommen den Namen aus dem Barrierefreiheitsbaum des Browsers.
  const sitzung = await page.context().newCDPSession(page);
  await sitzung.send('Accessibility.enable');
  const { nodes } = await sitzung.send('Accessibility.getFullAXTree');
  const namen = nodes.map((knoten) => knoten.name?.value).filter((wert): wert is string => typeof wert === 'string');
  // Gemessen: Chromium reicht die Trennstriche im Namen weiter. Ohne sie ist der Name der geschriebene.
  expect(namen.filter((name) => name.includes(SHY)).length).toBeGreaterThan(0);
  expect(namen.map((name) => name.replaceAll(SHY, ''))).toContain('Sicherheit und Hinweise');
});

test('Eigene Namen werden unverändert gespeichert und gesucht, nur die Anzeige trennt', async ({ page }) => {
  const name = 'Haferflockenfrühstück';
  await starte(page, '#/mixer');
  await speichereShake(page, name, 'Banane', 'Haferflocken');
  const gespeichert = await page.evaluate(() => Object.entries(localStorage).map(([schluessel, wert]) => `${schluessel}=${wert}`).join('\n'));
  expect(gespeichert).toContain(name);
  expect(gespeichert).not.toContain(SHY);

  await page.goto('/#/meine-shakes');
  const karte = page.locator('.shake-card__name', { hasText: name });
  await expect(karte).toBeVisible();
  expect(await karte.evaluate((e) => e.textContent)).toContain(SHY);
  expect((await karte.evaluate((e) => e.textContent))!.replaceAll(SHY, '')).toBe(name);

  // Die Suche arbeitet mit dem gespeicherten Namen, nicht mit der Anzeige.
  await page.goto('/#/');
  const suche = page.getByRole('combobox', { name: 'Shake oder Zutat suchen' });
  await suche.fill('Haferflockenfrüh');
  await expect(suche).toHaveValue('Haferflockenfrüh');
  await suche.fill('');
  await page.getByRole('group', { name: 'Nach Zutat filtern' }).getByRole('button', { name: 'Meine', exact: true }).click();
  await expect(page.locator('main .shake-card:visible', { hasText: name })).toBeVisible();
});
