# Shake-Ideen aus festen Vorlagen: Regeln

Stand: 17.12.2026. Kern in `src/kern/generator.ts`, Vorlagen in `src/inhalte/vorlagen.json`, Rollen, Regeln, Grenzen, Koffein und Zubereitungstexte in `src/inhalte/generator.json`. Nichts davon ist erprobt oder fachlich geprüft. Die Ideen sind keine Rezepte und gehören nicht zu den 12 Rezepten.

## Grundsätze

- Kein Zufall, keine KI, keine Anfragen im Betrieb: Gleiche Eingabe ergibt die gleichen Ideen in der gleichen Reihenfolge.
- Die App setzt keine Ideen mehr zusammen. Jede Idee ist eine feste Vorlage aus der freigegebenen Vorlagenliste (148 Vorlagen, 68 davon „ohne Milch“, 29 mit einem Austausch). Die Mengen sind fest; eine Mindestmenge für Flüssigkeit gibt es nicht mehr.
- Der Allergenfilter hat Vorrang. „Enthält“, mögliche Spuren und „unbekannt“ schließen eine Variante aus; ist der gespeicherte Filter nicht lesbar, gibt es keine Ideen. Die Zahl der ausgeschlossenen Ideen wird genannt, bei leerem Ergebnis auch der Grund.
- Die App sagt nirgends „sicher“, „frei von“ oder „fachlich geprüft“.
- Im Mixer wird nichts zusätzlich gesperrt; die vorhandenen Höchstmengen gelten unverändert.
- Eigene Zutaten kommen in keiner Vorlage vor.

## Vorlagen

Je Vorlage: Nummer, Name (ohne den Zusatz „(ohne Milch)“), Richtung (Abschnitt der Liste), Zutaten mit Menge und höchstens ein Austausch (eine Zutat gegen eine andere mit eigener Menge). Die Einheit kommt aus `lebensmittel.json`: Nur Vollmilch und Wasser zählen in ml, alle anderen Zutaten in g; steht in der Liste „ml“ bei einer g-Zutat, gilt dieselbe Zahl als g. Getrocknete Cranberries sind gezuckert gerechnet (BLS F414400), die Anzeige sagt das. Chiasamen sind fest 5 g.

Je Vorlage gibt es höchstens eine Variante: die Grundform, wenn sie der Filter, „ohne …“ und „Nicht vorschlagen“ erlauben und sie die Wahl erfüllt, sonst der Austausch.

## Auswahl

- Eine Vorlage passt zu einer Richtung, wenn es ihr Abschnitt ist oder die gezeigte Variante eine Zutat mit passender Rolle enthält. Bei mehreren Richtungen müssen alle passen.
- Gewählte Zutaten müssen alle in der Variante stehen (der Austausch zählt mit). Gibt es keine solche Vorlage, auch bei eigenen Zutaten, sagt die App das und bietet „Im Mixer mischen“ mit genau diesen Zutaten an (je eine Schrittweite).
- Reihenfolge: „Mag ich“ zuerst, dann Vorlagen aus dem gewählten Abschnitt, sonst die Reihenfolge der Liste. Ohne gewählte Richtung wechseln sich die Abschnitte ab.
- Seiten zu höchstens drei Ideen. Vorlagen, die die Liste als „nie gleichzeitig“ oder als Fast-Doppelung führt, stehen nie auf derselben Seite. Ist wegen eines Filters nur eine davon möglich, wird diese gezeigt. Nach der letzten Seite beginnt es von vorn.
- Aus freiem Text erkennt die App Richtungen an einer Wortliste. „ohne …“ (auch als Aufzählung) hat Vorrang vor allem anderen.

## Zubereitung

Die vorhandenen Texte der Rezepte: Datteln 5 Minuten einweichen; feste Zutaten mit der Flüssigkeit 45 Sekunden mixen; Früchte und Eis danach 30 Sekunden; ins Glas gießen. Dazu je nach Zutat: andere Trockenfrüchte bei Bedarf einweichen, Möhre fein zerkleinern, Tee und Kaffee abkühlen lassen, bei Gurke, Zucchini, Kürbis und Melone „Schmeckt es bitter, nicht verwenden.“

## Koffein

Koffein aller Zutaten wird zusammengerechnet, aber nur aus belegten Werten (`koffein.werte` mit Quelle, Link, Abrufdatum). Fehlt bei einer koffeinhaltigen Zutat der Wert, lautet die Antwort „unbekannt“, nie 0. Zurzeit gibt es einen Wert, nur für Backkakao: 230 mg je 100 g (USDA FoodData Central, SR Legacy, NDB 19165, FDC-ID 169593, abgerufen am 2026-12-17). Der Wert gilt nur für Backkakao. Die Anzeige sagt „geschätzt“, nie Höchstwert.

## Prüfung

`tests/vorlagen.test.ts` prüft alle Vorlagen und Austausche: Anzahl, 3 bis 6 bekannte Zutaten, Höchstmenge im Mixer, Flüssigkeit vorhanden, `grenzen` und `regeln` aus `generator.json`, nie Kiwi oder Ananas mit Soja, nie Ananas, Kiwi, Papaya mit Milch, „ohne Milch“ ohne Milch. `tests/generator.test.ts` prüft Auswahl, Filter, Seiten und Koffein.
