import { defineConfig, devices } from '@playwright/test';

/** Eigener Port, damit ein laufendes „npm run preview“ nicht stört. */
const URL = 'http://localhost:4317';

export default defineConfig({
  testDir: './e2e',
  use: {
    ...devices['Pixel 7'],
    baseURL: URL,
    locale: 'de-DE',
  },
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


