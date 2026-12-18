import { defineConfig, devices } from '@playwright/test';

/** Eigener Port, damit ein laufendes „npm run preview“ nicht stört. */
const URL = 'http://localhost:4317';

/** Das Projekt hat keine Node-Typen, daher der Zugriff auf die Umgebungsvariable über globalThis. */
const KANAL = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SHAKE_BROWSER_KANAL;

export default defineConfig({
  testDir: './e2e',
  use: {
    ...devices['Pixel 7'],
    baseURL: URL,
    locale: 'de-DE',
    // Zweite Umgebung: SHAKE_BROWSER_KANAL=msedge nutzt das installierte Microsoft Edge statt des mitgelieferten Chromium.
    ...(KANAL ? { channel: KANAL } : {}),
  },
  projects: [
    { name: 'app', testIgnore: /update-leiste\.spec\.ts/ },
    // Verändert dist/sw.js (neue Version nachstellen): läuft erst, wenn alle anderen Tests fertig sind, damit sie nicht stören.
    // Einzeln starten: npx playwright test --project=update --no-deps
    { name: 'update', testMatch: /update-leiste\.spec\.ts/, dependencies: ['app'] },
  ],
  // Gegen den echten Build: Nur dort gibt es den Service Worker für den Offline-Test.
  webServer: {
    command: 'npx vite build && npx vite preview --port 4317 --strictPort',
    url: URL,
    reuseExistingServer: false,
    // Erfundener Name statt der echten Angaben in anbieter.txt: Bilder und Tests enthalten nie persönliche Angaben.
    env: { SHAKE_ANBIETER_DATEI: 'e2e/anbieter-beispiel.txt' },
    timeout: 120_000,
  },
});


