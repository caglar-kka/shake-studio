import { describe, expect, it } from 'vitest';
import belege from '../src/inhalte/allergen-belege.json';
import { allergenSummary } from '../src/kern/hinweise';
import { ALLERGEN_GROUP, EU_GROUPS, type Allergen } from '../src/kern/lebensmittel';
import { recipeById, validFoods } from './daten';

type Eintrag = { contains: Record<string, string>; unbekannt: string[]; spuren: string; grundlage: string };
const eintraege: Record<string, Eintrag | undefined> = belege.lebensmittel;

describe('Allergenbelege', () => {
  it('gibt es für jedes Lebensmittel, passend zu den Angaben der App', () => {
    for (const food of validFoods()) {
      const beleg = eintraege[food.id];
      expect(beleg?.grundlage, food.id).toBeTruthy();
      expect(Object.keys(beleg?.contains ?? {}), food.id).toEqual(food.allergens.contains);
    }
  });

  it('nennen als Annahme nur die Milch in den drei Eissorten', () => {
    const annahmen = Object.entries(belege.lebensmittel).filter(([, e]) =>
      Object.values(e.contains).includes('annahme'),
    );
    expect(annahmen.map(([id]) => id)).toEqual(['vanilleeis', 'schokoladeneis', 'erdbeereis']);
  });

  it('führt dieselben unbekannten Gruppen wie die App, nie zugleich als enthalten', () => {
    expect(EU_GROUPS).toHaveLength(14);
    for (const food of validFoods()) {
      expect(eintraege[food.id]!.unbekannt, food.id).toEqual(food.allergens.unknown);
      const angegeben = Object.keys(eintraege[food.id]!.contains).map((a) => ALLERGEN_GROUP[a as Allergen]);
      expect(food.allergens.unknown.filter((group) => angegeben.includes(group)), food.id).toEqual([]);
    }
  });

  it('lässt bei den vorhandenen 21 nur beim Vanilleeis und bei Datteln etwas unbekannt und nennt die Grundlage', () => {
    const vorhandene = validFoods().slice(0, 21);
    expect(vorhandene.filter((food) => food.allergens.unknown.length > 0).map((food) => food.id)).toEqual([
      'vanilleeis',
      'datteln',
    ]);
    expect(vorhandene.find((food) => food.id === 'datteln')!.allergens.unknown).toEqual(['sulfite']);
    expect(vorhandene.find((food) => food.id === 'vanilleeis')!.allergens.unknown).toEqual(
      EU_GROUPS.filter((group) => group !== 'milch'),
    );
    for (const { id } of vorhandene) {
      expect(eintraege[id]!.grundlage, id).toContain('Gruppenregel, Auftraggeber 16.12.2026, fachlich ungeprüft');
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
  });

  it('meldet Mandeln als Allergen der Alternative beim Nuss-Honig-Shake', () => {
    const alternativen = recipeById('nuss-honig-shake').alternativeFoodIds ?? [];
    expect(allergenSummary(validFoods().filter((f) => alternativen.includes(f.id))).contains).toEqual(['mandeln']);
  });
});
