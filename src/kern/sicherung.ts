import { parseGroups } from './allergenfilter';
import type { EuGroup } from './lebensmittel';
import { cleanName } from './name';
import type { UserData } from './nutzerdaten';
import { isObject } from './pruefen';
import { parseShakes, type SavedShake } from './shakes';

/** Kennung der Datei; alles ohne sie stammt nicht aus dieser App. */
export const BACKUP_FORMAT = 'shake-studio-sicherung';
/**
 * Version des Dateiformats, unabhängig von der Version des Speicherformats.
 * 1: Name und Favoriten. 2: zusätzlich die selbst gemixten Shakes.
 * 3: zusätzlich der Schalter „tiefgekühlt“ je Zutat und der Allergenfilter.
 */
export const BACKUP_VERSION = 3;
/** Reicht für 100 Shakes mit allen Zutaten; alles Größere ist keine Sicherung. */
export const BACKUP_MAX_BYTES = 2_000_000;

const FAVORITES_MAX = 1000;
const ID = /^[a-z0-9][a-z0-9:._-]{0,99}$/;
const KEYS_V1 = ['erstellt', 'favorites', 'format', 'name', 'version'];
const KEYS_V2 = [...KEYS_V1, 'shakes'].sort();
const KEYS_V3 = [...KEYS_V2, 'allergenfilter'].sort();
const KEYS: Record<number, string[]> = { 1: KEYS_V1, 2: KEYS_V2, 3: KEYS_V3 };

export interface Backup {
  /** Zeitpunkt der Sicherung (ISO 8601). */
  erstellt: string;
  favorites: string[];
  name: string;
  /** Fehlt bei Sicherungen im Format 1. */
  shakes?: SavedShake[];
  /** Fehlt bei Sicherungen im Format 1 und 2. */
  allergenfilter?: EuGroup[];
}

export type BackupResult =
  | { ok: true; backup: Backup }
  /** kaputt: nicht lesbar oder unvollständig. fremd: andere Datei. neuer: Format einer späteren App-Version. */
  | { ok: false; reason: 'kaputt' | 'fremd' | 'neuer' };

export function createBackup(
  data: UserData,
  shakes: readonly SavedShake[],
  now: Date,
  filter: readonly EuGroup[] = [],
): string {
  const file = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    erstellt: now.toISOString(),
    name: data.name,
    favorites: data.favorites,
    shakes,
    allergenfilter: filter,
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** Mit dem Datum der Ortszeit, nicht UTC. */
export function backupFileName(now: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${BACKUP_FORMAT}-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
}

/** Strenge Prüfung: Es wird nichts repariert und nichts teilweise übernommen. */
export function parseBackup(text: string): BackupResult {
  const fail = (reason: 'kaputt' | 'fremd' | 'neuer'): BackupResult => ({ ok: false, reason });
  if (text.length > BACKUP_MAX_BYTES) return fail('kaputt');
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
  if (version !== 1 && version !== 2 && version !== 3) return fail('kaputt');
  if (Object.keys(value).sort().join() !== KEYS[version]!.join()) return fail('kaputt');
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
  return allergenfilter ? { ok: true, backup: { ...backup, shakes, allergenfilter } } : fail('kaputt');
}
