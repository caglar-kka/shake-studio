/**
 * Bittet den Browser, die gespeicherten Daten nicht von sich aus zu räumen.
 * Nur eine Bitte: false bei Ablehnung, Fehler oder fehlender Unterstützung.
 */
export async function requestPersistence(storage: Partial<Pick<StorageManager, 'persist'>> | undefined): Promise<boolean> {
  try {
    return (await storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
