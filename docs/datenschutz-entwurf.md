# Datenschutzerklärung – ENTWURF (nicht rechtlich geprüft, noch nicht veröffentlicht)

Stand: 17.12.2026

## 1. Verantwortlich

[VORNAME NACHNAME]
[STRASSE, HAUSNUMMER]
[PLZ] [ORT]
E-Mail: [KONTAKT-E-MAIL]
Telefon: [TELEFON]

## 2. Kurz gesagt

Shake-Studio funktioniert ohne Konto, ohne Werbung und ohne Tracking. Die App setzt keine eigenen Cookies und bindet keine Inhalte fremder Anbieter ein. Name, Favoriten, selbst gemixte Shakes, deine Fotos dazu, der Allergenfilter, deine eigenen Zutaten, deine Vorlieben für Shake-Ideen und der noch nicht gespeicherte Shake im Mixer bleiben auf deinem Gerät. Beim Abruf der App verarbeitet unser Hosting-Anbieter technische Zugriffsdaten.

## 3. Daten auf deinem Gerät

Die App speichert auf drei Arten Informationen in deinem Browser:

| Speicherart | Inhalt | Zweck | Dauer | Grundlage nach § 25 TDDDG |
| --- | --- | --- | --- | --- |
| Lokaler Speicher (localStorage, Eintrag `shake-studio:daten`) | Anzeigename (freiwillig, höchstens 30 Zeichen), Favoriten, ob der erste Start abgeschlossen ist, Versionsnummer des Speicherformats; im Eintrag `shake-studio:shakes` deine gespeicherten Shakes (Name, Zutaten, Mengen, „tiefgekühlt“, Zeitpunkt); im Eintrag `shake-studio:allergenfilter` die von dir gewählten Allergengruppen; im Eintrag `shake-studio:zuletzt` die zuletzt benutzten Zutaten; im Eintrag `shake-studio:eigene-zutaten` die von dir selbst angelegten Zutaten (Name, Einheit, freiwillige Nährwerte, von dir markierte Allergene) | die von dir genutzten Funktionen: Begrüßung, Favoriten, Mixer, Allergenfilter, kein erneuter Willkommensbildschirm | bis du die Daten löschst | Abs. 2 Nr. 2: unbedingt erforderlich für den von dir ausdrücklich gewünschten Dienst |
| Lokaler Speicher (localStorage, Eintrag `shake-studio:entwurf`) | der noch nicht gespeicherte Shake im Mixer: Zutaten, Mengen, „tiefgekühlt“ und Name; beim Bearbeiten auch der bisherige Stand des Shakes; beim Laden aus einem Rezept oder Shake dessen Name und was nicht übernommen wurde, samt Grund (auch betroffene Allergene); kein Foto | damit die angefangene Mischung nach dem Neuladen oder Schließen noch da ist | bis du den Shake speicherst, den Mixer leerst, das Bearbeiten abbrichst, den bearbeiteten Shake löschst, eine Sicherung wiederherstellst oder deine Daten löschst | Abs. 2 Nr. 2 |
| Datenbank im Browser (IndexedDB, `shake-studio:fotos`) | Fotos, die du freiwillig zu eigenen Shakes speicherst (höchstens eines je Shake, als verkleinertes JPEG ohne Standort- und Kameradaten) | dir dein Foto beim Shake zeigen | bis du das Foto, den Shake oder deine Daten löschst | Abs. 2 Nr. 2 |
| Zwischenspeicher mit Service Worker (Cache Storage) | Dateien der App: Programm, Bilder, Schriften; keine Angaben über dich | App ohne Internet nutzen, Updates | bis zur nächsten Version oder bis du die Websitedaten löschst | Abs. 2 Nr. 2 |

Ein Foto nimmst du mit der Kamera-App deines Geräts auf oder wählst es aus deiner Galerie. Die App erhält nur dieses eine Bild, verkleinert es auf höchstens 1024 Pixel und speichert es neu, ohne die im Original enthaltenen Angaben wie Standort, Aufnahmezeit oder Gerät. Das Original bleibt unverändert. Was auf dem Bild selbst zu sehen ist, bleibt erkennbar.

Die Auswahl bei den Shake-Ideen (Richtungen, Zutaten, Texte) bleibt nur im Arbeitsspeicher der geöffneten App und wird weder gespeichert noch übertragen. Die Ideen werden auf deinem Gerät nach festen Regeln berechnet, ohne KI und ohne Anfrage ins Internet.

