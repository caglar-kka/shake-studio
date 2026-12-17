import { KI_KENNZEICHEN_AUF_BILDERN } from '../einstellungen';
import { el, icon } from './dom';
import { t } from './texte';

/** Bild-Adressen je Dateiname ohne Endung: Rezept-ID oder „start“. */
export type ImageMap = Readonly<Record<string, string>>;

export function imagesById(files: Readonly<Record<string, string>>): ImageMap {
  return Object.fromEntries(Object.entries(files).map(([path, url]) => [path.replace(/^.*\/|\.jpg$/g, ''), url]));
}

// Vite sammelt beim Bauen ein, was im Ordner liegt. Fehlende Bilder sind kein Fehler.
const IMAGES = imagesById(
  import.meta.glob<string>('../bilder/rezepte/*.jpg', { eager: true, query: '?url', import: 'default' }),
);

/**
 * Bilder, bei denen unten links eine Zutat bis in die Ecke reicht und unten rechts Platz ist:
 * Dort sitzt das Kennzeichen rechts unten. Sonst immer links unten. Bei neuen Bildern prüfen.
 */
export const KENNZEICHEN_RECHTS: ReadonlySet<string> = new Set(['nuss-honig-shake', 'orientalischer-dattel-erdnuss-shake']);

/** Fläche mit Symbolbild, sonst mit dem Platzhalter „Foto folgt“. Kennzeichen: siehe einstellungen.ts. */
export function photo(
  id: string,
  classes: string,
  alt: string,
  images: ImageMap = IMAGES,
  marked: boolean = KI_KENNZEICHEN_AUF_BILDERN,
): HTMLElement {
  const url = images[id];
  const content =
    url === undefined
      ? [el('span', { class: 'photo__label' }, icon('image', 'icon--sm'), t('foto.folgt'))]
      : [
          el('img', { class: 'photo__img', src: url, alt }),
          ...(marked
            ? [
                // Sichtbar nur „KI“; Screenreader lesen den vollen Text.
                el(
                  'span',
                  { class: `photo__label photo__label--ai${KENNZEICHEN_RECHTS.has(id) ? ' photo__label--rechts' : ''}` },
                  el('span', { 'aria-hidden': 'true' }, t('bild.kennzeichnung.kurz')),
                  el('span', { class: 'visually-hidden' }, t('bild.kennzeichnung')),
                ),
              ]
            : []),
        ];
  return el('div', { class: `photo ${classes}` }, ...content);
}
