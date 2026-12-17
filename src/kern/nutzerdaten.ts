import { parseGroups } from './allergenfilter';
import { checkCustomInput, CUSTOM_ID_PREFIX, CUSTOM_MAX, parseCustomFoods, type CustomFood, type CustomInput } from './eigene-zutaten';
import { parseDraft, serializeDraft, type DraftState } from './entwurf';
import { noPhotos, type Photo, type PhotoEntry, type PhotoStore } from './foto';
import type { EuGroup, Food } from './lebensmittel';
import { cleanName } from './name';
import { isObject } from './pruefen';
import { parseShakes, SHAKES_MAX, type SavedShake, type ShakeIngredient } from './shakes';
import { addPref, emptyPrefs, parsePrefs, removePref, type PrefList, type Prefs } from './vorlieben';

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
export const DRAFT_KEY = `${NAMESPACE}entwurf`;
/** Eigene Zutaten: ebenfalls ein eigener Eintrag; die bisherigen Einträge bleiben unverändert. */
export const CUSTOM_KEY = `${NAMESPACE}eigene-zutaten`;
export const CUSTOM_SCHEMA_VERSION = 1;
/** Geschmacksvorlieben für die Shake-Ideen: ebenfalls ein eigener Eintrag. */
export const PREFS_KEY = `${NAMESPACE}vorlieben`;
export const PREFS_SCHEMA_VERSION = 1;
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

/** foto: Die Fotos ließen sich nicht speichern; es wurde nichts geändert. */
export type SaveResult = { ok: true; data: UserData } | { ok: false; reason: 'defekt' | 'speicher' | 'platz' | 'foto' };

/** platz: Der Speicher ist voll (QuotaExceededError). speicher: jeder andere Fehler beim Schreiben. */
export type PhotoResult = { ok: true } | { ok: false; reason: 'defekt' | 'speicher' | 'platz' | 'fehlt' };

/** `photoLeft`: Der Shake ist gelöscht, sein Foto ließ sich noch nicht entfernen. */
export type DeleteShakeResult =
  | { ok: true; data?: UserData; photoLeft?: true }
  | { ok: false; reason: 'defekt' | 'speicher' | 'platz' };

/** Der Browser meldet, dass der Speicher voll ist (Firefox älter: NS_ERROR_DOM_QUOTA_REACHED). */
export function isStorageFull(error: unknown): boolean {
  const name = typeof error === 'object' && error !== null && 'name' in error ? (error as { name: unknown }).name : null;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED';
}

/** Der Grund, warum ein Schreiben scheiterte: voller Speicher oder ein anderer Fehler. */
const writeFailure = (error: unknown): { ok: false; reason: 'platz' | 'speicher' } => ({
  ok: false,
  reason: isStorageFull(error) ? 'platz' : 'speicher',
});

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
  | { ok: false; reason: 'defekt' | 'speicher' | 'platz' | 'voll' };

export type UpdateResult =
  | { ok: true; shake: SavedShake }
  /** fehlt: gelöscht. geaendert: seit dem Laden anders gespeichert; nichts überschrieben. */
  | { ok: false; reason: 'defekt' | 'speicher' | 'platz' | 'fehlt' | 'geaendert' };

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

export type CustomsLoad = { status: 'ok' | 'defekt'; customs: CustomFood[] };

export type CustomResult =
  | { ok: true; custom: CustomFood }
  /** ungueltig: Die Eingabe stimmt nicht. fehlt: gelöscht. voll: Höchstzahl erreicht. */
  | { ok: false; reason: 'defekt' | 'speicher' | 'platz' | 'voll' | 'ungueltig' | 'fehlt' };

export function parseStoredCustoms(raw: string | null): CustomsLoad {
  if (raw === null) return { status: 'ok', customs: [] };
  const broken: CustomsLoad = { status: 'defekt', customs: [] };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return broken;
  }
  if (!isObject(value) || value.schemaVersion !== CUSTOM_SCHEMA_VERSION) return broken;
  const customs = parseCustomFoods(value.zutaten);
  return customs ? { status: 'ok', customs } : broken;
}

const serializeCustoms = (customs: readonly CustomFood[]) =>
  JSON.stringify({ schemaVersion: CUSTOM_SCHEMA_VERSION, zutaten: customs });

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

/** defekt: Es ist etwas gespeichert, aber nicht lesbar. Dann gibt es keine Ideen, statt Vorlieben still zu übergehen. */
export type PrefsLoad = { status: 'ok' | 'defekt'; prefs: Prefs };

export type PrefsResult =
  | { ok: true; prefs: Prefs }
  | { ok: false; reason: 'defekt' | 'speicher' | 'platz' | 'andere' | 'voll' };

