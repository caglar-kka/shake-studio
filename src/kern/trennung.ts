/**
 * Weiche Trennstellen (U+00AD) für lange deutsche Wörter, erst bei der Anzeige eingefügt.
 *
 * Warum: „hyphens: auto“ braucht ein Wörterbuch auf dem Gerät. Fehlt es (zum Beispiel in Microsoft Edge
 * unter Windows oder im Chromium unter Linux), bricht „overflow-wrap: anywhere“ mitten im Wort, etwa
 * „Trockenfrücht“ + „e“. Mit weichen Trennstellen bricht der Browser dagegen an sinnvollen Stellen und
 * setzt selbst den Trennstrich, ganz ohne Wörterbuch.
 *
 * Gespeichert wird nie etwas davon: Daten, Suche, Namen, Sicherungen und Vorlagen bleiben unverändert.
 * Die Funktionen hier sind rein; das Einfügen in die Seite steht in oberflaeche/trennstellen.ts.
 *
 * Das Verfahren ist Silbentrennung nach den üblichen Regeln des Deutschen (Vokalgruppen, Mitlautgruppen,
 * zusammengehörende Anlaute wie „fl“, „str“, „sch“), kein Wörterbuch. Wörter, bei denen es falsch liegt,
 * stehen in AUSNAHMEN.
 */

export const WEICHER_STRICH = '\u00AD';
/** Unsichtbare Umbruchstelle in E-Mail-Adressen (kein Trennstrich, denn „-“ gehört nicht in eine Adresse). */
export const UMBRUCHSTELLE = '\u200B';

/** Kürzere Wörter bleiben ganz. Gleiche Grenze wie die Prüfung „Wort zerrissen“ in e2e/schrift.ts. */
export const MIN_WORTLAENGE = 9;
/** Jedes Stück zwischen zwei Trennstellen hat mindestens so viele Buchstaben. */
export const MIN_STUECK = 3;

const VOKALE = new Set('aeiouyäöü');
/** Zwei Vokale, die zusammen eine Silbe bilden (Doppellaut oder langer Laut). */
const EINE_SILBE = new Set(['ei', 'ai', 'ey', 'ay', 'eu', 'äu', 'au', 'ie', 'aa', 'ee', 'oo', 'oi']);
/** Mitlaute, die wie einer behandelt und nie getrennt werden. */
const BUENDEL = ['sch', 'ch', 'ck', 'ph', 'th', 'qu'];
/** Mitlaute, die eine neue Silbe gemeinsam beginnen dürfen. */
const ANLAUT = new Set([
  'bl', 'br', 'dr', 'fl', 'fr', 'gl', 'gr', 'kl', 'kr', 'kn', 'pl', 'pr', 'tr', 'zw',
  'schl', 'schm', 'schn', 'schr', 'schw', 'pfl', 'pfr', 'cr', 'chr', 'chl', 'spr', 'str',
]);
/** Vorsilben, die mitten in einer Mitlautgruppe enden: Dort wird getrennt (Ver-wen-det, Ein-stel-lun-gen, Um-stän-den). */
const VORSILBEN_IN_GRUPPE = ['ver', 'ent', 'zer', 'emp', 'ein', 'aus', 'auf', 'um', 'über', 'unter', 'wider', 'wieder', 'weiter'];
/** Vorsilben, nach denen „sp“ oder „st“ eine neue Silbe beginnt (Ge-spei-chert, Be-stand-teil), sonst bleibt das s vorn (Fens-ter). */
const VORSILBEN_VOR_S = new Set(['ge', 'be', 'er', 'zer', 'ver', 'ent']);
/**
 * Wortteile mit Vokalanfang: Folgt einer nach höchstens zwei Mitlauten, endet der vorige Teil davor
 * (Daten-über-tragbarkeit, Walnuss-öl). „$“ heißt: nur am Wortende.
 */
const VOKALANFAENGE = ['über', 'unter', 'aus', 'auf', 'ein', 'eis$', 'öl', 'angabe', 'anzeige', 'anschrift', 'anleitung', 'aufnahme', 'apfel', 'äpfel', 'art$', 'arten$', 'ober'];

