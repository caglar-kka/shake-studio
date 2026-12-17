/**
 * Impressum und Datenschutzerklärung aus anbieter.txt und docs/datenschutz-entwurf.md.
 * Läuft beim Build (vite.config.ts). Fehlt eine Pflichtangabe, gelangt nichts davon in die App.
 */

export interface Provider {
  name: string;
  street: string;
  zip: string;
  city: string;
  email: string;
  phone: string;
}

export type Inline = string | { bold: string } | { code: string } | { text: string; href: string };

export type Block =
  | { type: 'heading'; content: Inline[] }
  | { type: 'paragraph'; lines: Inline[][] }
  | { type: 'notice'; lines: Inline[][] }
  | { type: 'table'; head: string[]; rows: Inline[][][] };

export interface Legal {
  provider: Provider;
  privacy: Block[];
}

const REQUIRED = [
  { field: 'name', label: 'Name', valid: /\S/ },
  { field: 'street', label: 'Strasse', valid: /\S/ },
  { field: 'zip', label: 'PLZ', valid: /^\d{5}$/ },
  { field: 'city', label: 'Ort', valid: /\S/ },
  { field: 'email', label: 'E-Mail', valid: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
] as const;

const KEYS: Record<string, keyof Provider> = {
  name: 'name',
  strasse: 'street',
  straße: 'street',
  plz: 'zip',
  ort: 'city',
  'e-mail': 'email',
  telefon: 'phone',
};

/** Zeilen „Schlüssel = Wert“; „#“ leitet einen Kommentar ein. */
export function parseProvider(text: string): { provider: Provider | null; missing: string[] } {
  const values: Provider = { name: '', street: '', zip: '', city: '', email: '', phone: '' };
  for (const line of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const match = /^\s*([^#=]+?)\s*=(.*)$/.exec(line);
    const field = match && KEYS[match[1]!.toLowerCase()];
    if (field) values[field] = match[2]!.trim();
  }
  const missing = REQUIRED.filter(({ field, valid }) => !valid.test(values[field])).map(({ label }) => label);
  return { provider: missing.length === 0 ? values : null, missing };
}

/** Nur der Name aus anbieter.txt (für „Über Shake-Studio“); leer, wenn er fehlt. Die übrigen Angaben spielen dafür keine Rolle. */
export function parseProviderName(text: string): string {
  for (const line of text.replace(/^﻿/, '').split(/\r?\n/)) {
    const match = /^\s*([^#=]+?)\s*=(.*)$/.exec(line);
    if (match && KEYS[match[1]!.toLowerCase()] === 'name') return match[2]!.trim();
  }
  return '';
}

/**
 * Prüfung für den Release-Build („vite build --mode release“): Fehlt eine Pflichtangabe in anbieter.txt, bricht er ab.
 * Gibt die Meldung zurück, die erklärt, was fehlt; null, wenn alles da ist.
 */
export function releaseProblem(text: string | null): string | null {
  const { missing } = parseProvider(text ?? '');
  if (text !== null && missing.length === 0) return null;
  const list = (text === null ? REQUIRED.map(({ label }) => label) : missing).join(', ');
  return (
    `Release-Build abgebrochen: In anbieter.txt ${text === null ? 'fehlt die Datei oder sie ist nicht lesbar. Nötig sind' : 'fehlt oder ist ungültig:'} ${list}. ` +
    'Trage die Angaben in anbieter.txt ein (je Zeile „Name = …“, „Strasse = …“, „PLZ = …“, „Ort = …“, „E-Mail = …“) und baue erneut. ' +
    'Der normale Build („npm run build“) bleibt davon unberührt.'
  );
}

const PLACEHOLDERS: Record<string, keyof Provider> = {
  '[VORNAME NACHNAME]': 'name',
  '[STRASSE, HAUSNUMMER]': 'street',
  '[PLZ]': 'zip',
  '[ORT]': 'city',
  '[KONTAKT-E-MAIL]': 'email',
  '[TELEFON]': 'phone',
};

function inline(text: string): Inline[] {
  return text
    .split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https:\/\/[^)\s]+\))/)
    .filter((part) => part !== '')
    .map((part) => {
      const link = /^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/.exec(part);
      if (link) return { text: link[1]!, href: link[2]! };
      if (part.startsWith('**')) return { bold: part.slice(2, -2) };
      return part.startsWith('`') ? { code: part.slice(1, -1) } : part;
    });
}

const cells = (row: string) => row.split('|').slice(1, -1).map((cell) => cell.trim());

/** Öffentlicher Teil des Entwurfs: ohne Titelzeile und ohne alles ab der Trennlinie „---“. */
export function privacyBlocks(markdown: string, provider: Provider): Block[] {
  const [open = ''] = markdown.replace(/\r\n/g, '\n').split(/^---$/m);
  const template = open.replace(/^# .*$/m, '');

  const unknown = (template.match(/\[[A-ZÄÖÜ0-9 ,.-]+\]/g) ?? []).filter((mark) => !(mark in PLACEHOLDERS));
  if (unknown.length > 0) throw new Error(`Datenschutz-Entwurf: unbekannte Platzhalter ${unknown.join(', ')}`);

  const fill = (line: string) =>
    line.replace(/\[[A-ZÄÖÜ0-9 ,.-]+\]/g, (mark) => provider[PLACEHOLDERS[mark]!]);

  return template
    .split(/\n{2,}/)
    .map((chunk) => chunk.split('\n').filter((line) => line !== '' && !(provider.phone === '' && line.includes('[TELEFON]'))))
    .filter((lines) => lines.length > 0)
    .map((raw): Block => {
      const lines = raw.map(fill);
      const first = lines[0]!;
      if (first.startsWith('## ')) return { type: 'heading', content: inline(first.slice(3)) };
      if (first.startsWith('|')) {
        const rows = lines.slice(2).map((row) => cells(row).map(inline));
        return { type: 'table', head: cells(first), rows };
      }
      if (first.startsWith('>')) return { type: 'notice', lines: lines.map((line) => inline(line.replace(/^>\s?/, ''))) };
      return { type: 'paragraph', lines: lines.map(inline) };
    });
}
