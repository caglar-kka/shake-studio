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

Offen, begründet (Ideen, `target-size`): Das Feld „Freitext“ liegt beim Laden zum Teil hinter der festen unteren Navigation, deshalb meldet Lighthouse „teilweise verdeckt“. Es ist ein Messbefund der Anfangsposition, das Feld ist mit einer Berührungshöhe von mindestens 44 px bedienbar und die Seite scrollt. Nicht geändert, weil es die Bedienung nicht einschränkt.

## axe (axe-core 4)

Alle Hauptansichten sowie Mixer mit offener Vorschlagsliste, Ideen mit Ergebnis und Start mit Vorschlagsliste, ebenfalls bei 360 px.

- Vorher: je Ansicht 1 bis 3 Funde der Regel `region` (Inhalt außerhalb eines Bereichs: Sicherheitssatz, kleiner Mixer und Auswahlleiste in der unteren Leiste) und 1 Fund `heading-order` (Favoriten).
- Behoben: Die untere Leiste ist jetzt ein `footer` (Bereich „contentinfo“), die Karten-Titel in den Favoriten sind h2.
- Nachher: 0 Verstöße in allen 14 Ansichten und Zuständen.
- „Unvollständig“ (axe kann nicht entscheiden, braucht Prüfung durch Menschen): bei Farbverläufen (Hero, Primärknöpfe), überlappten Karten und Bildern. Nachgerechnet: Weiß auf dem Hero-Verlauf 5,55:1 bis 6,40:1, Weiß auf dem Primärknopf-Verlauf 8,38:1 bis 10,13:1.

## Sicherheit im Repository

- `public/_headers` (Netlify): Content Security Policy ohne `unsafe-inline` und `unsafe-eval`, alles nur von der eigenen Adresse (Fotos als `blob:`, kleine Bilder als `data:`), dazu `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`. `vite preview` setzt dieselben Header, also laufen alle Browsertests unter dieser Policy.
- Nicht gesetzt: `Strict-Transport-Security`. Netlify liefert es für HTTPS selbst; vor dem Verkaufsstart am echten Host mit `curl -I` prüfen (siehe `docs/vor-verkaufsstart.md`).
- Belege: `tests/sicherheitsheader.test.ts` (Inhalt der Policy, keine Inline-Skripte, keine fremden Adressen und genau eine Anfrage im Quelltext: `/version.json`), `e2e/sicherheit.spec.ts` (Header kommen an, alle Ansichten samt Foto und Sicherung ohne Verstoß, offline keine Anfrage an fremde Adressen, „Meine Daten löschen“ entfernt Vorlieben und Fotos), `tests/sicherung-belege.test.ts` (Sicherungsformate 1 bis 6 ohne Datenverlust, defekte, zu große und leere Dateien ändern nichts, Löschen).

## Nicht automatisch geprüft

- Der Dunkelmodus von Samsung Internet selbst (siehe unten, Abschnitt Kalorienring): Es gibt nur die Rechnung gegen mehrere Dunkeltöne und ein Bild mit erzwungenem Dunkelmodus von Chromium.
- Der echte Host: Header und HSTS erst nach dem Hochladen.

## Kalorienring (Kontrast)

Die Segmente sind Mitteltöne mit Leuchtdichte 0,18 bis 0,25 (Eiweiß `#1B8A7B`, Fett `#D0446F`, Kohlenhydrate `#B37B00`). Sie erreichen mindestens 3:1 gegen Weiß, die Seitenfarben, die Trennfarbe des Rings und gegen abgedunkelte Hintergründe (`#202020`, `#121212`, Schwarz); der Kennbuchstabe (Schwarz) mindestens 4,5:1. `tests/ring-kontrast.test.ts` rechnet das mit der WCAG-Formel aus den echten Farben aus `tokens.css` nach. Wie Samsung Internet im Dunkelmodus Farben umrechnet, ist nicht vorhersagbar; die Grafik braucht deshalb Kontrast in beide Richtungen, und Buchstaben sowie Prozentwerte als Text bleiben.
