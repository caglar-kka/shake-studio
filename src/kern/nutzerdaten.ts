import { cleanName } from './name';
import { isObject } from './pruefen';
import { parseShakes, SHAKES_MAX, type SavedShake, type ShakeIngredient } from './shakes';

export { cleanName, NAME_MAX } from './name';

/** Alle Einträge dieser App beginnen damit. Löschen erfasst genau diesen Namensraum. */
export const NAMESPACE = 'shake-studio:';
export const DATA_KEY = `${NAMESPACE}daten`;
/**
 * Eigener Eintrag: Eine ältere App-Version lässt ihn beim Zurücksetzen auf sie unangetastet,
 * statt ihn beim nächsten Speichern der übrigen Daten zu verlieren.
 */
export const SHAKES_KEY = `${NAMESPACE}shakes`;
export const SCHEMA_VERSION = 1;
export const SHAKES_SCHEMA_VERSION = 1;

/** Asynchron, damit der Speicher später ohne Umbau ausgetauscht werden kann. */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
  keys(): Promise<string[]>;
}

export interface UserData {
  favorites: string[];
  name: string;
  /** Erster Start wurde abgeschlossen oder übersprungen. */
  welcomed: boolean;
}

export type LoadResult =
  | { status: 'ok'; data: UserData }
  /** Nicht lesbar: Standardwerte anzeigen, nichts überschreiben. */
  | { status: 'defekt'; data: UserData };

export type SaveResult = { ok: true; data: UserData } | { ok: false; reason: 'defekt' | 'speicher' };

export const defaultData = (): UserData => ({ favorites: [], name: '', welcomed: false });

/** Zugriff erst beim Aufruf: schon das Lesen von window.localStorage kann werfen. */
export function localStorageStore(storage: () => Storage): KeyValueStore {
  return {
    get: async (key) => storage().getItem(key),
    set: async (key, value) => storage().setItem(key, value),
    remove: async (key) => storage().removeItem(key),
    keys: async () => {
      const target = storage();
      return Array.from({ length: target.length }, (_, index) => target.key(index) ?? '');
    },
  };
}

export type ShakesLoad = { status: 'ok' | 'defekt'; shakes: SavedShake[] };

export type ShakeResult =
  | { ok: true; shake: SavedShake }
  /** voll: Höchstzahl gespeicherter Shakes erreicht. */
  | { ok: false; reason: 'defekt' | 'speicher' | 'voll' };

export function parseStoredShakes(raw: string | null): ShakesLoad {
  if (raw === null) return { status: 'ok', shakes: [] };
  const broken: ShakesLoad = { status: 'defekt', shakes: [] };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return broken;
  }
  if (!isObject(value) || value.schemaVersion !== SHAKES_SCHEMA_VERSION) return broken;
  const shakes = parseShakes(value.shakes);
  return shakes ? { status: 'ok', shakes } : broken;
}

const serializeShakes = (shakes: readonly SavedShake[]) =>
  JSON.stringify({ schemaVersion: SHAKES_SCHEMA_VERSION, shakes });

export function parseUserData(raw: string | null): LoadResult {
  if (raw === null) return { status: 'ok', data: defaultData() };
  const broken: LoadResult = { status: 'defekt', data: defaultData() };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return broken;
  }
  if (!isObject(value) || value.schemaVersion !== SCHEMA_VERSION) return broken;
  const { favorites, name, welcomed } = value;
  if (!Array.isArray(favorites) || !favorites.every((id): id is string => typeof id === 'string')) return broken;
  if (typeof name !== 'string' || typeof welcomed !== 'boolean') return broken;
  return { status: 'ok', data: { favorites: [...new Set(favorites)], name: cleanName(name), welcomed } };
}

