# Speicher: installierte App und Browser (Stand 18.12.2026)

Frage: Teilt die installierte App denselben Speicher (Favoriten, Shakes, Fotos, Einstellungen) wie die Seite im Browser?

**Kurz: Das ist nicht überall belegt. Die App verspricht deshalb nichts.** Sie sagt in der Anleitung nur: „Nach der Installation kann der Speicher der App vom Browser getrennt sein. Nutze vorher *Daten sichern* und danach *Daten wiederherstellen*.“

| Gerät / Browser | Gleicher Speicher wie im Browser? | Beleg |
| --- | --- | --- |
| iPhone / iPad, Safari, „Zum Home-Bildschirm“ | Nein, getrennt (eigener Speicher je Symbol). Wer dort bisher im Browser gearbeitet hat, startet in der App leer. | Nur Sekundärquellen (DZone-Artikel zu WebKit und PWAs, abgerufen 18.12.2026). Nicht auf einem Gerät geprüft. |
| Mac, Safari „Zum Dock hinzufügen“ | Beim Anlegen werden Cookies kopiert; ob Daten in `localStorage` und IndexedDB mitkommen oder danach getrennt bleiben, ist nicht belegt. | Apple, WWDC23-Sitzung 10120 (nur Cookies genannt). |
| Android, Chrome / Samsung Internet (als WebAPK) | Nicht belegt. Eine Aussage in einem Entwicklerforum sagt „geteilt“; das ist keine verlässliche Quelle. | Nicht geprüft. |
| Windows / Linux / ChromeOS / Mac, Chrome und Edge | Nicht belegt. MDN: Eine von verschiedenen Browsern installierte App teilt keine Daten mit den anderen Installationen. | MDN, „Installing and uninstalling web apps“. |
| Firefox (Windows ab 143, Android als Verknüpfung) | Nicht belegt. | Nicht geprüft. |

## Folgerungen für die App

- Die Anleitung enthält den Satz zum Sichern und Wiederherstellen (Info, „App installieren“, und beim ersten Start).
- Wiederherstellen und Sichern laufen ohne Netz und ohne Konto; die Datei liegt beim Nutzer.
- **Offen für den Handytest:** Auf je einem echten iPhone und Android-Gerät prüfen, ob Favoriten und Shakes aus dem Browser nach der Installation sichtbar sind, und das Ergebnis hier eintragen.
