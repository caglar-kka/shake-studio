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
                  { class: 'photo__label photo__label--ai' },
                  el('span', { 'aria-hidden': 'true' }, t('bild.kennzeichnung.kurz')),
                  el('span', { class: 'visually-hidden' }, t('bild.kennzeichnung')),
                ),
              ]
            : []),
        ];
  return el('div', { class: `photo ${classes}` }, ...content);
}
