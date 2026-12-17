import type { SaveResult } from '../kern/nutzerdaten';
import { BACKUP_MAX_BYTES, parseBackup, type Backup } from '../kern/sicherung';
import { el } from './dom';
import type { TextKey } from './texte';

export type Delivery = 'geteilt' | 'geladen' | 'abgebrochen';

type ShareTarget = Partial<Pick<Navigator, 'canShare' | 'share'>>;

export function download(file: File): void {
  const url = URL.createObjectURL(file);
  const link = el('a', { href: url, download: file.name, hidden: '' });
  document.body.append(link);
  link.click();
  link.remove();
  // Nicht sofort freigeben: manche Browser lesen die Datei erst nach dem Klick.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Teilen-Menü nur, wenn der Browser genau diese Datei annimmt, sonst Download. */
export async function deliver(file: File, target: ShareTarget, save: (file: File) => void = download): Promise<Delivery> {
  const data = { files: [file] };
  if (target.share && target.canShare?.(data)) {
    try {
      await target.share(data);
      return 'geteilt';
    } catch (error) {
      // Menü geschlossen: nicht ungefragt herunterladen.
      if (error instanceof Error && error.name === 'AbortError') return 'abgebrochen';
    }
  }
  save(file);
  return 'geladen';
}

const REJECTED = {
  kaputt: 'sicherung.kaputt',
  zugross: 'sicherung.zugross',
  fremd: 'sicherung.fremd',
  neuer: 'sicherung.neuer',
} as const satisfies Record<string, TextKey>;

/**
 * Lesen, prüfen, nachfragen, dann erst schreiben.
 * Ergebnis ist die Meldung für die Info-Ansicht; null nach Abbrechen.
 */
export async function restore(
  file: Pick<File, 'size' | 'text'>,
  confirm: (backup: Backup) => Promise<boolean>,
  apply: (backup: Backup) => Promise<SaveResult>,
): Promise<TextKey | null> {
  if (file.size > BACKUP_MAX_BYTES) return REJECTED.zugross;
  let text: string;
  try {
    text = await file.text();
  } catch {
    return REJECTED.kaputt;
  }
  const parsed = parseBackup(text);
  if (!parsed.ok) return REJECTED[parsed.reason];
  if (!(await confirm(parsed.backup))) return null;
  const result = await apply(parsed.backup);
  if (result.ok) return 'sicherung.wiederhergestellt';
  if (result.reason === 'foto') return 'sicherung.fotofehler';
  if (result.reason === 'defekt') return 'speicher.gesperrt';
  return result.reason === 'platz' ? 'speicher.voll' : 'speicher.fehler';
}
