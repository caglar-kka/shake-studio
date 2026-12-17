import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import texte from '../src/inhalte/texte.de.json';
import { infoLink } from '../src/oberflaeche/info-knopf';
import { emptyDraft, mixerFoods, mixerView } from '../src/oberflaeche/mixer';
import {
  FAVORITES_HREF,
  IDEAS_HREF,
  IMPRINT_HREF,
  INFO_HREF,
  MIXER_DONE_HREF,
  MIXER_HREF,
  OVERVIEW_HREF,
  PRIVACY_HREF,
  CUSTOM_HREF,
  SHAKES_HREF,
  pageFromHash,
  shakeHref,
} from '../src/oberflaeche/routen';
import { validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

describe('Hauptseiten zur Adresse', () => {
  it('Ideen sind eine eigene Hauptseite und nicht mehr „Mixer“', () => {
    expect(pageFromHash(IDEAS_HREF)).toBe('ideen');
  });

  it('übrige Zuordnungen bleiben, auch eigene Zutaten gehören zum Mixer', () => {
    expect(pageFromHash(OVERVIEW_HREF)).toBe('rezepte');
    expect(pageFromHash('')).toBe('rezepte');
    expect(pageFromHash(FAVORITES_HREF)).toBe('favoriten');
    for (const hash of [MIXER_HREF, MIXER_DONE_HREF, SHAKES_HREF, shakeHref('abc'), CUSTOM_HREF, `${CUSTOM_HREF}/neu`]) {
      expect(pageFromHash(hash), hash).toBe('mixer');
    }
  });

  it('Info und ihre Unterseiten bleiben „info“', () => {
    for (const hash of [INFO_HREF, IMPRINT_HREF, PRIVACY_HREF]) expect(pageFromHash(hash), hash).toBe('info');
  });
});

describe('Texte der Navigation', () => {
  it('vier Wörter für die Navigation, „Info“ mit sichtbarem Wort', () => {
    expect([texte['nav.rezepte'], texte['nav.ideen'], texte['nav.favoriten'], texte['nav.info']]).toEqual([
      'Rezepte',
      'Ideen',
      'Favoriten',
      'Info',
    ]);
    expect(texte['nav.mixer']).toBe('Mixer');
    // Die Überschrift der Ideen-Seite bleibt.
    expect(texte['ideen.titel']).toBe('Shake-Ideen');
  });
});

describe('Info-Knopf', () => {
  it('ist ein Link zur Info-Seite mit Symbol und dem Wort „Info“', () => {
    const link = infoLink() as unknown as Element;
    expect(link.tag).toBe('a');
    expect(link.attributes.href).toBe(INFO_HREF);
    expect(link.textContent).toBe('Info');
    expect(link.all('svg')).toHaveLength(1);
    // Der Name kommt vom sichtbaren Wort, nicht von einem anderen Text.
    expect(link.attributes['aria-label']).toBeUndefined();
  });
});

describe('Mixer-Kopf', () => {
  it('hat „Info“ oben, den Link zu den eigenen Zutaten und keinen Textlink „Shake-Ideen“', () => {
    const view = mixerView(emptyDraft(), mixerFoods(validFoods()), {});
    const page = new Element('div');
    page.append(...(view.content as unknown as Element[]));
    const links = page.all('a');
    expect(links.filter((a) => a.attributes.href === INFO_HREF)).toHaveLength(1);
    expect(links.some((a) => a.attributes.href === CUSTOM_HREF)).toBe(true);
    expect(links.some((a) => a.attributes.href === IDEAS_HREF)).toBe(false);
    expect(links.some((a) => a.textContent === 'Shake-Ideen')).toBe(false);
  });
});
