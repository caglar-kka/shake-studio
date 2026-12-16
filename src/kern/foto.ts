/** Fotos zu eigenen Shakes: Format, Prüfung und Umwandlung für die Sicherungsdatei. */

export const PHOTO_TYPE = 'image/jpeg';
/** Längste Seite in Pixeln. */
export const PHOTO_EDGE_MAX = 1024;
/** So groß darf ein gespeichertes Foto höchstens sein; die Grenze der Sicherungsdatei rechnet damit. */
export const PHOTO_MAX_BYTES = 800_000;

export interface Photo {
  typ: typeof PHOTO_TYPE;
  daten: ArrayBuffer;
}

/** Kennung des Shakes und sein Foto. */
export type PhotoEntry = [string, Photo];

export interface PhotoStore {
  get(id: string): Promise<Photo | null>;
  set(id: string, photo: Photo): Promise<void>;
  remove(id: string): Promise<void>;
  keys(): Promise<string[]>;
  entries(): Promise<PhotoEntry[]>;
  /** Ganz oder gar nicht: danach gibt es genau diese Fotos. */
  replaceAll(entries: readonly PhotoEntry[]): Promise<void>;
  clear(): Promise<void>;
}

/** Für Browser ohne IndexedDB: Es gibt keine Fotos, und Speichern scheitert. */
export const noPhotos: PhotoStore = {
  get: async () => null,
  set: async () => {
    throw new Error('Kein Fotospeicher');
  },
  remove: async () => undefined,
  keys: async () => [],
  entries: async () => [],
  replaceAll: async (entries) => {
    if (entries.length > 0) throw new Error('Kein Fotospeicher');
  },
  clear: async () => undefined,
};

const startsWith = (bytes: Uint8Array, offset: number, text: string) =>
  [...text].every((char, index) => bytes[offset + index] === char.charCodeAt(0));

/** Nur was zur Darstellung gehört: kein Exif (Standort, Kamera), kein XMP, keine Kommentare. */
function keepSegment(bytes: Uint8Array, start: number, marker: number): boolean {
  if (marker === 0xfe) return false;
  if (marker < 0xe0 || marker > 0xef) return true;
  if (marker === 0xe0) return startsWith(bytes, start + 4, 'JFIF\0');
  if (marker === 0xe2) return startsWith(bytes, start + 4, 'ICC_PROFILE\0');
  return marker === 0xee;
}

/**
 * Liest die Struktur eines JPEG und gibt es ohne Metadaten und ohne Anhängsel zurück;
 * null, wenn es kein vollständiges JPEG ist.
 */
export function cleanJpeg(input: Uint8Array): { bytes: Uint8Array<ArrayBuffer>; width: number; height: number } | null {
  if (input[0] !== 0xff || input[1] !== 0xd8) return null;
  const parts: Uint8Array[] = [input.subarray(0, 2)];
  let index = 2;
  let width = 0;
  let height = 0;
  let scanned = false;
  while (index < input.length) {
    if (input[index] !== 0xff) return null;
    const marker = input[index + 1];
    if (marker === undefined) return null;
    if (marker === 0xff) {
      index += 1;
      continue;
    }
    if (marker === 0xd9) {
      if (!scanned || width === 0 || height === 0) return null;
      parts.push(input.subarray(index, index + 2));
      const bytes = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
      let offset = 0;
      for (const part of parts) {
        bytes.set(part, offset);
        offset += part.length;
      }
      return { bytes, width, height };
    }
    if (marker < 0xc0 || (marker >= 0xd0 && marker <= 0xd8)) return null;
    const length = ((input[index + 2] ?? 0) << 8) | (input[index + 3] ?? 0);
    const end = index + 2 + length;
    if (length < 2 || end > input.length) return null;
    // Bildmaße stehen im „Start of Frame“; C4, C8 und CC sind etwas anderes.
    if (marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (length < 7) return null;
      height = (input[index + 5]! << 8) | input[index + 6]!;
      width = (input[index + 7]! << 8) | input[index + 8]!;
    }
    if (keepSegment(input, index, marker)) parts.push(input.subarray(index, end));
    index = end;
    if (marker !== 0xda) continue;
    // Bilddaten bis zur nächsten Markierung; FF00 und Neustart-Marken gehören dazu.
    scanned = true;
    const from = index;
    while (index < input.length) {
      const next = input[index + 1] ?? -1;
      if (input[index] !== 0xff) index += 1;
      else if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) index += 2;
      else break;
    }
    parts.push(input.subarray(from, index));
  }
  return null;
}

/** Genau das, was die App selbst speichert: JPEG, klein genug und ohne Metadaten. */
export function isStorablePhoto(data: ArrayBuffer): boolean {
  if (data.byteLength > PHOTO_MAX_BYTES) return false;
  const clean = cleanJpeg(new Uint8Array(data));
  return (
    clean !== null &&
    clean.bytes.length === data.byteLength &&
    clean.width <= PHOTO_EDGE_MAX &&
    clean.height <= PHOTO_EDGE_MAX
  );
}

export function toBase64(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data);
  let binary = '';
  // In Stücken: zu viele Argumente auf einmal sprengen den Aufrufstapel.
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

export function fromBase64(text: string): ArrayBuffer | null {
  if (text.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) return null;
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}
