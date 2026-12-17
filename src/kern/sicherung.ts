import { parseGroups } from './allergenfilter';
import { parseCustomFoods, type CustomFood } from './eigene-zutaten';
import { fromBase64, isStorablePhoto, PHOTO_MAX_BYTES, PHOTO_TYPE, toBase64, type PhotoEntry } from './foto';
import type { EuGroup } from './lebensmittel';
import { cleanName } from './name';
import type { UserData } from './nutzerdaten';
import { isObject } from './pruefen';
import { parseShakes, SHAKES_MAX, type SavedShake } from './shakes';
import { emptyPrefs, isEmptyPrefs, parsePrefs, type Prefs } from './vorlieben';

/** Kennung der Datei; alles ohne sie stammt nicht aus dieser App. */
export const BACKUP_FORMAT = 'shake-studio-sicherung';
/**
 * Version des Dateiformats, unabhängig von der Version des Speicherformats.
 * 1: Name und Favoriten. 2: zusätzlich die selbst gemixten Shakes.
 * 3: zusätzlich der Schalter „tiefgekühlt“ je Zutat und der Allergenfilter.
 * 4: zusätzlich die Fotos der Shakes (JPEG, Base64).
 * 5: zusätzlich die eigenen Zutaten; wird nur geschrieben, wenn es welche gibt. `fotos` darf fehlen,
 * wenn die Fotos beim Sichern nicht lesbar waren. Die Formate 1 bis 4 bleiben lesbar.
 * 6: zusätzlich die Geschmacksvorlieben für die Shake-Ideen (`vorlieben`); wird nur geschrieben, wenn es
 * welche gibt. Die Formate 1 bis 5 bleiben lesbar und lassen die Vorlieben des Geräts stehen.
 */
export const BACKUP_VERSION = 6;
/** Reicht für 100 Shakes mit allen Zutaten und je einem Foto; Größeres ist keine Sicherung. */
export const BACKUP_MAX_BYTES = 2_000_000 + SHAKES_MAX * Math.ceil(PHOTO_MAX_BYTES / 3) * 4;

const FAVORITES_MAX = 1000;
const ID = /^[a-z0-9][a-z0-9:._-]{0,99}$/;
const KEYS_V1 = ['erstellt', 'favorites', 'format', 'name', 'version'];
const KEYS_V2 = [...KEYS_V1, 'shakes'].sort();
const KEYS_V3 = [...KEYS_V2, 'allergenfilter'].sort();
const KEYS_V4 = [...KEYS_V3, 'fotos'].sort();
const KEYS_V5_OHNE_FOTOS = [...KEYS_V3, 'eigeneZutaten'].sort();
const KEYS_V5 = [...KEYS_V4, 'eigeneZutaten'].sort();
/** Format 6 trägt immer `vorlieben`; Fotos und eigene Zutaten dürfen fehlen. */
const KEYS_V6 = [
  [...KEYS_V3, 'vorlieben'],
  [...KEYS_V4, 'vorlieben'],
  [...KEYS_V3, 'eigeneZutaten', 'vorlieben'],
  [...KEYS_V5, 'vorlieben'],
].map((keys) => keys.sort());
const KEYS: Record<number, string[][]> = {
  1: [KEYS_V1],
  2: [KEYS_V2],
  3: [KEYS_V3],
  4: [KEYS_V4],
  5: [KEYS_V5, KEYS_V5_OHNE_FOTOS],
  6: KEYS_V6,
};

export interface Backup {
  /** Zeitpunkt der Sicherung (ISO 8601). */
  erstellt: string;
  favorites: string[];
  name: string;
  /** Fehlt bei Sicherungen im Format 1. */
  shakes?: SavedShake[];
  /** Fehlt bei Sicherungen im Format 1 und 2. */
  allergenfilter?: EuGroup[];
  /** Fehlt bei Sicherungen im Format 1 bis 3 und, wenn die Fotos nicht lesbar waren, im Format 5. */
  fotos?: PhotoEntry[];
  /** Fehlt bei Sicherungen im Format 1 bis 4: Dann bleiben die eigenen Zutaten des Geräts stehen. */
  eigeneZutaten?: CustomFood[];
  /** Fehlt bei Sicherungen im Format 1 bis 5: Dann bleiben die Vorlieben des Geräts stehen. */
  vorlieben?: Prefs;
}

export type BackupResult =
  | { ok: true; backup: Backup }
  /** kaputt: nicht lesbar oder unvollständig. zugross: über der Höchstgröße. fremd: andere Datei. neuer: Format einer späteren App-Version. */
  | { ok: false; reason: 'kaputt' | 'zugross' | 'fremd' | 'neuer' };

