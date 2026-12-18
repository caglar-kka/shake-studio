# Noch ohne neue Versionsnummer: Korrekturen nach dem Prüfbericht

Stand: 17.12.2026. Nur lokal committet, nicht gepusht. Keine neuen Funktionen.

- Warnsatz zum nicht lesbaren Allergenfilter ist ein vollständiger Satz („… im Mixer unter „Allergene“ neu.“).
- Voller Speicher (Fehler `QuotaExceededError`) heißt überall „Nicht gespeichert: Der Speicher ist voll.“, auch bei den Vorlieben. Alle anderen Schreibfehler behalten die allgemeinere Meldung. Filter und Mixer-Zwischenstand melden weiter die allgemeine Fassung („voll oder nicht verfügbar“), weil dort nur Ja oder Nein zurückkommt.
- Shake-Name: Die Grenze (30 Zeichen) steht unter dem Feld, das Erreichen und ein zu langes Einfügen werden gemeldet. Ein zu langer Name (etwa aus einem alten Zwischenstand) wird nicht gespeichert, statt ihn still zu kürzen. Offen: Der Name einer Kopie wird weiter gekürzt, damit „ (Kopie)“ hineinpasst; das Ergebnis ist danach sichtbar.
- Zu große Sicherungsdatei: „Diese Datei ist zu groß“ statt „beschädigt“.
- Omega-3 mit null Gramm: „0 g“.
- Der Mixer warnt, wenn gespeicherte Shakes oder eigene Zutaten nicht lesbar sind. Speichern überschreibt in diesem Zustand nichts (getestet).
- Ideen: Richtungen, die die App nicht von sich aus vorschlagen kann (Frisch, Kaffee, Grün), samt Erklärsatz ausgeblendet; „Nach Zutaten“ bleibt unverändert.
- `public/version.json`: kurze Liste nur der Punkte, die seit dem bei Netlify liegenden Stand 0.8.0 (17.12. nachmittags, nach Commit 6962ca9) neu sind, in Alltagssätzen; Versionsnummer unverändert.

# Noch ohne neue Versionsnummer: Generator-Oberfläche (Teil 5)

Stand: 17.12.2026. Nur lokal committet, nicht gepusht.

- Neue Seite „Shake-Ideen“ (`#/ideen`), erreichbar über einen Link unter der Mixer-Suche (kein fünfter Navigationspunkt). Reiter „Nach Geschmack“ (Richtungs-Tasten und Freitext mit „ohne …“) oder „Nach Zutaten“ (Komma-Liste mit „Meintest du …?“ oder aufklappbare Kategorien, nichts vorausgewählt). Nie beides zugleich.
- Jede Idee: Mengen, „kommt dazu“ bei Ergänztem, „Menge nach Geschmack“ bei nicht belegten Zutaten, Zubereitung, Nährwerte (bei offenen Mengen unvollständig, nie 0), Allergene, Hinweise nach Menge (Leinsamen, Zimt, Tiefkühlbeeren …), Koffein (nur belegte Werte, sonst „unbekannt“), Hinweis „ungewöhnliche Kombination“. Kennzeichen „Automatische Idee, nicht erprobt, fachlich nicht geprüft“.
- „Im Mixer anpassen“ lädt über den vorhandenen Weg in den Mixer (mit Rückfrage, wenn dort schon etwas liegt).
- Die Auswahl wird nicht gespeichert (kein neuer Speicherschlüssel).
- Nährwert-Zeilen ohne Wert dürfen umbrechen (bisher riss „keine Angabe“ bei 200 % Schrift).
- Update-Hinweis in `public/version.json` ergänzt (Versionsnummer unverändert), Datenschutz-Entwurf ergänzt.
- Browsertests `e2e/ideen.spec.ts` (Bedienung, Filter, Tastatur, 44 px, 320 px bei 200 %).

# Noch ohne neue Versionsnummer: Generator, Daten und Regeln (Teil 4)

Stand: 17.12.2026. Nur lokal committet, nicht gepusht. Noch keine Oberfläche. Die Regeln stehen in `docs/generator-regeln.md`.

