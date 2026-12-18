/**
 * Baut die App mit erfundenen Angaben („Max Beispiel“) und prüft „Über Shake-Studio“ und die Release-Prüfung am echten Build.
 * Als .mjs, weil das Projekt keine Node-Typen hat; die Typprüfung (tsc) läuft nur über .ts.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const VOLL = 'Name = Max Beispiel\nStrasse = Testweg 1\nPLZ = 00000\nOrt = Teststadt\nE-Mail = test@example.invalid\nTelefon =\n';
const OHNE_NAME = VOLL.replace('Name = Max Beispiel', 'Name =');

describe('Build mit erfundenen Angaben', () => {
  const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
  const wurzel = fileURLToPath(new URL('..', import.meta.url));
  const ordner = mkdtempSync(join(tmpdir(), 'shake-ueber-'));
  afterAll(() => rmSync(ordner, { recursive: true, force: true }));

  const baue = (anbieter, ...argumente) => {
    const zufall = Math.random().toString(36).slice(2);
    const datei = join(ordner, `anbieter-${zufall}.txt`);
    writeFileSync(datei, anbieter);
    const ziel = join(ordner, `dist-${zufall}`);
    try {
      execFileSync(process.execPath, [vite, 'build', '--outDir', ziel, '--emptyOutDir', ...argumente], {
        cwd: wurzel,
        env: { ...process.env, SHAKE_ANBIETER_DATEI: datei },
        stdio: 'pipe',
      });
      return { ok: true, ziel, meldung: '' };
    } catch (fehler) {
      return { ok: false, ziel, meldung: `${fehler.stdout ?? ''}${fehler.stderr ?? ''}` };
    }
  };
  const bundle = (ziel) =>
    readdirSync(join(ziel, 'assets'))
      .filter((name) => name.endsWith('.js'))
      .map((name) => readFileSync(join(ziel, 'assets', name), 'utf8'))
      .join('\n');

  it('normaler Build mit Namen: der Name steht in der App', () => {
    const ergebnis = baue(VOLL);
    expect(ergebnis.ok, ergebnis.meldung).toBe(true);
    expect(bundle(ergebnis.ziel)).toContain('Max Beispiel');
  }, 180_000);

  it('normaler Build ohne Namen: baut weiter, ohne Namen in der App', () => {
    const ergebnis = baue(OHNE_NAME);
    expect(ergebnis.ok, ergebnis.meldung).toBe(true);
    expect(bundle(ergebnis.ziel)).not.toContain('Max Beispiel');
  }, 180_000);

  it('Release-Build ohne Namen bricht mit klarer Meldung ab', () => {
    const ergebnis = baue(OHNE_NAME, '--mode', 'release');
    expect(ergebnis.ok).toBe(false);
    expect(ergebnis.meldung).toContain('Release-Build abgebrochen');
    expect(ergebnis.meldung).toContain('Name');
  }, 180_000);

  // Auftrag 6, Teil 4a: Fehlt eine Pflichtangabe des Impressums, zeigt die App nur den Namen im Über-Bereich.
  for (const [fehlt, feld] of [['Strasse', 'Strasse = Testweg 1'], ['PLZ', 'PLZ = 00000'], ['Ort', 'Ort = Teststadt'], ['E-Mail', 'E-Mail = test@example.invalid']]) {
    const unvollstaendig = VOLL.replace(feld, `${feld.split(' = ')[0]} =`);
    it(`ohne ${fehlt}: normaler Build zeigt nur den Namen, keine Anschrift, kein Impressum; Release-Build bricht ab`, () => {
      const normal = baue(unvollstaendig);
      expect(normal.ok, normal.meldung).toBe(true);
      const inhalt = bundle(normal.ziel);
      expect(inhalt).toContain('Max Beispiel');
      for (const angabe of ['Testweg 1', 'Teststadt', 'test@example.invalid']) expect(inhalt, angabe).not.toContain(angabe);
      expect(normal.meldung).toBe('');
      const release = baue(unvollstaendig, '--mode', 'release');
      expect(release.ok).toBe(false);
      expect(release.meldung).toContain('Release-Build abgebrochen');
      expect(release.meldung).toContain(fehlt);
    }, 240_000);
  }
  it('Release-Build mit allen Angaben läuft durch', () => {
    const ergebnis = baue(VOLL, '--mode', 'release');
    expect(ergebnis.ok, ergebnis.meldung).toBe(true);
    expect(bundle(ergebnis.ziel)).toContain('Max Beispiel');
  }, 180_000);
});
