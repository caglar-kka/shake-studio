import type { Food } from './lebensmittel';
import { createChecks, isObject, type LocalizedText, type ParseResult } from './pruefen';

export const TONES = ['berry', 'mango', 'choco', 'banana', 'date', 'avocado', 'vanilla', 'nut'] as const;
export const CATEGORY_ICONS = ['nut', 'cherry'] as const;
export const UNITS = ['g', 'ml'] as const;
export const NUTRIENTS = ['protein', 'fat', 'carbs', 'fiber', 'omega3'] as const;

export type Tone = (typeof TONES)[number];
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];
export type Unit = (typeof UNITS)[number];
export type Nutrient = (typeof NUTRIENTS)[number];

export interface Category {
  id: string;
  label: LocalizedText;
  icon: CategoryIcon;
}

export interface Filter {
  id: string;
  label: LocalizedText;
}

export interface Ingredient {
  foodId: string;
  /** Menge für 1 Portion. */
  amount: number;
  unit: Unit;
  /** Haushaltsmaß, gilt nur für 1 Portion. */
  measure?: LocalizedText;
}

export interface Step extends LocalizedText {
  /** Fassung für mehr als eine Portion, wenn der Wortlaut eine Einzahl enthält. */
  dePlural?: string;
}

export interface Recipe {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
  categoryId: string;
  filterIds: string[];
  tone: Tone;
  ingredients: Ingredient[];
  /** Geschätzte Füllmenge für 1 Portion. */
  yieldMl: number;
  steps: Step[];
  tip?: LocalizedText;
  /** Im Tipp genannte Ersatz-Lebensmittel, wichtig für die Allergenangaben. */
  alternativeFoodIds?: string[];
}

export interface Collection {
  categories: Category[];
  filters: Filter[];
  recipes: Recipe[];
}

/** Prüft ungeprüfte Inhaltsdaten samt Verweisen auf die Lebensmittel. */
export function parseCollection(input: unknown, foods: readonly Food[]): ParseResult<Collection> {
  const errors: string[] = [];
  if (!isObject(input)) return { ok: false, errors: ['Wurzel: Objekt erwartet'] };
  if (input.schemaVersion !== 1) errors.push('schemaVersion: 1 erwartet');
  const { text, localized, oneOf, positive, items, entities } = createChecks(errors);

  const categories = entities<Category>(input.categories, 'categories', (entry, path) => ({
    id: text(entry.id, `${path}.id`),
    label: localized(entry.label, `${path}.label`),
    icon: oneOf(entry.icon, CATEGORY_ICONS, `${path}.icon`),
  }));

  const filters = entities<Filter>(input.filters, 'filters', (entry, path) => ({
    id: text(entry.id, `${path}.id`),
    label: localized(entry.label, `${path}.label`),
  }));

  const categoryIds = new Set(categories.map((category) => category.id));
  const filterIds = new Set(filters.map((filter) => filter.id));
  const foodIds = new Set(foods.map((food) => food.id));

  const ingredient = (value: unknown, path: string): Ingredient => {
    const entry = isObject(value) ? value : {};
    const foodId = text(entry.foodId, `${path}.foodId`);
    if (foodId !== '' && !foodIds.has(foodId)) errors.push(`${path}.foodId: unbekanntes Lebensmittel "${foodId}"`);
    return {
      foodId,
      amount: positive(entry.amount, `${path}.amount`),
      unit: oneOf(entry.unit, UNITS, `${path}.unit`),
      ...(entry.measure === undefined ? {} : { measure: localized(entry.measure, `${path}.measure`) }),
    };
  };

  const nonEmpty = <T>(list: T[], path: string): T[] => {
    if (list.length === 0) errors.push(`${path}: nicht leere Liste erwartet`);
    return list;
  };

  const step = (value: unknown, path: string): Step => {
    const plural = isObject(value) ? value.dePlural : undefined;
    return {
      ...localized(value, path),
      ...(plural === undefined ? {} : { dePlural: text(plural, `${path}.dePlural`) }),
    };
  };

  const recipes = entities<Recipe>(input.recipes, 'recipes', (entry, path) => {
    const categoryId = text(entry.categoryId, `${path}.categoryId`);
    if (categoryId !== '' && !categoryIds.has(categoryId)) {
      errors.push(`${path}.categoryId: unbekannte Kategorie "${categoryId}"`);
    }

    return {
      id: text(entry.id, `${path}.id`),
      title: localized(entry.title, `${path}.title`),
      description: localized(entry.description, `${path}.description`),
      categoryId,
      filterIds: items(entry.filterIds, `${path}.filterIds`, (value, itemPath) => {
        if (typeof value === 'string' && filterIds.has(value)) return value;
        errors.push(`${itemPath}: unbekannter Filter`);
        return '';
      }),
      tone: oneOf(entry.tone, TONES, `${path}.tone`),
      ingredients: nonEmpty(items(entry.ingredients, `${path}.ingredients`, ingredient), `${path}.ingredients`),
      yieldMl: positive(entry.yieldMl, `${path}.yieldMl`),
      steps: nonEmpty(items(entry.steps, `${path}.steps`, step), `${path}.steps`),
      ...(entry.tip === undefined ? {} : { tip: localized(entry.tip, `${path}.tip`) }),
      ...(entry.alternativeFoodIds === undefined
        ? {}
        : {
            alternativeFoodIds: items(entry.alternativeFoodIds, `${path}.alternativeFoodIds`, (value, itemPath) => {
              if (typeof value === 'string' && foodIds.has(value)) return value;
              errors.push(`${itemPath}: unbekanntes Lebensmittel`);
              return '';
            }),
          }),
    };
  });

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, data: { categories, filters, recipes } };
}