/** Wörter, die das Verfahren falsch trennt: Wort (klein) → Stücke mit „|“. Nur Wörter mit mindestens neun Buchstaben. */
const AUSNAHMEN: Record<string, string> = {
  pistazien: 'pis|ta|zi|en',
  macadamia: 'ma|ca|da|mia',
  macadamianüsse: 'ma|ca|da|mia|nüs|se',
  informationen: 'in|for|ma|tio|nen',
  cranberries: 'cran|ber|ries',
  courgette: 'cour|get|te',
  cappuccino: 'cap|puc|ci|no',
  cornflakes: 'corn|flakes',
  chromebook: 'chrome|book',
  milchshake: 'milch|shake',
  allergieangaben: 'al|ler|gie|an|ga|ben',
  zwischenspeicher: 'zwi|schen|spei|cher',
  zwischenstand: 'zwi|schen|stand',
  bundesinstitut: 'bun|des|in|sti|tut',
  dattelstücke: 'dat|tel|stü|cke',
  missbrauchsprotokolle: 'miss|brauchs|pro|to|kol|le',
  zugriffsprotokolle: 'zu|griffs|pro|to|kol|le',
  rechtsansprüchen: 'rechts|an|sprü|chen',
  insgesamt: 'ins|ge|samt',
  taskleiste: 'task|leis|te',
  vanillecremeeis: 'vanille|creme|eis',
  indexeddb: 'index|eddb',
  microsoft: 'micro|soft',
};

/** Die Stellen (Anzahl Buchstaben davor), an denen getrennt werden darf, vor dem Prüfen der Stückgrößen. */
function kandidaten(wort: string): number[] {
  const klein = wort.toLowerCase();
  // Bausteine in der Reihenfolge des Wortes: Vokalgruppen und Mitlautgruppen (als Einheiten wie „sch“).
  type Teil = { vokal: boolean; von: number; einheiten: string[] };
  const teile: Teil[] = [];
  for (let i = 0; i < klein.length; ) {
    if (VOKALE.has(klein[i]!)) {
      const doppel = i + 1 < klein.length && EINE_SILBE.has(klein.slice(i, i + 2));
      teile.push({ vokal: true, von: i, einheiten: [] });
      i += doppel ? 2 : 1;
    } else {
      const einheiten: string[] = [];
      const von = i;
      while (i < klein.length && !VOKALE.has(klein[i]!)) {
        const stueck = BUENDEL.find((buendel) => klein.startsWith(buendel, i)) ?? klein[i]!;
        einheiten.push(stueck);
        i += stueck.length;
      }
      teile.push({ vokal: false, von, einheiten });
    }
  }

  const stellen: number[] = [];
  for (let k = 1; k < teile.length - 1; k += 1) {
    const teil = teile[k]!;
    if (teil.vokal || !teile[k - 1]!.vokal || !teile[k + 1]!.vokal) continue;
    const einheiten = teil.einheiten;
    const ende = teil.von + einheiten.join('').length;

    // Folgt ein Wortteil mit Vokalanfang, endet der vorige Teil hinter allen Mitlauten.
    if (einheiten.length <= 2 && VOKALANFAENGE.some((anfang) => (anfang.endsWith('$') ? klein.slice(ende) === anfang.slice(0, -1) : klein.startsWith(anfang, ende)))) {
      stellen.push(ende);
      continue;
    }
    // Eine Vorsilbe endet mitten in der Gruppe: Dort wird getrennt.
    const vorsilbe = VORSILBEN_IN_GRUPPE.find((v) => klein.startsWith(v) && v.length > teil.von && v.length < ende);
    if (vorsilbe && einheiten.some((_, i) => teil.von + einheiten.slice(0, i).join('').length === vorsilbe.length)) {
      stellen.push(vorsilbe.length);
      continue;
    }
    // Sonst beginnt die neue Silbe mit dem längsten Schluss der Gruppe, der ein möglicher Anlaut ist, mindestens mit dem letzten Mitlaut.
    let beginn = einheiten.length - 1;
    for (let von = 0; von < einheiten.length - 1; von += 1) {
      if (ANLAUT.has(einheiten.slice(von).join(''))) {
        beginn = von;
        break;
      }
    }
    // „sp“ und „st“ gehören nach Vorsilben, nach doppeltem s und nach „ts“ nach hinten (Ge-spei-chert, Arbeits-speicher, Rezept-studio), sonst nach vorn (Fens-ter).
    if (beginn === einheiten.length - 1 && einheiten.length >= 2) {
      const paar = einheiten.slice(-2).join('');
      const davor = einheiten[einheiten.length - 3];
      if (paar === 'sp' || paar === 'st') {
        if (einheiten.length === 2 && VORSILBEN_VOR_S.has(klein.slice(0, teil.von))) beginn = 0;
        else if (davor === 's' || davor === 't') beginn -= 1;
      }
    }
    stellen.push(teil.von + einheiten.slice(0, beginn).join('').length);
  }
  return stellen;
}

