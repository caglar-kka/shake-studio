import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { imagesById, KENNZEICHEN_RECHTS, photo } from '../src/oberflaeche/bild';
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
    // Sichtbar „KI“, dazu der volle Text für Screenreader.
    expect(box.textContent).toBe('KIKI-generiert');
    expect(box.all('span').find((s) => s.attributes['aria-hidden'] === 'true')!.textContent).toBe('KI');
    expect(box.all('span').find((s) => s.attributes.class === 'visually-hidden')!.textContent).toBe('KI-generiert');
  });

  it('ordnet Dateinamen der Rezept-ID zu', () => {
    expect(images).toEqual({ 'dattel-zimt-shake': '/assets/dattel.jpg' });
  });

  it.each([
    ['aus', false, ''],
    ['an', true, 'KIKI-generiert'],
  ])('zeigt das Bild mit Alternativtext, Kennzeichen %s', (_, marked, text) => {
    const box = render('dattel-zimt-shake', marked);
    expect(box.all('img')[0]?.attributes).toMatchObject({ src: '/assets/dattel.jpg', alt: 'Symbolbild: Test' });
    expect(box.textContent).toBe(text);
  });

  it('Kennzeichen sitzt links unten, nur bei dafür vermerkten Bildern rechts, immer als lesbarer Text', () => {
    const rechts = imagesById({ '../bilder/rezepte/nuss-honig-shake.jpg': '/assets/n.jpg', '../bilder/rezepte/start.jpg': '/assets/s.jpg' });
    const label = (id: string) =>
      (photo(id, 'photo--card', 'x', rechts, true) as unknown as Element).all('span').find((s) => s.attributes.class?.includes('photo__label--ai'))!;
    expect(label('start').attributes.class).not.toContain('photo__label--rechts');
    expect(label('nuss-honig-shake').attributes.class).toContain('photo__label--rechts');
    expect(label('start').textContent).toBe('KIKI-generiert');
    // Der Block ist nicht für Screenreader versteckt; nur die sichtbare Kurzform „KI“.
    expect(label('start').attributes['aria-hidden']).toBeUndefined();
    expect(label('start').all('span').some((s) => s.attributes.class === 'visually-hidden' && s.textContent === 'KI-generiert')).toBe(true);
    expect(KENNZEICHEN_RECHTS.has('start')).toBe(false);
  });

  it.each([false, true])('behält ohne Bild den Platzhalter und kennzeichnet nichts (Kennzeichen %s)', (marked) => {
    const box = render('bananenbrot-shake', marked);
    expect(box.all('img')).toHaveLength(0);
    expect(box.textContent).toBe('Foto folgt');
  });
});
