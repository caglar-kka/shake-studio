import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import draft from '../docs/datenschutz-entwurf.md?raw';
import { DATA_KEY, DRAFT_KEY, FILTER_KEY, RECENT_KEY, SHAKES_KEY } from '../src/kern/nutzerdaten';
import { parseProvider, privacyBlocks, type Legal, type Provider } from '../src/kern/rechtliches';
import { imprintView, legalCards, privacyView } from '../src/oberflaeche/rechtliches';
import { Element, fakeDocument } from './dom-attrappe';

// Erfundene Testperson; echte Angaben gehören nur in anbieter.txt.
const FILLED = 'Name = Erika Beispiel\nStrasse = Testweg 1\nPLZ = 00000\nOrt = Teststadt\nE-Mail = test@example.invalid\nTelefon =\n';

const provider = (text = FILLED): Provider => parseProvider(text).provider!;
const legal = (text = FILLED): Legal => ({ provider: provider(text), privacy: privacyBlocks(draft, provider(text)) });
const textOf = (nodes: unknown[]) => (nodes as Element[]).map((node) => node.textContent).join('\n');
const linksOf = (nodes: unknown[]) => (nodes as Element[]).flatMap((node) => node.all('a').map((a) => a.attributes.href));

beforeEach(() => vi.stubGlobal('document', fakeDocument));
afterEach(() => vi.unstubAllGlobals());

describe('anbieter.txt', () => {
  it('meldet jede fehlende Pflichtangabe; Telefon ist freiwillig', () => {
    expect(parseProvider('# Name = nur Kommentar\nName =\n')).toEqual({
      provider: null,
      missing: ['Name', 'Strasse', 'PLZ', 'Ort', 'E-Mail'],
    });
    expect(parseProvider(FILLED).missing).toEqual([]);
  });

  it('lehnt eine unvollständige PLZ ab', () => {
    expect(parseProvider(FILLED.replace('00000', '123')).missing).toEqual(['PLZ']);
  });
});

describe('ohne vollständige Angaben', () => {
  it('zeigt nur den kurzen Hinweis, ohne Verweise und Platzhalter', () => {
    const cards = legalCards(null);
    const text = textOf(cards);
    expect(text).toContain('Kein Konto, kein Tracking');
    expect(text).toContain('bleiben auf deinem Gerät');
    expect(text).toContain('Netlify technische Daten wie deine IP-Adresse');
    expect(text).not.toMatch(/Impressum|Ausführliche|\[/);
    expect(linksOf(cards)).toEqual([]);
  });
});

describe('mit vollständigen Angaben', () => {
  it('verlinkt Datenschutzerklärung und Impressum', () => {
    expect(linksOf(legalCards(legal()))).toEqual(['#/datenschutz', '#/impressum']);
  });

  it('füllt die Erklärung ohne Platzhalter und interne Notizen', () => {
    const text = textOf(privacyView(legal()));
    for (const value of ['Erika Beispiel', 'Testweg 1', '00000 Teststadt', 'test@example.invalid']) expect(text).toContain(value);
    expect(text).toContain('Widerspruchsrecht');
    expect(text).not.toMatch(/\[[A-ZÄÖÜ]{2,}|Interne Notizen|Telefon:|ENTWURF –/);
  });

  it('nennt jeden Eintrag, den die App im lokalen Speicher anlegt', () => {
    const text = textOf(privacyView(legal()));
    for (const key of [DATA_KEY, SHAKES_KEY, FILTER_KEY, RECENT_KEY, DRAFT_KEY]) expect(text).toContain(key);
  });

  it('zeigt Telefon nur, wenn angegeben', () => {
    const phone = FILLED.replace('Telefon =', 'Telefon = 000 123');
    expect(textOf(imprintView(legal()))).not.toContain('Telefon');
    expect(textOf(imprintView(legal(phone)))).toContain('Telefon: 000 123');
    expect(textOf(privacyView(legal(phone)))).toContain('Telefon: 000 123');
  });

  it('bricht bei einem unbekannten Platzhalter im Entwurf ab', () => {
    expect(() => privacyBlocks('## A\n\n[NEUES FELD]', provider())).toThrow('NEUES FELD');
  });
});
