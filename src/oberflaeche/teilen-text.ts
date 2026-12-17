/**
 * Der Text zum Teilen: reiner Text ohne Anzeigename, Foto, Favoriten, Vorlieben und Allergenfilter.
 * Die Vorschau zeigt genau diesen Text. Unbekannte Werte stehen als „keine Angabe“, nie als 0.
 */
import { allergenStatus } from '../kern/allergenfilter';
import { allergenSummary, needsHeating, safetyHints, type SafetyHint } from '../kern/hinweise';
import type { Allergen, Food } from '../kern/lebensmittel';
import { nutritionOf, gramText, kcalText } from './werte';
import type { Portions, ScaledIngredient } from '../kern/portion';
import { NUTRIENTS } from '../kern/rezepte';
import { formatNumber, t, type TextKey } from './texte';

const TREE_NUTS: readonly Allergen[] = ['haselnuesse', 'mandeln', 'walnuesse', 'cashew', 'pistazie', 'pekannuss', 'macadamia'];

export interface ShareContent {
  name: string;
  portions: Portions;
  /** Zutaten in der gewählten Menge. */
  ingredients: readonly ScaledIngredient[];
  /** Gespeicherte Zutaten, die diese App-Version nicht kennt: Menge in g, sonst nichts bekannt. */
  unknown?: readonly { foodId: string; amount: number }[];
  /** Zubereitungsschritte, falls vorhanden. */
  steps: readonly string[];
  /** Nur bei eigenen Shakes: Beeren mit Schalter „tiefgekühlt“ aus bekommen den Hinweis „Falls tiefgekühlt“. */
  maybeFrozenHint?: boolean;
  /** Nur bei Rezepten: Alternative Zutaten aus dem Tipp, deren Allergene zusätzlich genannt werden. */
  alternatives?: readonly Food[];
}

function portionLabel(portions: Portions): string {
  if (portions === 0.5) return t('portion.halbe');
  return portions === 1 ? t('portion.eins') : t('portion.viele', portions);
}

/** Wie in der Anzeige: Schalenfrüchte stehen zusammengefasst. */
function allergenNames(allergens: readonly Allergen[]): string {
  const nuts = allergens.filter((allergen) => TREE_NUTS.includes(allergen));
  const names: string[] = [];
  for (const allergen of allergens) {
    if (!TREE_NUTS.includes(allergen)) names.push(t(`allergen.${allergen}`));
    else if (allergen === nuts[0]) names.push(t('allergen.schalenfruechte', nuts.map((entry) => t(`allergen.${entry}`)).join(', ')));
  }
  return names.join(', ');
}

function ingredientLine({ food, amount, unit, measure, frozen }: ScaledIngredient): string {
  const quantity = `${formatNumber(amount)} ${unit}${measure ? ` (${measure.de})` : ''}`;
  const marks = [...(frozen ? [t('mixer.tiefgekuehlt')] : []), ...(food.custom ? [t('teilen.eigene')] : [])];
  return `- ${quantity} ${food.name.de}${marks.length > 0 ? ` (${marks.join('; ')})` : ''}`;
}

/** Titel und Text eines Hinweises, mit denselben Aussagen wie die Hinweiskästen. */
function hintLines(hint: SafetyHint, portions: Portions): string[] {
  if (hint.kind === 'tk_beere') return [t('beeren.titel'), t('beeren.text')];
  if (hint.kind === 'zimt') return [t('zimt.titel'), t('zimt.text', hint.grams)];
  if (hint.kind !== 'leinsamen') return [t(`${hint.kind}.titel` as TextKey), t(`${hint.kind}.text` as TextKey)];
  return [
    t('leinsamen.titel'),
    `${t('leinsamen.anfang')}${t('leinsamen.menge', hint.grams)}${t('leinsamen.rest', portionLabel(portions))}`,
    ...(hint.level === 0 ? [] : [t(hint.level === 1 ? 'leinsamen.stufe1' : 'leinsamen.stufe2')]),
    ...(['leinsamen.aufdruck', 'leinsamen.bfr', 'leinsamen.regel', 'leinsamen.garantie', 'leinsamen.erwachsene'] as const).map((key) => t(key)),
  ];
}

export function shareText(content: ShareContent): string {
  const { name, portions, ingredients, steps } = content;
  const unknown = content.unknown ?? [];
  const incomplete = unknown.length > 0;
  const label = portionLabel(portions);

  const sums = nutritionOf([...ingredients, ...unknown.map((entry) => ({ ...entry, unit: 'g' as const }))]);
  const foods: Food[] = ingredients.map(({ food }) => food);
  const { contains, mayContain, unknownNotes } = allergenSummary(foods);
  const open = allergenStatus(foods, incomplete).unknown;
  const unknownList = [...open.map((group) => t(`gruppe.${group}`)), ...unknownNotes.map((note) => note.de)];
  const extra = allergenSummary(content.alternatives ?? []).contains.filter((allergen) => !contains.includes(allergen));

  const heated = ingredients.some(needsHeating);
  const hints = safetyHints(ingredients).map((hint) => hintLines(hint, portions));
  if (content.maybeFrozenHint && !heated && ingredients.some(({ food }) => food.frozenSwitch === true)) {
    hints.push([t('beeren.falls.titel'), t('beeren.falls.text')]);
  }

  const blocks: string[][] = [
    [name, t('teilen.portionen', label)],
    [
      `${t('portion.kopf', label)}:`,
      ...ingredients.map(ingredientLine),
      ...unknown.map(() => `- ${t('teilen.unbekannte.zutat')}`),
    ],
    ...(steps.length > 0 ? [[`${t('tab.zubereitung')}:`, ...steps.map((step, index) => `${index + 1}. ${step}`)]] : []),
    [
      `${t('naehrwert.fuer', label)} (${t('daten.ungeprueft')}):`,
      `- ${t('naehrwert.kcal')}: ${kcalText(sums.kcal)}`,
      ...NUTRIENTS.map((key) => `- ${t(`naehrwert.${key}`)}: ${gramText(key, sums[key]) ?? t('naehrwert.fehlt')}`),
      t('naehrwert.quelle'),
    ],
    [
      `${t('teilen.allergene')}:`,
      `${t('allergen.enthaelt')}: ${contains.length > 0 ? allergenNames(contains) : t(incomplete ? 'allergen.unbekannt' : 'allergen.mix.keine')}`,
      ...(extra.length > 0 ? [t('allergen.alternative', extra.map((allergen) => t(`allergen.${allergen}`)).join(', '))] : []),
      `${t('allergen.spuren')}: ${mayContain.length > 0 ? allergenNames(mayContain) : t('allergen.spuren.keine')}`,
      `${t('allergen.unbekannt')}: ${unknownList.length > 0 ? `${unknownList.join(', ')}. ` : ''}${t('allergen.unbekannt.rest')}`,
    ],
    ...(hints.length > 0 ? [[`${t('teilen.hinweise')}:`, ...hints.flatMap((lines) => ['', ...lines]).slice(1)]] : []),
    [t('allergen.pflicht'), t('teilen.packung'), t('sicherheit.satz')],
    [t('teilen.herkunft')],
  ];
  return blocks.map((block) => block.join('\n')).join('\n\n');
}
