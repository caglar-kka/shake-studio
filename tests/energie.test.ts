import { describe, expect, it } from 'vitest';
import { energyShares } from '../src/kern/energie';

const values = (protein: number | null, fat: number | null, carbs: number | null) => ({
  protein,
  fat,
  carbs,
  fiber: null,
  omega3: null,
});
const percents = (nutrition: ReturnType<typeof values>) => energyShares(nutrition)?.map((entry) => entry.percent);

describe('Energieverteilung', () => {
  it('rechnet mit 4, 9 und 4 kcal je Gramm in der Reihenfolge Eiweiß, Fett, Kohlenhydrate', () => {
    const shares = energyShares(values(26, 34, 71))!;
    expect(shares.map((entry) => entry.macro)).toEqual(['protein', 'fat', 'carbs']);
    expect(shares.map((entry) => entry.share)).toEqual([104 / 694, 306 / 694, 284 / 694]);
    expect(shares.map((entry) => entry.percent)).toEqual([15, 44, 41]);
  });

  it('rundet so, dass die Summe 100 ergibt', () => {
    // Je ein Drittel: einzeln gerundet wären es zusammen 99.
    expect(percents(values(9, 4, 9))).toEqual([34, 33, 33]);
  });
  // Ring je Rezept und Portion: tests/werte.test.ts.

  it('nutzt weder Ballaststoffe noch Omega-3', () => {
    expect(energyShares({ ...values(10, 10, 10), fiber: 50, omega3: 5 })).toEqual(energyShares(values(10, 10, 10)));
  });

  it.each([
    ['Eiweiß', values(null, 34, 71)],
    ['Fett', values(26, null, 71)],
    ['Kohlenhydrate', values(26, 34, null)],
  ])('liefert keinen Ring, wenn %s fehlt', (_name, nutrition) => {
    expect(energyShares(nutrition)).toBeNull();
  });

  it('liefert keinen Ring, wenn alle drei Werte 0 sind', () => {
    expect(energyShares(values(0, 0, 0))).toBeNull();
  });

  it('behandelt einen echten Wert 0 nicht als fehlend', () => {
    expect(percents(values(10, 0, 10))).toEqual([50, 0, 50]);
  });
});
