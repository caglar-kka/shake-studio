/** Funde vom Handy: Vorschläge beim Tippen, Vorlieben oben, eigene Zutat gleich gewählt, Info-Satz. */
import { expect, test } from '@playwright/test';
import { starte } from './helfer';

test('Startseite: ab 2 Buchstaben bis zu 5 Vorschläge, Tippen übernimmt', async ({ page }) => {
  await starte(page, '#/');
  const suche = page.getByRole('combobox', { name: 'Shake oder Zutat suchen' });
  await suche.fill('m');
  await expect(page.locator('[data-vorschlaege="start"] [role="option"]')).toHaveCount(0);
  await suche.fill('ma');
  const optionen = page.locator('[data-vorschlaege="start"] [role="option"]');
  expect(await optionen.count()).toBeGreaterThan(0);
  expect(await optionen.count()).toBeLessThanOrEqual(5);
  const text = (await optionen.first().textContent())!.replaceAll('\u00AD', '');
  await optionen.first().click();
  await expect(suche).toHaveValue(text);
  await expect(optionen).toHaveCount(0);
});

test('Startseite: Pfeiltasten und Eingabe, Escape schließt', async ({ page }) => {
  await starte(page, '#/');
  const suche = page.getByRole('combobox', { name: 'Shake oder Zutat suchen' });
  await suche.fill('ba');
  await expect(suche).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('ArrowDown');
  const aktiv = page.locator('[data-vorschlaege="start"] [aria-selected="true"]');
  await expect(aktiv).toHaveCount(1);
  const text = (await aktiv.textContent())!.replaceAll('\u00AD', '');
  await page.keyboard.press('Enter');
  await expect(suche).toHaveValue(text);
  await suche.fill('ba');
  await page.keyboard.press('Escape');
  await expect(suche).toHaveAttribute('aria-expanded', 'false');
});

test('Ideen und Vorlieben: Zutat per Vorschlag wählen', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  const feld = page.getByLabel('Zutaten, getrennt durch Komma');
  await feld.fill('Mango, ban');
  await page.locator('[data-vorschlaege="ideen"] [role="option"]', { hasText: 'Banane' }).first().click();
  await expect(page.locator('[data-ideen-gewaehlt]')).toContainText('Banane');
  await expect(feld).toHaveValue('Mango');

  await page.goto('/#/vorlieben');
  const mag = page.locator('[data-vorlieben-feld="nichtVorschlagen"]');
  await mag.fill('ho');
  await page.locator('[data-vorschlaege="vorlieben-nichtVorschlagen"] [role="option"]', { hasText: 'Honig' }).first().click();
  await expect(page.locator('[data-vorlieben-liste="nichtVorschlagen"] [data-vorlieben-zutat="honig"]')).toBeVisible();
});

test('Vorlieben: beide Listen oben mit Anzahl, deutlicher Knopf zurück zu den Ideen', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('shake-studio:vorlieben') === null) {
      localStorage.setItem('shake-studio:vorlieben', JSON.stringify({ schemaVersion: 1, magich: ['mango'], nichtVorschlagen: ['honig', 'banane'] }));
    }
  });
  await starte(page, '#/ideen');
  await page.locator('[data-ideen-vorlieben-link]').click();
  await expect(page.locator('[data-vorlieben-sprung="nichtVorschlagen"]')).toHaveText('Nicht vorschlagen: 2');
  await expect(page.locator('[data-vorlieben-sprung="magich"]')).toHaveText('Mag ich besonders: 1');
  await expect(page.locator('[data-vorlieben-sprung="nichtVorschlagen"]')).toBeInViewport();
  const zurueck = page.getByRole('link', { name: 'Zurück zu den Ideen' });
  await expect(zurueck).toHaveClass(/btn--primary/);
  await zurueck.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Ideen' })).toBeVisible();
});

test('Neu angelegte eigene Zutat ist gleich im Mixer ausgewählt', async ({ page }) => {
  await starte(page, '#/mixer');
  await page.getByRole('combobox', { name: 'Zutat suchen' }).fill('Teigmasse');
  await page.locator('[data-eigen-anlegen]').click();
  await page.getByRole('button', { name: 'Ja, als eigene Zutat anlegen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Mixer' })).toBeVisible();
  await expect(page.locator('.mixer-chip:visible', { hasText: 'Teigmasse' })).toHaveCount(1);
});