- `src/inhalte/generator.json`: Rollen für alle 134 Zutaten, 9 Richtungen mit Wortliste, „ohne“-Wörter, Geschmacksregeln, Grenzen, Flüssigkeitsregel, belegte Mengen, Koffeinwerte (nur Backkakao, USDA). Ein strenger Prüfer (`parseGeneratorData`) lehnt fehlende Rollen, erfundene Mengen, nicht belegte Ergänzungen, mehr als 1 g Zimt und mehr als 15 g Leinsamen sowie amtliche Quellen ohne Link und Abrufdatum ab.
- `src/kern/generator.ts`: Ideen aus Richtungen und gewählten Zutaten, „ohne …“ mit Vorrang, Hinweis „ungewöhnliche Kombination“, Flüssigkeit passt sich an, Allergenfilter hat Vorrang, Seiten zu höchstens drei Ideen, Koffeinsumme nur aus belegten Werten.
- Selbst vorgeschlagen werden nur die 21 Zutaten der 12 Rezepte. Frisch, Kaffee und Grün sind damit nur mit selbst gewählten Zutaten möglich; sonst gibt es eine Meldung.
- Prüfkatalog als Test: alle 9 Richtungen, alle 36 Paare, jede Zutat einzeln, alle 14 Filtergruppen.

# Noch ohne neue Versionsnummer: Vorschläge aus den Rezepten, nur Kern (Teil 3)

Stand: 17.12.2026. Nur lokal committet, nicht gepusht. Noch keine Oberfläche; der klickbare Entwurf liegt intern.

- `src/kern/vorschlaege.ts`: „Das habe ich da“ und „Das muss rein“ gegen die 12 vorhandenen Rezepte. Alle gewünschten Zutaten müssen im Rezept stehen, ein Wunsch zählt nicht als vorhanden. Ohne Wünsche genügt eine vorhandene Zutat.
- Reihenfolge: wenigste fehlende Zutaten, dann mehr vorhandene, dann Reihenfolge der Sammlung. Gleiche Eingabe, gleiche Reihenfolge.
- Es werden nur genau diese Zutaten verglichen (keine ähnlichen), keine Mengen genannt, keine Rezepte erzeugt.
- Allergenfilter hat Vorrang: enthält, Spuren und unbekannt schließen ein Rezept aus (auch eine unbekannte Zutaten-ID im Rezept). Die Zahl der ausgeschlossenen Rezepte steht im Ergebnis; ein nicht lesbarer Filter ergibt keine Vorschläge.
- Bei leerem Ergebnis nennt `reason` den Grund (keine Auswahl, Filter nicht lesbar, unbekannte Zutat, Zutat in keinem Rezept, nie zusammen, nichts passt, alle ausgeschlossen).
- Die Tipp-Alternativen der Rezepte (`alternativeFoodIds`) zählen wie bei der Markierung in den Listen nicht mit.

# Noch ohne neue Versionsnummer: Eigene Zutaten (Teil 2)

Stand: 17.12.2026. Nur lokal committet, nicht gepusht. Alle Angaben der Person sind ungeprüft.

