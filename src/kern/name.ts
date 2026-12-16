/** Eingegebene Namen (Anzeigename, Shake-Name): begrenzt und ohne Steuerzeichen. */
export const NAME_MAX = 30;

/** Entfernt Steuerzeichen und Richtungsumschalter, kürzt auf NAME_MAX Zeichen. */
export function cleanName(input: string): string {
  const plain = input
    .replace(/[\p{Cc}‪-‮⁦-⁩]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(plain).slice(0, NAME_MAX).join('').trim();
}
