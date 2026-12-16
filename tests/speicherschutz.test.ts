import { describe, expect, it, vi } from 'vitest';
import { requestPersistence } from '../src/oberflaeche/speicherschutz';

describe('Dauerhafter Speicher', () => {
  it('fragt an und gibt die Antwort weiter', async () => {
    for (const answer of [true, false]) {
      const persist = vi.fn(async () => answer);
      expect(await requestPersistence({ persist })).toBe(answer);
      expect(persist).toHaveBeenCalledOnce();
    }
  });

  it('kommt ohne Unterstützung aus', async () => {
    expect(await requestPersistence(undefined)).toBe(false);
    expect(await requestPersistence({})).toBe(false);
  });

  it('fängt Fehler ab, sofort geworfen oder als abgelehntes Versprechen', async () => {
    const throws = () => {
      throw new Error('SecurityError');
    };
    expect(await requestPersistence({ persist: throws })).toBe(false);
    expect(await requestPersistence({ persist: () => Promise.reject(new TypeError()) })).toBe(false);
  });
});
