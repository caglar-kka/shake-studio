import { describe, expect, it } from 'vitest';
import { version } from '../package.json';
import beschreibung from '../public/version.json';
import { parseVersionInfo } from '../src/oberflaeche/aktualisierung';
import { detectDevice, isInAppBrowser } from '../src/kern/geraet';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';

describe('Installationsanleitung', () => {
  it('wählt die Anleitung zum Gerät vor', () => {
    expect(detectDevice(IPHONE)).toBe('ios');
    expect(detectDevice(ANDROID)).toBe('android');
    expect(detectDevice(IPAD, 5)).toBe('ios');
    // Geändert mit Auftrag 3: Ein Mac ohne Touchscreen hat jetzt eine eigene Anleitung (früher: „android“ als Notlösung).
    expect(detectDevice(IPAD, 0)).toBe('mac');
  });

  it('erkennt eingebaute Browser anderer Apps', () => {
    expect(isInAppBrowser(`${IPHONE} Instagram 300.0`)).toBe(true);
    expect(isInAppBrowser(ANDROID.replace('Pixel 8)', 'Pixel 8; wv)'))).toBe(true);
    expect(isInAppBrowser(IPHONE)).toBe(false);
    expect(isInAppBrowser(ANDROID)).toBe(false);
  });
});

describe('Versionshinweis', () => {
  it('beschreibt genau die Version aus package.json', () => {
    expect(parseVersionInfo(beschreibung)?.version).toBe(version);
    expect(parseVersionInfo(beschreibung)?.aenderungen.length).toBeGreaterThan(0);
  });

  it.each([null, 'x', {}, { version: 2, aenderungen: [] }, { version: '1' }])('verwirft %j', (input) => {
    expect(parseVersionInfo(input)).toBeNull();
  });
});
