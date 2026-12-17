import { createChecks, isObject, type LocalizedText, type ParseResult } from './pruefen';
import { UNITS, type Unit } from './rezepte';

/** Regelmarker. Sicherheitshinweise folgen ausschließlich aus diesen Tags (und dem Schalter „tiefgekühlt“). */
export const FOOD_TAGS = [
  'leinsamen_roh',
  'tk_beere',
  'zimt',
  'waschen',
  'blattgemuese',
  'chia',
  'koffein',
  'melone',
  'bitter',
  'nitrat',
] as const;
/** Vorkommende Allergene in ihrer genauen Art, in der Reihenfolge der Anzeige. */
export const ALLERGENS = [
  'milch',
  'hafer',
  'weizen',
  'soja',
  'haselnuesse',
  'mandeln',
  'walnuesse',
  'cashew',
  'pistazie',
  'pekannuss',
  'macadamia',
  'erdnuesse',
  'ei',
  'sellerie',
  'sesam',
] as const;
/** Die 14 Gruppen aus Anhang II der Verordnung (EU) Nr. 1169/2011, in dessen Reihenfolge. */
export const EU_GROUPS = [
  'gluten',
  'krebstiere',
  'eier',
  'fische',
  'erdnuesse',
  'soja',
  'milch',
  'schalenfruechte',
  'sellerie',
  'senf',
  'sesam',
  'sulfite',
  'lupinen',
  'weichtiere',
] as const;
/** Nur bei „bestaetigt“ sagt eine leere mayContain-Liste etwas aus. */
export const TRACE_STATUS = ['unbekannt', 'bestaetigt'] as const;
export const FOOD_ICONS = ['milk', 'leaf', 'cherry', 'nut', 'wheat', 'cup-soda', 'droplet', 'flame'] as const;
export const DOTS = ['berry', 'mango', 'choco', 'banana', 'date', 'avocado', 'vanilla', 'cream', 'nut'] as const;

/** Kategorien im Shake-Mixer, in der Reihenfolge der Anzeige. */
export const MIXER_GROUPS = ['fluessig', 'joghurt', 'obst', 'gemuese', 'nuesse', 'getreide', 'suesse', 'extras'] as const;

export type FoodTag = (typeof FOOD_TAGS)[number];
export type Allergen = (typeof ALLERGENS)[number];
export type EuGroup = (typeof EU_GROUPS)[number];
export type MixerGroup = (typeof MIXER_GROUPS)[number];

/** Zu welcher der 14 Gruppen eine genaue Art gehört. Danach wird gefiltert. */
export const ALLERGEN_GROUP: Record<Allergen, EuGroup> = {
  milch: 'milch',
  hafer: 'gluten',
  weizen: 'gluten',
  soja: 'soja',
  haselnuesse: 'schalenfruechte',
  mandeln: 'schalenfruechte',
  walnuesse: 'schalenfruechte',
  cashew: 'schalenfruechte',
  pistazie: 'schalenfruechte',
  pekannuss: 'schalenfruechte',
  macadamia: 'schalenfruechte',
  erdnuesse: 'erdnuesse',
  ei: 'eier',
  sellerie: 'sellerie',
  sesam: 'sesam',
};

export interface MixerSettings {
  group: (typeof MIXER_GROUPS)[number];
  unit: Unit;
  /** Feste Schrittweite bei − und +. */
  step: number;
  /** Höchstmenge je Shake, Vielfaches der Schrittweite. */
  max: number;
  /** Haushaltsmaß aus den Rezepten: `per` Einheiten sind eines davon. */
  measure?: { per: number; one: LocalizedText; many: LocalizedText };
}

export interface Food {
  id: string;
  name: LocalizedText;
  tags: FoodTag[];
  allergens: {
    /** Laut Standardzutat enthalten. Was weder hier noch in `unknown` steht, ist laut Rezeptur nicht enthalten. */
    contains: Allergen[];
    /** Gruppen, bei denen nicht bekannt ist, ob sie enthalten sind. */
    unknown: EuGroup[];
    /** Bekannte mögliche Spuren. Leer heißt nie „spurenfrei“, siehe mayContainStatus. */
    mayContain: Allergen[];
    mayContainStatus: (typeof TRACE_STATUS)[number];
    unknownNote?: LocalizedText;
  };
  icon: (typeof FOOD_ICONS)[number];
  dot: (typeof DOTS)[number];
  /** Fehlt: im Mixer nicht wählbar. */
  mixer?: MixerSettings;
  /** Farbe der Mischung als #RRGGBB; fehlt: Creme. */
  color?: string;
  /** Vorrang der Farbe, wenn mehrere Zutaten färben: die kleinste Zahl gewinnt. */
  colorRank?: number;
  /** true: Im Mixer gibt es den Schalter „tiefgekühlt“. */
  frozenSwitch?: boolean;
  /** Code des Zutatenbilds; fehlt: Farbkreis mit Anfangsbuchstaben. */
  image?: string;
  /** Nur bei eigenen Zutaten der Person (nie in den mitgelieferten Daten): ungeprüft. */
  custom?: true;
}

