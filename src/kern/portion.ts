import type { Food } from './lebensmittel';
import type { Ingredient, Recipe, Step } from './rezepte';

export const PORTIONS = [0.5, 1, 2, 3] as const;
export type Portions = (typeof PORTIONS)[number];

export interface ScaledIngredient extends Ingredient {
  food: Food;
  /** Schalter „tiefgekühlt“ im Mixer. */
  frozen?: boolean;
}

export interface ScaledRecipe {
  portions: Portions;
  ingredients: ScaledIngredient[];
  yieldMl: number;
}

/** Bis einschließlich 1 Portion gilt die Einzahl. */
export function stepText(step: Step, portions: Portions): string {
  return portions > 1 ? (step.dePlural ?? step.de) : step.de;
}

/** Lineare Skalierung ohne Rundung; gerundet wird erst bei der Anzeige. */
export function scaleRecipe(recipe: Recipe, foods: readonly Food[], portions: Portions): ScaledRecipe {
  const byId = new Map(foods.map((food) => [food.id, food]));
  return {
    portions,
    ingredients: recipe.ingredients.map(({ measure, ...ingredient }) => {
      const food = byId.get(ingredient.foodId);
      if (!food) throw new Error(`Unbekanntes Lebensmittel "${ingredient.foodId}"`);
      return {
        ...ingredient,
        amount: ingredient.amount * portions,
        // Haushaltsmaße sind nur für 1 Portion belegt.
        ...(portions === 1 && measure ? { measure } : {}),
        food,
      };
    }),
    yieldMl: recipe.yieldMl * portions,
  };
}
