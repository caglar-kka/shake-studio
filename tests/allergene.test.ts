import { describe, expect, it } from 'vitest';
import belege from '../src/inhalte/allergen-belege.json';
import { allergenSummary } from '../src/kern/hinweise';
import { EU_GROUPS } from '../src/kern/lebensmittel';
import { recipeById, validFoods } from './daten';

type Eintrag = { contains: Record<string, string>; unbekannt: string[]; spuren: string; grundlage: string };
const GRUPPE: Record<string, string> = {
  milch: 'milch',
  hafer: 'gluten',
  haselnuesse: 'schalenfruechte',
  mandeln: 'schalenfruechte',
  walnuesse: 'schalenfruechte',
  erdnuesse: 'erdnuesse',
  ei: 'eier',
};
const eintraege: Record<string, Eintrag | undefined> = belege.lebensmittel;

describe('Allergenbelege', () => {
  it('gibt es für jedes Lebensmittel, passend zu den Angaben der App', () => {
    for (const food of validFoods()) {
      const beleg = eintraege[food.id];
      expect(beleg?.grundlage, food.id).toBeTruthy();
      expect(Object.keys(beleg?.contains ?? {}), food.id).toEqual(food.allergens.contains);
    }
  });

  it('nennen als Annahme nur die Milch im Vanilleeis', () => {
    const annahmen = Object.entries(belege.lebensmittel).filter(([, e]) =>
      Object.values(e.contains).includes('annahme'),
    );
    expect(annahmen.map(([id]) => id)).toEqual(['vanilleeis']);
  });

  it('führt jede der 14 Gruppen entweder als Angabe oder als unbekannt', () => {
    expect(EU_GROUPS).toHaveLength(14);
    for (const [id, eintrag] of Object.entries(eintraege)) {
      const angegeben = Object.keys(eintrag!.contains).map((a) => GRUPPE[a]!);
      expect([...new Set(angegeben), ...eintrag!.unbekannt].sort(), id).toEqual([...EU_GROUPS].sort());
    }
  });

  it('gibt keine Zutat als spurenfrei aus', () => {
    for (const food of validFoods()) {
      expect(food.allergens.mayContainStatus, food.id).toBe('unbekannt');
      expect(eintraege[food.id]?.spuren, food.id).toBe('unbekannt');
    }
  });

  it('weist bei Datteln auf Sulfite und beim Vanilleeis auf Ei hin', () => {
    const notiz = (id: string) => validFoods().find((f) => f.id === id)?.allergens.unknownNote?.de;
    expect(notiz('datteln')).toContain('Sulfite');
    expect(notiz('vanilleeis')).toContain('Ei');
    expect(eintraege['datteln']?.unbekannt).toContain('sulfite');
  });

  it('meldet Mandeln als Allergen der Alternative beim Nuss-Honig-Shake', () => {
    const alternativen = recipeById('nuss-honig-shake').alternativeFoodIds ?? [];
    expect(allergenSummary(validFoods().filter((f) => alternativen.includes(f.id))).contains).toEqual(['mandeln']);
  });
});
