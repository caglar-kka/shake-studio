import { describe, expect, it } from 'vitest';
import { EU_GROUPS } from '../src/kern/lebensmittel';
import type { Recipe } from '../src/kern/rezepte';
import { suggestRecipes, type SuggestionInput } from '../src/kern/vorschlaege';
import { validCollection, validFoods } from './daten';
import { nurSpuren } from './zutaten';

const foods = validFoods();
const recipes = validCollection().recipes;

const ask = (input: Partial<SuggestionInput> = {}) =>
  suggestRecipes({ recipes, foods, have: [], must: [], filter: [], filterReadable: true, ...input });
const ids = (result: ReturnType<typeof ask>) => result.matches.map((match) => match.recipeId);

describe('Auswahl', () => {
  it('zeigt ohne Auswahl keine Liste, sondern den Grund', () => {
    const result = ask();
    expect(result).toEqual({ matches: [], excluded: 0, reason: 'keine-auswahl', nowhere: [] });
  });

  it('verlangt bei „Das muss rein“ alle gewünschten Zutaten im Rezept', () => {
    const result = ask({ must: ['mango', 'honig'] });
    expect(ids(result)).toEqual(['mango-mandel-shake', 'mango-joghurt-shake']);
    for (const match of result.matches) {
      const recipe = recipes.find((entry) => entry.id === match.recipeId)!;
      for (const id of ['mango', 'honig']) expect(recipe.ingredients.some((entry) => entry.foodId === id)).toBe(true);
    }
  });

  it('zeigt bei „Das habe ich da“ allein Rezepte mit mindestens einer vorhandenen Zutat', () => {
    expect(ids(ask({ have: ['avocado'] }))).toEqual(['schoko-avocado-shake']);
  });

  it('zählt einen Wunsch nicht als vorhanden', () => {
    const result = ask({ must: ['avocado'], have: ['vollmilch-3-5'] });
    expect(ids(result)).toEqual(['schoko-avocado-shake']);
    const [match] = result.matches;
    expect(match?.missing).toContain('avocado');
    expect(match?.used).toEqual(['vollmilch-3-5']);
  });

  it('nennt in Rezeptreihenfolge, was fehlt und was da ist', () => {
    const [match] = ask({ have: ['vollmilch-3-5', 'honig'], must: ['mango'] }).matches;
    expect(match?.recipeId).toBe('mango-mandel-shake');
    expect(match?.used).toEqual(['vollmilch-3-5', 'honig']);
    expect(match?.missing).toEqual(['naturjoghurt-3-5', 'mango', 'mandeln-gemahlen', 'haferflocken', 'leinsamen-geschrotet']);
  });

  it('macht keine Mengenaussage', () => {
    expect(JSON.stringify(ask({ must: ['mango'] }))).not.toMatch(/amount|menge|unit/i);
  });

  it('nimmt keine ähnliche Zutat für die gewählte', () => {
    // Himbeeren sind nicht „Beeren“, Magerquark ist nicht Speisequark.
    expect(ask({ must: ['himbeeren'] }).reason).toBe('in-keinem-rezept');
    expect(ids(ask({ must: ['magerquark'] }))).toEqual([]);
  });

  it('beachtet doppelte Angaben nicht doppelt', () => {
    expect(ask({ must: ['mango', 'mango'], have: ['honig', 'honig'] })).toEqual(ask({ must: ['mango'], have: ['honig'] }));
  });
});

