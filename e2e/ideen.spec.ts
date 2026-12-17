/** Shake-Ideen: Bedienung, Allergenfilter, Tastatur, Tippflächen, 320 px bei 200 % Schrift. */
import { expect, test, type Page } from '@playwright/test';
import { starte } from './helfer';
import { grosseSchrift, maengel, skaliere, type Art } from './schrift';

const filterSetzen = (page: Page, wert: string) =>
  page.addInitScript((inhalt) => localStorage.setItem('shake-studio:allergenfilter', inhalt), wert);

/** Öffnet die Kategorie der Zutat und wählt sie. */
async function waehle(page: Page, id: string): Promise<void> {
  const box = page.locator(`[data-zutat="${id}"]`);
  const gruppe = page.locator('details', { has: box });
  if ((await gruppe.getAttribute('open')) === null) await gruppe.locator('summary').click();
  await box.check();
}

const zeigen = (page: Page) => page.locator('[data-ideen-zeigen]').click();
const karten = (page: Page) => page.locator('[data-idee]');

test('Über die untere Navigation zu den Ideen: Richtung wählen, höchstens drei Ideen, Name als Überschrift', async ({ page }) => {
  await starte(page, '#/mixer');
  await page.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Ideen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Ideen' })).toBeVisible();
  await expect(page.getByText('Idee, nicht erprobt').first()).toBeVisible();

  await page.locator('[data-richtung="schokoladig"]').click();
  await page.locator('[data-richtung="nussig"]').click();
  await zeigen(page);
  await expect(karten(page)).toHaveCount(3);
  await expect(page.locator('[data-ideen-anzahl]')).toContainText('verschiedene Ideen');
  for (const karte of await karten(page).all()) {
    await expect(karte.getByRole('heading', { level: 2 })).toBeVisible();
    await expect(karte.getByRole('heading', { name: 'Zubereitung' })).toBeVisible();
    await expect(karte.getByRole('heading', { name: 'Nährwerte' })).toBeVisible();
    await expect(karte.getByRole('button', { name: 'Im Mixer anpassen' })).toBeVisible();
    await expect(karte).not.toContainText(/sicher|frei von/i);
  }
  // Die gleichen drei bleiben, bis „Andere Ideen“ gewählt wird; danach kommen andere.
  const vorher = await karten(page).evaluateAll((liste) => liste.map((e) => e.getAttribute('data-idee')));
  await page.locator('[data-ideen-weitere]').click();
  const nachher = await karten(page).evaluateAll((liste) => liste.map((e) => e.getAttribute('data-idee')));
  expect(nachher).toHaveLength(3);
  expect(nachher.filter((key) => vorher.includes(key))).toEqual([]);
});

test('„Im Mixer anpassen“ lädt die Idee in den vorhandenen Mixer', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.locator('[data-richtung="tropisch"]').click();
  await zeigen(page);
  await karten(page).first().getByRole('button', { name: 'Im Mixer anpassen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Mixer' })).toBeVisible();
  await expect(page.locator('[data-chip="mango"]')).toBeVisible();
  await expect(page.locator('[data-chip="vollmilch-3-5"]')).toBeVisible();
});

test('Die Auswahl wird nicht gespeichert', async ({ page }) => {
  await starte(page, '#/ideen');
  const schluessel = () => page.evaluate(() => Object.keys(localStorage).sort());
  const vorher = await schluessel();
  await page.locator('[data-richtung="cremig"]').click();
  await zeigen(page);
  await expect(karten(page).first()).toBeVisible();
  expect(await schluessel()).toEqual(vorher);
});

test('„ohne …“ hat Vorrang und wird erklärt', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.getByLabel('Oder schreib es auf').fill('schokoladig ohne Kakao');
  await expect(page.locator('#ideen-wunsch-erkannt')).toContainText('Schokoladig');
  await expect(page.locator('#ideen-wunsch-erkannt')).toContainText('Ohne: kakao');
  await page.getByLabel('Oder schreib es auf').press('Enter');
  await expect(page.locator('[data-ideen-problem="richtung-ausgeschlossen"]')).toBeVisible();
  await expect(karten(page)).toHaveCount(0);

  await page.getByLabel('Oder schreib es auf').fill('fruchtig ohne Honig');
  await zeigen(page);
  await expect(karten(page).first()).toBeVisible();
  await expect(page.locator('[data-idee-zutat="honig"]')).toHaveCount(0);
});

