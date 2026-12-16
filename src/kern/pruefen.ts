/** Kleine Helfer zum Prüfen ungeprüfter Inhaltsdaten. Alle Fehler werden gesammelt. */

export interface LocalizedText {
  de: string;
}

export type ParseResult<T> = { ok: true; data: T } | { ok: false; errors: string[] };

export type Obj = Record<string, unknown>;

export function isObject(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createChecks(errors: string[]) {
  const text = (value: unknown, path: string): string => {
    if (typeof value === 'string' && value.trim() !== '') return value;
    errors.push(`${path}: nicht leerer Text erwartet`);
    return '';
  };

  const localized = (value: unknown, path: string): LocalizedText => ({
    de: text(isObject(value) ? value.de : undefined, `${path}.de`),
  });

  const oneOf = <T extends string>(value: unknown, allowed: readonly T[], path: string): T => {
    const found = allowed.find((entry) => entry === value);
    if (found === undefined) errors.push(`${path}: erlaubt sind ${allowed.join(', ')}`);
    return found ?? (allowed[0] as T);
  };

  const positive = (value: unknown, path: string): number => {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
    errors.push(`${path}: positive Zahl erwartet`);
    return 0;
  };

  /** Liste, die leer sein darf. */
  const items = <T>(value: unknown, path: string, parse: (entry: unknown, path: string) => T): T[] => {
    if (!Array.isArray(value)) {
      errors.push(`${path}: Liste erwartet`);
      return [];
    }
    return value.map((entry: unknown, index) => parse(entry, `${path}[${index}]`));
  };

  /** Nicht leere Liste von Objekten mit eindeutiger ID. */
  const entities = <T extends { id: string }>(
    value: unknown,
    path: string,
    parse: (entry: Obj, path: string) => T,
  ): T[] => {
    if (!Array.isArray(value) || value.length === 0) {
      errors.push(`${path}: nicht leere Liste erwartet`);
      return [];
    }
    const ids = new Set<string>();
    const result: T[] = [];
    value.forEach((entry: unknown, index) => {
      const entryPath = `${path}[${index}]`;
      if (!isObject(entry)) {
        errors.push(`${entryPath}: Objekt erwartet`);
        return;
      }
      const parsed = parse(entry, entryPath);
      if (ids.has(parsed.id)) errors.push(`${entryPath}.id: "${parsed.id}" ist doppelt`);
      ids.add(parsed.id);
      result.push(parsed);
    });
    return result;
  };

  return { text, localized, oneOf, positive, items, entities };
}
