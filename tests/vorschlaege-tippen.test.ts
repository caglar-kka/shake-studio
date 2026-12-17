/** Vorschläge beim Tippen: ab 2 Buchstaben, höchstens 5, Allergenfilter blendet aus. */
import { describe, expect, it } from 'vitest';
import { suggestStart } from '../src/kern/startsuche';
import { suggestFoods } from '../src/kern/zutatensuche';
import { validCollection, validFoods } from './daten';

const foods = validFoods();
const recipes = validCollection().recipes;

describe('Zutaten-Vorschläge', () => {
  it('erst ab 2 Buchstaben', () => {
    expect(suggestFoods(foods, 'b')).toEqual([]);
    expect(suggestFoods(foods, ' b ')).toEqual([]);
    expect(suggestFoods(foods, 'ba').length).toBeGreaterThan(0);
  });
  it('höchstens 5, echte Treffer zuerst', () => {
    const found = suggestFoods(foods, 'ba');
    expect(found.length).toBeLessThanOrEqual(5);
    expect(suggestFoods(foods, 'banane')[0]?.id).toBe('banane');
  });
  it('keine Tippfehler-Treffer', () => {
    expect(suggestFoods(foods, 'bannane')).toEqual([]);
  });
  it('blendet aus, was der Allergenfilter trifft', () => {
    expect(suggestFoods(foods, 'vollmilch').map((food) => food.id)).toContain('vollmilch-3-5');
    expect(suggestFoods(foods, 'vollmilch', ['milch']).map((food) => food.id)).not.toContain('vollmilch-3-5');
  });
});

describe('Vorschläge der Startsuche', () => {
  it('erst ab 2 Buchstaben, höchstens 5, ohne Doppelte', () => {
    expect(suggestStart(recipes, [], foods, 'm')).toEqual([]);
    const found = suggestStart(recipes, [], foods, 'sh');
    expect(found.length).toBeLessThanOrEqual(5);
    expect(new Set(found).size).toBe(found.length);
    expect(suggestStart(recipes, [], foods, 'mango').length).toBeGreaterThan(0);
  });
});
