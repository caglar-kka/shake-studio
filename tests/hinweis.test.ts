import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { linseedLevel } from '../src/kern/hinweise';
import { hintBox } from '../src/oberflaeche/detail';
import { t } from '../src/oberflaeche/texte';
import { Element, fakeDocument } from './dom-attrappe';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const render = (grams: number) =>
  hintBox({ kind: 'leinsamen', grams, level: linseedLevel(grams) }, 2) as unknown as Element;
const points = (box: Element) => box.all('li').map((item) => item.textContent);
const BASE = () => [
  t('leinsamen.aufdruck'),
  t('leinsamen.bfr'),
  t('leinsamen.regel'),
  t('leinsamen.garantie'),
  t('leinsamen.erwachsene'),
];

describe('Leinsamen-Hinweis', () => {
  it('nennt die Menge vor allen Punkten', () => {
    const box = render(16);
    expect(box.all('p')[0]?.textContent).toBe('In diesem Rezept: 16 g rohe, geschrotete Leinsamen bei 2 Portionen.');
  });

  it('zeigt ohne Warnstufe nur die allgemeinen Punkte', () => {
    expect(points(render(8))).toEqual(BASE());
  });

  it.each([
    [16, 'leinsamen.stufe1'],
    [24, 'leinsamen.stufe2'],
  ] as const)('stellt bei %i g die Warnung an den Anfang', (grams, key) => {
    const box = render(grams);
    expect(points(box)).toEqual([t(key), ...BASE()]);
    expect(box.all('li')[0]?.all('strong')).toHaveLength(1);
  });

  it('bleibt ohne Aufklappen sichtbar', () => {
    expect(render(24).all('details')).toHaveLength(0);
  });
});
