import { describe, expect, it } from 'vitest';
import { matchesSearch } from '../src/kern/suche';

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
