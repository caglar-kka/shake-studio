/** Fotos in IndexedDB, je Shake ein Eintrag aus Dateityp und ArrayBuffer. */
import { noPhotos, PHOTO_TYPE, type Photo, type PhotoEntry, type PhotoStore } from '../kern/foto';
import { NAMESPACE } from '../kern/nutzerdaten';
import { isObject } from '../kern/pruefen';

const DATABASE = `${NAMESPACE}fotos`;
const STORE = 'fotos';

/** Nicht Passendes zählt als kein Foto. */
function parsePhoto(value: unknown): Photo | null {
  if (!isObject(value) || value.typ !== PHOTO_TYPE || !(value.daten instanceof ArrayBuffer)) return null;
  return { typ: PHOTO_TYPE, daten: value.daten };
}

export function indexedDbPhotos(factory: IDBFactory | undefined = globalThis.indexedDB): PhotoStore {
  if (!factory) return noPhotos;

  const open = () =>
    new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(DATABASE, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

  /** Fertig ist erst die Transaktion: Ein voller Speicher zeigt sich oft erst beim Abschluss. */
  async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => () => T): Promise<T> {
    const database = await open();
    try {
      return await new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(STORE, mode);
        let result: () => T;
        transaction.oncomplete = () => resolve(result());
        transaction.onabort = () => reject(transaction.error);
        try {
          result = work(transaction.objectStore(STORE));
        } catch (error) {
          transaction.abort();
          reject(error);
        }
      });
    } finally {
      database.close();
    }
  }

  return {
    get: (id) =>
      run('readonly', (store) => {
        const request = store.get(id);
        return () => parsePhoto(request.result);
      }),
    set: (id, photo) =>
      run('readwrite', (store) => {
        store.put({ typ: photo.typ, daten: photo.daten }, id);
        return () => undefined;
      }),
    remove: (id) =>
      run('readwrite', (store) => {
        store.delete(id);
        return () => undefined;
      }),
    keys: () =>
      run('readonly', (store) => {
        const request = store.getAllKeys();
        return () => request.result.map(String);
      }),
    entries: () =>
      run('readonly', (store) => {
        // Beide Abfragen laufen in derselben Transaktion und liefern dieselbe Reihenfolge.
        const keys = store.getAllKeys();
        const values = store.getAll();
        return () =>
          keys.result.flatMap((key, index): PhotoEntry[] => {
            const photo = parsePhoto(values.result[index]);
            return photo ? [[String(key), photo]] : [];
          });
      }),
    replaceAll: (entries) =>
      run('readwrite', (store) => {
        store.clear();
        for (const [id, photo] of entries) store.put({ typ: photo.typ, daten: photo.daten }, id);
        return () => undefined;
      }),
    clear: () =>
      run('readwrite', (store) => {
        store.clear();
        return () => undefined;
      }),
  };
}
