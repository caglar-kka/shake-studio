/** Geräte- und Browsererkennung mit Beispielkennungen, Zustände der Installation. */
import texte from '../src/inhalte/texte.de.json';
import { describe, expect, it, vi } from 'vitest';
import { detectBrowser, detectDevice, isInAppBrowser, type Browser, type Device } from '../src/kern/geraet';
import { createInstallState, installOffer, type PromptEvent } from '../src/kern/installieren';

const UA = {
  safariIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  safariIpad: 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  safariIpadAlsMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  chromeWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  chromeMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  chromeLinux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  chromeOs: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edgeWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  firefoxWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
  firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
  instagramIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0',
  facebookAndroid: 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/480.0.0.0;]',
  webviewIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  unbekannt: 'SomeUnknownBrowser/1.0',
};

describe('Firefox-Text bei Windows', () => {
  it('nennt Version 143 und den Vorbehalt zur Microsoft-Store-Version, ohne „150“ und „sicher“', () => {
    const text = (texte as Record<string, string>)['install.desktop.2']!;
    expect(text).toContain('ab Version 143. Bei der Microsoft-Store-Version kann es abweichen.');
    expect(text).not.toMatch(/150|sicher/i);
  });
});

describe('Gerät aus der Browserkennung', () => {
  const cases: [string, string, number, Device, Browser][] = [
    ['Safari iPhone', UA.safariIphone, 5, 'ios', 'safari'],
    ['Safari iPad', UA.safariIpad, 5, 'ios', 'safari'],
    ['Safari iPad als Mac (Touchscreen)', UA.safariIpadAlsMac, 5, 'ios', 'safari'],
    ['Safari Mac', UA.safariMac, 0, 'mac', 'safari'],
    ['Chrome Android', UA.chromeAndroid, 5, 'android', 'chrome'],
    ['Chrome Windows', UA.chromeWindows, 0, 'desktop', 'chrome'],
    ['Chrome Mac', UA.chromeMac, 0, 'mac', 'chrome'],
    ['Chrome Linux', UA.chromeLinux, 0, 'desktop', 'chrome'],
    ['Chrome ChromeOS', UA.chromeOs, 0, 'desktop', 'chrome'],
    ['Edge Windows', UA.edgeWindows, 0, 'desktop', 'edge'],
    ['Firefox Windows', UA.firefoxWindows, 0, 'desktop', 'firefox'],
    ['Firefox Android', UA.firefoxAndroid, 5, 'android', 'firefox'],
    ['Samsung Internet', UA.samsung, 5, 'android', 'samsung'],
    ['unbekannte Kennung', UA.unbekannt, 0, 'other', 'other'],
  ];
  it.each(cases)('%s', (_name, agent, touch, device, browser) => {
    expect(detectDevice(agent, touch)).toBe(device);
    expect(detectBrowser(agent)).toBe(browser);
  });

  it('erkennt Browser in anderen Apps (In-App-Browser)', () => {
    expect(isInAppBrowser(UA.instagramIphone)).toBe(true);
    expect(isInAppBrowser(UA.facebookAndroid)).toBe(true);
    expect(isInAppBrowser(UA.webviewIphone)).toBe(true);
    for (const normal of [UA.safariIphone, UA.chromeAndroid, UA.chromeWindows, UA.firefoxAndroid, UA.samsung, UA.safariMac]) {
      expect(isInAppBrowser(normal), normal).toBe(false);
    }
  });
});

describe('Zustände der Installation', () => {
  const event = (outcome: string | 'wirft'): PromptEvent & { prompt: ReturnType<typeof vi.fn> } => ({
    prompt: vi.fn(async () => {
      if (outcome === 'wirft') throw new Error('InvalidStateError');
    }),
    userChoice: Promise.resolve({ outcome }),
  });

  it('standalone: nur der Satz, kein Vorschlag, auch wenn der Browser ihn anbietet', () => {
    expect(installOffer(true, false)).toBe('schon');
    expect(installOffer(true, true)).toBe('schon');
  });

  it('fehlendes beforeinstallprompt: weder „installiert“ noch „nicht installierbar“, es gilt die Anleitung', () => {
    const state = createInstallState();
    expect(state.available()).toBe(false);
    expect(installOffer(false, state.available())).toBe('anleitung');
  });

  it('mit beforeinstallprompt: Knopf und Anleitung', () => {
    const state = createInstallState();
    state.offer(event('accepted'));
    expect(installOffer(false, state.available())).toBe('knopf-und-anleitung');
  });

  it('abgebrochener Dialog: kein Fehler, der Knopf bleibt, ein zweiter Versuch wirft nicht', async () => {
    const state = createInstallState();
    const first = event('dismissed');
    state.offer(first);
    expect(await state.run()).toBe('abgebrochen');
    expect(state.available()).toBe(true);
    first.prompt.mockRejectedValueOnce(new Error('InvalidStateError'));
    await expect(state.run()).resolves.toBe('nicht-moeglich');
    expect(state.available()).toBe(true);
    // Ein neues Ereignis des Browsers macht den Knopf wieder voll nutzbar.
    state.offer(event('accepted'));
    expect(await state.run()).toBe('angenommen');
  });

  it('angenommen oder installiert: der Knopf verschwindet', async () => {
    const state = createInstallState();
    const changes = vi.fn();
    state.onChange(changes);
    state.offer(event('accepted'));
    expect(await state.run()).toBe('angenommen');
    expect(state.available()).toBe(false);
    state.offer(event('accepted'));
    state.installed();
    expect(state.available()).toBe(false);
    expect(changes).toHaveBeenCalled();
  });

  it('ohne Ereignis tut der Knopf nichts Schlimmes', async () => {
    expect(await createInstallState().run()).toBe('nicht-moeglich');
  });
});