export function parseStoredPrefs(raw: string | null): PrefsLoad {
  if (raw === null) return { status: 'ok', prefs: emptyPrefs() };
  const broken: PrefsLoad = { status: 'defekt', prefs: emptyPrefs() };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return broken;
  }
  if (!isObject(value) || value.schemaVersion !== PREFS_SCHEMA_VERSION) return broken;
  if (Object.keys(value).sort().join() !== 'magich,nichtVorschlagen,schemaVersion') return broken;
  const prefs = parsePrefs({ magich: value.magich, nichtVorschlagen: value.nichtVorschlagen });
  return prefs ? { status: 'ok', prefs } : broken;
}

const serializePrefs = (prefs: Prefs) => JSON.stringify({ schemaVersion: PREFS_SCHEMA_VERSION, magich: prefs.magich, nichtVorschlagen: prefs.nichtVorschlagen });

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

export function createUserStore(store: KeyValueStore, photos: PhotoStore = noPhotos) {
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
      } catch (error) {
        return writeFailure(error);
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

  const loadCustoms = async (): Promise<CustomsLoad> => {
    try {
      return parseStoredCustoms(await store.get(CUSTOM_KEY));
    } catch {
      return { status: 'defekt', customs: [] };
    }
  };

  /** Schreibt die Liste nur, wenn sie beim nächsten Lesen wieder gültig wäre; sonst der Grund des Scheiterns. */
  const writeCustoms = async (customs: CustomFood[]): Promise<null | 'speicher' | 'platz'> => {
    if (!parseCustomFoods(customs)) return 'speicher';
    try {
      await store.set(CUSTOM_KEY, serializeCustoms(customs));
      return null;
    } catch (error) {
      return writeFailure(error).reason;
    }
  };

  const loadFilter = async (): Promise<FilterLoad> => {
    try {
      return parseStoredFilter(await store.get(FILTER_KEY));
    } catch {
      return { status: 'defekt', gruppen: [] };
    }
  };

  const loadPrefs = async (): Promise<PrefsLoad> => {
    try {
      return parseStoredPrefs(await store.get(PREFS_KEY));
    } catch {
      return { status: 'defekt', prefs: emptyPrefs() };
    }
  };

  /** Liest vor jedem Schreiben neu; Nicht-Lesbares bleibt unangetastet, bis die Person es zurücksetzt. */
  const changePrefs = (apply: (prefs: Prefs) => PrefsResult): Promise<PrefsResult> =>
    enqueue(async () => {
      const current = await loadPrefs();
      if (current.status === 'defekt') return { ok: false, reason: 'defekt' };
      const result = apply(current.prefs);
      if (!result.ok) return result;
      try {
        await store.set(PREFS_KEY, serializePrefs(result.prefs));
      } catch (error) {
        return writeFailure(error);
      }
      return result;
    });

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

  /** Entfernt Fotos ohne Shake. Bei nicht lesbaren Shakes bleibt alles stehen. */
  const prunePhotos = async (): Promise<void> => {
    try {
      // Erst die Fotos auflisten: Jedes davon gehört zu einem schon gespeicherten Shake.
      const keys = await photos.keys();
      const current = await loadShakes();
      if (current.status === 'defekt') return;
      for (const key of keys) {
        if (!current.shakes.some((shake) => shake.id === key)) await photos.remove(key);
      }
    } catch {
      // Beim nächsten Start noch einmal.
    }
  };

  const removeOwn = async (id: string): Promise<{ photoLeft?: true }> => {
    try {
      await photos.remove(id);
      return {};
    } catch {
      return { photoLeft: true };
    }
  };

  return {
    load,
    loadShakes,
    loadCustoms,
    /** Legt eine eigene Zutat an. Dass die Person es ausdrücklich will, klärt die Ansicht davor. */
    addCustom: (input: CustomInput, now = new Date()): Promise<CustomResult> =>
      enqueue(async () => {
        const checked = checkCustomInput(input);
        if (!checked.ok) return { ok: false, reason: 'ungueltig' };
        const current = await loadCustoms();
        if (current.status === 'defekt') return { ok: false, reason: 'defekt' };
        if (current.customs.length >= CUSTOM_MAX) return { ok: false, reason: 'voll' };
        const custom: CustomFood = {
          id: `${CUSTOM_ID_PREFIX}${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
          created: now.toISOString(),
          ...checked.value,
        };
        const failed = await writeCustoms([...current.customs, custom]);
        return failed ? { ok: false, reason: failed } : { ok: true, custom };
      }),
    /** Ändert Name, Einheit, Allergene und Werte; ID und Zeitpunkt bleiben, damit Shakes die Zutat behalten. */
    updateCustom: (id: string, input: CustomInput): Promise<CustomResult> =>
      enqueue(async () => {
        const checked = checkCustomInput(input);
        if (!checked.ok) return { ok: false, reason: 'ungueltig' };
        const current = await loadCustoms();
        if (current.status === 'defekt') return { ok: false, reason: 'defekt' };
        const stored = current.customs.find((entry) => entry.id === id);
        if (!stored) return { ok: false, reason: 'fehlt' };
        const custom: CustomFood = { ...stored, ...checked.value };
        const next = current.customs.map((entry) => (entry === stored ? custom : entry));
        const failed = await writeCustoms(next);
        return failed ? { ok: false, reason: failed } : { ok: true, custom };
      }),
    /**
     * Entfernt nur die Zutat. Gespeicherte Shakes werden nie angefasst; sie führen die Zutat
     * danach als unbekannt.
     */
    deleteCustom: (id: string): Promise<{ ok: true } | { ok: false; reason: 'defekt' | 'speicher' | 'platz' | 'fehlt' }> =>
      enqueue(async () => {
        const current = await loadCustoms();
        if (current.status === 'defekt') return { ok: false, reason: 'defekt' };
        if (!current.customs.some((entry) => entry.id === id)) return { ok: false, reason: 'fehlt' };
        const failed = await writeCustoms(current.customs.filter((entry) => entry.id !== id));
        return failed ? { ok: false, reason: failed } : { ok: true };
      }),
    cleanupPhotos: (): Promise<void> => enqueue(prunePhotos),
    /** Nur zu einem vorhandenen Shake; er selbst wird dabei nicht angefasst. */
    savePhoto: (id: string, photo: Photo): Promise<PhotoResult> =>
      enqueue(async () => {
        const current = await loadShakes();
        if (current.status === 'defekt') return { ok: false, reason: 'defekt' };
        if (!current.shakes.some((shake) => shake.id === id)) return { ok: false, reason: 'fehlt' };
        try {
          await photos.set(id, photo);
        } catch (error) {
          return writeFailure(error);
        }
        return { ok: true };
      }),
    deletePhoto: (id: string): Promise<boolean> => enqueue(async () => !(await removeOwn(id)).photoLeft),
    loadFilter,
    loadPrefs,
    /** Nimmt die Zutat in eine Liste auf; steht sie in der anderen, wird nichts verschoben. */
    addPref: (list: PrefList, id: string): Promise<PrefsResult> =>
      changePrefs((prefs) => {
        const change = addPref(prefs, list, id);
        return change.ok ? { ok: true, prefs: change.prefs } : change;
      }),
    removePref: (list: PrefList, id: string): Promise<PrefsResult> => changePrefs((prefs) => ({ ok: true, prefs: removePref(prefs, list, id) })),
    /** „Alles zurücksetzen“: entfernt auch einen nicht lesbaren Eintrag. */
    resetPrefs: (): Promise<boolean> =>
      enqueue(async () => {
        try {
          await store.remove(PREFS_KEY);
          return true;
        } catch {
          return false;
        }
      }),
    loadRecent,
    loadDraft: async (foods: readonly Food[]): Promise<DraftState | null> => {
      try {
        return parseDraft(await store.get(DRAFT_KEY), foods);
      } catch {
        return null;
      }
    },
    /** Ohne Zutat im Mixer wird der Zwischenstand entfernt. */
    saveDraft: (draft: DraftState): Promise<boolean> => {
      // Sofort festhalten: Der Entwurf ändert sich weiter, während diese Änderung wartet.
      const value = serializeDraft(draft);
      return enqueue(async () => {
        try {
          await (value === null ? store.remove(DRAFT_KEY) : store.set(DRAFT_KEY, value));
          return true;
        } catch {
          return false;
        }
      });
    },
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
        } catch (error) {
          return writeFailure(error);
        }
        return { ok: true, shake };
      }),
    /**
     * Ersetzt Name und Zutaten eines Shakes. ID und Zeitpunkt bleiben, damit auch Foto und
     * Favorit. `expected`: der Stand beim Laden.
     */
    updateShake: (expected: SavedShake, name: string, ingredients: readonly ShakeIngredient[]): Promise<UpdateResult> =>
      enqueue(async () => {
        const current = await loadShakes();
        if (current.status === 'defekt') return { ok: false, reason: 'defekt' };
        const stored = current.shakes.find((entry) => entry.id === expected.id);
        if (!stored) return { ok: false, reason: 'fehlt' };
        if (JSON.stringify(stored) !== JSON.stringify(expected)) return { ok: false, reason: 'geaendert' };
        const shake: SavedShake = {
          ...stored,
          name: cleanName(name) || stored.name,
          ingredients: ingredients.map(({ foodId, amount, frozen }) => ({ foodId, amount, ...(frozen ? { frozen } : {}) })),
        };
        if (!parseShakes([shake])) return { ok: false, reason: 'speicher' };
        try {
          await store.set(SHAKES_KEY, serializeShakes(current.shakes.map((entry) => (entry === stored ? shake : entry))));
        } catch (error) {
          return writeFailure(error);
        }
        return { ok: true, shake };
      }),
    /** Entfernt den Shake samt Foto, auch aus den Favoriten; `data` ist dann der neue Stand. */
    deleteShake: (id: string): Promise<DeleteShakeResult> =>
      enqueue(async () => {
        const current = await loadShakes();
        if (current.status === 'defekt') return { ok: false, reason: 'defekt' };
        try {
          await store.set(SHAKES_KEY, serializeShakes(current.shakes.filter((shake) => shake.id !== id)));
        } catch (error) {
          return writeFailure(error);
        }
        const left = await removeOwn(id);
        const user = await load();
        if (user.status === 'defekt' || !user.data.favorites.includes(id)) return { ok: true, ...left };
        const data = { ...user.data, favorites: user.data.favorites.filter((entry) => entry !== id) };
        try {
          await store.set(DATA_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...data }));
        } catch {
          // Der Shake ist gelöscht; ein übrig gebliebener Favorit wird nirgends angezeigt.
          return { ok: true, ...left };
        }
        return { ok: true, data, ...left };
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
     * Ersetzt Favoriten und Name durch den Stand einer Sicherung, ebenso Shakes, Allergenfilter
     * und eigene Zutaten, wenn sie welche enthält. Was eine ältere Sicherung nicht kennt, bleibt;
     * Fotos aber nur bei Shakes, die es danach noch gibt.
     */
    restore: (
      backup: Pick<UserData, 'favorites' | 'name'> & {
        shakes?: SavedShake[];
        allergenfilter?: EuGroup[];
        fotos?: PhotoEntry[];
        eigeneZutaten?: CustomFood[];
        vorlieben?: Prefs;
      },
    ): Promise<SaveResult> =>
      enqueue(async () => {
        if ((await load()).status === 'defekt') return { ok: false, reason: 'defekt' };
        if (backup.shakes && (await loadShakes()).status === 'defekt') return { ok: false, reason: 'defekt' };
        if (backup.eigeneZutaten && (await loadCustoms()).status === 'defekt') return { ok: false, reason: 'defekt' };
        const data: UserData = { favorites: [...backup.favorites], name: cleanName(backup.name), welcomed: true };
        const writes: [string, string][] = [
          ...(backup.shakes ? [[SHAKES_KEY, serializeShakes(backup.shakes)] as [string, string]] : []),
          ...(backup.eigeneZutaten ? [[CUSTOM_KEY, serializeCustoms(backup.eigeneZutaten)] as [string, string]] : []),
          // Ersetzt auch einen nicht lesbaren Eintrag, wie beim Allergenfilter.
          ...(backup.vorlieben ? [[PREFS_KEY, serializePrefs(backup.vorlieben)] as [string, string]] : []),
          ...(backup.allergenfilter ? [[FILTER_KEY, serializeFilter(backup.allergenfilter)] as [string, string]] : []),
          [DATA_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...data })],
        ];
        // Die Fotos zuerst: Sie brauchen den meisten Platz und werden in einem Schritt ersetzt.
        let previousPhotos: PhotoEntry[] | null = null;
        if (backup.fotos) {
          try {
            const before = await photos.entries();
            await photos.replaceAll(backup.fotos);
            previousPhotos = before;
          } catch {
            // Ohne Fotos in der Sicherung darf ein defekter Fotospeicher nicht alles aufhalten.
            if (backup.fotos.length > 0) return { ok: false, reason: 'foto' };
          }
        }
        const written: [string, string | null][] = [];
        try {
          for (const [key, value] of writes) {
            const previous = await store.get(key);
            await store.set(key, value);
            written.push([key, previous]);
          }
        } catch (error) {
          // Ganz oder gar nicht: schon ersetzte Einträge zurückschreiben.
          for (const [key, previous] of written) {
            await (previous === null ? store.remove(key) : store.set(key, previous)).catch(() => undefined);
          }
          if (previousPhotos) await photos.replaceAll(previousPhotos).catch(() => undefined);
          return writeFailure(error);
        }
        if (backup.shakes && !backup.fotos) await prunePhotos();
        return { ok: true, data };
      }),
    /** true, wenn alle Einträge und Fotos dieser App entfernt sind. Fremde Einträge bleiben. */
    deleteAll: (): Promise<boolean> =>
      enqueue(async () => {
        // Beides versuchen: Ein Fehler hier darf das andere nicht stehen lassen.
        let done = true;
        try {
          await photos.clear();
        } catch {
          done = false;
        }
        try {
          for (const key of await store.keys()) {
            if (key.startsWith(NAMESPACE)) await store.remove(key);
          }
        } catch {
          done = false;
        }
        return done;
      }),
  };
}
