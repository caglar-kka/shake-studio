# npm audit

Stand: 16.12.2026. `npm audit`: 4 mittlere Meldungen. `npm audit --omit=dev`: 0.

Alle vier hängen an einer Kette in den Build-Werkzeugen: `vite-plugin-pwa` 2.0.0 → `workbox-build` 7.4.1 → `glob` 11.1.0 → `minimatch` 10.2.6.

| Paket | Ursache | Ausgelieferte App oder Build | Risiko | Lösung |
| --- | --- | --- | --- | --- |
| `minimatch` | Überlastung durch bestimmte Muster (GHSA-g3hv-75wg-m249); `minimatch.escape()` passt auf mehr oder weniger als die Eingabe (GHSA-c859-jr93-m5j4) | nur Build | gering: Die Muster stammen aus der eigenen Konfiguration | korrigierte Fassung abwarten |
| `glob` | Abbruch über AbortSignal wird umgangen (GHSA-3g3m-2fjr-6pw4); absolutes `ignore`-Muster greift nicht bei Klammern im Pfad (GHSA-c6wh-w8c3-cv3g); nutzt `minimatch` | nur Build | gering: keine fremden Eingaben | wie oben |
| `workbox-build` | nutzt `glob` | nur Build (erzeugt den Service Worker) | gering | wie oben |
| `vite-plugin-pwa` | nutzt `workbox-build` | nur Build | gering | wie oben |

Nichts davon ist für die App sicherheitskritisch, deshalb wurde nichts geändert. `npm audit` bietet nur `--force` an, das `workbox-build` auf 7.3.0 zurücksetzt (Bruch). Nicht ausgeführt.

**Vorgemerkt für Etappe 8:** erneut prüfen und aktualisieren.
