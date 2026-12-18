/**
 * Bei 320 px und 200 % Schrift nehmen der dauerhafte Sicherheitshinweis und die zweizeilige Navigation viel Höhe.
 * Wer mit der Tab-Taste durch die Seite geht, darf nie bei einem Feld oder Knopf landen, den die feste Fußleiste verdeckt.
 * Der Sicherheitshinweis selbst bleibt dabei in jedem Fall in der Seite.
 *
 * Zwei Fenster: In 320 × 640 nähme die Leiste mehr als 45 % der Höhe ein und scrollt deshalb mit (platz.ts, „data-eng“):
 * Dann kann sie nichts verdecken. In 320 × 900 bleibt sie bei 200 % fest; nur dort ist die Messung aussagekräftig.
 */
import { expect, test, type Page } from '@playwright/test';
import { speichereShake, starte } from './helfer';
import { grosseSchrift, skaliere, type Art } from './schrift';

test.setTimeout(240_000);

/** Wie viel des fokussierten Elements die feste Fußleiste verdeckt; `null`, wenn es nichts zu messen gibt (Leiste scrollt mit). */
async function verdeckt(page: Page): Promise<{ element: string; ueberdeckt: number } | null> {
  return page.evaluate(() => {
    const aktiv = document.activeElement as HTMLElement | null;
    const leiste = document.querySelector<HTMLElement>('.app-bottom');
    if (!aktiv || aktiv === document.body || !leiste || leiste.contains(aktiv) || !aktiv.checkVisibility()) return null;
    if (getComputedStyle(leiste).position !== 'sticky') return null;
    const kasten = aktiv.getBoundingClientRect();
    const name = `${aktiv.tagName.toLowerCase()}${aktiv.id ? `#${aktiv.id}` : ''} „${(aktiv.textContent ?? aktiv.getAttribute('aria-label') ?? '').trim().slice(0, 30)}“`;
    const frei = leiste.getBoundingClientRect().top;
    // Ein Abschnitt, der höher ist als der freie Bereich, kann nur zum Teil zu sehen sein: Dann muss sein Anfang im Bild liegen.
    if (kasten.height > frei) return { element: name, ueberdeckt: kasten.top >= -1 && kasten.top < frei - 20 ? 0 : 1000 };
    return { element: name, ueberdeckt: Math.max(0, kasten.bottom - frei) };
  });
}

/** Geht eine Ansicht mit der Tab-Taste durch. Gibt die verdeckten Elemente zurück und wie viele gemessen wurden. */
async function geheDurch(page: Page, hash: string, art: Art, ohneAbstand = false): Promise<{ probleme: string[]; gemessen: number }> {
  await page.goto(`/${hash}`);
  await page.reload();
  await expect(page.locator('h1').first()).toBeVisible();
  await skaliere(page, art);
  // Kontrolle: Ohne den Abstand, den die Seite beim Springen lässt, muss die Messung Verdecktes finden.
  if (ohneAbstand) await page.evaluate(() => document.documentElement.style.setProperty('scroll-padding-bottom', '0'));
  // Der Sicherheitshinweis ist in der Seite, fest oder am Ende.
  await expect(page.locator('.app-bottom .safety-bar')).toHaveCount(1);
  const probleme: string[] = [];
  let gemessen = 0;
  await page.locator('body').click({ position: { x: 1, y: 1 } });
  for (let schritt = 0; schritt < 80; schritt += 1) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(30);
    const messung = await verdeckt(page);
    if (!messung) continue;
    gemessen += 1;
    if (messung.ueberdeckt > 1) probleme.push(`${hash}: ${messung.element} um ${Math.round(messung.ueberdeckt)} px verdeckt`);
  }
  return { probleme, gemessen };
}

const ANSICHTEN = ['#/', '#/mixer', '#/zutaten/neu', '#/vorlieben', '#/ideen', '#/info', '#/rezept/dattel-zimt-shake', '#/meine-shakes'];

for (const hoehe of [640, 900]) {
  for (const art of ['browser', 'text'] as const satisfies Art[]) {
    test(`320 × ${hoehe}, 200 % (${art}): Tab landet nie hinter Sicherheitshinweis und Navigation`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: hoehe });
      await grosseSchrift(page, art);
      await starte(page, '#/mixer');
      await speichereShake(page, 'Fokus-Test', 'Banane', 'Haferflocken');
      const probleme: string[] = [];
      let gemessen = 0;
      for (const hash of ANSICHTEN) {
        const ergebnis = await geheDurch(page, hash, art);
        probleme.push(...ergebnis.probleme);
        gemessen += ergebnis.gemessen;
      }
      expect(probleme).toEqual([]);
      // Bei der festen Leiste muss wirklich gemessen worden sein, sonst bewiese der Test nichts.
      // („browser“ macht die Leiste auch in 900 px Höhe so hoch, dass sie mitscrollt; nur „text“ lässt sie fest.)
      if (hoehe === 900 && art === 'text') expect(gemessen).toBeGreaterThan(100);
      test.info().annotations.push({ type: 'gemessen', description: `${gemessen} Elemente bei fester Leiste` });
    });
  }
}

test('Kontrolle: ohne Abstand beim Springen findet die Messung verdeckte Felder', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await grosseSchrift(page, 'text');
  await starte(page, '#/mixer');
  const funde = [...(await geheDurch(page, '#/zutaten/neu', 'text', true)).probleme, ...(await geheDurch(page, '#/vorlieben', 'text', true)).probleme];
  expect(funde.length).toBeGreaterThan(0);
});
