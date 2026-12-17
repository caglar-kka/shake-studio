/** Korrekturen nach dem Prüfbericht im echten Browser: voller Speicher, Namengrenze, kaputte Daten im Mixer. */
import { expect, test, type Page } from '@playwright/test';
import { mixe, starte } from './helfer';

/** Der Speicher nimmt diesen Eintrag nicht an: wie bei vollem Speicher. */
const speicherVoll = (page: Page, schluessel: string) =>
  page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key) throw new DOMException('voll', 'QuotaExceededError');
      original.call(this, name, value);
    };
  }, schluessel);

const eintrag = (page: Page, schluessel: string) => page.evaluate((key) => localStorage.getItem(key), schluessel);

test('Voller Speicher bei den Vorlieben: verständliche Meldung, nichts geändert', async ({ page }) => {
  await starte(page, '#/vorlieben');
  await speicherVoll(page, 'shake-studio:vorlieben');
  const liste = page.locator('[data-vorlieben-liste="magich"]');
  await liste.locator('[data-vorlieben-feld]').fill('Banane');
  await liste.locator('[data-vorlieben-hinzufuegen]').click();
  await expect(page.locator('[data-vorlieben-meldung]')).toHaveText('Nicht gespeichert: Der Speicher ist voll.');
  expect(await eintrag(page, 'shake-studio:vorlieben')).toBeNull();
});

test('Voller Speicher beim Speichern eines Shakes: Meldung, kein Eintrag', async ({ page }) => {
  await starte(page, '#/mixer');
  await mixe(page, 'Banane');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await speicherVoll(page, 'shake-studio:shakes');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText('Nicht gespeichert: Der Speicher ist voll.')).toBeVisible();
  expect(await eintrag(page, 'shake-studio:shakes')).toBeNull();
});

test('Shake-Name: Grenze steht da, wird beim Erreichen gemeldet und beim Einfügen nicht still gekürzt', async ({ page }) => {
  await starte(page, '#/mixer');
  await mixe(page, 'Banane');
  await page.getByRole('button', { name: 'Weiter' }).click();
  const feld = page.getByLabel('Name deines Shakes');
  await expect(page.locator('#shake-name-hinweis')).toHaveText('Höchstens 30 Zeichen.');
  await expect(feld).toHaveAttribute('maxlength', '30');
  await expect(page.locator('#shake-name-grenze')).toHaveText('');

  await feld.fill('x'.repeat(30));
  await expect(page.locator('#shake-name-grenze')).toHaveText('Du hast die Höchstlänge von 30 Zeichen erreicht.');
  await feld.fill('kurz');
  await expect(page.locator('#shake-name-grenze')).toHaveText('');

  // Einfügen eines zu langen Textes: Das Feld nimmt 30 Zeichen, und es wird gesagt, dass der Rest fehlt.
  await feld.fill('');
  await feld.evaluate((element: HTMLInputElement, text) => {
    element.focus();
    const daten = new DataTransfer();
    daten.setData('text', text);
    element.dispatchEvent(new ClipboardEvent('paste', { clipboardData: daten, bubbles: true, cancelable: true }));
    element.value = text.slice(0, element.maxLength);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }, 'y'.repeat(45));
  await expect(feld).toHaveValue('y'.repeat(30));
  await expect(page.locator('#shake-name-grenze')).toHaveText('Der eingefügte Text war zu lang und wurde nach 30 Zeichen abgeschnitten.');
});

test('Kaputte gespeicherte Shakes: Warnung im Mixer, Speichern überschreibt nichts', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('shake-studio:shakes') === null) localStorage.setItem('shake-studio:shakes', '{kaputt');
  });
  await starte(page, '#/mixer');
  const warnung = page.locator('[data-mixer-problem="mixer.problem.shakes"]');
  await expect(warnung).toBeVisible();
  await expect(warnung).toContainText('Deine gespeicherten Shakes sind nicht lesbar');
  await mixe(page, 'Banane');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText('Nicht gespeichert: Gespeicherte Daten nicht lesbar.')).toBeVisible();
  expect(await eintrag(page, 'shake-studio:shakes')).toBe('{kaputt');
});

test('Kaputte eigene Zutaten: Warnung im Mixer, Speichern eines Shakes ändert sie nicht', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('shake-studio:eigene-zutaten') === null) localStorage.setItem('shake-studio:eigene-zutaten', '{kaputt');
  });
  await starte(page, '#/mixer');
  const warnung = page.locator('[data-mixer-problem="mixer.problem.eigene"]');
  await expect(warnung).toBeVisible();
  await expect(warnung).toContainText('eigenen Zutaten sind nicht lesbar');
  await mixe(page, 'Banane');
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Gespeichert' })).toBeVisible();
  expect(await eintrag(page, 'shake-studio:eigene-zutaten')).toBe('{kaputt');
});

test('Ohne Probleme keine Warnung im Mixer', async ({ page }) => {
  await starte(page, '#/mixer');
  await expect(page.locator('[data-mixer-problem]')).toHaveCount(0);
});
