/**
 * Zustand der Installation. Gemerkt wird nur, was der Browser mit beforeinstallprompt anbietet.
 * Fehlt das Ereignis, heißt das weder „nicht installierbar“ noch „schon installiert“: Dann gilt die Anleitung zum Gerät.
 */

/** Das Ereignis der Chromium-Browser; das iPhone, Safari und Firefox kennen es nicht. */
export interface PromptEvent {
  prompt(): Promise<unknown>;
  userChoice?: Promise<{ outcome: string }>;
}

/** angenommen: Die Installation läuft. abgebrochen: Die Person hat den Dialog geschlossen, alles bleibt wie es war. nicht-moeglich: Der Browser öffnet den Dialog nicht (noch einmal). */
export type PromptResult = 'angenommen' | 'abgebrochen' | 'nicht-moeglich';

export interface InstallState {
  /** Der Browser hat die Installation angeboten und der Knopf gilt. */
  available(): boolean;
  offer(event: PromptEvent): void;
  /** Die App wurde installiert (appinstalled). */
  installed(): void;
  /** Öffnet den Dialog des Browsers. Wirft nie; Abbruch ist kein Fehler. */
  run(): Promise<PromptResult>;
  onChange(listener: () => void): void;
}

export function createInstallState(): InstallState {
  let event: PromptEvent | null = null;
  const listeners: (() => void)[] = [];
  const changed = () => listeners.forEach((listener) => listener());
  return {
    available: () => event !== null,
    offer(next) {
      event = next;
      changed();
    },
    installed() {
      event = null;
      changed();
    },
    async run() {
      const current = event;
      if (!current) return 'nicht-moeglich';
      try {
        await current.prompt();
        const choice = await current.userChoice;
        if (choice?.outcome === 'dismissed') return 'abgebrochen';
        event = null;
        changed();
        return 'angenommen';
      } catch {
        // Meist: Das Ereignis lässt nur einen Versuch zu. Der Knopf bleibt, die Anleitung gilt weiter.
        return 'nicht-moeglich';
      }
    },
    onChange: (listener) => void listeners.push(listener),
  };
}

/** Was die Ansicht zeigt: in der installierten App nur den Satz, sonst die Anleitung (mit dem Knopf, wenn der Browser ihn anbietet). */
export function installOffer(standalone: boolean, available: boolean): 'schon' | 'knopf-und-anleitung' | 'anleitung' {
  if (standalone) return 'schon';
  return available ? 'knopf-und-anleitung' : 'anleitung';
}
