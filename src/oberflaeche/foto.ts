/**
 * Fotos vorbereiten (verkleinern, neu als JPEG speichern) und anzeigen.
 * Das Neuzeichnen dreht das Bild richtig herum und lässt Standort- und Kameradaten weg.
 */
import { cleanJpeg, isStorablePhoto, PHOTO_EDGE_MAX, PHOTO_TYPE, type Photo } from '../kern/foto';
import { el, icon } from './dom';
import { t, type TextKey } from './texte';

/** Größere Dateien werden gar nicht erst geöffnet. */
export const INPUT_MAX_BYTES = 40_000_000;
const QUALITIES = [0.85, 0.7, 0.55, 0.4];

export interface Picture {
  width: number;
  height: number;
  /** Zeichnet in der Zielgröße und speichert als JPEG. */
  encode(width: number, height: number, quality: number): Promise<ArrayBuffer>;
  close(): void;
}

/** Ein <img> beachtet die Ausrichtung aus der Datei (image-orientation: from-image). */
async function openInBrowser(file: Blob): Promise<Picture> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
  return {
    width: image.naturalWidth,
    height: image.naturalHeight,
    async encode(width, height, quality) {
      const canvas = el('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Kein Zeichenkontext');
      // JPEG kennt keine Durchsichtigkeit; ohne Hintergrund würde sie schwarz.
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, PHOTO_TYPE, quality));
      if (!blob) throw new Error('Bild nicht gespeichert');
      return blob.arrayBuffer();
    },
    close: () => URL.revokeObjectURL(url),
  };
}

/** Passt in ein Quadrat mit der Höchstkante; nie vergrößern. */
export function targetSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, PHOTO_EDGE_MAX / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export type Prepared = { ok: true; photo: Photo } | { ok: false; reason: 'bild' | 'gross' };

export async function preparePhoto(
  file: Blob,
  open: (file: Blob) => Promise<Picture> = openInBrowser,
): Promise<Prepared> {
  if (file.size > INPUT_MAX_BYTES) return { ok: false, reason: 'gross' };
  let picture: Picture;
  try {
    picture = await open(file);
  } catch {
    return { ok: false, reason: 'bild' };
  }
  try {
    if (!(picture.width > 0 && picture.height > 0)) return { ok: false, reason: 'bild' };
    const { width, height } = targetSize(picture.width, picture.height);
    for (const quality of QUALITIES) {
      const clean = cleanJpeg(new Uint8Array(await picture.encode(width, height, quality)));
      if (!clean) return { ok: false, reason: 'bild' };
      const daten = clean.bytes.buffer;
      if (isStorablePhoto(daten)) return { ok: true, photo: { typ: PHOTO_TYPE, daten } };
    }
    return { ok: false, reason: 'gross' };
  } catch {
    return { ok: false, reason: 'bild' };
  } finally {
    picture.close();
  }
}

let urls: string[] = [];

/** Vor dem Neuzeichnen: Die Adressen der bisherigen Bilder werden nicht mehr gebraucht. */
export function releasePhotoUrls(): void {
  for (const url of urls) URL.revokeObjectURL(url);
  urls = [];
}

export function photoImage(photo: Photo, className: string, alt: string): HTMLImageElement {
  const url = URL.createObjectURL(new Blob([photo.daten], { type: photo.typ }));
  urls.push(url);
  return el('img', { class: className, src: url, alt });
}

export interface PhotoActions {
  save(file: File): Promise<{ ok: true; photo: Photo } | { ok: false; message: TextKey }>;
  /** null: abgebrochen. */
  remove(): Promise<boolean | null>;
}

/** Taste mit verstecktem Dateifeld: Kamera (`capture`) oder Galerie. */
function picker(label: TextKey, capture: boolean, blocked: () => boolean, chosen: (file: File) => void): HTMLElement[] {
  const input = el('input', {
    type: 'file',
    accept: 'image/*',
    hidden: '',
    // Ohne „capture“ bieten viele Android-Geräte keine Kamera an, mit ihm keine Galerie.
    ...(capture ? { capture: 'environment' } : {}),
  });
  const button = el('button', { class: 'btn btn--secondary btn--block', type: 'button' }, icon('image'), t(label));
  button.addEventListener('click', () => {
    if (!blocked()) input.click();
  });
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    // Leeren, damit dieselbe Datei erneut gewählt werden kann.
    input.value = '';
    if (file && !blocked()) chosen(file);
  });
  return [button, input];
}