/** Wählt von links nach rechts nur die Stellen, bei denen vorn wie hinten genug Buchstaben bleiben. */
function waehle(laenge: number, stellen: number[]): number[] {
  const gewaehlt: number[] = [];
  let letzte = 0;
  for (const stelle of stellen) {
    if (stelle - letzte >= MIN_STUECK && laenge - stelle >= MIN_STUECK) {
      gewaehlt.push(stelle);
      letzte = stelle;
    }
  }
  return gewaehlt;
}

/** Die Stellen, an denen das Wort getrennt werden darf (Anzahl Buchstaben davor). Leer für kurze Wörter. */
export function trennstellen(wort: string): number[] {
  if (wort.length < MIN_WORTLAENGE) return [];
  const ausnahme = AUSNAHMEN[wort.toLowerCase()];
  if (ausnahme) {
    const stellen: number[] = [];
    let summe = 0;
    for (const stueck of ausnahme.split('|').slice(0, -1)) {
      summe += stueck.length;
      stellen.push(summe);
    }
    return waehle(wort.length, stellen);
  }
  return waehle(wort.length, kandidaten(wort));
}

/** Ein Wort mit weichen Trennstrichen. */
export function trenneWort(wort: string): string {
  const stellen = trennstellen(wort);
  if (stellen.length === 0) return wort;
  let ergebnis = '';
  let von = 0;
  for (const stelle of stellen) {
    ergebnis += wort.slice(von, stelle) + WEICHER_STRICH;
    von = stelle;
  }
  return ergebnis + wort.slice(von);
}

/** Läufe von Buchstaben, mindestens so lang wie die Mindestlänge. Zahlen, Bindestriche und Satzzeichen trennen Wörter. */
const LANGES_WORT = new RegExp(`\\p{L}{${MIN_WORTLAENGE},}`, 'gu');

/** Der Text ohne weiche Trennstriche und Umbruchstellen: so wird er verglichen, gesucht, gespeichert und kopiert. */
export function ohneTrennstriche(text: string): string {
  return text.replaceAll(WEICHER_STRICH, '').replaceAll(UMBRUCHSTELLE, '');
}

/** Eine einfache E-Mail-Adresse: Sie hat keine Silben, bricht aber nach „@“ und nach jedem Punkt. */
const ADRESSE = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;

/** Ein ganzer Text mit weichen Trennstrichen in allen langen Wörtern und Umbruchstellen in E-Mail-Adressen. Bereits vorhandene werden zuerst entfernt. */
export function trennbar(text: string): string {
  const adressen: string[] = [];
  const geschuetzt = ohneTrennstriche(text).replace(ADRESSE, (adresse) => {
    adressen.push(adresse.replaceAll('@', '@' + UMBRUCHSTELLE).replaceAll('.', '.' + UMBRUCHSTELLE));
    return `\uE000${adressen.length - 1}\uE001`;
  });
  return geschuetzt.replace(LANGES_WORT, trenneWort).replace(/\uE000(\d+)\uE001/g, (_, index: string) => adressen[Number(index)]!);
}

