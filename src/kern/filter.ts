import type { Recipe } from './rezepte';

/** null bedeutet: keine Einschränkung. */
export interface Selection {
  categoryId: string | null;
  filterId: string | null;
}

export function filterRecipes(recipes: readonly Recipe[], selection: Selection): Recipe[] {
  const { categoryId, filterId } = selection;
  return recipes.filter(
    (recipe) =>
      (categoryId === null || recipe.categoryId === categoryId) &&
      (filterId === null || recipe.filterIds.includes(filterId)),
  );
}