- Mixer → „Eigene Zutaten“ (`#/zutaten`): anlegen, bearbeiten, löschen. Wird in der Mixer-Suche etwas nicht gefunden, führt eine Taste zum Formular; angelegt wird erst nach „Ja, als eigene Zutat anlegen“.
- Name wird beim Anlegen und Umbenennen gegen alle 134 und die eigenen Zutaten geprüft („Meintest du …?“). Bei einem Treffer: vorhandene Zutat nehmen oder ausdrücklich trotzdem neu anlegen.
- Nährwerte freiwillig (je 100 g bzw. 100 ml, keine Umrechnung dazwischen). Leer heißt unbekannt, nie 0.
- Allergene: nur „enthält“ markierbar. Alles andere bleibt für jede der 14 Gruppen unbekannt, also blendet jeder Allergenfilter eine eigene Zutat aus. Nicht markierbar sind die Gruppen ohne eigene Art in der App (Krebstiere, Fische, Senf, Sulfite, Lupinen, Weichtiere).
- Mixer-Angaben fest: Gruppe „Extras und Eis“, Schritt 10, höchstens 500 g bzw. ml. Eigene Zutaten werden nie vorgeschlagen.
- Speicher: `shake-studio:eigene-zutaten` (eigener Eintrag, Schema 1, strenge Prüfung, höchstens 100). Bestehende Einträge bleiben unverändert; eine Migration gibt es nicht.
- Löschen einer benutzten Zutat: Die Rückfrage nennt die Zahl der betroffenen Shakes. Gespeicherte Shakes werden nie verändert; die Zutat gilt dort danach als unbekannt.
- Sicherungsdatei Format 5 (`eigeneZutaten`), nur wenn es eigene Zutaten gibt. Format 1 bis 4 bleiben lesbar und lassen die eigenen Zutaten des Geräts stehen. Ältere App-Versionen melden Format 5 als „neuer“.
- Texte und Datenschutz-Entwurf nennen die eigenen Zutaten.

# Noch ohne neue Versionsnummer: Gemeinsame Zutatensuche (Teil 1)

Stand: 17.12.2026. Nur lokal committet, nicht gepusht.

- Eine Suche für Mixer, Generator und eigene Zutaten (`src/kern/zutatensuche.ts`): `lookupFood` trennt echte Treffer von Tippfehler-Treffern, `resolveToken` löst einzelne Begriffe („Banane, Erdbeere“) auf, `checkIngredientName` prüft einen neuen oder geänderten Namen gegen alle Zutaten.
- Mixer-Suche: Bei einem Tippfehler („Bannane“) erscheint „Meintest du: Banane (ohne Schale)“ als Taste statt stiller Treffer. Der Allergenfilter blendet auch Vorschläge aus.
- Nichts Unbekanntes wird angelegt; das geschieht erst nach ausdrücklicher Bestätigung (Teil 2).

# Noch ohne neue Versionsnummer: Datenschutztexte nennen den Mixer-Zwischenstand

Stand: 17.12.2026. Nur lokal committet, nicht gepusht.

- Datenschutz-Entwurf, Info-Text und Lösch-Texte nennen jetzt auch den noch nicht gespeicherten Shake im Mixer (`shake-studio:entwurf`). Am Speichern selbst ist nichts geändert. Die Texte bleiben ungeprüft.

# Noch ohne neue Versionsnummer: Fotos zu eigenen Shakes

Stand: 16.12.2026. Gehört zum noch nicht hochgeladenen Stand 0.8.0.

- Je eigenem Shake ein Foto (Kamera oder Galerie): ansehen, ersetzen, löschen. Vorschau in „Meine Shakes“ und bei den Favoriten.
- Vor dem Speichern auf höchstens 1024 px verkleinert und neu als JPEG gespeichert, ohne Exif und andere Metadaten; höchstens 800 000 Byte.
- Speicher: IndexedDB `shake-studio:fotos`, je Shake `{ typ, daten: ArrayBuffer }`.
- Sicherungsdatei Format 4 (`fotos`, Base64). Format 1 bis 3 bleiben lesbar; dabei bleiben Fotos nur bei Shakes, die es danach noch gibt. Sind die Fotos beim Sichern nicht lesbar, entsteht eine Datei im Format 3.
- Ältere App-Versionen melden Format 4 als „neuer“.
- Angesehen nur in Edge ohne Fenster bei 360×740.

# Version 0.8.0

Stand: 16.12.2026. Fasst die folgenden Abschnitte „Noch ohne Versionsnummer“ und die Stufe A zusammen. Noch nicht bei Netlify hochgeladen.

- 134 Zutaten, Allergenfilter, neue Suche, Favoriten für eigene Shakes.
- Update-Hinweis in `public/version.json` neu geschrieben; Version 0.8.0 in `package.json` und `package-lock.json`.

# Noch ohne Versionsnummer: Zutaten Stufe B und C