test('Info: Satz zur Nutzung ohne Internet', async ({ page }) => {
  await starte(page, '#/info');
  await expect(page.getByText('Ohne Internet nutzbar: Nach dem ersten Öffnen funktioniert die App auch offline. Deine Daten bleiben auf deinem Gerät.')).toBeVisible();
});

test('Mixer: Vorschlagsliste ab 2 Buchstaben, höchstens 5, Tippen, Pfeiltasten, Eingabe, Escape', async ({ page }) => {
  await starte(page, '#/mixer');
  const suche = page.getByRole('combobox', { name: 'Zutat suchen' });
  const optionen = page.locator('[data-vorschlaege="mixer"] [role="option"]');
  await suche.fill('b');
  await expect(optionen).toHaveCount(0);
  await expect(suche).toHaveAttribute('aria-expanded', 'false');
  await suche.fill('ba');
  await expect(suche).toHaveAttribute('aria-expanded', 'true');
  expect(await optionen.count()).toBeGreaterThan(0);
  expect(await optionen.count()).toBeLessThanOrEqual(5);
  // Screenreader: Ansage der Anzahl und Zuordnung der Liste zum Feld.
  await expect(page.locator('[data-vorschlaege="mixer"] + [role="status"]')).not.toHaveText('');
  await expect(suche).toHaveAttribute('aria-controls', /vorschlaege-mixer/);

  // Tippen übernimmt den Namen und zeigt die Zutat.
  const text = (await optionen.first().textContent())!.replaceAll('\u00AD', '');
  await optionen.first().click();
  await expect(suche).toHaveValue(text);
  await expect(optionen).toHaveCount(0);
  await expect(page.locator('.mixer-treffer .kachel', { hasText: text }).first()).toBeVisible();

  // Pfeiltasten und Eingabe.
  await suche.fill('ba');
  await page.keyboard.press('ArrowDown');
  const aktiv = page.locator('[data-vorschlaege="mixer"] [aria-selected="true"]');
  await expect(aktiv).toHaveCount(1);
  await expect(suche).toHaveAttribute('aria-activedescendant', /vorschlaege-mixer/);
  const gewaehlt = (await aktiv.textContent())!.replaceAll('\u00AD', '');
  await page.keyboard.press('Enter');
  await expect(suche).toHaveValue(gewaehlt);
  await expect(optionen).toHaveCount(0);

  // Escape schließt, ohne den Text zu ändern.
  await suche.fill('ba');
  await page.keyboard.press('Escape');
  await expect(suche).toHaveAttribute('aria-expanded', 'false');
  await expect(suche).toHaveValue('ba');
});

test('Mixer: Allergenfilter blendet Zutaten in der Vorschlagsliste aus', async ({ page }) => {
  await starte(page, '#/mixer');
  const suche = page.getByRole('combobox', { name: 'Zutat suchen' });
  const optionen = page.locator('[data-vorschlaege="mixer"] [role="option"]');
  await suche.fill('vollmilch');
  await expect(optionen.first()).toBeVisible();
  await page.locator('.allergen-knopf').click();
  await page.locator('#blatt-allergene input[data-group="milch"]').check();
  await page.keyboard.press('Escape');
  await suche.fill('vollmilch');
  await expect(optionen).toHaveCount(0);
});

test('Ideen: unbekannte Zutat anlegen führt zurück zu den Ideen, die Zutat ist gewählt', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  await page.getByLabel('Zutaten, getrennt durch Komma').fill('Teigmasse');
  await page.locator('[data-ideen-zeigen]').click();
  await page.locator('[data-eigen-anlegen]').click();
  await page.getByRole('button', { name: 'Ja, als eigene Zutat anlegen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Ideen' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Nach Zutaten' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-ideen-gewaehlt]')).toContainText('Teigmasse');
  await expect(page.getByLabel('Zutaten, getrennt durch Komma')).toHaveValue('');
});

test('Ideen: Abbrechen beim Anlegen führt ebenfalls zu den Ideen zurück', async ({ page }) => {
  await starte(page, '#/ideen');
  await page.getByRole('tab', { name: 'Nach Zutaten' }).click();
  await page.getByLabel('Zutaten, getrennt durch Komma').fill('Teigmasse');
  await page.locator('[data-ideen-zeigen]').click();
  await page.locator('[data-eigen-anlegen]').click();
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Shake-Ideen' })).toBeVisible();
});