Diese Angaben werden nicht an uns oder an Dritte übertragen. Name, Favoriten, Shakes, Fotos, Allergenfilter, eigene Zutaten, Vorlieben und den Zwischenstand im Mixer entfernst du unter **Info → Meine Daten löschen** oder durch Löschen der Websitedaten im Browser. „Meine Daten löschen“ entfernt die Programmdateien nicht. Der Browser kann gespeicherte Daten unter Umständen selbst löschen.

Unter **Info → Daten sichern** kannst du selbst eine Datei mit Anzeigename, Favoriten, selbst gemixten Shakes samt Fotos, Allergenfilter, eigenen Zutaten und Vorlieben erstellen. Sie ist nicht verschlüsselt. Wohin sie gespeichert oder an wen sie weitergegeben wird, bestimmst du; wir erhalten sie nicht. „Meine Daten löschen“ entfernt diese Datei nicht.

## 4. Hosting bei Netlify

Die App wird bei Netlify, Inc., 101 2nd Street, San Francisco, CA 94105, USA, bereitgestellt.

**Welche Daten:** Bei jedem Abruf fallen technisch notwendig an: IP-Adresse, Zeitpunkt, abgerufene Datei sowie Angaben deines Browsers (Kennung, Anfrage-Kopfzeilen).

**Wann:** beim Öffnen und Aktualisieren der App. Solange die App offen ist und eine Internetverbindung besteht, sucht sie selbst nach neuen Versionen: beim Zurückkehren in die App und etwa einmal pro Stunde.

**Zweck und Rechtsgrundlage:** Auslieferung der App, Betrieb und Sicherheit. Wir stützen das auf unser berechtigtes Interesse an einem funktionierenden und sicheren Angebot (Art. 6 Abs. 1 Buchst. f DSGVO).

