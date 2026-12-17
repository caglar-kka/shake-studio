/**
 * „Über Shake-Studio“ und die Release-Prüfung. Alle Angaben sind erfunden („Max Beispiel“);
 * echte Angaben stehen nur in anbieter.txt und gelangen nie in Code oder Tests.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseProviderName, releaseProblem } from '../src/kern/rechtliches';
import { aboutLines, aboutSection } from '../src/oberflaeche/ueber';
import { Element, fakeDocument } from './dom-attrappe';

const VOLL = 'Name = Max Beispiel\nStrasse = Testweg 1\nPLZ = 00000\nOrt = Teststadt\nE-Mail = test@example.invalid\nTelefon =\n';
const OHNE_NAME = VOLL.replace('Name = Max Beispiel', 'Name =');

beforeEach(() => vi.stubGlobal('document', fakeDocument));
afterEach(() => vi.unstubAllGlobals());

describe('Über Shake-Studio (Anzeige)', () => {
  it('mit Namen: App-Name, Version und „Konzept und Entwicklung“', () => {
    expect(aboutLines('0.9.0', 'Max Beispiel')).toEqual(['Shake-Studio', 'Version 0.9.0', 'Konzept und Entwicklung: Max Beispiel']);
  });

  it('ohne Namen: nur App-Name und Version', () => {
    expect(aboutLines('0.9.0', '')).toEqual(['Shake-Studio', 'Version 0.9.0']);
    expect(aboutLines('0.9.0', '   ')).toEqual(['Shake-Studio', 'Version 0.9.0']);
  });

  it('ist normaler, immer sichtbarer Text: kein Aufklappen, kein Knopf, kein Link, kein © und keine Jahreszeile', () => {
    for (const name of ['Max Beispiel', '']) {
      const section = aboutSection('1.2.3', name) as unknown as Element;
      const text = section.textContent;
      expect(section.all('details')).toHaveLength(0);
      expect(section.all('summary')).toHaveLength(0);
      expect(section.all('button')).toHaveLength(0);
      expect(section.all('a')).toHaveLength(0);
      expect(section.attributes['aria-expanded']).toBeUndefined();
      expect(text).toContain('Über Shake-Studio');
      expect(text).toContain('Version 1.2.3');
      expect(text).not.toMatch(/©|\(c\)|Alle Rechte|Erstveröffentlichung|20\d\d/i);
    }
  });
});

describe('anbieter.txt: Name', () => {
  it('liest den Namen, auch mit Kommentaren und Leerzeichen', () => {
    expect(parseProviderName(VOLL)).toBe('Max Beispiel');
    expect(parseProviderName('# Kommentar\n  name  =  Max Beispiel  \n')).toBe('Max Beispiel');
  });

  it('liefert leer, wenn der Name fehlt', () => {
    expect(parseProviderName(OHNE_NAME)).toBe('');
    expect(parseProviderName('Ort = Teststadt')).toBe('');
    expect(parseProviderName('')).toBe('');
  });
});

describe('Release-Prüfung', () => {
  it('lässt vollständige Angaben durch', () => {
    expect(releaseProblem(VOLL)).toBeNull();
  });

  it('bricht ab und sagt, was fehlt', () => {
    const ohneName = releaseProblem(OHNE_NAME);
    expect(ohneName).toContain('Release-Build abgebrochen');
    expect(ohneName).toContain('Name');
    expect(ohneName).not.toContain('Strasse,');
    const nichts = releaseProblem('');
    for (const feld of ['Name', 'Strasse', 'PLZ', 'Ort', 'E-Mail']) expect(nichts).toContain(feld);
    expect(releaseProblem(null)).toContain('fehlt die Datei');
  });
});

