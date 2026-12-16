# Shake-Studio

Eine kleine Web-App mit Shake-Rezepten und einem Shake-Mixer zum Zusammenstellen eigener Shakes. Sie läuft im Browser, lässt sich installieren und funktioniert dann auch ohne Internet. Kein Konto, kein Tracking; Name, Favoriten und eigene Shakes bleiben auf dem Gerät.

**Entwurf:** Nährwerte, Allergene und Hinweise sind nicht fachlich geprüft. Die App ersetzt keine ärztliche oder ernährungsfachliche Beratung. Prüfe immer die Packungen der verwendeten Produkte.

## Starten

Voraussetzung: [Node.js](https://nodejs.org) (getestet mit Version 24).

```
npm ci
npm run dev
```

In Visual Studio: `shake-studio.slnx` öffnen und Strg+F5 drücken.

`npm run build` prüft die Typen, führt die Tests aus und baut die App nach `dist`.

`npm run test:browser` baut die App und prüft die wichtigsten Abläufe in Chromium (einmalig vorher: `npx playwright install chromium`).

## Quellen

- Nährwerte: Max Rubner-Institut (2025), Bundeslebensmittelschlüssel (BLS), Version 4.0, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de), Auszug. Ergänzungen aus USDA FoodData Central. Mehr unter `docs/naehrwerte.md`.
- Die Bilder sind KI-erzeugt (`docs/bilder.md`).

## Lizenzen

Für den Code, die Rezepte und die Bilder ist keine Lizenz erteilt.

Die Schriften (Inter, Poppins: SIL Open Font License) und die Icons (Lucide) behalten ihre eigenen Lizenzen; die Texte liegen unter `public/lizenzen`.
