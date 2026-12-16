import { describe, expect, it } from 'vitest';
import synonyme from '../src/inhalte/synonyme.json';
import { matchesSearch } from '../src/kern/suche';
import { searchFoods } from '../src/kern/zutatensuche';
import { validFoods } from './daten';

describe('Zutatensuche', () => {
  it('ignoriert Groß/Klein und Umlaute', () => {
    for (const query of ['nüsse', 'NÜSSE', 'nusse', 'nuesse', ' Nüss ']) {
      expect(matchesSearch('Walnüsse', query), query).toBe(true);
    }
    expect(matchesSearch('Nuesse', 'nüsse')).toBe(true);
    expect(matchesSearch('Süßkirsche', 'suss')).toBe(true);
  });

  it('findet nichts Unpassendes', () => {
    expect(matchesSearch('Banane', 'mango')).toBe(false);
  });
});

describe('Suche über alle Zutaten', () => {
  const foods = validFoods();
  const ids = (query: string) => searchFoods(foods, query).hits.map((food) => food.id);

  it.each([
    ['banan', 'banane'],
    ['bannane', 'banane'],
    ['banene', 'banane'],
    ['bnaane', 'banane'],
    ['mnago', 'mango'],
    ['wallnuss', 'walnuesse'],
    ['beren', 'beeren'],
  ])('verzeiht bei „%s“ einen Tippfehler', (query, id) => {
    expect(ids(query)).toContain(id);
  });

  it('verzeiht erst ab vier Buchstaben und nie zwei Fehler', () => {
    expect(ids('kiw')).toEqual(['kiwi']);
    expect(ids('kwi')).toEqual([]);
    expect(ids('bnnaen')).toEqual([]);
  });

  it.each([
    ['Sahne', 'schlagsahne-30'],
    ['rahm', 'schlagsahne-30'],
    ['Möhre', 'moehre'],
    ['Karotte', 'moehre'],
    ['moehre', 'moehre'],
    ['Topfen', 'magerquark'],
    ['Quark', 'speisequark-20'],
    ['Blaubeere', 'heidelbeeren'],
    ['Heidelbeere', 'heidelbeeren'],
    ['Chia', 'chiasamen'],
    ['Chiasamen', 'chiasamen'],
  ])('findet mit „%s“ auch über Synonyme', (query, id) => {
    expect(ids(query)).toContain(id);
  });

  it('nennt genaue Treffer zuerst', () => {
    expect(ids('Orange')[0]).toBe('orange');
    expect(ids('Mandelmus')[0]).toBe('mandelmus');
    expect(ids('Eis')[0]).toBe('eiswuerfel');
  });

  it('zählt, was der Allergenfilter ausblendet, und zeigt es nicht', () => {
    const { hits, hidden } = searchFoods(foods, 'quark', ['milch']);
    expect(hits).toEqual([]);
    expect(hidden).toBe(2);
  });

  it('hat Synonyme nur für vorhandene Zutaten', () => {
    const known = new Set(foods.map((food) => food.id));
    for (const id of Object.keys(synonyme)) expect(known.has(id), id).toBe(true);
  });
});
