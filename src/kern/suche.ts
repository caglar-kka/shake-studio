/** Kleinschreibung ohne Akzente und Umlautpunkte; `umschrift` macht aus „ü“ stattdessen „ue“. */
function fold(text: string, umschrift: boolean): string {
  const lower = text.toLowerCase().normalize('NFC').replaceAll('ß', 'ss');
  const spelled = umschrift ? lower.replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue') : lower;
  return spelled.normalize('NFD').replace(/\p{M}/gu, '');
}

/** Teilwortsuche, bei der Groß/Klein und Umlaute egal sind: „nusse“ und „nuesse“ finden „Nüsse“. */
export function matchesSearch(name: string, query: string): boolean {
  const wanted = query.trim();
  return [false, true].some((umschrift) => fold(name, umschrift).includes(fold(wanted, umschrift)));
}