test('Alle neun Richtungen sind wählbar, auch Frisch, Kaffee und Grün', async ({ page }) => {
  await starte(page, '#/ideen');
  // Ohne Auswahl keine Idee.
  await zeigen(page);
  await expect(page.locator('[data-ideen-problem="keine-auswahl"]')).toBeVisible();
  await expect(karten(page)).toHaveCount(0);
  for (const id of ['schokoladig', 'fruchtig', 'beerig', 'tropisch', 'nussig', 'cremig', 'frisch', 'kaffee', 'gruen']) {
    const chip = page.locator(`[data-richtung="${id}"]`);
    await expect(chip).toHaveCount(1);
    await chip.click();
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    await chip.click();
  }
  for (const id of ['gruen', 'kaffee', 'frisch']) {
    await page.locator(`[data-richtung="${id}"]`).click();
    await zeigen(page);
    await expect(karten(page).first()).toBeVisible();
    await page.locator(`[data-richtung="${id}"]`).click();
  }
});
test('Nach Zutaten: Komma-Liste, Rückfrage bei Tippfehler, Wahl aus der Liste', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  await expect(page.getByText('Noch keine Zutat gewählt.')).toBeVisible();
  // Wasser ist nicht vorausgewählt.
  await expect(page.locator('[data-zutat="wasser"]')).not.toBeChecked();

  await page.getByLabel('Zutaten, getrennt durch Komma').fill('Bannane, Mango');
  await zeigen(page);
  // Nichts wird still geraten: Erst die Rückfrage.
  await expect(page.locator('[data-ideen-klaeren]').getByText('Bannane', { exact: false }).first()).toBeVisible();
  await expect(karten(page)).toHaveCount(0);
  await page.locator('[data-waehlen="banane"]').click();
  for (let versuch = 0; versuch < 3 && (await page.locator('[data-ideen-klaeren] [data-waehlen]').count()) > 0; versuch += 1) {
    await page.locator('[data-ideen-klaeren] [data-waehlen]').first().click();
  }
  await expect(karten(page).first()).toBeVisible();
  for (const karte of await karten(page).all()) {
    await expect(karte.locator('[data-idee-zutat="banane"]')).toHaveCount(1);
  }
  await expect(page.locator('[data-ideen-gewaehlt]')).toContainText('Banane');
});

test('Keine Vorlage mit allen gewählten Zutaten: Meldung und „Im Mixer mischen“ mit genau diesen Zutaten', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  await waehle(page, 'ananas');
  await waehle(page, 'backkakao');
  await waehle(page, 'kaffee-aufgebrueht');
  await zeigen(page);
  await expect(karten(page)).toHaveCount(0);
  await expect(page.locator('[data-ideen-problem="keine-vorlage"]')).toHaveText('Dafür gibt es noch keine Idee mit allen gewählten Zutaten.');
  await page.locator('[data-ideen-mischen]').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Mixer' })).toBeVisible();
  for (const id of ['ananas', 'backkakao', 'kaffee-aufgebrueht']) await expect(page.locator(`[data-chip="${id}"]`)).toBeVisible();
  await expect(page.locator('.mixer-chip:visible')).toHaveCount(3);
});

test('Koffein: Kakao und Kaffee in einer Idee ergeben „unbekannt“, nie 0', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  await waehle(page, 'backkakao');
  await waehle(page, 'espresso-aufgebrueht');
  await zeigen(page);
  const karte = karten(page).first();
  await expect(karte.locator('[data-koffein="unbekannt"]')).toContainText('Espresso');
  await expect(karte.locator('[data-koffein="unbekannt"]')).not.toContainText('Backkakao');
  await expect(karte.locator('[data-koffein="summe"]')).toHaveCount(0);
  await expect(karte.getByText('Tee und Kaffee vorher abkühlen lassen.')).toBeVisible();
});
test('Koffein nur aus Kakao: geschätzte Summe, kein Höchstwert', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  await waehle(page, 'backkakao');
  await zeigen(page);
  const karte = karten(page).first();
  await expect(karte.locator('[data-koffein="unbekannt"]')).toHaveCount(0);
  const summe = karte.locator('[data-koffein="summe"]');
  await expect(summe).toBeVisible();
  await expect(summe).toContainText('geschätzt');
  await expect(summe).toContainText('kein Höchstwert');
  await expect(summe).toContainText('Kakaosorten weichen ab');
  await expect(summe).not.toContainText(/höchstens|sicher|frei von/i);
});