/** Ein gewähltes, noch nicht gespeichertes Foto. */
export interface PhotoChoice {
  photo?: Photo;
  /** Kennung der laufenden Vorbereitung; wer sie löscht, verwirft deren Ergebnis. */
  pending?: object;
}

export function discardPhoto(choice: PhotoChoice): void {
  delete choice.photo;
  delete choice.pending;
}

/** Freiwilliges Foto vor dem ersten Speichern: wählen, ansehen, entfernen. Gespeichert wird hier nichts. */
export function photoChoice(
  choice: PhotoChoice,
  /** true, solange ein Bild vorbereitet wird; dann darf nicht gespeichert werden. */
  busy: (value: boolean) => void,
  prepare: (file: Blob) => Promise<Prepared> = preparePhoto,
): HTMLElement {
  // Eine Vorbereitung aus einer früheren Ansicht zählt nicht mehr.
  delete choice.pending;
  const view = el('div', { class: 'stack' });
  const message = el('p', { class: 'eigenfoto__meldung', role: 'status' });
  const say = (key: TextKey | null) => (message.textContent = key ? t(key) : '');
  const chosen = (file: File): void => {
    const token = {};
    choice.pending = token;
    busy(true);
    say('foto.vorbereiten');
    void prepare(file)
      .catch((): Prepared => ({ ok: false, reason: 'bild' }))
      .then((result) => {
        if (choice.pending !== token) return;
        delete choice.pending;
        busy(false);
        if (!result.ok) return say(`foto.vorab.fehler.${result.reason}`);
        choice.photo = result.photo;
        say(null);
        draw();
      });
  };
  const draw = (): void => {
    const remove = el('button', { class: 'btn btn--ghost btn--block', type: 'button' }, icon('trash'), t('foto.entfernen'));
    remove.addEventListener('click', () => {
      discardPhoto(choice);
      busy(false);
      say(null);
      draw();
    });
    const running = () => choice.pending !== undefined;
    view.replaceChildren(
      ...(choice.photo ? [photoImage(choice.photo, 'eigenfoto__bild', t('foto.vorschau'))] : []),
      el('p', { class: 'eigenfoto__hinweis' }, t('foto.hinweis')),
      ...picker('foto.aufnehmen', true, running, chosen),
      ...picker('foto.galerie', false, running, chosen),
      ...(choice.photo ? [remove] : []),
    );
  };
  draw();
  return el('section', { class: 'card stack eigenfoto' }, el('h2', {}, t('foto.titel.freiwillig')), view, message);
}

/** Abschnitt „Foto“ der Shake-Ansicht. `failed`: Der Fotospeicher ließ sich nicht lesen. */
export function photoSection(name: string, initial: Photo | null, failed: boolean, actions: PhotoActions): HTMLElement {
  let photo = initial;
  let busy = false;
  const view = el('div', { class: 'stack' });
  const message = el('p', { class: 'eigenfoto__meldung', role: 'status' });
  const say = (key: TextKey | null) => (message.textContent = key ? t(key) : '');

  const save = (file: File): void => {
    busy = true;
    say('foto.laeuft');
    void actions
      .save(file)
      .then((result) => {
        if (!result.ok) return say(result.message);
        photo = result.photo;
        draw();
        say('foto.gespeichert');
      })
      .catch(() => say('foto.fehler.speicher'))
      .finally(() => (busy = false));
  };

  const draw = (): void => {
    const shown: HTMLElement[] = [];
    if (photo) {
      const image = photoImage(photo, 'eigenfoto__bild', t('foto.alt', name));
      image.addEventListener('error', () => say('foto.fehler.anzeige'));
      shown.push(image);
    }
    const remove = el('button', { class: 'btn btn--ghost btn--block', type: 'button' }, icon('trash'), t('foto.loeschen'));
    remove.addEventListener('click', () => {
      if (busy) return;
      busy = true;
      say(null);
      void actions
        .remove()
        .then((done) => {
          if (done === null) return;
          if (!done) return say('foto.fehler.loeschen');
          photo = null;
          draw();
          say('foto.geloescht');
        })
        .finally(() => (busy = false));
    });
    view.replaceChildren(
      ...shown,
      el('p', { class: 'eigenfoto__hinweis' }, t(photo ? 'foto.hinweis.ersetzen' : 'foto.hinweis')),
      ...picker('foto.aufnehmen', true, () => busy, save),
      ...picker('foto.galerie', false, () => busy, save),
      ...(photo ? [remove] : []),
    );
  };

  draw();
  if (failed) say('foto.fehler.laden');
  return el('section', { class: 'card stack eigenfoto' }, el('h2', {}, t('foto.titel')), view, message);
}
