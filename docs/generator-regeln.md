# Automatische Shake-Ideen: Regeln

Stand: 17.12.2026. Kern in `src/kern/generator.ts`, Daten in `src/inhalte/generator.json`. Nichts davon ist erprobt oder fachlich geprüft. Die Ideen sind keine Rezepte und gehören nicht zu den 12 Rezepten.

## Grundsätze

- Kein Zufall, keine KI, keine Anfragen im Betrieb: Gleiche Eingabe ergibt die gleichen Ideen in der gleichen Reihenfolge.
- Der Allergenfilter hat Vorrang. „Enthält“, mögliche Spuren und „unbekannt“ schließen eine Idee aus; ist der gespeicherte Filter nicht lesbar, gibt es keine Ideen. Die Zahl der ausgeschlossenen Ideen wird genannt, bei leerem Ergebnis auch der Grund.
- Die App sagt nirgends „sicher“, „frei von“ oder „fachlich geprüft“.
- Im Mixer wird nichts zusätzlich gesperrt; die vorhandenen Höchstmengen gelten unverändert.

## Was die App selbst vorschlägt (belegt)

Eine Zutat schlägt die App nur selbst vor, wenn Menge und Zubereitung belegt sind:

1. durch die 12 Rezepte (Menge = kleinste Menge, in der die Zutat dort vorkommt), oder
2. durch eine amtliche Quelle (BfR, EFSA) mit Link und Abrufdatum. Der Prüfer in `parseGeneratorData` lehnt Einträge ohne beides ab. Zurzeit gibt es keinen solchen Eintrag.

Das sind 21 Zutaten. Alle anderen 113 Zutaten kann die Person selbst wählen; dann steht „Menge nach Geschmack“ (im Mixer eine Schrittweite), und die Zubereitung sagt ausdrücklich, dass es dafür keine belegte Menge gibt. Eigene Zutaten werden nie vorgeschlagen.

Höchstens je Shake, wenn die App selbst vorschlägt: 1 g Zimt und 15 g geschrotete Leinsamen (in den Rezepten 1 g und 5 bis 8 g). Die feste Obergrenze von 20 g Leinsamen im Mixer bleibt unverändert.

## Richtungen

Schokoladig, Fruchtig, Beerig, Tropisch, Nussig, Cremig, Frisch, Kaffee, Grün. Jede Zutat hat eine oder mehrere Rollen (zum Beispiel `schoko`, `beere`, `cremig`). Eine Richtung steckt in einer Idee, wenn mindestens eine Zutat eine Rolle der Richtung hat. Jede gewählte Richtung steckt in jeder Idee.

Belegt erzeugbar sind Schokoladig, Fruchtig, Beerig, Tropisch, Nussig und Cremig. Für Frisch, Kaffee und Grün gibt es unter den belegten Zutaten keine; die App sagt das und schätzt nichts. Wählt die Person selbst eine passende Zutat (zum Beispiel Spinat), entstehen Ideen.

Aus freiem Text erkennt die App Richtungen an einer Wortliste. „ohne …“ (auch als Aufzählung, bis „mit“, „aber“ oder die nächste Richtung) hat Vorrang vor allem anderen; schließt „ohne“ eine ganze Richtung aus, sagt die App das.

## Gewählte Zutaten und Regeln

Jede gewählte Zutat steckt in jeder Idee. Passt sie nach den Regeln in `generator.json` nicht zu etwas anderem in der Idee, bleibt sie drin, und die Idee trägt den Hinweis „ungewöhnliche Kombination“ mit dem Regeltext. Zwei von der App ergänzte Zutaten dürfen nie gegen eine Regel verstoßen; solche Ideen entstehen nicht.

## Flüssigkeit passt sich an

Flüssigkeit ist die Vollmilch (wie in allen 12 Rezepten). Menge: der kleinere Wert aus 250 ml und (größte Gesamtmenge der 12 Rezepte minus alle übrigen Zutaten), abgerundet auf die Schrittweite der Milch im Mixer. Bleiben weniger als 150 ml, gibt es keine Idee dazu. Die 150 ml sind eine eigene Festlegung und nicht belegt. Wählt die Person selbst eine Flüssigkeit, wird keine Milch ergänzt.

## Zubereitung

Wie in den Rezepten: Datteln 5 Minuten einweichen; feste Zutaten mit der Flüssigkeit 45 Sekunden mixen; Früchte und Eis danach 30 Sekunden; ins Glas gießen. Für nicht belegte Zutaten steht ein Hinweis statt einer erfundenen Zeit.

## Koffein

Koffein aller Zutaten wird zusammengerechnet, aber nur aus belegten Werten (`koffein.werte` mit Quelle, Link, Abrufdatum). Fehlt bei einer koffeinhaltigen Zutat der Wert, lautet die Antwort „unbekannt“, nie 0. Zurzeit gibt es einen belegten Wert, nur für Backkakao: 230 mg je 100 g (USDA FoodData Central, SR Legacy, NDB 19165, FDC-ID 169593, „Cocoa, dry powder, unsweetened“, abgerufen am 2026-12-17). Für Koffeinwerte ist USDA als Quelle zugelassen, für Mengen („belegt“) nicht. Der Wert gilt nur für Backkakao und wird nicht auf Schokolade, Schokoladeneis, Nuss-Nougat-Creme oder andere Produkte übertragen. Die Anzeige sagt „geschätzt“, nie Höchstwert, und weist darauf hin, dass Kakaosorten abweichen. Ob der USDA-Eintrag nicht alkalisiert ist, nennt der Eintrag selbst nicht; die App behauptet es daher nicht.

## Gesperrte Richtungen

Richtungen, für die keine belegte, im Mixer wählbare Zutat die passende Rolle hat (zurzeit Frisch, Kaffee, Grün), werden aus den Daten abgeleitet (`unavailableDirections`) und in „Nach Geschmack“ ausgeblendet, ohne Erklärsatz (Entscheidung des Auftraggebers). „Nach Zutaten“ bleibt unverändert; dort ist alles wählbar.

## Seiten

Höchstens drei Ideen je Seite, keine werden erzwungen. Erst werden alle verschiedenen Ideen gezeigt, danach beginnt die Liste von vorn.

## Prüfkatalog (`tests/generator.test.ts`)

Alle 9 Richtungen einzeln, alle 36 Richtungspaare und jede der 134 Zutaten einzeln, dazu alle 14 Allergengruppen: Jede Idee enthält die gewählten Richtungen und Zutaten, ergänzt nur belegte Zutaten, hält die Höchstmengen, die Flüssigkeitsregel und alle Regeln (sonst mit Hinweis) und enthält nie, was der Filter trifft.