export function createUserStore(store: KeyValueStore) {
  // Änderungen laufen nacheinander, damit keine die andere überholt.
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const next = queue.then(task);
    queue = next.catch(() => undefined);
    return next;
  };

  const load = async (): Promise<LoadResult> => {
    try {
      return parseUserData(await store.get(DATA_KEY));
    } catch {
      return { status: 'defekt', data: defaultData() };
    }
  };

  /** Liest vor jedem Schreiben neu; nicht lesbare Daten bleiben unangetastet. */
  const change = (apply: (data: UserData) => UserData): Promise<SaveResult> =>
    enqueue(async () => {
      const current = await load();
      if (current.status === 'defekt') return { ok: false, reason: 'defekt' };
      const data = apply(current.data);
      try {
        await store.set(DATA_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...data }));
      } catch {
        return { ok: false, reason: 'speicher' };
      }
      return { ok: true, data };
    });

  const loadShakes = async (): Promise<ShakesLoad> => {
    try {
      return parseStoredShakes(await store.get(SHAKES_KEY));
    } catch {
      return { status: 'defekt', shakes: [] };
    }
  };

  return {
    load,
    loadShakes,
    addShake: (name: string, ingredients: readonly ShakeIngredient[], now = new Date()): Promise<ShakeResult> =>
      enqueue(async () => {
        const current = await loadShakes();
        if (current.status === 'defekt') return { ok: false, reason: 'defekt' };
        if (current.shakes.length >= SHAKES_MAX) return { ok: false, reason: 'voll' };
        const shake: SavedShake = {
          id: `user:${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
          name: cleanName(name) || 'Mein Shake',
          created: now.toISOString(),
          ingredients: ingredients.map(({ foodId, amount }) => ({ foodId, amount })),
        };
        // Nie etwas schreiben, das beim nächsten Lesen als defekt gelten würde.
        if (!parseShakes([shake])) return { ok: false, reason: 'speicher' };
        try {
          await store.set(SHAKES_KEY, serializeShakes([...current.shakes, shake]));
        } catch {
          return { ok: false, reason: 'speicher' };
        }
        return { ok: true, shake };
      }),
    deleteShake: (id: string): Promise<{ ok: true } | { ok: false; reason: 'defekt' | 'speicher' }> =>
      enqueue(async () => {
        const current = await loadShakes();
        if (current.status === 'defekt') return { ok: false, reason: 'defekt' };
        try {
          await store.set(SHAKES_KEY, serializeShakes(current.shakes.filter((shake) => shake.id !== id)));
        } catch {
          return { ok: false, reason: 'speicher' };
        }
        return { ok: true };
      }),
    toggleFavorite: (id: string) =>
      change((data) => ({
        ...data,
        favorites: data.favorites.includes(id)
          ? data.favorites.filter((entry) => entry !== id)
          : [...data.favorites, id],
      })),
    setName: (name: string) => change((data) => ({ ...data, name: cleanName(name) })),
    finishWelcome: (name: string) => change((data) => ({ ...data, name: cleanName(name), welcomed: true })),
    /**
     * Ersetzt Favoriten und Name durch den Stand einer Sicherung, ebenso die Shakes, wenn sie
     * welche enthält. Ältere Sicherungen kennen keine Shakes; dann bleiben die vorhandenen.
     */
    restore: (backup: Pick<UserData, 'favorites' | 'name'> & { shakes?: SavedShake[] }): Promise<SaveResult> =>
      enqueue(async () => {
        if ((await load()).status === 'defekt') return { ok: false, reason: 'defekt' };
        if (backup.shakes && (await loadShakes()).status === 'defekt') return { ok: false, reason: 'defekt' };
        const data: UserData = { favorites: [...backup.favorites], name: cleanName(backup.name), welcomed: true };
        let previous: string | null = null;
        let replaced = false;
        try {
          if (backup.shakes) {
            previous = await store.get(SHAKES_KEY);
            await store.set(SHAKES_KEY, serializeShakes(backup.shakes));
            replaced = true;
          }
          await store.set(DATA_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...data }));
        } catch {
          // Ganz oder gar nicht: die schon ersetzten Shakes zurückschreiben.
          if (replaced) {
            await (previous === null ? store.remove(SHAKES_KEY) : store.set(SHAKES_KEY, previous)).catch(() => undefined);
          }
          return { ok: false, reason: 'speicher' };
        }
        return { ok: true, data };
      }),
    /** true, wenn alle Einträge dieser App entfernt sind. Fremde Einträge bleiben. */
    deleteAll: (): Promise<boolean> =>
      enqueue(async () => {
        try {
          for (const key of await store.keys()) {
            if (key.startsWith(NAMESPACE)) await store.remove(key);
          }
          return true;
        } catch {
          return false;
        }
      }),
  };
}
