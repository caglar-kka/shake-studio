import { parseGroups } from './allergenfilter';
import type { EuGroup } from './lebensmittel';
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
/** Ebenfalls eigene Einträge, aus demselben Grund. */
export const FILTER_KEY = `${NAMESPACE}allergenfilter`;
export const RECENT_KEY = `${NAMESPACE}zuletzt`;
export const RECENT_MAX = 8;
export const SCHEMA_VERSION = 1;
export const SHAKES_SCHEMA_VERSION = 1;
export const FILTER_SCHEMA_VERSION = 1;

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

/** defekt: Es ist ein Filter gespeichert, aber nicht lesbar. Das muss sichtbar werden. */
export type FilterLoad = { status: 'ok' | 'defekt'; gruppen: EuGroup[] };

export function parseStoredFilter(raw: string | null): FilterLoad {
  if (raw === null) return { status: 'ok', gruppen: [] };
  const broken: FilterLoad = { status: 'defekt', gruppen: [] };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return broken;
  }
  if (!isObject(value) || value.schemaVersion !== FILTER_SCHEMA_VERSION) return broken;
  const gruppen = parseGroups(value.gruppen);
  return gruppen ? { status: 'ok', gruppen } : broken;
}

const serializeFilter = (gruppen: readonly EuGroup[]) =>
  JSON.stringify({ schemaVersion: FILTER_SCHEMA_VERSION, gruppen });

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

  const loadFilter = async (): Promise<FilterLoad> => {
    try {
      return parseStoredFilter(await store.get(FILTER_KEY));
    } catch {
      return { status: 'defekt', gruppen: [] };
    }
  };

  /** Nur eine Bequemlichkeit: Nicht Lesbares zählt als leer. */
  const loadRecent = async (): Promise<string[]> => {
    try {
      const value: unknown = JSON.parse((await store.get(RECENT_KEY)) ?? '[]');
      if (!Array.isArray(value)) return [];
      return value.filter((id): id is string => typeof id === 'string').slice(0, RECENT_MAX);
    } catch {
      return [];
    }
  };

  return {
    load,
    loadShakes,
    loadFilter,
    loadRecent,
    /** Die neue Auswahl ersetzt auch einen nicht lesbaren Eintrag. */
    setFilter: (gruppen: readonly EuGroup[]): Promise<boolean> =>
      enqueue(async () => {
        try {
          await store.set(FILTER_KEY, serializeFilter(gruppen));
          return true;
        } catch {
          return false;
        }
      }),
    addRecent: (id: string): Promise<string[]> =>
      enqueue(async () => {
        const next = [id, ...(await loadRecent()).filter((entry) => entry !== id)].slice(0, RECENT_MAX);
        await store.set(RECENT_KEY, JSON.stringify(next)).catch(() => undefined);
        return next;
      }),
    addShake: (name: string, ingredients: readonly ShakeIngredient[], now = new Date()): Promise<ShakeResult> =>
      enqueue(async () => {
        const current = await loadShakes();
        if (current.status === 'defekt') return { ok: false, reason: 'defekt' };
        if (current.shakes.length >= SHAKES_MAX) return { ok: false, reason: 'voll' };
        const shake: SavedShake = {
          id: `user:${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
          name: cleanName(name) || 'Mein Shake',
          created: now.toISOString(),
          ingredients: ingredients.map(({ foodId, amount, frozen }) => ({ foodId, amount, ...(frozen ? { frozen } : {}) })),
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
    /** Entfernt den Shake auch aus den Favoriten; `data` ist dann der neue Stand. */
    deleteShake: (id: string): Promise<{ ok: true; data?: UserData } | { ok: false; reason: 'defekt' | 'speicher' }> =>
      enqueue(async () => {
        const current = await loadShakes();
        if (current.status === 'defekt') return { ok: false, reason: 'defekt' };
        try {
          await store.set(SHAKES_KEY, serializeShakes(current.shakes.filter((shake) => shake.id !== id)));
        } catch {
          return { ok: false, reason: 'speicher' };
        }
        const user = await load();
        if (user.status === 'defekt' || !user.data.favorites.includes(id)) return { ok: true };
        const data = { ...user.data, favorites: user.data.favorites.filter((entry) => entry !== id) };
        try {
          await store.set(DATA_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...data }));
        } catch {
          // Der Shake ist gelöscht; ein übrig gebliebener Favorit wird nirgends angezeigt.
          return { ok: true };
        }
        return { ok: true, data };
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
     * Ersetzt Favoriten und Name durch den Stand einer Sicherung, ebenso Shakes und
     * Allergenfilter, wenn sie welche enthält. Was eine ältere Sicherung nicht kennt, bleibt.
     */
    restore: (
      backup: Pick<UserData, 'favorites' | 'name'> & { shakes?: SavedShake[]; allergenfilter?: EuGroup[] },
    ): Promise<SaveResult> =>
      enqueue(async () => {
        if ((await load()).status === 'defekt') return { ok: false, reason: 'defekt' };
        if (backup.shakes && (await loadShakes()).status === 'defekt') return { ok: false, reason: 'defekt' };
        const data: UserData = { favorites: [...backup.favorites], name: cleanName(backup.name), welcomed: true };
        const writes: [string, string][] = [
          ...(backup.shakes ? [[SHAKES_KEY, serializeShakes(backup.shakes)] as [string, string]] : []),
          ...(backup.allergenfilter ? [[FILTER_KEY, serializeFilter(backup.allergenfilter)] as [string, string]] : []),
          [DATA_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...data })],
        ];
        const written: [string, string | null][] = [];
        try {
          for (const [key, value] of writes) {
            const previous = await store.get(key);
            await store.set(key, value);
            written.push([key, previous]);
          }
        } catch {
          // Ganz oder gar nicht: schon ersetzte Einträge zurückschreiben.
          for (const [key, previous] of written) {
            await (previous === null ? store.remove(key) : store.set(key, previous)).catch(() => undefined);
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
