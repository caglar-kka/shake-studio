/**
 * Auftrag 6, Teil 4a: Mit der vollständigen Beispieldatei (e2e/anbieter-beispiel.txt, erfundene Angaben) zeigt die App
 * in „Info“ die Links zu Impressum und Datenschutz, und die Direktaufrufe öffnen beide Seiten.
 * Den Fall mit unvollständigen Angaben prüft tests/ueber-build.test.mjs am echten Build.
 */
import { expect, test } from '@playwright/test';
import { starte } from './helfer';

test('Info zeigt beide Links, und die Direktaufrufe öffnen Impressum und Datenschutz', async ({ page }) => {
  await starte(page, '#/info');
  await expect(page.getByRole('heading', { level: 1, name: 'Info' })).toBeVisible();
  await expect(page.locator('a[href="#/impressum"]').first()).toBeVisible();
  await expect(page.locator('a[href="#/datenschutz"]').first()).toBeVisible();

  await page.goto('/#/impressum');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Impressum' })).toBeVisible();
  await expect(page.locator('main')).toContainText('Max Beispiel');

  await page.goto('/#/datenschutz');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: /Datenschutz/ })).toBeVisible();
});
