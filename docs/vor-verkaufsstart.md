# Vor dem Verkaufsstart

Stand: 16.12.2026 (Version 0.3.1). Offen oder ungeprüft. Ersetzt keine rechtliche Prüfung.

## 1. Angaben eintragen (offen)

- [ ] `anbieter.txt` im Projektordner ausfüllen: Name, Straße, PLZ, Ort, E-Mail; Telefon freiwillig. Danach neu bauen.
- Bis dahin fehlen in der App „Impressum“ und die ausführliche Datenschutzerklärung. Sichtbar ist nur der kurze Hinweis unter Info. Der Build läuft durch und meldet, was fehlt.
- Die Datei ist nicht in Git. Wer auf einem anderen Rechner oder aus dem Repository baut, bekommt die Seiten ohne diese Datei nicht.

## 2. Rechtsfragen

- [ ] **Schon vor dem Verkauf:** Sobald die App öffentlich erreichbar ist, können Anbieterangaben Pflicht sein (§ 18 Abs. 1 MStV, bei geschäftlichem Angebot § 5 DDG), und die Datenschutzerklärung muss den Verantwortlichen nennen (Art. 13 DSGVO). Der kurze Hinweis erfüllt das nicht.
- [ ] Verkauf: AGB, Widerrufsbelehrung, Preisangaben, Umsatzsteuer und Streitbeilegungshinweis fehlen ganz.
- [ ] Impressum: Ob weitere Angaben nötig sind (z. B. Umsatzsteuer-ID, Register, Rechtsform), hängt vom Gewerbe ab. Die Seite nennt nur Name, Anschrift, E-Mail, Telefon.

## 3. Datenschutzerklärung (Text ungeprüft)

- [ ] Gesamten Text rechtlich prüfen lassen. Die App kennzeichnet ihn als „Entwurf, nicht rechtlich geprüft“.
- [ ] Aufsichtsbehörde: nach der PLZ noch nicht bestimmt. Der Text verweist nur auf die [Liste der BfDI](https://www.bfdi.bund.de/DE/Service/Anschriften/Laender/Laender-node.html) (abgerufen 16.12.2026; sie verlinkt die Länder, nennt dort keine Anschriften). Nach dem Ausfüllen Behörde mit Anschrift und Quelle in den Entwurf eintragen.
- [ ] Rechtsgrundlagen (Art. 6 Abs. 1 Buchst. f DSGVO, § 25 TDDDG) und Rolle von Netlify.
- [ ] Netlify-Konto und Tarif: Gilt das Data Processing Agreement? Stand dokumentieren.
- [ ] Zertifizierung von Netlify unter <https://www.dataprivacyframework.gov> selbst nachsehen; bisher nur Eigenangabe.
- [ ] Speicherfristen und Anschrift von Netlify am Verkaufstag erneut abgleichen.
- [ ] Bei Netlify Analytics, Real User Metrics, Forms, Identity, Functions und AI-Funktionen ausgeschaltet lassen.
- [ ] Nach dem ersten Deploy prüfen, ob Cookies gesetzt oder fremde Adressen geladen werden.
- [ ] Sicherheitsheader am echten Host prüfen (`curl -I` auf die Adresse): Kommen `Content-Security-Policy` und die übrigen Header aus `public/_headers` an, und liefert Netlify `Strict-Transport-Security`? Dann im Browser alle Ansichten öffnen und in der Konsole nach Verstößen gegen die Policy sehen. Siehe `docs/qualitaet.md`.
- [ ] Art. 13 DSGVO wurde nur an einer Zweitquelle gelesen.
- [ ] „Stand“ im Entwurf bei jeder Änderung anpassen.
- [ ] Wird Bezahlung eingebaut, stimmen „kein Konto“ und die Erklärung womöglich nicht mehr: Zahlungsanbieter und Kaufdaten ergänzen.

## 4. Nährwerte

- [ ] Berechnete Werte fachlich prüfen lassen, samt Annahmen (`docs/naehrwerte.md`).
- [ ] Spezifikation („rund 700 kcal“) an die berechneten Werte (etwa 655–765 kcal) angleichen oder Mengen ändern.

## 5. Ansicht

- [ ] Die neuen Seiten mit echten Angaben auf einem Handy ansehen. Bisher nur durch Tests geprüft.
- [ ] Nährwert-Ansicht und Ring auf einem Handy ansehen („ca.“ im Ring, Annahmenliste).
