import { describe, expect, it } from 'vitest';
import lebensmittel from '../src/inhalte/lebensmittel.json';
import rezepte from '../src/inhalte/rezepte.json';
import texte from '../src/inhalte/texte.de.json';
import { MIN_STUECK, MIN_WORTLAENGE, ohneTrennstriche, trennbar, trenneWort, trennstellen, UMBRUCHSTELLE, WEICHER_STRICH } from '../src/kern/trennung';

const SHY = WEICHER_STRICH;
/** Sichtbar gemacht: „Trocken|früchte“. */
const zeige = (wort: string) => trenneWort(wort).replaceAll(SHY, '|');

/** Alle Texte der App, die fest eingebaut sind: Beschriftungen, Zutaten, Rezepte. */
function festeTexte(): string[] {
  const gesammelt: string[] = [];
  const sammle = (wert: unknown): void => {
    if (typeof wert === 'string') gesammelt.push(wert);
    else if (Array.isArray(wert)) wert.forEach(sammle);
    else if (wert && typeof wert === 'object') Object.values(wert).forEach(sammle);
  };
  sammle(texte);
  sammle(lebensmittel.foods.map((food) => food.name));
  sammle(rezepte);
  return gesammelt;
}

const LANGE_WOERTER = [...new Set(festeTexte().flatMap((text) => text.match(/\p{L}{9,}/gu) ?? []))].sort();

describe('weiche Trennstellen: Beispiele, sprachlich geprüft', () => {
  it.each([
    ['Trockenfrüchte', 'Tro|cken|früchte'],
    ['Datensicherung', 'Daten|siche|rung'],
    ['Sicherheitsgarantie', 'Sicher|heits|garan|tie'],
    ['Kokosfruchtfleisch', 'Kokos|frucht|fleisch'],
    ['Trockenpflaumen', 'Tro|cken|pflau|men'],
    ['Macadamianüsse', 'Maca|damia|nüsse'],
    ['Startbildschirm', 'Start|bild|schirm'],
    ['Datenübertragbarkeit', 'Daten|über|trag|bar|keit'],
    ['Zubereitung', 'Zube|rei|tung'],
    ['Gespeichert', 'Gespei|chert'],
    ['Einstellungen', 'Ein|stel|lun|gen'],
    ['Haferflocken', 'Hafer|flo|cken'],
    ['Walnussöl', 'Wal|nussöl'],
    ['Arbeitsspeicher', 'Arbeits|spei|cher'],
    ['Rezeptstudio', 'Rezept|stu|dio'],
    ['Zwischenspeicher', 'Zwi|schen|spei|cher'],
  ])('%s → %s', (wort, erwartet) => {
    expect(zeige(wort)).toBe(erwartet);
  });

  it('behält Groß- und Kleinschreibung', () => {
    expect(zeige('TROCKENFRÜCHTE')).toBe('TRO|CKEN|FRÜCHTE');
    expect(zeige('trockenfrüchte')).toBe('tro|cken|früchte');
  });
});

describe('weiche Trennstellen: Regeln', () => {
  it('kurze Wörter bleiben ganz (unter neun Buchstaben)', () => {
    for (const wort of ['Banane', 'Leinöl', 'Milch', 'Nüsse', 'Ahornsir', 'Abbrechn']) {
      expect(wort.length).toBeLessThan(MIN_WORTLAENGE);
      expect(trenneWort(wort)).toBe(wort);
    }
  });

  it('Zahlen, Bindestriche und Satzzeichen trennen Wörter; Kurzes daneben bleibt', () => {
    expect(trennbar('Nuss-Honig-Shake, 200 g')).toBe('Nuss-Honig-Shake, 200 g');
    expect(trennbar('(Datensicherung)')).toBe(`(Daten${SHY}siche${SHY}rung)`);
  });

  it('E-Mail-Adressen bekommen Umbruchstellen nach @ und Punkten, aber keine Trennstriche', () => {
    const getrennt = trennbar('E-Mail: test@example.invalid');
    expect(getrennt).toBe(`E-Mail: test@${UMBRUCHSTELLE}example.${UMBRUCHSTELLE}invalid`);
    expect(getrennt).not.toContain(SHY);
    expect(ohneTrennstriche(getrennt)).toBe('E-Mail: test@example.invalid');
    expect(trennbar(getrennt)).toBe(getrennt);
  });

  it('wiederholtes Einfügen ändert nichts, und der Text ohne Striche ist das Original', () => {
    const text = 'Obst und Trockenfrüchte, Datensicherung & Joghurt, Quark und Alternativen';
    const getrennt = trennbar(text);
    expect(getrennt).not.toBe(text);
    expect(trennbar(getrennt)).toBe(getrennt);
    expect(ohneTrennstriche(getrennt)).toBe(text);
  });

  it('jedes Stück hat mindestens drei Buchstaben, auch das erste und das letzte', () => {
    for (const wort of LANGE_WOERTER) {
      const stuecke = ohneTrennstriche(trenneWort(wort)).length === wort.length ? trenneWort(wort).split(SHY) : [];
      expect(stuecke.join(''), wort).toBe(wort);
      for (const stueck of stuecke) expect(stueck.length, `${wort}: ${zeige(wort)}`).toBeGreaterThanOrEqual(MIN_STUECK);
    }
  });

  it('die Stellen liegen streng aufsteigend innerhalb des Wortes', () => {
    for (const wort of LANGE_WOERTER) {
      const stellen = trennstellen(wort);
      expect([...stellen].sort((a, b) => a - b), wort).toEqual(stellen);
      expect(new Set(stellen).size, wort).toBe(stellen.length);
      for (const stelle of stellen) {
        expect(stelle, wort).toBeGreaterThan(0);
        expect(stelle, wort).toBeLessThan(wort.length);
      }
    }
  });

  it('jedes feste Wort ab zwölf Buchstaben kann getrennt werden', () => {
    const ohne = LANGE_WOERTER.filter((wort) => wort.length >= 12 && trennstellen(wort).length === 0);
    expect(ohne).toEqual([]);
  });
});

describe('weiche Trennstellen: Daten bleiben unberührt', () => {
  it('die gespeicherten Inhalte enthalten keinen weichen Trennstrich', () => {
    for (const text of festeTexte()) expect(text.includes(SHY), text).toBe(false);
  });
});
