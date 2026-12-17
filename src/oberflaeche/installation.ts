import { detectDevice, DEVICES, isInAppBrowser, type Device } from '../kern/geraet';
import { createInstallState, installOffer, type PromptEvent } from '../kern/installieren';
import { el, icon, type IconName } from './dom';
import { t, type TextKey } from './texte';

export { detectDevice, isInAppBrowser };

/** Läuft die App schon vom Home- bzw. Startbildschirm, aus dem Dock oder als Fenster? */
export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

const state = createInstallState();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Der Browser zeigt seinen eigenen Hinweis nicht; die App bietet den Knopf an.
    event.preventDefault();
    state.offer(event as unknown as PromptEvent);
  });
  window.addEventListener('appinstalled', () => state.installed());
  state.onChange(() => {
    document.querySelectorAll<HTMLElement>('[data-install-direct]').forEach((box) => (box.hidden = !state.available()));
  });
}

type Item = [key: TextKey, symbol?: IconName];
const STEPS: Record<Device, { list: 'ol' | 'ul'; items: Item[]; note?: TextKey }> = {
  ios: {
    list: 'ol',
    items: [['install.ios.1'], ['install.ios.2', 'share'], ['install.ios.3', 'square-plus'], ['install.ios.4'], ['install.ios.5']],
    note: 'install.ios.hinweis',
  },
  android: {
    list: 'ol',
    items: [['install.android.1'], ['install.android.2', 'ellipsis-vertical'], ['install.android.3'], ['install.android.4']],
  },
  desktop: { list: 'ul', items: [['install.desktop.1', 'download'], ['install.desktop.2'], ['install.desktop.3']] },
  mac: { list: 'ul', items: [['install.mac.1'], ['install.mac.2', 'download'], ['install.mac.3']] },
  other: { list: 'ul', items: [['install.other.1'], ['install.other.2']] },
};

/** Text mit *Hervorhebungen*. */
const rich = (text: string): (Node | string)[] =>
  text.split('*').map((part, index) => (index % 2 === 1 ? el('strong', {}, part) : part));

function steps(device: Device): HTMLElement {
  const { list, items, note } = STEPS[device];
  const entries = items.map(([key, name], index) =>
    el(
      'li',
      { class: 'install-step' },
      ...(list === 'ol' ? [el('span', { class: 'install-step__num', 'aria-hidden': 'true' }, String(index + 1))] : []),
      el(
        'span',
        { class: 'install-step__text' },
        el('span', {}, ...rich(t(key)), ...(name ? [' ', el('span', { class: 'inline-icon' }, icon(name))] : [])),
      ),
    ),
  );
  return el(
    'div',
    { class: 'stack' },
    el(list, { class: list === 'ol' ? 'install-steps' : 'install-steps install-steps--list' }, ...entries),
    ...(note ? [el('p', { class: 'muted' }, t(note))] : []),
  );
}

/** Der Knopf des Browsers, wo er die Installation anbietet. Ein Abbruch ist kein Fehler: Der Knopf bleibt. */
function directButton(): HTMLElement {
  const button = el('button', { class: 'btn btn--primary btn--block', type: 'button', 'data-install-knopf': '' }, icon('download'), t('install.knopf'));
  const message = el('p', { class: 'muted', role: 'status' });
  button.addEventListener('click', () => {
    message.textContent = '';
    void state.run().then((result) => {
      if (result === 'nicht-moeglich' && state.available()) message.textContent = t('install.nochmal');
    });
  });
  const box = el('div', { class: 'stack', 'data-install-direct': '' }, el('p', {}, t('install.direkt')), button, message);
  box.hidden = !state.available();
  return box;
}

/** Auswahl des Geräts und die Anleitung dazu. „name“ trennt die Auswahlknöpfe mehrerer Anleitungen. */
export function installGuide(name: string): HTMLElement {
  const selected = detectDevice(navigator.userAgent, navigator.maxTouchPoints);
  const panels = Object.fromEntries(DEVICES.map((device) => [device, steps(device)])) as Record<Device, HTMLElement>;

  const options = DEVICES.flatMap((device) => {
    const id = `${name}-${device}`;
    const input = el('input', { type: 'radio', name, id, value: device });
    input.checked = device === selected;
    panels[device].hidden = device !== selected;
    input.addEventListener('change', () => {
      for (const other of DEVICES) panels[other].hidden = other !== device;
    });
    return [input, el('label', { for: id }, t(`install.${device}`))];
  });

  return el(
    'div',
    { class: 'stack' },
    ...(isInAppBrowser(navigator.userAgent) ? [el('p', { class: 'notice notice--warning notice--compact' }, t('install.inapp'))] : []),
    directButton(),
    el('div', { class: 'segmented segmented--stack', role: 'radiogroup', 'aria-label': t('install.geraet') }, ...options),
    ...DEVICES.map((device) => panels[device]),
    el('p', {}, ...rich(t('install.speicher'))),
    el('p', { class: 'muted' }, t('install.abweichung')),
  );
}

/** Inhalt der Installationskarte unter Info: in der installierten App nur der Satz. */
export function installContent(name: string): Node[] {
  return installOffer(isStandalone(), state.available()) === 'schon' ? [el('p', {}, t('install.schon'))] : [installGuide(name)];
}

/** Schritt beim ersten Start, mit „Später“ überspringbar. Danach kommt er nie wieder. */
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
    el('div', { class: 'stack' }, button('btn--primary', 'install.fertig'), button('btn--ghost', 'install.spaeter')),
  ];
}
