/** Kleinschreibung ohne Akzente und Umlautpunkte; `umschrift` macht aus „ü“ stattdessen „ue“. */
function fold(text: string, umschrift: boolean): string {
  const lower = text.toLowerCase().normalize('NFC').replaceAll('ß', 'ss');
  const spelled = umschrift ? lower.replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue') : lower;
  return spelled.normalize('NFD').replace(/\p{M}/gu, '');
}

const words = (text: string): string[] => text.split(/[^\p{L}\p{N}]+/u).filter((word) => word !== '');

/** Höchstens ein Tippfehler: ein Zeichen falsch, zu viel, zu wenig oder zwei vertauscht. */
function oneTypo(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  const restA = a.slice(start);
  const restB = b.slice(start);
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  );
}

/** Ab so vielen Buchstaben wird ein Tippfehler verziehen. */
export const TYPO_MIN = 4;

/** Rang eines Textes: 0 genau, 1 Wortanfang, 2 irgendwo, 3 mit Tippfehler; null kein Treffer. */
function rankText(text: string, query: string, umschrift: boolean): number | null {
  const target = fold(text, umschrift);
  const wanted = fold(query, umschrift);
  if (target === wanted) return 0;
  const parts = words(target);
  if (parts.some((word) => word.startsWith(wanted))) return 1;
  if (target.includes(wanted)) return 2;
  if (fold(query, false).length < TYPO_MIN) return null;
  // Nur ab Wortanfang: Mitten im Wort träfe ein Tippfehler fast alles.
  const near = [target, ...parts].some((word) =>
    [-1, 0, 1].some((extra) => oneTypo(word.slice(0, wanted.length + extra), wanted)),
  );
  return near ? 3 : null;
}

/**
 * Rang eines Namens samt Synonymen, kleiner ist besser; null kein Treffer. Genaue Treffer
 * liegen immer vor solchen mit Tippfehler. Eine leere Suche trifft alles.
 */
export function searchRank(name: string, synonyms: readonly string[], query: string): number | null {
  const wanted = query.trim();
  if (wanted === '') return 0;
  const ranks = [name, ...synonyms].flatMap((text, index) =>
    [false, true].flatMap((umschrift) => {
      const rank = rankText(text, wanted, umschrift);
      // Bei gleichem Rang steht der Name vor dem Synonym.
      return rank === null ? [] : [rank * 2 + (index === 0 ? 0 : 1)];
    }),
  );
  return ranks.length > 0 ? Math.min(...ranks) : null;
}

/** Teilwortsuche, bei der Groß/Klein und Umlaute egal sind: „nusse“ und „nuesse“ finden „Nüsse“. */
export function matchesSearch(name: string, query: string): boolean {
  return searchRank(name, [], query) !== null;
}

/** Ab diesem Rang (siehe searchRank) ist ein Treffer nur ein Tippfehler-Treffer. */
export const TYPO_RANK = 6;

/** Wie searchBy, aber mit Rang: Gleicher Rang behält die Reihenfolge der Liste. */
export function searchRanked<T>(
  entries: readonly T[],
  query: string,
  texts: (entry: T) => { name: string; synonyms: readonly string[] },
): { entry: T; rank: number }[] {
  return entries
    .flatMap((entry) => {
      const { name, synonyms } = texts(entry);
      const rank = searchRank(name, synonyms, query);
      return rank === null ? [] : [{ entry, rank }];
    })
    .sort((a, b) => a.rank - b.rank);
}

/** Treffer in der Reihenfolge ihres Rangs; gleicher Rang behält die Reihenfolge der Liste. */
export function searchBy<T>(
  entries: readonly T[],
  query: string,
  texts: (entry: T) => { name: string; synonyms: readonly string[] },
): T[] {
  return searchRanked(entries, query, texts).map(({ entry }) => entry);
}