test('Hinweise folgen den Zutaten: Tiefkühlbeeren und Leinsamen', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  await waehle(page, 'beeren');
  await zeigen(page);
  await expect(karten(page).first().getByText('Bei Tiefkühlbeeren').first()).toBeVisible();
  await page.locator('[data-zutat="beeren"]').uncheck();
  await waehle(page, 'leinsamen-geschrotet');
  await zeigen(page);
  await expect(karten(page).first().getByText('Leinsamen', { exact: false }).first()).toBeVisible();
});

for (const zutat of ['erdbeeren', 'himbeeren'] as const) {
  test(`Idee mit ${zutat}: „Falls tiefgekühlt“ in Zubereitung und Hinweisen, Waschen bleibt`, async ({ page }) => {
    await starte(page, '#/ideen');
    await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
    await waehle(page, zutat);
    await zeigen(page);
    await expect(karten(page).first()).toBeVisible();
    for (const karte of await karten(page).all()) {
      await expect(karte.locator('.ideen-schritte li').first()).toContainText('Falls tiefgekühlt: ');
      await expect(karte.locator('.ideen-schritte li').first()).toContainText('90 °C');
      await expect(karte.locator('.notice__text', { hasText: 'Falls tiefgekühlt: ' })).toHaveCount(1);
      await expect(karte.getByText('gründlich waschen')).toHaveCount(1);
      await expect(karte).not.toContainText('Bei Tiefkühlbeeren');
    }
  });
}

test('Idee mit Beerenmischung: Erhitzen bleibt wie bisher, kein „Falls tiefgekühlt“', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  await waehle(page, 'beeren');
  await zeigen(page);
  for (const karte of await karten(page).all()) {
    await expect(karte.locator('.ideen-schritte li').first()).toContainText('Bei Tiefkühlbeeren');
    await expect(karte).not.toContainText('Falls tiefgekühlt');
  }
});

test('Idee ohne Beeren: kein Hinweis zu Tiefkühlbeeren', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  await waehle(page, 'banane');
  await waehle(page, 'mango');
  await zeigen(page);
  await expect(karten(page).first()).toBeVisible();
  for (const karte of await karten(page).all()) {
    const mitSchalter = await karte.locator('[data-idee-zutat="erdbeeren"], [data-idee-zutat="himbeeren"], [data-idee-zutat="heidelbeeren"], [data-idee-zutat="beeren"]').count();
    if (mitSchalter === 0) {
      await expect(karte).not.toContainText('Falls tiefgekühlt');
      await expect(karte).not.toContainText('Tiefkühlbeeren');
    }
  }
});

test('Ideen sagen bei Leinsamen und Zimt nicht „Rezept“', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  await waehle(page, 'leinsamen-geschrotet');
  await zeigen(page);
  const karte = karten(page).first();
  await expect(karte).toContainText('In dieser Idee: ');
  await expect(karte).not.toContainText('In diesem Rezept');
  await expect(karte).not.toContainText('Rezeptsammlung');
  await expect(karte).not.toContainText('Rezeptportionen');
});

test('Allergenfilter hat Vorrang: Mit Filter Milch erscheinen Ideen ohne Milch, Ausgeschlossenes wird gezählt', async ({ page }) => {
  await filterSetzen(page, JSON.stringify({ schemaVersion: 1, gruppen: ['milch'] }));
  await starte(page, '#/ideen');
  await page.locator('[data-richtung="cremig"]').click();
  await zeigen(page);
  await expect(karten(page).first()).toBeVisible();
  await expect(page.locator('[data-ideen-ausgeschlossen]')).toBeVisible();
  for (const karte of await karten(page).all()) await expect(karte.locator('[data-idee-zutat="vollmilch-3-5"]')).toHaveCount(0);
  // Ausgeblendete Zutaten stehen nicht in der Liste.
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  await expect(page.locator('[data-zutat="vollmilch-3-5"]')).toHaveCount(0);
  await page.getByLabel('Zutaten, getrennt durch Komma').fill('Vollmilch');
  await zeigen(page);
  await expect(page.locator('[data-ideen-klaeren]')).toContainText('ausgeblendet');
});

