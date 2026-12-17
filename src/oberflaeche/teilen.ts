/**
 * „Teilen“: Erst eine Vorschau mit genau dem Text, der geteilt wird, dann Teilen (Teilen-Menü des
 * Geräts), Kopieren oder Abbrechen. Gesendet wird nur dieser Text; es gibt keine Anfrage ins Internet.
 */
import { el, icon } from './dom';
import { t, type TextKey } from './texte';

export interface ShareEnv {
  share?: (data: { title: string; text: string }) => Promise<void>;
  canShare?: (data: { title: string; text: string }) => boolean;
  writeText?: (text: string) => Promise<void>;
}

export type ShareResult = 'geteilt' | 'abgebrochen' | 'fehler';

export function browserEnv(): ShareEnv {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  return {
    ...(nav && typeof nav.share === 'function'
      ? { share: (data) => nav.share(data), ...(typeof nav.canShare === 'function' ? { canShare: (data: { title: string; text: string }) => nav.canShare(data) } : {}) }
      : {}),
    ...(nav?.clipboard && typeof nav.clipboard.writeText === 'function' ? { writeText: (text: string) => nav.clipboard.writeText(text) } : {}),
  };
}

/** Nur wenn das Gerät genau diesen Text annimmt. Ohne Teilen-Funktion gibt es nur Kopieren. */
export function canShareText(env: ShareEnv, title: string, text: string): boolean {
  if (!env.share) return false;
  try {
    return env.canShare ? env.canShare({ title, text }) : true;
  } catch {
    return false;
  }
}

export async function shareTextVia(env: ShareEnv, title: string, text: string): Promise<ShareResult> {
  if (!canShareText(env, title, text) || !env.share) return 'fehler';
  try {
    await env.share({ title, text });
    return 'geteilt';
  } catch (error) {
    // Menü geschlossen: keine Fehlermeldung.
    return error instanceof Error && error.name === 'AbortError' ? 'abgebrochen' : 'fehler';
  }
}

/** Zwischenablage; sonst, wenn möglich, über das markierte Textfeld. true: kopiert. */
export async function copyTextVia(env: ShareEnv, text: string, field?: HTMLTextAreaElement): Promise<boolean> {
  if (env.writeText) {
    try {
      await env.writeText(text);
      return true;
    } catch {
      // weiter mit dem Rückweg
    }
  }
  if (!field || typeof document.execCommand !== 'function') return false;
  field.focus();
  field.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  }
}

/** Öffnet die Vorschau mit genau dem Text, der danach geteilt oder kopiert wird. */
export function openShareDialog(title: string, text: string, env: ShareEnv = browserEnv(), opener?: HTMLElement): void {
  const field = el('textarea', {
    class: 'field__input teilen-text',
    id: 'teilen-text',
    readonly: '',
    rows: '12',
    'aria-label': t('teilen.feld'),
  });
  field.value = text;
  const message = el('p', { role: 'status', class: 'muted', 'data-teilen-meldung': '' });
  const say = (key: TextKey | null) => (message.textContent = key ? t(key) : '');

  const buttons: HTMLElement[] = [];
  if (canShareText(env, title, text)) {
    const send = el('button', { class: 'btn btn--primary btn--block', type: 'button', 'data-teilen-senden': '' }, icon('share'), t('teilen.senden'));
    send.addEventListener('click', () => {
      say(null);
      void shareTextVia(env, title, text).then((result) => {
        if (result === 'geteilt') dialog.close();
        else if (result === 'fehler') say('teilen.fehler.teilen');
      });
    });
    buttons.push(send);
  }
  const copy = el('button', { class: `btn ${buttons.length > 0 ? 'btn--secondary' : 'btn--primary'} btn--block`, type: 'button', 'data-teilen-kopieren': '' }, t('teilen.kopieren'));
  copy.addEventListener('click', () => {
    say(null);
    void copyTextVia(env, text, field).then((done) => say(done ? 'teilen.kopiert' : 'teilen.fehler.kopieren'));
  });
  const cancel = el('button', { class: 'btn btn--ghost btn--block', type: 'button', 'data-teilen-abbrechen': '' }, t('teilen.abbrechen'));
  cancel.addEventListener('click', () => dialog.close());

  const heading = el('h2', { id: 'teilen-titel', tabindex: '-1' }, t('teilen.titel'));
  const dialog = el(
    'dialog',
    { class: 'dialog teilen-dialog', 'aria-labelledby': 'teilen-titel', 'data-teilen': '' },
    heading,
    el('p', { class: 'muted' }, t('teilen.hinweis')),
    field,
    message,
    el('div', { class: 'stack' }, ...buttons, copy, cancel),
  );
  document.body.append(dialog);
  dialog.addEventListener('close', () => {
    dialog.remove();
    opener?.focus();
  });
  dialog.showModal();
  // Der Anfang der Vorschau soll zu sehen sein, nicht ihr Ende.
  heading.focus();
  field.scrollTop = 0;
}

/** Der Knopf „Teilen“; der Text entsteht erst beim Klick, damit er zur aktuellen Auswahl passt. */
export function shareButton(title: () => string, text: () => string): HTMLButtonElement {
  const button = el('button', { class: 'btn btn--secondary btn--block', type: 'button', 'data-teilen-knopf': '' }, icon('share'), t('teilen.knopf'));
  button.addEventListener('click', () => openShareDialog(title(), text(), browserEnv(), button));
  return button;
}
