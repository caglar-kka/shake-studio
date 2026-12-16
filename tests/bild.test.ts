import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { imagesById, photo } from '../src/oberflaeche/bild';
import { Element, fakeDocument } from './dom-attrappe';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const images = imagesById({ '../bilder/rezepte/dattel-zimt-shake.jpg': '/assets/dattel.jpg' });
// Die Einstellung wird hier ausdrücklich übergeben: Umstellen darf den Build nicht brechen.
const render = (id: string, marked: boolean) =>
  photo(id, 'photo--card', 'Symbolbild: Test', images, marked) as unknown as Element;

describe('Rezeptbilder', () => {
  it('kennzeichnet die Bilder ohne weitere Angabe als KI-generiert', () => {
    const box = photo('dattel-zimt-shake', 'photo--card', 'Symbolbild: Test', images) as unknown as Element;
    expect(box.textContent).toBe('KI-generiert');
  });

  it('ordnet Dateinamen der Rezept-ID zu', () => {
    expect(images).toEqual({ 'dattel-zimt-shake': '/assets/dattel.jpg' });
  });

  it.each([
    ['aus', false, ''],
    ['an', true, 'KI-generiert'],
  ])('zeigt das Bild mit Alternativtext, Kennzeichen %s', (_, marked, text) => {
    const box = render('dattel-zimt-shake', marked);
    expect(box.all('img')[0]?.attributes).toMatchObject({ src: '/assets/dattel.jpg', alt: 'Symbolbild: Test' });
    expect(box.textContent).toBe(text);
  });

  it.each([false, true])('behält ohne Bild den Platzhalter und kennzeichnet nichts (Kennzeichen %s)', (marked) => {
    const box = render('bananenbrot-shake', marked);
    expect(box.all('img')).toHaveLength(0);
    expect(box.textContent).toBe('Foto folgt');
  });
});
