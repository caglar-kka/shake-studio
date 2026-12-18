# Qualität und Sicherheit (Stand 17.12.2026)

Gemessen gegen den Build (`vite build`, `vite preview`) bei 360 × 740 px, mobil (Pixel-Größe, Touch), mit gespeicherten Beispieldaten (ein Favorit, ein Shake, Vorlieben), damit die Ansichten nicht leer sind.

## Lighthouse (Barrierefreiheit / Best Practices)

Richtwert: je mindestens 95. Lighthouse 13 aus einem Werkzeugordner außerhalb des Projekts (nichts in `package.json`), Chromium von Playwright.

| Ansicht | Vorher | Nachher |
| --- | --- | --- |
| Start | 100 / 100 | 100 / 100 |
| Favoriten | 98 / 100 | 100 / 100 |
| Rezept | 100 / 100 | 100 / 100 |
| Mixer | 100 / 100 | 100 / 100 |
| Meine Shakes | 100 / 100 | 100 / 100 |
| Eigene Zutaten (Liste, Formular) | 100 / 100 | 100 / 100 |
| Ideen | 97 / 100 | 97 / 100 |
| Vorlieben | 100 / 100 | 100 / 100 |
| Info | 100 / 100 | 100 / 100 |

Behoben: Favoriten übersprangen eine Überschriftenebene (Karten-Titel waren h3 direkt unter h1); dort sind sie jetzt h2.

Ideen, `target-size` (Auftrag 3, Teil 0b): Das Feld „Freitext“ lag je nach Bildschirmhöhe beim Laden zum Teil hinter der festen unteren Navigation (bei 412 × 823 px mit Vorlieben 8 px). Behoben: `revealAboveBar` (platz.ts) scrollt beim Öffnen der Ideen gerade so weit, dass ein halb verdecktes Feld ganz zu sehen ist; liegt es ganz unter der Navigation, bleibt alles. Beleg: `e2e/ideen-feld.spec.ts` (360 × 740 und 412 × 823, 100 %, 200 % Browser, 200 % Text, mit und ohne Vorlieben; beim Laden, nach Neuladen, nach Fokus und Tippen). Lighthouse danach: 100 / 100 (siehe unten).

## Auftrag 3: Messwerte nach den Änderungen (18.12.2026)

Lighthouse 13 und axe-core 4.14 aus einem Werkzeugordner außerhalb des Projekts, 360 × 740 mobil, gegen den Build mit erfundenem Namen in „Über Shake-Studio“.

| Ansicht | Lighthouse Barrierefreiheit / Best Practices | axe-Verstöße |
| --- | --- | --- |
| Start, Favoriten, Rezept, Mixer, Meine Shakes, Eigene Zutaten, Vorlieben | 100 / 100 | 0 |
| Ideen | 100 / 100 | 0 |
| Prüfen (Mixer, „Weiter“) | 100 / 100 | 0 |
| Info (mit „Über Shake-Studio“) | 100 / 100 | 0 |
| Info, Installationsauswahl geöffnet (Schnappschuss) | 100 / 100 | 0 |
| Erster Start, Installationsschritt (Schnappschuss) | 100 / 100 | 0 |

„Prüfen“ (0c) hatte keine Befunde. axe meldet bei Farbverläufen weiterhin „unvollständig“ (`color-contrast`), siehe oben.

## axe (axe-core 4)

Alle Hauptansichten sowie Mixer mit offener Vorschlagsliste, Ideen mit Ergebnis und Start mit Vorschlagsliste, ebenfalls bei 360 px.

- Vorher: je Ansicht 1 bis 3 Funde der Regel `region` (Inhalt außerhalb eines Bereichs: Sicherheitssatz, kleiner Mixer und Auswahlleiste in der unteren Leiste) und 1 Fund `heading-order` (Favoriten).
- Behoben: Die untere Leiste ist jetzt ein `footer` (Bereich „contentinfo“), die Karten-Titel in den Favoriten sind h2.
- Nachher: 0 Verstöße in allen 14 Ansichten und Zuständen.
- „Unvollständig“ (axe kann nicht entscheiden, braucht Prüfung durch Menschen): bei Farbverläufen (Hero, Primärknöpfe), überlappten Karten und Bildern. Nachgerechnet: Weiß auf dem Hero-Verlauf 5,55:1 bis 6,40:1, Weiß auf dem Primärknopf-Verlauf 8,38:1 bis 10,13:1.

## Sicherheit im Repository

- `public/_headers` (Netlify): Content Security Policy ohne `unsafe-inline` und `unsafe-eval`, alles nur von der eigenen Adresse (Fotos als `blob:`, kleine Bilder als `data:`), dazu `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`. `vite preview` setzt dieselben Header, also laufen alle Browsertests unter dieser Policy.
- Nicht gesetzt: `Strict-Transport-Security`. Netlify liefert es für HTTPS selbst; vor dem Verkaufsstart am echten Host mit `curl -I` prüfen (siehe interne Liste, nicht im Repository).
- Belege: `tests/sicherheitsheader.test.ts` (Inhalt der Policy, keine Inline-Skripte, keine fremden Adressen und keine eigene Anfrage im Quelltext; die Update-Erkennung läuft nur über den Service Worker), `e2e/sicherheit.spec.ts` (Header kommen an, alle Ansichten samt Foto und Sicherung ohne Verstoß, offline keine Anfrage an fremde Adressen, „Meine Daten löschen“ entfernt Vorlieben und Fotos), `tests/sicherung-belege.test.ts` (Sicherungsformate 1 bis 6 ohne Datenverlust, defekte, zu große und leere Dateien ändern nichts, Löschen).

## Nicht automatisch geprüft

- Der Dunkelmodus von Samsung Internet selbst (siehe unten, Abschnitt Kalorienring): Es gibt nur die Rechnung gegen mehrere Dunkeltöne und ein Bild mit erzwungenem Dunkelmodus von Chromium.
- Der echte Host: Header und HSTS erst nach dem Hochladen.

## Kalorienring (Kontrast)

Die Segmente sind Mitteltöne mit Leuchtdichte 0,18 bis 0,25 (Eiweiß `#1B8A7B`, Fett `#D0446F`, Kohlenhydrate `#B37B00`). Sie erreichen mindestens 3:1 gegen Weiß, die Seitenfarben, die Trennfarbe des Rings und gegen abgedunkelte Hintergründe (`#202020`, `#121212`, Schwarz); der Kennbuchstabe (Schwarz) mindestens 4,5:1. `tests/ring-kontrast.test.ts` rechnet das mit der WCAG-Formel aus den echten Farben aus `tokens.css` nach. Wie Samsung Internet im Dunkelmodus Farben umrechnet, ist nicht vorhersagbar; die Grafik braucht deshalb Kontrast in beide Richtungen, und Buchstaben sowie Prozentwerte als Text bleiben.
