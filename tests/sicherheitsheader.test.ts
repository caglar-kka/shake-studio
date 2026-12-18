/**
 * Belege zu Content Security Policy und Sicherheitsheadern, die im Repository liegen (public/_headers),
 * und dazu, dass der Code der App keine fremden Adressen anspricht.
 * Dass die App unter genau diesen Headern läuft, belegt e2e/sicherheit.spec.ts.
 */
import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import headersFile from '../public/_headers?raw';
import viteConfig from '../vite.config.ts?raw';
import { parseCsp, parseHeadersFile } from '../src/kern/sicherheitsheader';

const rules = parseHeadersFile(headersFile);
const all = rules['/*']!;
const csp = parseCsp(all['Content-Security-Policy'] ?? '');

describe('public/_headers', () => {
  it('gilt für alle Pfade und enthält die Sicherheitsheader', () => {
    expect(Object.keys(rules)).toEqual(['/*', '/manifest.webmanifest']);
    for (const name of ['Content-Security-Policy', 'X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Permissions-Policy', 'Cross-Origin-Opener-Policy']) {
      expect(all[name], name).toBeTruthy();
    }
    expect(all['X-Content-Type-Options']).toBe('nosniff');
    expect(all['Referrer-Policy']).toBe('no-referrer');
    expect(all['X-Frame-Options']).toBe('DENY');
    expect(all['Cross-Origin-Opener-Policy']).toBe('same-origin');
  });

  it('die Content Security Policy erlaubt nur die eigene Adresse', () => {
    expect(csp['default-src']).toEqual(["'self'"]);
    for (const name of ['script-src', 'style-src', 'font-src', 'connect-src', 'manifest-src', 'worker-src', 'base-uri', 'form-action']) {
      expect(csp[name], name).toEqual(["'self'"]);
    }
    // Fotos der Shakes (blob:) und eingebettete kleine Bilder (data:), sonst nichts.
    expect(csp['img-src']).toEqual(["'self'", 'data:', 'blob:']);
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
  });

  it('die Content Security Policy kennt weder unsafe-inline noch unsafe-eval noch fremde Quellen', () => {
    const policy = all['Content-Security-Policy']!;
    expect(policy).not.toMatch(/unsafe-inline|unsafe-eval|unsafe-hashes|wasm-unsafe-eval/);
    expect(policy).not.toMatch(/https?:|wss?:|\*/);
    const allowed = new Set(["'self'", "'none'", 'data:', 'blob:']);
    for (const [name, sources] of Object.entries(csp)) {
      for (const source of sources) expect(allowed.has(source), `${name}: ${source}`).toBe(true);
    }
  });

  it('das Manifest hat einen eigenen Block mit dem richtigen Content-Type und nur diesem Header', () => {
    expect(rules['/manifest.webmanifest']).toEqual({ 'Content-Type': 'application/manifest+json' });
    // Der Name stimmt mit der Datei aus dem Build überein (vite.config.ts: manifestFilename ist der Standard).
    expect(viteConfig).not.toMatch(/manifestFilename/);
  });

  it('der Parser liest Pfade, Header und Kommentare', () => {
    expect(parseHeadersFile('# Kommentar\n/*\n  A: b: c\n/x\n  D: e\n')).toEqual({ '/*': { A: 'b: c' }, '/x': { D: 'e' } });
    expect(() => parseHeadersFile('  A: b')).toThrow();
  });
});

describe('index.html', () => {
  it('hat keine Inline-Skripte, keine Inline-Stile und keine Ereignis-Attribute (passt zur Policy)', () => {
    expect(indexHtml).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i);
    expect(indexHtml).not.toMatch(/<style[\s>]/i);
    expect(indexHtml).not.toMatch(/\sstyle\s*=/i);
    expect(indexHtml).not.toMatch(/\son[a-z]+\s*=/i);
  });

  it('lädt nichts von fremden Adressen', () => {
    expect(indexHtml).not.toMatch(/(?:src|href)\s*=\s*["'](?:https?:)?\/\//i);
  });
});

describe('Quelltext der App', () => {
  const sources = import.meta.glob('../src/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

  it('liest den Quelltext', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(30);
  });

  it('enthält keine Adresse im Netz außer dem SVG-Namensraum', () => {
    for (const [file, source] of Object.entries(sources)) {
      const found = [...source.matchAll(/https?:\/\/[^\s'"`)]+/g)].map((match) => match[0]).filter((url) => url !== 'http://www.w3.org/2000/svg');
      expect(found, file).toEqual([]);
    }
  });

  it('stellt Anfragen nur an die eigene Adresse: genau eine, die Versionsdatei des Hosts', () => {
    const calls: string[] = [];
    for (const [file, source] of Object.entries(sources)) {
      for (const line of source.split('\n')) {
        // Kommentare und Beschreibungen zählen nicht.
        if (/^\s*(\/\/|\/?\*)/.test(line)) continue;
        if (/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\b/.test(line)) calls.push(`${file.replace('../', '')}: ${line.trim()}`);
      }
    }
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatch(/^src\/oberflaeche\/aktualisierung\.ts: .*fetch\('\/version\.json'/);
  });
});