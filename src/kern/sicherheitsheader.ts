/**
 * Liest die Datei public/_headers (Format von Netlify): Eine Zeile ohne Einrückung nennt den Pfad,
 * die eingerückten Zeilen darunter sind Header „Name: Wert“. Kommentare beginnen mit #.
 * Genutzt von vite.config.ts (preview setzt dieselben Header wie der Host) und von den Tests.
 */
export type HeaderRules = Record<string, Record<string, string>>;

export function parseHeadersFile(text: string): HeaderRules {
  const rules: HeaderRules = {};
  let path: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    if (raw.trim() === '' || raw.trimStart().startsWith('#')) continue;
    if (!/^\s/.test(raw)) {
      path = raw.trim();
      rules[path] ??= {};
      continue;
    }
    const colon = raw.indexOf(':');
    if (path === null || colon < 0) throw new Error(`_headers: Zeile ohne Pfad oder Doppelpunkt: ${raw}`);
    rules[path]![raw.slice(0, colon).trim()] = raw.slice(colon + 1).trim();
  }
  return rules;
}

/** Die Direktiven einer Content Security Policy: Name → erlaubte Quellen. */
export function parseCsp(policy: string): Record<string, string[]> {
  const directives: Record<string, string[]> = {};
  for (const part of policy.split(';')) {
    const [name, ...sources] = part.trim().split(/\s+/);
    if (name) directives[name] = sources;
  }
  return directives;
}
