# Nährwerte: Berechnung aus dem BLS 4.0

Stand: 16.12.2026. Seit Version 0.4.0 zeigt die App die berechneten BLS-Werte als Schätzwerte („ca.“; unvollständige Summen „mind.“). Sie sind noch nicht fachlich geprüft.

Gezeigt werden kcal in 5er-Schritten, Gramm ganzzahlig, Omega-3 mit einer Dezimale. Gerundet wird erst bei der Anzeige, je Portionsgröße.

## Quelle und Namensnennung

Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 — Deutsche Nährstoffdatenbank. Karlsruhe. DOI: [10.25826/Data20251217-134202-0](https://doi.org/10.25826/Data20251217-134202-0).
Lizenz [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de), Bezug: <https://blsdb.de/download>. Verwendet ist ein Auszug.

Milch ist in ml angegeben. Umrechnung mit 1,031 g/ml: [USDA FoodData Central, FDC 171265](https://fdc.nal.usda.gov/food-details/171265/measures), 1 cup (236,6 ml) = 244 g.

**Ergänzung außerhalb des BLS:** Zimt stammt aus [USDA FoodData Central, FDC 171320](https://fdc.nal.usda.gov/food-details/171320/nutrients) (SR Legacy, „Spices, cinnamon, ground“, abgerufen 16.12.2026): 247 kcal, 3,99 g Eiweiß, 1,24 g Fett, 53,1 g Ballaststoffe, 0,011 g ALA je 100 g. Kohlenhydrate sind wie im BLS ohne Ballaststoffe gerechnet: 80,59 − 53,1 = 27,49 g.

Daten: `src/inhalte/naehrwerte-bls.json`, Rechnung: `src/kern/naehrwerte.ts`.

## Zuordnung der Lebensmittel

| App | BLS-Code | BLS-Bezeichnung | Annahme |
| --- | --- | --- | --- |
| Vollmilch 3,5 % | M111300 | Vollmilch frisch, 3,5 % Fett, pasteurisiert | |
| Naturjoghurt 3,5 % | M141300 | Joghurt mild, mind. 3,5 % Fett | |
| Joghurt 10 % | M141500 | Sahnejoghurt mind. 10 % Fett | |
| Speisequark 20 % Fett i. Tr. | M713300 | Speisequark Halbfettstufe, 20 % Fett i. Tr. | |
| Schlagsahne 30 % | M173800 | Schlagsahne mind. 30 % Fett | |
| Vanilleeis | S241000 | Vanilleeis | |
| Banane | F503100 | Banane roh | |
| Mango | F516100 | Mango roh | |
| Beeren | F092100 | Beerenmischung mit Sauerkirschen, ungesüßt, roh | **Sorte nicht angegeben**; Ersatzwert, siehe unten |
| Avocado | F502100 | Avocado roh | |
| Datteln | F504400 | Dattel getrocknet | **Annahme** getrocknet |
| Walnüsse | H120100 | Walnuss | |
| Haselnüsse | H130100 | Haselnuss | |
| Mandeln, gemahlen | H210400 | Mandel süß, gemahlen | |
| Erdnussmus | H110800 | Erdnussmus | |
| Haferflocken | C133000 | Hafer Flocken | |
| Leinsamen | H410400 | Leinsamen geschrotet | |
| Backkakao | S713000 | Kakaopulver stark entölt | **Sorte nicht angegeben**; Ersatzwert, siehe unten |
| Honig | S120000 | Honig | Ballaststoffe unter Nachweisgrenze → unbekannt |
| Rapsöl | Q180000 | Rapsöl/Rüböl | |
| Zimt | – (USDA FDC 171320) | Spices, cinnamon, ground | Ergänzung, nicht BLS; Sorte nicht angegeben |

Der Leinsamenwert ist im BLS eine Rezeptberechnung, kein eigener Messwert.

## Kakao und Beerenmischung: Sorte nicht angegeben

Die App legt keine Sorte fest. Die Rechnung braucht trotzdem einen Wert und nutzt diese BLS-Lebensmittel als Ersatz. Daraus folgt nicht, welches Produkt verwendet wird.

| App | BLS | je 100 g: kcal / Eiweiß / Fett / KH / Ballaststoffe / ALA |
| --- | --- | --- |
| Backkakao, ungesüßt | S713000 Kakaopulver stark entölt | 311 / 25,5 / 11,2 / 12,3 / 29,7 / 0 |
| Beeren | F092100 Beerenmischung mit Sauerkirschen, ungesüßt, roh | 50 / 1,1 / 0,3 / 7,9 / 3,5 / 0,071 |

Zur Einordnung: Nach der [Kakaoverordnung, Anlage 1](https://www.gesetze-im-internet.de/kakaov_2003/anlage_1.html) heißt Kakaopulver mit weniger als 20 % Kakaobutter in der Trockenmasse „stark entölt“, mit mindestens 20 % „Kakaopulver“.

## In der App

- Info → Quellen nennt Max Rubner-Institut, BLS 4.0, DOI, Lizenz CC BY 4.0 und dass ein Auszug verwendet und daraus gerechnet wird; außerdem USDA FoodData Central.
- Beim Rezept stehen unter „Nährwerte“ die Annahmen (Datteln getrocknet, Backkakao stark entölt, Beerenmischung, Zimt aus USDA, Honig ohne Ballaststoffangabe). Die Texte stehen als `anzeige` in `src/inhalte/naehrwerte-bls.json`.

- Getrocknete Cranberries: BLS F414400, gezuckert gerechnet (Annahme, Anzeigetext in src/inhalte/naehrwerte-bls.json).
