import { el, icon, type IconName } from './dom';
import { t, type TextKey } from './texte';

export type Platform = 'ios' | 'android';

/** Nur zur Vorauswahl: die Erkennung ist nicht zuverlässig, beide Anleitungen bleiben wählbar. */
export function detectPlatform(userAgent: string, touchPoints = 0): Platform {
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'ios';
  // iPadOS meldet sich als Mac, hat aber einen Touchscreen.
  return /Macintosh/.test(userAgent) && touchPoints > 1 ? 'ios' : 'android';
}

/** Eingebaute Browser anderer Apps, in denen die Installation meist nicht angeboten wird. */
export function isInAppBrowser(userAgent: string): boolean {
  return /FBAN|FBAV|Instagram|WhatsApp|Snapchat|MicroMessenger|Line\/|TikTok|; wv\)/.test(userAgent);
}

/** Läuft die App schon vom Home- bzw. Startbildschirm? */
export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

/** Ereignis von Chromium-Browsern; das iPhone kennt es nicht. */
interface InstallPrompt extends Event {
  prompt(): Promise<unknown>;
}

let installPrompt: InstallPrompt | null = null;
const PROMPT_CHANGED = 'shake-studio:installierbar';

if (typeof window !== 'undefined') {
  const remember = (event: InstallPrompt | null) => {
    installPrompt = event;
    document.querySelectorAll<HTMLElement>('[data-install-direct]').forEach((box) => (box.hidden = !event));
  };
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    remember(event as InstallPrompt);
  });
  window.addEventListener('appinstalled', () => remember(null));
  window.addEventListener(PROMPT_CHANGED, () => remember(null));
}

const STEPS: Record<Platform, [TextKey, IconName?][]> = {
  ios: [['install.ios.1'], ['install.ios.2', 'share'], ['install.ios.3', 'square-plus'], ['install.ios.4']],
  android: [['install.android.1'], ['install.android.2', 'ellipsis-vertical'], ['install.android.3'], ['install.android.4']],
};

/** Text mit *Hervorhebungen*. */
const rich = (text: string): (Node | string)[] =>
  text.split('*').map((part, index) => (index % 2 === 1 ? el('strong', {}, part) : part));

function steps(platform: Platform): HTMLElement {
  return el(
    'ol',
    { class: 'install-steps' },
    ...STEPS[platform].map(([key, name], index) =>
      el(
        'li',
        { class: 'install-step' },
        el('span', { class: 'install-step__num', 'aria-hidden': 'true' }, String(index + 1)),
        el(
          'span',
          { class: 'install-step__text' },
          el('span', {}, ...rich(t(key)), ...(name ? [' ', el('span', { class: 'inline-icon' }, icon(name))] : [])),
        ),
      ),
    ),
  );
}

/** Anleitung für iPhone und Android. „name“ trennt die Auswahlknöpfe mehrerer Anleitungen. */
export function installGuide(name: string): HTMLElement {
  const direct = el('button', { class: 'btn btn--primary btn--block', type: 'button' }, icon('download'), t('install.knopf'));
  direct.addEventListener('click', () => {
    // Jedes Ereignis erlaubt nur einen Versuch.
    void installPrompt?.prompt();
    window.dispatchEvent(new Event(PROMPT_CHANGED));
  });
  const directBox = el('div', { class: 'stack', 'data-install-direct': '' }, direct);
  directBox.hidden = installPrompt === null;

  const panels: Record<Platform, HTMLElement> = {
    ios: el('div', { class: 'stack' }, steps('ios')),
    android: el('div', { class: 'stack' }, steps('android'), directBox),
  };
  const selected = detectPlatform(navigator.userAgent, navigator.maxTouchPoints);

  const options = (['ios', 'android'] as const).flatMap((platform) => {
    const id = `${name}-${platform}`;
    const input = el('input', { type: 'radio', name, id, value: platform });
    input.checked = platform === selected;
    panels[platform].hidden = platform !== selected;
    input.addEventListener('change', () => {
      for (const other of ['ios', 'android'] as const) panels[other].hidden = other !== platform;
    });
    return [input, el('label', { for: id }, t(`install.${platform}`))];
  });

  return el(
    'div',
    { class: 'stack' },
    ...(isInAppBrowser(navigator.userAgent)
      ? [el('p', { class: 'notice notice--warning notice--compact' }, t('install.inapp'))]
      : []),
    el('div', { class: 'segmented', role: 'radiogroup', 'aria-label': t('install.geraet') }, ...options),
    panels.ios,
    panels.android,
    el('p', { class: 'muted' }, t('install.abweichung')),
  );
}

/** Schritt beim ersten Start, jederzeit überspringbar. */
export function installView(onDone: () => void): Node[] {
  const button = (style: string, key: TextKey) => {
    const element = el('button', { class: `btn ${style} btn--block`, type: 'button' }, t(key));
    element.addEventListener('click', onDone);
    return element;
  };
  return [
    el('h1', { tabindex: '-1' }, t('install.titel')),
    el('p', { class: 'muted' }, t('install.einleitung')),
    el('div', { class: 'card' }, installGuide('erststart')),
    el('div', { class: 'stack' }, button('btn--primary', 'install.fertig'), button('btn--ghost', 'start.ueberspringen')),
  ];
}