export function createBackup(
  data: UserData,
  shakes: readonly SavedShake[],
  now: Date,
  filter: readonly EuGroup[] = [],
  /** null: Fotos nicht lesbar. Dann Format 3, damit das Zurückspielen keine Fotos löscht. */
  photos: readonly PhotoEntry[] | null = [],
  /** Ohne eigene Zutaten bleibt das Format wie bisher, damit ältere App-Versionen die Datei lesen. */
  customs: readonly CustomFood[] = [],
  /** Ohne Vorlieben bleibt das Format wie bisher. */
  prefs: Prefs = emptyPrefs(),
): string {
  const withPrefs = !isEmptyPrefs(prefs);
  const file = {
    format: BACKUP_FORMAT,
    version: withPrefs ? BACKUP_VERSION : customs.length > 0 ? 5 : photos ? 4 : 3,
    erstellt: now.toISOString(),
    name: data.name,
    favorites: data.favorites,
    shakes,
    allergenfilter: filter,
    // Nur was beim Einlesen wieder angenommen wird: Fotos vorhandener Shakes.
    ...(photos
      ? {
          fotos: photos
            .filter(([id, photo]) => shakes.some((shake) => shake.id === id) && isStorablePhoto(photo.daten))
            .map(([id, photo]) => ({ shake: id, typ: photo.typ, daten: toBase64(photo.daten) })),
        }
      : {}),
    ...(customs.length > 0 ? { eigeneZutaten: customs } : {}),
    ...(withPrefs ? { vorlieben: { magich: prefs.magich, nichtVorschlagen: prefs.nichtVorschlagen } } : {}),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** Mit dem Datum der Ortszeit, nicht UTC. */
export function backupFileName(now: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${BACKUP_FORMAT}-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
}

/** null, sobald ein Eintrag nicht stimmt: falsch aufgebaut, ohne Shake, doppelt oder kein erlaubtes JPEG. */
function parsePhotos(value: unknown, shakes: readonly SavedShake[]): PhotoEntry[] | null {
  if (!Array.isArray(value) || value.length > shakes.length) return null;
  const free = new Set(shakes.map((shake) => shake.id));
  const entries: PhotoEntry[] = [];
  for (const item of value) {
    if (!isObject(item) || Object.keys(item).sort().join() !== 'daten,shake,typ') return null;
    const { shake, typ, daten } = item;
    if (typeof shake !== 'string' || !free.delete(shake)) return null;
    if (typ !== PHOTO_TYPE || typeof daten !== 'string') return null;
    const bytes = fromBase64(daten);
    if (!bytes || !isStorablePhoto(bytes)) return null;
    entries.push([shake, { typ: PHOTO_TYPE, daten: bytes }]);
  }
  return entries;
}

/** Strenge Prüfung: Es wird nichts repariert und nichts teilweise übernommen. */
export function parseBackup(text: string): BackupResult {
  const fail = (reason: 'kaputt' | 'zugross' | 'fremd' | 'neuer'): BackupResult => ({ ok: false, reason });
  if (text.length > BACKUP_MAX_BYTES) return fail('zugross');
  let value: unknown;
  try {
    // Manche Editoren stellen beim Speichern eine Byte-Reihenfolge-Marke voran.
    value = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    return fail('kaputt');
  }
  if (!isObject(value) || value.format !== BACKUP_FORMAT) return fail('fremd');
  const { version, erstellt, name, favorites } = value;
  // Vor den Feldern prüfen: Eine neuere Version darf andere Felder haben.
  if (typeof version === 'number' && Number.isInteger(version) && version > BACKUP_VERSION) return fail('neuer');
  if (version !== 1 && version !== 2 && version !== 3 && version !== 4 && version !== 5 && version !== 6) return fail('kaputt');
  const keys = Object.keys(value).sort().join();
  if (!KEYS[version]!.some((allowed) => allowed.join() === keys)) return fail('kaputt');
  if (typeof erstellt !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(erstellt) || Number.isNaN(Date.parse(erstellt))) {
    return fail('kaputt');
  }
  if (typeof name !== 'string' || cleanName(name) !== name) return fail('kaputt');
  if (!Array.isArray(favorites) || favorites.length > FAVORITES_MAX) return fail('kaputt');
  if (!favorites.every((id): id is string => typeof id === 'string' && ID.test(id))) return fail('kaputt');
  const backup: Backup = { erstellt, name, favorites: [...new Set(favorites)] };
  if (version === 1) return { ok: true, backup };
  const shakes = parseShakes(value.shakes);
  if (!shakes) return fail('kaputt');
  if (version === 2) return { ok: true, backup: { ...backup, shakes } };
  const allergenfilter = parseGroups(value.allergenfilter);
  if (!allergenfilter) return fail('kaputt');
  if (version === 3) return { ok: true, backup: { ...backup, shakes, allergenfilter } };
  const fotos = value.fotos === undefined ? undefined : parsePhotos(value.fotos, shakes);
  if (fotos === null) return fail('kaputt');
  const base = { ...backup, shakes, allergenfilter, ...(fotos ? { fotos } : {}) };
  if (version === 4) return { ok: true, backup: base };
  // Ab Format 6 sind die eigenen Zutaten freiwillig; in Format 5 gehören sie dazu.
  const hasCustoms = version === 5 || value.eigeneZutaten !== undefined;
  const eigeneZutaten = hasCustoms ? parseCustomFoods(value.eigeneZutaten) : undefined;
  if (hasCustoms && !eigeneZutaten) return fail('kaputt');
  const withCustoms = { ...base, ...(eigeneZutaten ? { eigeneZutaten } : {}) };
  if (version === 5) return { ok: true, backup: withCustoms };
  const vorlieben = parsePrefs(value.vorlieben);
  return vorlieben ? { ok: true, backup: { ...withCustoms, vorlieben } } : fail('kaputt');
}