describe('Reihenfolge', () => {
  it('stellt die mit den wenigsten fehlenden Zutaten zuerst', () => {
    const result = ask({ have: ['vollmilch-3-5', 'banane', 'walnuesse', 'haselnuesse', 'honig', 'haferflocken'] });
    expect(result.matches[0]?.recipeId).toBe('nuss-honig-shake');
    expect(result.matches[0]?.missing).toEqual([]);
    const missing = result.matches.map((match) => match.missing.length);
    expect(missing).toEqual([...missing].sort((a, b) => a - b));
  });

  it('wählt bei Gleichstand erst die mit mehr vorhandenen, dann die Reihenfolge der Sammlung', () => {
    const result = ask({ have: ['vollmilch-3-5'] });
    // Alle zwölf Rezepte enthalten Vollmilch.
    expect(ids(result)).toHaveLength(12);
    const missing = result.matches.map((match) => match.missing.length);
    expect(missing).toEqual([...missing].sort((a, b) => a - b));
    const sameMissing = result.matches.filter((match) => match.missing.length === result.matches[0]!.missing.length);
    const positions = sameMissing.map((match) => recipes.findIndex((recipe) => recipe.id === match.recipeId));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('liefert bei gleicher Eingabe gleiche Reihenfolge', () => {
    const input = { have: ['vollmilch-3-5', 'honig'], must: [] as string[] };
    expect(ask(input)).toEqual(ask(input));
    expect(ask({ ...input, have: [...input.have].reverse() })).toEqual(ask(input));
  });
});

describe('Leeres Ergebnis nennt den Grund', () => {
  it('Zutat kommt in keinem Rezept vor', () => {
    expect(ask({ must: ['spinat'] })).toEqual({ matches: [], excluded: 0, reason: 'in-keinem-rezept', nowhere: ['spinat'] });
  });

  it('jede Zutat kommt vor, aber nie zusammen', () => {
    expect(ask({ must: ['avocado', 'mango'] })).toEqual({ matches: [], excluded: 0, reason: 'zusammen-keins', nowhere: [] });
  });

  it('vorhandene Zutaten kommen in keinem Rezept vor', () => {
    expect(ask({ have: ['spinat', 'gurke'] })).toEqual({ matches: [], excluded: 0, reason: 'nichts-passt', nowhere: ['spinat', 'gurke'] });
  });

  it('unbekannte Zutat (auch eine gelöschte eigene)', () => {
    expect(ask({ have: ['eigen:weg'] })).toEqual({ matches: [], excluded: 0, reason: 'unbekannte-zutat', nowhere: ['eigen:weg'] });
  });

  it('eigene Zutaten kommen in keinem Rezept vor', () => {
    const own = { ...foods.find((food) => food.id === 'banane')!, id: 'eigen:t1', name: { de: 'Teig' }, custom: true as const };
    expect(suggestRecipes({ recipes, foods: [...foods, own], have: [], must: ['eigen:t1'], filter: [], filterReadable: true }).reason).toBe(
      'in-keinem-rezept',
    );
  });
});

describe('Allergenfilter hat Vorrang', () => {
  it('schließt aus, zählt und nennt den Grund, wenn nichts übrig bleibt', () => {
    const result = ask({ have: ['vollmilch-3-5'], filter: ['milch'] });
    expect(result).toEqual({ matches: [], excluded: 12, reason: 'alle-ausgeschlossen', nowhere: [] });
  });

  it.each([
    ['gluten', 3],
    ['schalenfruechte', 6],
    ['sulfite', 6],
    ['erdnuesse', 9],
    ['eier', 11],
  ] as const)('Filter %s lässt %i der zwölf Rezepte übrig (enthalten und unbekannt gelten gleich)', (group, remaining) => {
    const result = ask({ must: ['vollmilch-3-5'], filter: [group] });
    expect(result.matches).toHaveLength(remaining);
    expect(result.excluded).toBe(12 - remaining);
  });

  it('zeigt nie ein Rezept, das der Filter trifft, in keiner der 14 Gruppen', () => {
    for (const group of EU_GROUPS) {
      const result = ask({ have: ['vollmilch-3-5'], filter: [group] });
      for (const match of result.matches) {
        const recipe = recipes.find((entry) => entry.id === match.recipeId)!;
        for (const { foodId } of recipe.ingredients) {
          const food = foods.find((entry) => entry.id === foodId)!;
          const status = food.allergens;
          const hit =
            status.unknown.includes(group) ||
            [...status.contains, ...status.mayContain].some((kind) => {
              const key = { milch: 'milch', hafer: 'gluten', weizen: 'gluten', soja: 'soja', ei: 'eier', sellerie: 'sellerie', sesam: 'sesam', erdnuesse: 'erdnuesse' }[kind as string] ?? 'schalenfruechte';
              return key === group;
            });
          expect(hit, `${recipe.id} ${foodId} ${group}`).toBe(false);
        }
      }
      expect(result.matches.length + result.excluded).toBe(12);
    }
  });

  it('schließt auch ein Rezept mit nur möglichen Spuren aus', () => {
    const spur = nurSpuren('erdnuesse');
    const recipe: Recipe = { ...recipes[0]!, id: 'test', ingredients: [{ foodId: spur.id, amount: 10, unit: 'g' }] };
    const result = suggestRecipes({ recipes: [recipe], foods: [...foods, spur], have: [spur.id], must: [], filter: ['erdnuesse'], filterReadable: true });
    expect(result).toEqual({ matches: [], excluded: 1, reason: 'alle-ausgeschlossen', nowhere: [] });
    expect(suggestRecipes({ recipes: [recipe], foods: [...foods, spur], have: [spur.id], must: [], filter: [], filterReadable: true }).matches).toHaveLength(1);
  });

  it('schließt ein Rezept mit unbekannter Zutaten-ID bei jedem Filter aus', () => {
    const broken: Recipe = { ...recipes[0]!, id: 'kaputt', ingredients: [{ foodId: 'banane', amount: 10, unit: 'g' }, { foodId: 'gibtsnicht', amount: 1, unit: 'g' }] };
    const result = suggestRecipes({ recipes: [broken], foods, have: ['banane'], must: [], filter: ['senf'], filterReadable: true });
    expect(result.matches).toEqual([]);
    expect(result.excluded).toBe(1);
  });

  it('gibt bei nicht lesbarem Filter keine Vorschläge', () => {
    expect(ask({ have: ['vollmilch-3-5'], filterReadable: false })).toEqual({
      matches: [],
      excluded: 0,
      reason: 'filter-defekt',
      nowhere: [],
    });
  });
});