test('Allergenfilter: Wenn alles ausgeschlossen ist, steht der Grund da', async ({ page }) => {
  await filterSetzen(page, JSON.stringify({ schemaVersion: 1, gruppen: ['milch', 'soja', 'gluten', 'schalenfruechte', 'sesam', 'erdnuesse', 'sulfite'] }));
  await starte(page, '#/ideen');
  await page.locator('[data-richtung="kaffee"]').click();
  await zeigen(page);
  await expect(karten(page)).toHaveCount(0);
  await expect(page.locator('[data-ideen-problem="alle-ausgeschlossen"]')).toBeVisible();
});
test('Nicht lesbarer Filter: keine Ideen', async ({ page }) => {
  await filterSetzen(page, 'kaputt');
  await starte(page, '#/ideen');
  await page.locator('[data-richtung="cremig"]').click();
  await zeigen(page);
  await expect(karten(page)).toHaveCount(0);
  await expect(page.locator('[data-ideen-problem="filter-defekt"]')).toBeVisible();
});

test('Tastatur: Tabs, Richtungen und Eingabetaste', async ({ page }) => {
  await starte(page, '#/ideen');
  const reiter = page.getByRole('tab', { name: 'Nach Geschmack' });
  await reiter.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Nach Zutaten' })).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(reiter).toHaveAttribute('aria-selected', 'true');

  const chip = page.locator('[data-richtung="nussig"]');
  await chip.focus();
  await page.keyboard.press('Space');
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Oder schreib es auf').focus();
  await page.keyboard.press('Enter');
  await expect(karten(page).first()).toBeVisible();
});

test('Tippflächen sind mindestens 44 px hoch', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.locator('[data-richtung="nussig"]').click();
  await zeigen(page);
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  await page.locator('summary').first().click();
  const zu_klein = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('main button, main summary, main a, main label.ideen-check, main [role="tab"], main input[type="text"]')]
      .filter((e) => e.checkVisibility() && !e.closest('.visually-hidden'))
      .filter((e) => e.getBoundingClientRect().height < 43.5)
      .map((e) => `${e.tagName} ${(e.textContent ?? '').trim().slice(0, 30)} ${Math.round(e.getBoundingClientRect().height)}`),
  );
  expect(zu_klein).toEqual([]);
});

test.describe('320 px und 200 % Schrift', () => {
  test.use({ viewport: { width: 320, height: 640 } });
  test.setTimeout(180_000);

  for (const art of ['browser', 'text', 'normal'] as const satisfies readonly Art[]) {
    test(`Ideen (${art})`, async ({ page }) => {
      await grosseSchrift(page, art);
      await starte(page, '#/ideen');
      const pruefe = async (name: string) => {
        await skaliere(page, art);
        await page.screenshot({ path: `test-results/schrift/${art}-ideen-${name}.png`, fullPage: true });
        const funde = await maengel(page);
        const streng = art === 'normal' ? funde.filter((fund) => /ragt|breiter|abgeschnitten/.test(fund)) : funde;
        expect.soft(streng, `${art}: ${name}`).toEqual([]);
      };
      await pruefe('start');
      await page.locator('[data-richtung="schokoladig"]').click();
      await page.getByLabel('Oder schreib es auf').fill('nussig ohne Honig');
      await zeigen(page);
      await expect(karten(page).first()).toBeVisible();
      await pruefe('ergebnis');
      await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
      await page.locator('summary').first().click();
      await pruefe('zutaten');
      await page.getByLabel('Zutaten, getrennt durch Komma').fill('Bannane');
      await zeigen(page);
      await expect(page.locator('[data-ideen-klaeren]')).toBeVisible();
      await pruefe('rueckfrage');
      await page.locator('[data-waehlen="banane"]').click();
      await waehle(page, 'ananas');
      await zeigen(page);
      await expect(karten(page).first()).toBeVisible();
      await pruefe('ungewoehnlich');
    });
  }
});
