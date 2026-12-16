import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Photo } from '../src/kern/foto';
import { discardPhoto, photoChoice, type PhotoChoice, type Prepared } from '../src/oberflaeche/foto';
import { savedView, mixerFoods } from '../src/oberflaeche/mixer';
import { validFoods } from './daten';
import { Element, fakeDocument } from './dom-attrappe';

beforeAll(() => vi.stubGlobal('document', fakeDocument));
afterAll(() => vi.unstubAllGlobals());

const photo: Photo = { typ: 'image/jpeg', daten: new ArrayBuffer(4) };
const settle = () => new Promise((resolve) => setTimeout(resolve));

function field(choice: PhotoChoice, prepare: () => Promise<Prepared>) {
  const busy: boolean[] = [];
  const root = photoChoice(choice, (value) => busy.push(value), prepare) as unknown as Element;
  const button = (label: string) => root.all('button').find((node) => node.textContent === label);
  const pick = (index: number) => {
    const input = root.all('input')[index] as Element & { files?: unknown[] };
    input.files = [{}];
    input.fire('change');
  };
  const status = () => root.all('p').find((node) => node.attributes.role === 'status')!.textContent;
  return { root, button, pick, status, busy };
}

describe('Foto beim Speichern wählen', () => {
  it('bietet Kamera und Galerie, zeigt eine Vorschau und entfernt sie wieder', async () => {
    const choice: PhotoChoice = {};
    const { root, button, pick, busy } = field(choice, async () => ({ ok: true, photo }));
    expect(root.all('input').map((input) => input.attributes.capture)).toEqual(['environment', undefined]);
    expect(button('Foto entfernen')).toBeUndefined();
    pick(1);
    await settle();
    expect(choice.photo).toBe(photo);
    expect(root.all('img')[0]!.attributes.alt).toBe('Vorschau deines Fotos');
    expect(busy).toEqual([true, false]);
    button('Foto entfernen')!.click();
    expect(choice.photo).toBeUndefined();
    expect(root.all('img')).toEqual([]);
  });

  it('sagt bei einem unbrauchbaren Bild, dass auch ohne Foto gespeichert werden kann', async () => {
    const choice: PhotoChoice = {};
    const { pick, status } = field(choice, async () => ({ ok: false, reason: 'bild' }));
    pick(0);
    await settle();
    expect(choice.photo).toBeUndefined();
    expect(status()).toContain('oder speichere ohne Foto');
  });

  it('übernimmt nach dem Verwerfen kein verspätetes Ergebnis', async () => {
    const choice: PhotoChoice = {};
    let done: (value: Prepared) => void = () => undefined;
    const { pick } = field(choice, () => new Promise((resolve) => (done = resolve)));
    pick(0);
    expect(choice.pending).toBeDefined();
    discardPhoto(choice);
    done({ ok: true, photo });
    await settle();
    expect(choice.photo).toBeUndefined();
  });
});

describe('Bestätigung ohne Foto', () => {
  it('meldet, dass der Shake ohne Foto gespeichert wurde', () => {
    const shake = { id: 'user:a', name: 'A', created: '2026-12-16T10:00:00.000Z', ingredients: [{ foodId: 'banane', amount: 50 }] };
    const root = new Element('div');
    root.append(...(savedView(shake, mixerFoods(validFoods()), [], 'shakes.gespeichert.ohnefoto') as unknown as Element[]));
    expect(root.textContent).toContain('Der Shake ist gespeichert, aber ohne Foto');
  });
});
