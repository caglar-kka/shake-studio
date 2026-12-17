import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { parseProvider, privacyBlocks } from './src/kern/rechtliches.ts';
import { parseHeadersFile } from './src/kern/sicherheitsheader.ts';

/** Stellt „virtual:rechtliches“ bereit. Wirkt nach dem nächsten Start oder Build. */
function rechtliches(): Plugin {
  const id = '\0virtual:rechtliches';
  const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));
  return {
    name: 'rechtliches',
    resolveId: (source) => (source === 'virtual:rechtliches' ? id : null),
    load(requested) {
      if (requested !== id) return null;
      const data = file('./anbieter.txt');
      const draft = file('./docs/datenschutz-entwurf.md');
      // Nur vorhandene Dateien beobachten: der Entwicklungsserver behandelt sie wie Importe
      // und bricht bei einer fehlenden mit „Failed to resolve import“ ab.
      const hasData = existsSync(data);
      if (hasData) this.addWatchFile(data);
      this.addWatchFile(draft);
      const { provider, missing } = parseProvider(hasData ? readFileSync(data, 'utf8') : '');
      if (!provider) {
        this.warn(`Impressum und Datenschutzerklärung ausgeblendet, in anbieter.txt fehlt oder ist ungültig: ${missing.join(', ')}`);
        return 'export default null;';
      }
      const legal = { provider, privacy: privacyBlocks(readFileSync(draft, 'utf8'), provider) };
      return `export default ${JSON.stringify(legal)};`;
    },
  };
}

export default defineConfig({
  // Dieselben Sicherheitsheader wie beim Host (public/_headers), damit auch die Browsertests unter der Content Security Policy laufen.
  preview: { allowedHosts: ['.ts.net'], headers: parseHeadersFile(readFileSync(fileURLToPath(new URL('./public/_headers', import.meta.url)), 'utf8'))['/*'] },
  // Vitest ersetzt CSS sonst durch leeren Text; ein Test liest die Regeln des Mixers.
  // e2e/ gehört Playwright („npm run test:browser“), nicht Vitest.
  test: { include: ['tests/**/*.test.ts'], css: { include: /(mixer|tokens|components)\.css/ } },
  plugins: [
    rechtliches(),
    VitePWA({
      // „prompt“: eine neue Version wartet, bis die Nutzerin oder der Nutzer zustimmt.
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
          { src: 'icons/symbol-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Alles für den Betrieb ohne Netz. version.json fehlt absichtlich: sie soll vom Host kommen.
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,webp,ttf,txt}'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
