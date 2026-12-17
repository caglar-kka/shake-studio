import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { parseProvider, parseProviderName, privacyBlocks, releaseProblem } from './src/kern/rechtliches.ts';
import { parseHeadersFile } from './src/kern/sicherheitsheader.ts';

/** Die Datei mit den Angaben des Anbieters. SHAKE_ANBIETER_DATEI ersetzt sie (fÃ¼r Tests mit erfundenen Angaben). */
const providerFile = (): string => process.env.SHAKE_ANBIETER_DATEI ?? fileURLToPath(new URL('./anbieter.txt', import.meta.url));

/** Stellt â€žvirtual:rechtlichesâ€œ bereit. Wirkt nach dem nÃ¤chsten Start oder Build. */
function rechtliches(): Plugin {
  const id = '\0virtual:rechtliches';
  const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));
  return {
    name: 'rechtliches',
    resolveId: (source) => (source === 'virtual:rechtliches' ? id : null),
    load(requested) {
      if (requested !== id) return null;
      const data = providerFile();
      const draft = file('./docs/datenschutz-entwurf.md');
      // Nur vorhandene Dateien beobachten: der Entwicklungsserver behandelt sie wie Importe
      // und bricht bei einer fehlenden mit â€žFailed to resolve importâ€œ ab.
      const hasData = existsSync(data);
      if (hasData) this.addWatchFile(data);
      this.addWatchFile(draft);
      const { provider, missing } = parseProvider(hasData ? readFileSync(data, 'utf8') : '');
      if (!provider) {
        this.warn(`Impressum und DatenschutzerklÃ¤rung ausgeblendet, in anbieter.txt fehlt oder ist ungÃ¼ltig: ${missing.join(', ')}`);
        return 'export default null;';
      }
      const legal = { provider, privacy: privacyBlocks(readFileSync(draft, 'utf8'), provider) };
      return `export default ${JSON.stringify(legal)};`;
    },
  };
}

/** Stellt â€žvirtual:ueberâ€œ bereit: der Name fÃ¼r â€žÃœber Shake-Studioâ€œ, zur Build-Zeit aus anbieter.txt. Leer, wenn er fehlt. */
function ueber(): Plugin {
  const id = '\0virtual:ueber';
  return {
    name: 'ueber',
    resolveId: (source) => (source === 'virtual:ueber' ? id : null),
    load(requested) {
      if (requested !== id) return null;
      const data = providerFile();
      const exists = existsSync(data);
      if (exists) this.addWatchFile(data);
      return `export default ${JSON.stringify({ name: exists ? parseProviderName(readFileSync(data, 'utf8')) : '' })};`;
    },
  };
}

/** Nur mit â€žvite build --mode releaseâ€œ: Fehlt eine Pflichtangabe des Anbieters, bricht der Build mit einer klaren Meldung ab. */
function releasePruefung(): Plugin {
  return {
    name: 'release-pruefung',
    apply: 'build',
    buildStart() {
      const data = providerFile();
      const problem = releaseProblem(existsSync(data) ? readFileSync(data, 'utf8') : null);
      if (problem) this.error(problem);
    },
  };
}

export default defineConfig(({ mode }) => ({
  // Dieselben Sicherheitsheader wie beim Host (public/_headers), damit auch die Browsertests unter der Content Security Policy laufen.
  preview: { allowedHosts: ['.ts.net'], headers: parseHeadersFile(readFileSync(fileURLToPath(new URL('./public/_headers', import.meta.url)), 'utf8'))['/*'] },
  // Vitest ersetzt CSS sonst durch leeren Text; ein Test liest die Regeln des Mixers.
  // e2e/ gehÃ¶rt Playwright (â€žnpm run test:browserâ€œ), nicht Vitest.
  test: { include: ['tests/**/*.test.{ts,mjs}'], css: { include: /(mixer|tokens|components)\.css/ } },
  plugins: [
    ...(mode === 'release' ? [releasePruefung()] : []),
    rechtliches(),
    ueber(),
    VitePWA({
      // â€žpromptâ€œ: eine neue Version wartet, bis die Nutzerin oder der Nutzer zustimmt.
      registerType: 'prompt',
      manifest: {
        name: 'Shake-Studio',
        short_name: 'Shake-Studio',
        description: 'Shake-Rezepte, auch ohne Internet.',
        lang: 'de',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        // Farben wie --palette-brand-700 und --palette-surface in tokens.css.
        theme_color: '#5A2689',
        background_color: '#FBF6FD',
        icons: [
          { src: 'icons/symbol-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/symbol-512.png', sizes: '512x512', type: 'image/png' },
          // Eigene Fassung mit Rand (icons/symbol-maskable.svg): Das Motiv liegt ganz in der Sicherheitszone, keine Form schneidet es an.
          { src: 'icons/symbol-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/symbol-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Alles fÃ¼r den Betrieb ohne Netz. version.json fehlt absichtlich: sie soll vom Host kommen.
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,webp,ttf,txt}'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
}));