Stand: 16.12.2026. Nur lokal committet, nicht gepusht, nichts veröffentlicht. Allergene und Mengen sind fachlich ungeprüft.

- 77 weitere Zutaten (zusammen 134). Werte unverändert aus der Vorlage, per Skript gegen BLS 4.0 abgeglichen (Code, Name, sechs Werte): keine Abweichung.
- Neue Allergene: Sellerie, Sesam, Pistazien, Pekannüsse, Macadamianüsse.
- Neue Hinweise zu Melone, Zucchini/Kürbis und Nitrat (Quelle zu Nitrat: [BfR, Fragen und Antworten zu Nitrat und Nitrit in Lebensmitteln](https://www.bfr.bund.de/de/fragen_und_antworten_zu_nitrat_und_nitrit_in_lebensmitteln-187056.html); Inhalt der Seite nicht abgeglichen).
- Schalter „tiefgekühlt“ auch für Brombeeren, Rote Johannisbeeren und Cranberries.
- Synonyme, zehn weitere Bilder aus Fluent Emoji, weniger Umbrüche mitten im Wort.

# Noch ohne Versionsnummer: Sulfite bei Datteln

Stand: 16.12.2026. Nur lokal committet, nicht gepusht, nichts veröffentlicht. Kein Ersatz für eine fachliche Prüfung.

- Datteln: Allergen Sulfite steht jetzt auf „unbekannt“ (getrocknete Früchte können geschwefelt sein), siehe `docs/allergene.md`.
- Folge: Der Filter „Schwefeldioxid und Sulfite“ blendet Datteln im Mixer aus und warnt bei gespeicherten Shakes mit Datteln.

# Änderungen in Version 0.7.0: Shake-Mixer für kleine Handys

Stand: 16.12.2026. Nur lokal committet, nicht gepusht, nichts veröffentlicht.

- Zutatenbildschirm flacher: Kopf in einer Zeile, niedrigere Zutatenzeilen, unten eine Leiste mit kleinem Mixer, „Leeren“ und „Weiter“. kcal und Eiweiß stehen nur noch beim Prüfen und bei gespeicherten Shakes.
- Suchfeld „Zutat suchen“ über alle Gruppen (`src/kern/suche.ts`).
- `color-scheme: only light`, damit Browser die App nicht selbst abdunkeln.
- `interactive-widget=resizes-content` in `index.html`: Die Tastatur verkleinert die Seite, in der ganzen App.
- Update-Hinweis in `public/version.json` neu geschrieben; Version 0.7.0 in `package.json` und `package-lock.json`.
- Auf Samsung Internet und mit iPhone-Tastatur nicht geprüft.

# Änderungen in Version 0.6.0: Shake-Mixer (V1.1)

Stand: 16.12.2026. Nur lokal committet, nicht gepusht, nichts veröffentlicht.

- Neuer Bereich „Mixer“ (Navigation und Karte auf der Startseite) nach `docs/shake-mixer-entwurf.html`: zusammenstellen, prüfen, speichern. „Meine Shakes“ zum Ansehen und Löschen.
- Mixer-Angaben je Lebensmittel in `lebensmittel.json`: Gruppe, Einheit, Schrittweite, Höchstmenge, Haushaltsmaß, Farbe.
- Leinsamen höchstens 20 g je Shake, fest in `src/kern/mixer.ts`.
- Shakes liegen in `shake-studio:shakes`, getrennt von den übrigen Daten. Version 0.5.0 lässt den Eintrag bei einem Rückfall unangetastet.
- Sicherungsdatei jetzt Format 2 (mit `shakes`, höchstens 100). Format 1 wird weiter gelesen und lässt vorhandene Shakes stehen. Version 0.5.0 meldet Format 2 als „neuer“.
- Update-Hinweis in `public/version.json` neu geschrieben; Version 0.6.0 in `package.json` und `package-lock.json`.
- Auf keinem echten Gerät geprüft; angesehen nur in Edge ohne Fenster bei 390×844, 375×667 und 320×568.

# Änderungen in Version 0.5.0

Stand: 16.12.2026. Nur lokal committet.

Aus V1.1 ist nur Export und Import umgesetzt, kein Baukasten.

- Info → „Daten sichern“: JSON-Datei `shake-studio-sicherung-JJJJ-MM-TT.json` mit Anzeigename und Favoriten. Teilen-Menü nur, wenn `navigator.canShare` die Datei annimmt, sonst Download.
- Info → „Daten wiederherstellen“: strenge Prüfung, Rückfrage, dann Ersetzen (nicht Zusammenführen). Beschädigte, fremde und neuere Dateien ändern nichts.
- Dateiformat: `format`, `version` (1), `erstellt`, `name`, `favorites`. Bei Änderungen am Format `version` erhöhen.
- Texte zu Datenschutz und Löschen sowie der Datenschutz-Entwurf erwähnen die Datei.
- Beim Start bittet die App mit `navigator.storage.persist()` um dauerhaften Speicher, falls unterstützt. Keine Garantie; die Sicherungsdatei bleibt sinnvoll. Firefox kann dabei nachfragen.
- `index.html` hat eine neue Zeile (`app-huelle`), damit Geräte die Datei beim nächsten Upload neu laden und das von Netlify eingefügte, inzwischen abgeschaltete Abzeichen aus dem Offline-Speicher verschwindet.
- Auf keinem echten Gerät geprüft: Teilen und Download auf iPhone (auch als installierte App) und Android.

# Änderungen in Version 0.4.0

Stand: 16.12.2026. Nur lokal committet.

- Die App zeigt berechnete Nährwerte (BLS 4.0, Zimt aus USDA) als „ca.“ oder bei unvollständiger Summe als „mind.“.
- Neu sichtbar: Ballaststoffe (bei Rezepten mit Honig als unvollständig), Annahmen je Rezept, Namensnennung BLS unter Info.
- Die Werte sind nicht mehr in `rezepte.json` gepflegt, sondern werden aus den Zutaten berechnet (Spezifikation, Abschnitt 4).

# Änderungen in Version 0.3.1

Stand: 16.12.2026. Nur lokal committet.

- Info: kurzer Datenschutzhinweis (kein Konto, kein Tracking, Daten auf dem Gerät, Netlify verarbeitet technische Daten).
- Seiten „Impressum“ und „Datenschutzerklärung“ vorbereitet. Sie erscheinen erst, wenn `anbieter.txt` alle Pflichtangaben enthält.
- Offenes steht in einer internen Liste, die nicht im Repository liegt.

# Änderungen in Version 0.3.0

Stand: 16.12.2026. Nur lokal committet, nicht gepusht, nichts veröffentlicht. Keine Designänderung. Kein Ersatz für eine fachliche oder rechtliche Prüfung.

## In der App

### Leinsamen
- Neue Regel im Wortlaut der Vorgabe (zählt Portionen statt Shakes, höchstens 20 g am Tag). Sie ist eine Regel der Sammlung, keine BfR-Regel.
- „Diese Regel ist keine Sicherheitsgarantie.“ bleibt als eigener Punkt.
- Prüfung: **Keine Portion hat mehr als 10 g Leinsamen** (höchstens 8 g). Ein Test sichert das.
- Beleg für 20 g: [BfR-Mitteilung 034/2026](https://www.bfr.bund.de/mitteilung/blausaeure-und-cadmium-in-leinsamen/) („für Erwachsene täglich nicht mehr als 20 g Leinsamen“). Das Zählen anderer Lebensmittel steht dort nicht; es ist Teil der eigenen Regel.

### Tiefkühlbeeren
- Hinweistext neu; bei beiden Beerenrezepten zusätzlich erster Zubereitungsschritt. Er entsteht aus dem Tag `tk_beere`.
- Dem BfR zugeschrieben wird nur: gleichmäßig und vollständig durcherhitzen ([Noroviren-FAQ, 05.09.2024](https://bfr.bund.de/cm/343/noroviren-infektionsquellen-erkennen-und-vermeiden.pdf)), über 90 °C „scheint geeignet“ ([Presseinformation 05/2013](https://www.bfr.bund.de/presseinformation/tiefkuehlbeeren-vor-dem-verzehr-besser-gut-durchkochen/)), kurzes Erhitzen „kann unzureichend sein“.
- Das Abkühlen ist nicht mehr dem BfR zugeschrieben.

### Zimt
- Warnung bleibt. Neu: „Welche Zimtsorte du verwendest, ist hier nicht bekannt.“ Wortlaut näher am BfR („häufig große Mengen“, „cumarinarmen“).
- Der interne Tag heißt jetzt `zimt` statt `zimt_cassia`, weil der alte Name eine Sorte unterstellte. **Abweichung von der Spezifikation**, die `zimt_cassia` als Beispiel nennt.

### Allergene und Zutaten
- „Speisequark 20 % Fett i. Tr.“
- Datteln: Hinweis auf mögliche Schwefelung (Sulfite).
- Vanilleeis: Hinweis, dass Vanillecremeeis immer Ei enthält.
- Nuss-Honig-Shake: Die Alternative „Mandeln“ aus dem Tipp wird als zusätzliches Allergen angezeigt. Vorher fehlte das.

## In Daten und Dokumentation
- Allergene: „unbekannt“ ist maschinenlesbar getrennt (`unbekannt`, `spuren`, `mayContainStatus`), siehe `docs/allergene.md`.
- Nährwerte: Anzeige unverändert. Zimt aus USDA ergänzt, Untergrenzen werden abgerundet (`roundSum`), Tabelle neu berechnet, Annahmen benannt, siehe `docs/naehrwerte.md`.
- Datenschutz-Entwurf ergänzt, nicht in die App eingebaut. Name und Kontakt sind Platzhalter.
- Kakao und Beerenmischung: „Sorte nicht angegeben“, genutzte BLS-Ersatzwerte dokumentiert.
- Info → Quellen nennt jetzt die Nährwert-Herkunft.

## Tests und Version
- Neu: `tests/sicherheit.test.ts`; ergänzt: Allergene, Nährwerte, Hinweise.
- Version 0.3.0 in `package.json`, `package-lock.json`, `public/version.json`.

## Offene Punkte

### Inhalt
1. Der Leinsamen-Satz zum BfR („bis zu 15–20 g pro Tag“) nennt „rohe, geschrotete“ und „Größere Mengen sollten aber nicht verzehrt werden“ nicht. Nicht Teil dieses Auftrags.
2. Die Warnstufen bei 15–20 g und über 20 g zählen nur das angezeigte Rezept, nicht den ganzen Tag.
3. Kakaosorte: nicht angegeben. Ersatzwert der Rechnung ist „stark entölt“.
4. Beerenmischung: nicht angegeben. Der BLS-Ersatzwert enthält Sauerkirschen.
5. Datteln als getrocknet: Annahme.
6. Allergene: Spuren und zusammengesetzte Produkte bleiben unbekannt; Salz, Kardamom und Vanille aus den Tipps haben keine Angaben.
7. Die BfR-FAQ zum Vorkochen und die FAQ zu Cumarin wurden nicht bzw. nur teilweise neu im Wortlaut gelesen.

### Recht und Veröffentlichung
10. Impressum: hängt davon ab, ob die App ausschließlich persönlichen oder familiären Zwecken dient.
11. Aufsichtsbehörde, Name, Anschrift, E-Mail: Platzhalter.
12. DPF-Listung von Netlify nicht selbst bestätigt (nur Eigenangaben von Netlify).
13. Art. 13 DSGVO nur an einer Zweitquelle gelesen.
14. Die Namensnennung für BLS (CC BY 4.0) fehlt in der App; nötig erst bei Umstellung der Anzeige.
15. Ernährungsfachliche und rechtliche Prüfung aller Texte steht aus.

### Technik
16. Auf keinem echten Gerät und in keinem Browser angesehen. Längere Texte im Leinsamen- und Beerenhinweis sollten auf schmalen Bildschirmen geprüft werden.
