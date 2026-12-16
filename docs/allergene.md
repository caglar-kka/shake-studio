# Allergene: Belege je Lebensmittel

Stand: 16.12.2026. Kein Ersatz für eine fachliche Prüfung.

## Die Regel in der App

Eine Funktion für alle Ansichten: `allergenStatus` in `src/kern/allergenfilter.ts`.

- Drei Angaben: **enthält**, **mögliche Spuren**, **unbekannt**. Eine schwächere Angabe einer anderen Zutat ändert nichts an einer stärkeren; der Titel der Warnung richtet sich nach der stärksten in dieser Reihenfolge.
- Nur „enthält“ verdrängt andere Angaben: „Spuren“ desselben Allergens und „unbekannt“ derselben Gruppe (hinterlegt wird „unbekannt“ je Gruppe).
- „Mögliche Spuren“ und „unbekannt“ derselben Gruppe werden beide angezeigt. „Unbekannt“ anderer Gruppen bleibt immer sichtbar.
- Spuren und unbekannt gelten nie als frei. Eine unbekannte Zutaten-ID macht jede übrige Gruppe unbekannt. Fehlt eine Allergenangabe in den Daten, lehnt die Prüfung die Daten ab.
- Der Mixer blendet betroffene Zutaten aus. Rezeptübersicht, Rezept, Favoriten und eigene Shakes zeigen alles und markieren mit Text.
- Geprüft werden alle gespeicherten Zutaten, auch solche über der Höchstmenge.
- Nicht lesbarer Filter: Warnung in jeder Ansicht, nichts ausgeblendet oder markiert, der Eintrag bleibt stehen, bis jemand den Filter neu wählt, die Daten löscht oder eine Sicherung zurückspielt. Ein nie gesetzter Filter ist kein Fehler.
- Ohne Markierung ist nichts zugesagt. Die App macht keine Aussage zur Eignung bei Allergien.

## Quellen

- [Verordnung (EU) Nr. 1169/2011, Anhang II](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:02011R1169-20250401), Fassung vom 01.04.2025
- [Verordnung (EG) Nr. 1333/2008, Anhang II](https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:02008R1333-20250423), Fassung vom 23.04.2025
- [Leitsätze für Speiseeis](https://www.deutsche-lebensmittelbuch-kommission.de/fileadmin/Dokumente/LS/18_leitsaetze_speiseeis_stand_feb_2026.pdf), zuletzt geändert am 14.01.2026

Die beiden Verordnungen wurden beim Amt für Veröffentlichungen der EU abgerufen (`http://publications.europa.eu/resource/celex/…`), weil EUR-Lex den automatischen Abruf nicht beantwortet.

## So sind „bestätigt“ und „unbekannt“ getrennt

- `src/inhalte/allergen-belege.json`: je Lebensmittel `contains` (mit `belegt` oder `annahme`), `unbekannt` (alle übrigen der 14 Gruppen) und `spuren`.
- `src/inhalte/lebensmittel.json`: `mayContainStatus` ist überall `unbekannt`.
- Keine Gruppe und kein Lebensmittel ist als „frei“ geführt. **Eine leere Liste heißt nie „spurenfrei“.**

## Die 14 Gruppen in Anhang II

1 glutenhaltiges Getreide, 2 Krebstiere, 3 Eier, 4 Fische, 5 Erdnüsse, 6 Sojabohnen, 7 Milch, 8 Schalenfrüchte, 9 Sellerie, 10 Senf, 11 Sesam, 12 Schwefeldioxid und Sulfite (mehr als 10 mg/kg), 13 Lupinen, 14 Weichtiere.

## Je Lebensmittel

| Lebensmittel | Enthält | Beleg | Unbekannt |
| --- | --- | --- | --- |
| Vollmilch, Naturjoghurt, Joghurt 10 %, Quark | Milch | Nr. 7 | Spuren, übrige Gruppen |
| Schlagsahne | Milch | Nr. 7 | Zusätze, Spuren |
| Vanilleeis | Milch (**Annahme**, Rezept) | nicht allgemein belegbar | Ei und alles Weitere: Packung |
| Banane, Mango, Beeren, Avocado | – | – | alles außer dem Lebensmittel selbst |
| Datteln | – | – | Sulfite (Nr. 12, mögliche Schwefelung), Spuren |
| Walnüsse, Haselnüsse, Mandeln | jeweilige Nuss | Nr. 8 | Spuren anderer Nüsse |
| Erdnussmus | Erdnüsse | Nr. 5 | Zusätze, Spuren |
| Haferflocken | Hafer (Gluten) | Nr. 1 | Spuren anderer Getreide |
| Leinsamen, Backkakao, Honig, Rapsöl, Zimt | – | – | Spuren, Verarbeitung |

## Sulfite bei Datteln

VO 1333/2008, Kategorie 04.2.1 „Obst und Gemüse, getrocknet“: E 220–228 bis 500 mg/kg für „Trockenfrüchte und Nüsse mit Schale, ausgenommen Äpfel, Birnen, Bananen, Aprikosen, Pfirsiche, Trauben, Pflaumen und Feigen“. Datteln sind nicht ausgenommen, **dürfen** also geschwefelt sein. Ob ein bestimmtes Produkt geschwefelt ist, steht nur auf der Packung. Die App führt Sulfite bei den Datteln deshalb als **unbekannt**, nicht unter „Enthält“, und weist auf die Packung hin. Wer im Mixer nach Sulfiten filtert, bekommt Datteln nicht angeboten; gespeicherte Shakes mit Datteln zeigen dann eine Warnung.

## Vanilleeis

Nach den Leitsätzen wird Vanilleeis mit Milchfett und/oder pflanzlichen Fetten hergestellt (2.2.2.1); mit Pflanzenfett werden „in der Regel“ Milch oder Milcherzeugnisse verwendet (2.1.2). Cremeeis enthält auf einen Liter Milch mindestens 270 g Vollei oder 90 g Eigelb (2.1.1.1). Ei ist als Zutat von Speiseeis allgemein genannt (1.2). Weitere Allergene und Spuren sind nur produktbezogen feststellbar.

## Zutatenalternativen aus den Tipps

| Rezept | Alternative | Folge |
| --- | --- | --- |
| Nuss-Honig | Mandeln statt Haselnüsse | zusätzlich Mandeln, die App zeigt das an |
| Mango-Mandel | Banane statt Mango | kein zusätzliches Allergen nach Anhang II, Spuren unbekannt |

Ohne eigene Angaben (**offen**): Prise Salz, Kardamom, Vanille; TK-Mango; ein Schluck Milch extra (Milch ist ohnehin enthalten).

Mögliche Spuren sind für kein Lebensmittel belegbar. Die App zeigt dafür „Keine Angabe hinterlegt. Das heißt nicht, dass keine Spuren enthalten sind.“
