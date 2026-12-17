# npm audit

Stand: 17.12.2026. `npm audit`: 4 mittlere Meldungen (moderate), keine hohen oder kritischen. `npm audit --omit=dev`: 0 Meldungen.

## Bewertung: Build-Werkzeug, nicht Laufzeit

Alle vier hängen an einer Kette in den Build-Werkzeugen, die nur beim Bauen laufen: `vite-plugin-pwa` 2.0.0 → `workbox-build` 7.4.1 → `glob` 11.1.0 → `minimatch` 10.2.6. Sie stehen in `devDependencies`. Belege:

- `npm audit --omit=dev` findet nichts, die App hat keine Laufzeit-Abhängigkeiten.
- Im gebauten Ordner `dist` kommt weder `minimatch` noch `glob` vor (durchsucht am 17.12.2026). Der Service Worker (`sw.js` mit `workbox-….js`) enthält nur die Workbox-Module `core`, `precaching`, `routing` und `strategies`.
- Die Muster, die `glob` und `minimatch` beim Bauen bekommen, stammen aus der eigenen Konfiguration (`globPatterns` in `vite.config.ts`). Es gibt keine fremden Eingaben, auch keine Pfade mit Klammern.

| Paket | Ursache | Ausgelieferte App | Build | Risiko | Lösung |
| --- | --- | --- | --- | --- | --- |
| `minimatch` | Überlastung durch bestimmte Muster (GHSA-g3hv-75wg-m249); `minimatch.escape()` passt auf mehr oder weniger als die Eingabe (GHSA-c859-jr93-m5j4) | nein | ja | gering: eigene, feste Muster | korrigierte Fassung von `workbox-build` abwarten |
| `glob` | Abbruch über AbortSignal wird umgangen (GHSA-3g3m-2fjr-6pw4); absolutes `ignore`-Muster greift nicht bei Klammern im Pfad (GHSA-c6wh-w8c3-cv3g); nutzt `minimatch` | nein | ja | gering: kein AbortSignal, keine Klammern im Pfad, keine fremden Eingaben | wie oben |
| `workbox-build` | nutzt `glob` | nein | ja (erzeugt den Service Worker) | gering | wie oben |
| `vite-plugin-pwa` | nutzt `workbox-build` | nein | ja | gering | wie oben |

## Warum nicht behoben

`workbox-build` 7.4.1 (jüngste Fassung, `latest`) verlangt `glob ^11`. Behoben ist es erst in `glob` 15.0.7, einer anderen Hauptversion. Ein Eingriff über `overrides` würde dem Build ein `glob` unterschieben, mit dem `workbox-build` nie getestet wurde, und könnte den Service Worker (Betrieb ohne Netz) unbemerkt verändern. `npm audit fix --force` bietet nur an, `workbox-build` auf 7.3.0 zurückzusetzen (ein Rückschritt). Beides ist nicht „ohne Risiko“, die Meldungen betreffen nur den Build mit eigenen festen Mustern, daher wurde nichts geändert und nichts ausgeführt.

**Vorgemerkt:** vor dem Verkaufsstart und danach regelmäßig erneut `npm audit` und `npm outdated` prüfen. Sobald `workbox-build` ein behobenes `glob` verlangt, aktualisieren und den Offline-Test (`e2e/sicherheit.spec.ts`, `e2e/laden.spec.ts`) laufen lassen.
