/** Eingegebene Namen (Anzeigename, Shake-Name): begrenzt und ohne Steuerzeichen. */
export const NAME_MAX = 30;

/** Ohne Steuerzeichen und Richtungsumschalter, Leerraum zusammengefasst, nicht gekürzt. */
function plainName(input: string): string {
  return input
    .replace(/[\p{Cc}‪-‮⁦-⁩]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Entfernt Steuerzeichen und Richtungsumschalter, kürzt auf NAME_MAX Zeichen. */
export function cleanName(input: string): string {
  return Array.from(plainName(input)).slice(0, NAME_MAX).join('').trim();
}

/** Wäre der Name länger als NAME_MAX? Dann würde cleanName ihn kürzen; das darf nie still geschehen. */
export function isNameTooLong(input: string): boolean {
  return Array.from(plainName(input)).length > NAME_MAX;
}
