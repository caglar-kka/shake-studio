import lebensmittel from '../src/inhalte/lebensmittel.json';
import rezepte from '../src/inhalte/rezepte.json';
import { parseFoods, type Food } from '../src/kern/lebensmittel';
import { parseCollection, type Collection, type Recipe } from '../src/kern/rezepte';

export function validFoods(): Food[] {
  const result = parseFoods(lebensmittel);
  if (!result.ok) throw new Error(result.errors.join('\n'));
  return result.data;
}

export function validCollection(): Collection {
  const result = parseCollection(rezepte, validFoods());
  if (!result.ok) throw new Error(result.errors.join('\n'));
  return result.data;
}

export function recipeById(id: string): Recipe {
  const recipe = validCollection().recipes.find((entry) => entry.id === id);
  if (!recipe) throw new Error(`Rezept ${id} fehlt`);
  return recipe;
}