export function parseFoods(input: unknown): ParseResult<Food[]> {
  const errors: string[] = [];
  if (!isObject(input)) return { ok: false, errors: ['Wurzel: Objekt erwartet'] };
  if (input.schemaVersion !== 1) errors.push('schemaVersion: 1 erwartet');
  const { localized, oneOf, items, entities, text, positive } = createChecks(errors);

  const mixer = (value: unknown, path: string): MixerSettings => {
    const entry = isObject(value) ? value : {};
    const step = positive(entry.step, `${path}.step`);
    const max = positive(entry.max, `${path}.max`);
    if (step > 0 && max % step !== 0) errors.push(`${path}.max: Vielfaches der Schrittweite erwartet`);
    const measure = isObject(entry.measure) ? entry.measure : undefined;
    return {
      group: oneOf(entry.group, MIXER_GROUPS, `${path}.group`),
      unit: oneOf(entry.unit, UNITS, `${path}.unit`),
      step,
      max,
      ...(measure
        ? {
            measure: {
              per: positive(measure.per, `${path}.measure.per`),
              one: localized(measure.one, `${path}.measure.one`),
              many: localized(measure.many, `${path}.measure.many`),
            },
          }
        : {}),
    };
  };
  const color = (value: unknown, path: string): string => {
    if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) return value;
    errors.push(`${path}: Farbe als #RRGGBB erwartet`);
    return '';
  };
  const image = (value: unknown, path: string): string => {
    if (typeof value === 'string' && /^[0-9a-f]{4,5}$/.test(value)) return value;
    errors.push(`${path}: Bildcode erwartet`);
    return '';
  };
  const flag = (value: unknown, path: string): boolean => {
    if (typeof value === 'boolean') return value;
    errors.push(`${path}: true oder false erwartet`);
    return false;
  };

  const foods = entities<Food>(input.foods, 'foods', (entry, path) => {
    const allergens = isObject(entry.allergens) ? entry.allergens : {};
    const list = (value: unknown, listPath: string) =>
      items(value, listPath, (item, itemPath) => oneOf(item, ALLERGENS, itemPath));
    return {
      id: text(entry.id, `${path}.id`),
      name: localized(entry.name, `${path}.name`),
      tags: items(entry.tags, `${path}.tags`, (tag, tagPath) => oneOf(tag, FOOD_TAGS, tagPath)),
      allergens: {
        contains: list(allergens.contains, `${path}.allergens.contains`),
        // Pflichtfeld: Fehlte es, gälte alles Übrige fälschlich als „nicht enthalten“.
        unknown: items(allergens.unknown, `${path}.allergens.unknown`, (item, itemPath) => oneOf(item, EU_GROUPS, itemPath)),
        mayContain: list(allergens.mayContain, `${path}.allergens.mayContain`),
        mayContainStatus: oneOf(allergens.mayContainStatus, TRACE_STATUS, `${path}.allergens.mayContainStatus`),
        ...(allergens.unknownNote === undefined
          ? {}
          : { unknownNote: localized(allergens.unknownNote, `${path}.allergens.unknownNote`) }),
      },
      icon: oneOf(entry.icon, FOOD_ICONS, `${path}.icon`),
      dot: oneOf(entry.dot, DOTS, `${path}.dot`),
      ...(entry.mixer === undefined ? {} : { mixer: mixer(entry.mixer, `${path}.mixer`) }),
      ...(entry.color === undefined ? {} : { color: color(entry.color, `${path}.color`) }),
      ...(entry.colorRank === undefined ? {} : { colorRank: positive(entry.colorRank, `${path}.colorRank`) }),
      ...(entry.frozenSwitch === undefined ? {} : { frozenSwitch: flag(entry.frozenSwitch, `${path}.frozenSwitch`) }),
      ...(entry.image === undefined ? {} : { image: image(entry.image, `${path}.image`) }),
    };
  });

  return errors.length > 0 ? { ok: false, errors } : { ok: true, data: foods };
}
