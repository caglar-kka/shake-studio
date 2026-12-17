import { describe, expect, it } from 'vitest';
import {
  checkIngredientName,
  lookupFood,
  resolveToken,
  splitTokens,
  SUGGESTION_MAX,
} from '../src/kern/zutatensuche';
import { validFoods } from './daten';

const foods = validFoods();
const ids = (list: readonly { id: string }[]) => list.map((food) => food.id);

describe('lookupFood: „Meintest du …?“', () => {
  it('schlägt bei einem Tippfehler die vorhandene Zutat vor, statt sie zu übernehmen', () => {
    const result = lookupFood(foods, 'Bannane');
    expect(result.status).toBe('meintest');
    if (result.status === 'meintest') expect(ids(result.suggestions)).toEqual(['banane']);
  });

  it.each([
    ['Wallnuss', 'walnuesse'],
    ['Mnago', 'mango'],
    ['Heidelbere', 'heidelbeeren'],
  ])('erkennt auch „%s“', (query, id) => {
    const result = lookupFood(foods, query);
    expect(result.status).toBe('meintest');
    if (result.status === 'meintest') expect(ids(result.suggestions)).toContain(id);
  });

  it('zeigt echte Treffer ohne Rückfrage', () => {
    for (const query of ['Banane', 'banan', 'Karotte', 'nuesse']) {
      expect(lookupFood(foods, query).status, query).toBe('treffer');
    }
  });

  it('nennt nie mehr als drei Vorschläge', () => {
    const result = lookupFood(foods, 'Beren');
    if (result.status === 'meintest') expect(result.suggestions.length).toBeLessThanOrEqual(SUGGESTION_MAX);
  });

  it('kennt Unbekanntes als unbekannt, ohne es anzulegen', () => {
    expect(lookupFood(foods, 'Drachenfrucht-Elixier').status).toBe('unbekannt');
    expect(lookupFood(foods, 'xyz').status).toBe('unbekannt');
  });

  it('schlägt nichts vor, was der Allergenfilter ausblendet', () => {
    // „Quarck“ ist nur ein Tippfehler-Treffer; beide Quark-Zutaten enthalten Milch.
    const result = lookupFood(foods, 'Quarck', ['milch']);
    expect(result.status).toBe('treffer');
    if (result.status === 'treffer') {
      expect(result.hits).toEqual([]);
      expect(result.hidden).toBeGreaterThan(0);
    }
  });

  it('gibt gleiche Eingabe gleich zurück', () => {
    expect(lookupFood(foods, 'Bannane')).toEqual(lookupFood(foods, 'Bannane'));
  });
});

describe('resolveToken und splitTokens', () => {
  it('trennt mit Komma, ohne Leeres und Doppeltes', () => {
    expect(splitTokens('Banane, Erdbeere,, banane ,Honig;Mango')).toEqual(['Banane', 'Erdbeere', 'Honig', 'Mango']);
    expect(splitTokens('  ')).toEqual([]);
  });

  it('findet genau eine Zutat bei genauem Namen', () => {
    const result = resolveToken(foods, 'Banane');
    expect(result.status).toBe('gefunden');
    if (result.status === 'gefunden') expect(result.food.id).toBe('banane');
  });

  it('lässt wählen, wenn mehrere gleich gut passen', () => {
    const result = resolveToken(foods, 'Joghurt');
    expect(result.status).toBe('mehrere');
  });

  it('fragt bei einem Tippfehler nach', () => {
    const result = resolveToken(foods, 'Bannane');
    expect(result.status).toBe('meintest');
  });

  it('meldet Unbekanntes und Ausgeblendetes getrennt', () => {
    expect(resolveToken(foods, 'Zauberstaub').status).toBe('unbekannt');
    expect(resolveToken(foods, 'Magerquark', ['milch']).status).toBe('ausgeblendet');
    expect(resolveToken(foods, '').status).toBe('unbekannt');
  });
});

describe('checkIngredientName: neuer oder umbenannter Name', () => {
  it('lässt einen wirklich neuen Namen zu', () => {
    expect(checkIngredientName(foods, 'Drachenfrucht-Elixier')).toEqual({ status: 'frei' });
    expect(checkIngredientName(foods, '   ')).toEqual({ status: 'frei' });
  });

  it('erkennt eine vorhandene Zutat, auch über ein Synonym', () => {
    for (const name of ['Banane', 'banane', 'Karotte', 'Möhre']) {
      const result = checkIngredientName(foods, name);
      expect(result.status, name).toBe('vorhanden');
      if (result.status === 'vorhanden') expect(result.gleich, name).toBe(true);
    }
  });

  it('erkennt eine ähnliche Schreibweise als nicht ganz gleich', () => {
    const result = checkIngredientName(foods, 'Bannane');
    expect(result.status).toBe('vorhanden');
    if (result.status === 'vorhanden') {
      expect(result.gleich).toBe(false);
      expect(ids(result.matches)).toContain('banane');
    }
  });

  it('prüft auch gegen eigene Zutaten', () => {
    const own = { ...foods.find((food) => food.id === 'banane')!, id: 'eigen:test1', name: { de: 'Drachenfrucht' } };
    const result = checkIngredientName([...foods, own], 'drachenfrucht');
    expect(result.status).toBe('vorhanden');
    if (result.status === 'vorhanden') expect(ids(result.matches)).toEqual(['eigen:test1']);
  });

  it('übergeht beim Umbenennen die Zutat selbst', () => {
    const own = { ...foods.find((food) => food.id === 'banane')!, id: 'eigen:test1', name: { de: 'Drachenfrucht' } };
    expect(checkIngredientName([...foods, own], 'Drachenfrucht', 'eigen:test1')).toEqual({ status: 'frei' });
    expect(checkIngredientName([...foods, own], 'Banane', 'eigen:test1').status).toBe('vorhanden');
  });

  it('nennt höchstens fünf vorhandene Zutaten', () => {
    const result = checkIngredientName(foods, 'Milch');
    expect(result.status).toBe('vorhanden');
    if (result.status === 'vorhanden') expect(result.matches.length).toBeLessThanOrEqual(5);
  });

  it('ignoriert den Allergenfilter: Ein vorhandener Name bleibt vorhanden', () => {
    expect(checkIngredientName(foods, 'Magerquark').status).toBe('vorhanden');
  });
});
