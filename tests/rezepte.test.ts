import { describe, expect, it } from 'vitest';
import lebensmittel from '../src/inhalte/lebensmittel.json';
import rezepte from '../src/inhalte/rezepte.json';
import { filterRecipes } from '../src/kern/filter';
import { parseFoods } from '../src/kern/lebensmittel';
import { parseCollection } from '../src/kern/rezepte';
import { validCollection, validFoods } from './daten';

function errorsFor(change: (data: typeof rezepte) => void): string[] {
  const copy = structuredClone(rezepte);
  change(copy);
  const result = parseCollection(copy, validFoods());
  return result.ok ? [] : result.errors;
}

function foodErrorsFor(change: (data: any) => void): string[] {
  const copy = structuredClone(lebensmittel);
  change(copy);
  const result = parseFoods(copy);
  return result.ok ? [] : result.errors;
}

describe('parseCollection', () => {
  it('akzeptiert die mitgelieferten Rezeptdaten mit zwölf Shakes', () => {
    expect(validCollection().recipes).toHaveLength(12);
  });

  it.each([null, [], 'text', {}])('lehnt %j ab', (input) => {
    expect(parseCollection(input, validFoods()).ok).toBe(false);
  });

  it('erkennt einen Verweis auf ein unbekanntes Lebensmittel als Fehler', () => {
    expect(errorsFor((d) => void (d.recipes[0]!.ingredients[0]!.foodId = 'einhornmilch'))).toEqual([
      'recipes[0].ingredients[0].foodId: unbekanntes Lebensmittel "einhornmilch"',
    ]);
  });

  it('meldet fehlenden Titel', () => {
    expect(errorsFor((d) => void (d.recipes[0]!.title.de = '  '))).toEqual([
      'recipes[0].title.de: nicht leerer Text erwartet',
    ]);
  });

  it('meldet doppelte ID', () => {
    expect(errorsFor((d) => void (d.recipes[1]!.id = d.recipes[0]!.id))[0]).toContain('doppelt');
  });

  it('meldet unbekannte Kategorie, unbekannten Filter, falsche Zahl und Farbe gemeinsam', () => {
    const errors = errorsFor((d) => {
      d.recipes[0]!.categoryId = 'gibt-es-nicht';
      d.recipes[0]!.filterIds = ['gibt-es-nicht'];
      d.recipes[0]!.yieldMl = -1;
      d.recipes[0]!.tone = 'pink';
    });
    expect(errors).toHaveLength(4);
  });
});

describe('parseFoods', () => {
  it('akzeptiert die mitgelieferten Lebensmittel', () => {
    expect(validFoods().length).toBeGreaterThan(0);
  });

  it('lehnt unbekannte Tags ab, damit kein Sicherheitshinweis still entfällt', () => {
    expect(foodErrorsFor((d) => void (d.foods[0].tags = ['leinsamen']))).toHaveLength(1);
  });

  it('verlangt Allergenangaben', () => {
    expect(foodErrorsFor((d) => void delete d.foods[0].allergens)).toHaveLength(3);
  });
});

describe('filterRecipes', () => {
  const { recipes } = validCollection();
  const ids = (categoryId: string | null, filterId: string | null) =>
    filterRecipes(recipes, { categoryId, filterId }).map((recipe) => recipe.id);

  it('liefert ohne Auswahl alle Rezepte', () => {
    expect(ids(null, null)).toHaveLength(12);
  });

  it('teilt die Sammlung in zwei Kategorien zu je sechs', () => {
    expect(ids('klassisch', null)).toHaveLength(6);
    expect(ids('cremig-fruchtig', null)).toHaveLength(6);
  });

  it('bietet genau die Gruppen Frucht, Schoko und Nuss an', () => {
    expect(validCollection().filters.map((filter) => filter.label.de)).toEqual(['Frucht', 'Schoko', 'Nuss']);
  });

  it.each([
    [
      'frucht',
      [
        'mango-mandel-shake',
        'beeren-quark-shake',
        'bananenbrot-shake',
        'mango-joghurt-shake',
        'beeren-quark-shake-mit-sahne',
        'vanille-bananen-shake',
      ],
    ],
    ['schoko', ['schoko-erdnuss-shake', 'schoko-avocado-shake']],
    [
      'nuss',
      [
        'nuss-honig-shake',
        'schoko-erdnuss-shake',
        'mango-mandel-shake',
        'beeren-quark-shake',
        'xxl-nuss-shake',
        'orientalischer-dattel-erdnuss-shake',
      ],
    ],
  ])('ordnet der Gruppe %s die richtigen Shakes zu', (group, expected) => {
    expect(ids(null, group)).toEqual(expected);
  });

  it('zeigt den Dattel-Zimt-Shake nur unter „Alle“', () => {
    expect(ids(null, null)).toContain('dattel-zimt-shake');
    for (const { id } of validCollection().filters) {
      expect(ids(null, id)).not.toContain('dattel-zimt-shake');
    }
  });

  it('kombiniert Kategorie und Gruppe', () => {
    expect(ids('klassisch', 'schoko')).toEqual(['schoko-erdnuss-shake']);
    expect(ids('cremig-fruchtig', 'nuss')).toEqual([]);
  });
});
