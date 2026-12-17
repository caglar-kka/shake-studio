/** Adressen im Hash, damit „Zurück“ des Browsers funktioniert und kein Server nötig ist. */
export const OVERVIEW_HREF = '#/';
export const FAVORITES_HREF = '#/favoriten';
export const INFO_HREF = '#/info';
/** Unterseiten von „Info“. */
export const IMPRINT_HREF = '#/impressum';
export const PRIVACY_HREF = '#/datenschutz';

export const MIXER_HREF = '#/mixer';
/** Zweiter Schritt des Mixers. */
export const MIXER_DONE_HREF = '#/mixer/fertig';
/** Bestätigung nach dem Speichern. */
export const MIXER_SAVED_HREF = '#/mixer/gespeichert';
export const SHAKES_HREF = '#/meine-shakes';

/** Eigene Zutaten gehören zum Bereich „Mixer“, die Shake-Ideen haben einen eigenen Punkt in der Navigation. */
export const CUSTOM_HREF = '#/zutaten';
export const CUSTOM_NEW_HREF = '#/zutaten/neu';
export const IDEAS_HREF = '#/ideen';
/** Geschmacksvorlieben für die Shake-Ideen; gehört zu „Ideen“ und ist auch aus „Info“ erreichbar. */
export const PREFS_HREF = '#/vorlieben';

export const customEditHref = (id: string): string => `${CUSTOM_HREF}/bearbeiten/${encodeURIComponent(id)}`;

/** ID einer eigenen Zutat aus „#/zutaten/bearbeiten/…“, sonst null. */
export function customIdFromHash(hash: string): string | null {
  const prefix = `${CUSTOM_HREF}/bearbeiten/`;
  if (!hash.startsWith(prefix)) return null;
  try {
    return decodeURIComponent(hash.slice(prefix.length));
  } catch {
    return '';
  }
}

export const isCustomHash = (hash: string): boolean =>
  hash === CUSTOM_HREF || hash === CUSTOM_NEW_HREF || customIdFromHash(hash) !== null;

export type ListPage = 'rezepte' | 'mixer' | 'ideen' | 'favoriten' | 'info';

export function shakeHref(id: string): string {
  return `${SHAKES_HREF}/${encodeURIComponent(id)}`;
}

/** ID eines gespeicherten Shakes aus dem Hash oder null, wenn es keine solche Adresse ist. */
export function shakeIdFromHash(hash: string): string | null {
  if (!hash.startsWith(`${SHAKES_HREF}/`)) return null;
  try {
    return decodeURIComponent(hash.slice(SHAKES_HREF.length + 1));
  } catch {
    return '';
  }
}

export function recipeHref(id: string): string {
  return `#/rezept/${encodeURIComponent(id)}`;
}

/** Rezept-ID aus dem Hash oder null, wenn es keine Rezeptadresse ist. */
export function recipeIdFromHash(hash: string): string | null {
  const match = /^#\/rezept\/([a-z0-9-]+)$/.exec(hash);
  if (match) return match[1] ?? null;
  return hash.startsWith('#/rezept/') ? '' : null;
}

/** Hauptansicht zum Hash; Unbekanntes führt zur Übersicht. */
export function pageFromHash(hash: string): ListPage {
  if (hash === FAVORITES_HREF) return 'favoriten';
  if ([MIXER_HREF, MIXER_DONE_HREF, MIXER_SAVED_HREF, SHAKES_HREF].includes(hash)) return 'mixer';
  if (hash === IDEAS_HREF || hash === PREFS_HREF) return 'ideen';
  if (shakeIdFromHash(hash) !== null || isCustomHash(hash)) return 'mixer';
  return [INFO_HREF, IMPRINT_HREF, PRIVACY_HREF].includes(hash) ? 'info' : 'rezepte';
}