**Rollen:** Für die Zugriffsdaten ist Netlify unser Auftragsverarbeiter (Art. 28 DSGVO). Die Grundlage ist das [Netlify Data Processing Agreement](https://www.netlify.com/pdf/netlify-dpa.pdf), das Bestandteil des Nutzungsvertrags („Self-Serve Subscription Agreement“) ist. Daten aus dem Betrieb des Dienstes („Service Data“, darunter Sicherheits- und Missbrauchsdaten) verarbeitet Netlify als eigener Verantwortlicher; Näheres in [Netlifys Datenschutzhinweisen](https://www.netlify.com/privacy/).

**Speicherdauer laut Netlify:** Zugriffsprotokolle 30 Tage direkt verfügbar und bis zu 13 Monate im Archiv; allgemeine Plattformprotokolle 90 Tage und 1 Jahr offline; Sicherheits- und Missbrauchsprotokolle 365 Tage und bis zu 6 Jahre im Archiv.

**Übermittlung in die USA:** Netlify gibt an, nach dem EU-US Data Privacy Framework zertifiziert zu sein. Darauf stützt sich die Übermittlung (Art. 45 DSGVO). Gilt das Framework nicht, greifen nach dem Vertrag die EU-Standardvertragsklauseln (Art. 46 DSGVO). Unterauftragnehmer nennt Netlify im [Trust Center](https://www.netlify.com/trust-center/).

## 5. Was die App nicht tut

Keine Analyse- oder Werbedienste, keine Profile, keine automatisierten Entscheidungen, keine Push-Benachrichtigungen, keine Weitergabe von Name, Favoriten, Shakes, Fotos, Allergenfilter, eigenen Zutaten, Vorlieben oder Zwischenstand im Mixer. Wenn du einen Shake über „Teilen“ weitergibst, geschieht das nur auf deinen Wunsch über das Teilen-Menü deines Geräts; der Text enthält weder Name, Foto noch Favoriten und wird nicht an uns übertragen. Allergenangaben in der App beschreiben Zutaten. Wenn du freiwillig einen Allergenfilter wählst, kann das etwas über deine Gesundheit aussagen; die Auswahl wird nur auf deinem Gerät gespeichert und nicht an uns übertragen.

## 6. Deine Rechte

Nach der DSGVO hast du unter den dort genannten Voraussetzungen das Recht auf Auskunft (Art. 15), Berichtigung (Art. 16), Löschung (Art. 17) und Einschränkung (Art. 18).

**Datenübertragbarkeit (Art. 20):** Dieses Recht gilt für Daten, die du bereitgestellt hast und die auf Grundlage einer Einwilligung oder eines Vertrags automatisiert verarbeitet werden. Die Zugriffsdaten verarbeiten wir aufgrund berechtigter Interessen; dafür gilt es nicht.

> **Widerspruchsrecht (Art. 21 DSGVO)**
> Du kannst aus Gründen, die sich aus deiner besonderen Situation ergeben, jederzeit gegen die Verarbeitung deiner Daten auf Grundlage von Art. 6 Abs. 1 Buchst. f widersprechen. Wir verarbeiten sie dann nicht mehr, es sei denn, wir können zwingende schutzwürdige Gründe nachweisen, die deine Interessen, Rechte und Freiheiten überwiegen, oder die Verarbeitung dient der Geltendmachung, Ausübung oder Verteidigung von Rechtsansprüchen.

Wende dich dafür an die oben genannte Adresse. Du kannst dich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77), insbesondere an deinem Wohnort, deinem Arbeitsplatz oder am Ort des mutmaßlichen Verstoßes. Für uns ist in der Regel die Aufsichtsbehörde des Bundeslands zuständig, in dem wir unseren Sitz haben. Du findest sie über die [Liste der Landesbehörden bei der BfDI](https://www.bfdi.bund.de/DE/Service/Anschriften/Laender/Laender-node.html).

Du musst uns keine Daten bereitstellen. Ohne die technischen Zugriffsdaten kann die App aber nicht ausgeliefert werden; der Anzeigename ist freiwillig.

## 7. Kontaktaufnahme

Wenn du uns schreibst, verarbeiten wir deine Angaben, um zu antworten (Art. 6 Abs. 1 Buchst. f DSGVO), und löschen sie, sobald das erledigt ist und keine Aufbewahrungspflicht besteht.

---

## Interne Notizen (nicht veröffentlichen)

### Geprüft am 16.12.2026

| Aussage | Quelle |
| --- | --- |
| Speicherarten der App | `src/kern/nutzerdaten.ts`, `src/kern/entwurf.ts` (Zwischenstand im Mixer, geprüft am 17.12.2026), `src/oberflaeche/foto-speicher.ts`, `src/oberflaeche/main.ts`, `vite.config.ts` |
| § 25 Abs. 1 und 2 TDDDG | [gesetze-im-internet.de](https://www.gesetze-im-internet.de/ttdsg/__25.html) |
| Art. 6, 20, 21, 77 DSGVO | [Verordnung (EU) 2016/679](http://publications.europa.eu/resource/celex/32016R0679), Amt für Veröffentlichungen |
| Rollen (1.24, 3.1, 3.3), Daten (Anlage I), Übermittlung (14.2, 14.3), Fristen (Anlage II Nr. 5 A), Unterauftragnehmer (6.2) | [Netlify DPA](https://www.netlify.com/pdf/netlify-dpa.pdf), Stand 04.12.2026 |
| DPF-Zertifizierung als Eigenangabe, Standardvertragsklauseln | [Netlify Privacy Statement](https://www.netlify.com/privacy/), Stand laut Text 04.11.2026 |
| Art. 13 DSGVO (Pflichtangaben) | nur Zweitquelle dsgvo-gesetz.de |

### Impressum

- [§ 5 DDG](https://www.gesetze-im-internet.de/ddg/__5.html): gilt für „geschäftsmäßige, in der Regel gegen Entgelt angebotene digitale Dienste“ (Name, Anschrift, schnelle elektronische Kontaktaufnahme).
- [§ 18 Abs. 1 MStV](https://www.gesetze-bayern.de/Content/Pdf/MStV-18?all=False): Telemedien, „die nicht ausschließlich persönlichen oder familiären Zwecken dienen“, müssen Name und Anschrift leicht erkennbar, unmittelbar erreichbar und ständig verfügbar halten.
- **Offen (Rechtsfrage):** Dient eine öffentlich erreichbare App ausschließlich persönlichen oder familiären Zwecken? Wenn nein, ist mindestens Name und Anschrift nötig. Bei geplanter gewerblicher Nutzung kommt § 5 DDG hinzu.

### Vor der Veröffentlichung

1. Rechtlich prüfen lassen, vor allem Rechtsgrundlagen, TDDDG, Rolle von Netlify und Impressum.
2. Vertrag: Netlify-Konto anlegen, prüfen, dass das Self-Serve Subscription Agreement (mit DPA) für den gewählten Tarif gilt, und den Stand dokumentieren.
3. Zertifizierung von Netlify auf <https://www.dataprivacyframework.gov> selbst nachsehen (automatisch nicht abrufbar).
4. Bei Netlify **nicht** einschalten: Analytics, Real User Metrics, Forms, Identity, Functions, AI-Funktionen. Sonst stimmt der Text nicht.
5. Nach dem ersten Deploy im Browser prüfen, ob Netlify Cookies setzt oder fremde Adressen lädt.
6. Aufsichtsbehörde nach dem Bundesland des Verantwortlichen mit Anschrift eintragen.
7. `anbieter.txt` ausfüllen; erst dann zeigt die App Impressum und diese Erklärung (siehe interne Liste, nicht im Repository).
