import legal from 'virtual:rechtliches';
import ueber from 'virtual:ueber';
import { aboutSection } from './ueber';
import { version } from '../../package.json';
import naehrwerte from '../inhalte/naehrwerte-bls.json';
import { legalCards } from './rechtliches';
import { NAME_MAX } from '../kern/nutzerdaten';
import type { Recipe } from '../kern/rezepte';
import type { Backup } from '../kern/sicherung';
import { el, icon, type IconName } from './dom';
import { installContent, isStandalone } from './installation';
import { filterNote } from './markierung';
import { OVERVIEW_HREF, PREFS_HREF } from './routen';
import { t, type TextKey } from './texte';
import { card } from './uebersicht';
import { activeSummary } from './vorlieben';

/** `shakes`: Liste der favorisierten eigenen Shakes; `problem`: warum sie fehlen. */
export function favoritesView(
  recipes: readonly Recipe[],
  shakes?: { list: Node; count: number },
  problem?: TextKey,
): Node[] {
  const count = recipes.length + (shakes?.count ?? 0);
  const head = el(
    'div',
    { class: 'section-head' },
    el('h1', { tabindex: '-1' }, t('favoriten.titel')),
    el('span', { class: 'section-head__aside', 'aria-live': 'polite' }, t('favoriten.anzahl', count)),
  );
  const alert = problem ? [el('p', { role: 'alert' }, t(problem))] : [];
  if (count > 0) {
    return [
      head,
      ...alert,
      filterNote(),
      ...(recipes.length > 0
        ? [
            // Direkt unter der Seitenüberschrift: Die Titel der Karten sind h2 (keine übersprungene Ebene).
            el('div', { class: 'recipe-grid' }, ...recipes.map((recipe) => card(recipe, 'h2'))),
            el('p', { class: 'draft-line', role: 'note' }, icon('info', 'icon--sm'), t('daten.hinweis')),
          ]
        : []),
      ...(shakes && shakes.count > 0
        ? [el('section', { class: 'stack' }, el('h2', {}, t('shakes.titel')), shakes.list)]
        : []),
    ];
  }
  return [
    head,
    ...alert,
    el(
      'div',
      { class: 'empty-state' },
      el('span', { class: 'empty-state__icon' }, icon('heart')),
      el('h2', {}, t('favoriten.leer.titel')),
      el('p', {}, t('favoriten.leer.text')),
      el(
        'div',
        { class: 'empty-state__actions' },
        el('a', { class: 'btn btn--primary', href: OVERVIEW_HREF }, t('favoriten.leer.aktion')),
      ),
    ),
  ];
}

function nameField(value: string, hint: TextKey, label: TextKey): { field: HTMLElement; input: HTMLInputElement } {
  const input = el('input', {
    class: 'field__input',
    id: 'anzeigename',
    type: 'text',
    maxlength: String(NAME_MAX),
    autocomplete: 'off',
    placeholder: t('name.platzhalter'),
    'aria-describedby': 'name-hinweis',
  });
  input.value = value;
  const field = el(
    'div',
    { class: 'field' },
    el('label', { class: 'field__label', for: 'anzeigename' }, t(label)),
    input,
    el('span', { class: 'field__hint', id: 'name-hinweis' }, t(hint, NAME_MAX)),
  );
  return { field, input };
}

function cardHead(name: IconName, title: TextKey): HTMLElement {
  return el('div', { class: 'info-card__head' }, icon(name), el('h2', {}, t(title)));
}

function infoCard(name: IconName, title: TextKey, ...content: Node[]): HTMLElement {
  return el('section', { class: 'card info-card' }, cardHead(name, title), ...content);
}

function foldedCard(name: IconName, title: TextKey, ...content: Node[]): HTMLElement {
  const summary = el('summary', {}, cardHead(name, title), icon('chevron-down'));
  return el('section', { class: 'card info-card' }, el('details', { class: 'info-details' }, summary, ...content));
}

const bullets = (...keys: TextKey[]) => el('ul', { class: 'bullets' }, ...keys.map((key) => el('li', {}, t(key))));

/** Quellen mit der Namensnennung, die CC BY 4.0 verlangt: Urheber, Titel, Lizenz, Änderungen. */
export function sources(): HTMLElement {
  const external = (href: string, text: TextKey) =>
    el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, t(text));
  return el(
    'ul',
    { class: 'bullets' },
    el(
      'li',
      {},
      `${t('info.quellen.werte')} `,
      external(naehrwerte.quelle.doiUrl, 'info.quellen.bls'),
      ', ',
      external(naehrwerte.quelle.lizenzUrl, 'info.quellen.lizenz'),
    ),
    ...(['info.quellen.usda', 'info.quellen.bfr', 'info.quellen.allergene', 'info.quellen.emoji'] as const).map((key) => el('li', {}, t(key))),
  );
}

export interface InfoActions {
  saveName(name: string): Promise<string | null>;
  deleteData(): Promise<boolean>;
  /** Meldung zum Ergebnis; null, wenn abgebrochen wurde. */
  exportData(): Promise<TextKey | null>;
  importData(file: File): Promise<{ message: TextKey | null; name: string }>;
  /** „App aktualisieren“: Der Eintrag ist nur sichtbar, solange eine neue Version wartet. */
  update: { waiting(): boolean; watch(listener: () => void): void; apply(): void };
}

function updateCard(update: InfoActions['update']): HTMLElement {
  const button = el('button', { class: 'btn btn--primary btn--block', type: 'button', 'data-info-update': '' }, icon('refresh-cw'), t('update.jetzt'));
  button.addEventListener('click', () => update.apply());
  const card = infoCard('refresh-cw', 'update.app.titel', el('p', {}, t('update.daten')), button);
  const sync = () => (card.hidden = !update.waiting());
  sync();
  update.watch(sync);
  return card;
}

function backupCard(actions: InfoActions, restored: (name: string) => void): HTMLElement {
  const message = el('p', { role: 'status' });
  const show = (key: TextKey | null) => (message.textContent = key ? t(key) : '');
  const button = (name: IconName, key: TextKey) =>
    el('button', { class: 'btn btn--secondary btn--block', type: 'button' }, icon(name), t(key));

  const save = button('download', 'sicherung.sichern');
  save.addEventListener('click', () => {
    show(null);
    void actions.exportData().then(show);
  });

  const input = el('input', { type: 'file', accept: '.json,application/json', hidden: '' });
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    // Leeren, damit dieselbe Datei erneut gewählt werden kann.
    input.value = '';
    if (!file) return;
    void actions.importData(file).then((result) => {
      show(result.message);
      restored(result.name);
    });
  });
  const open = button('refresh-cw', 'sicherung.laden');
  open.addEventListener('click', () => {
    show(null);
    input.click();
  });

  return infoCard('hard-drive', 'sicherung.titel', el('p', {}, t('sicherung.text')), save, open, input, message);
}

export function infoView(name: string, actions: InfoActions): Node[] {
  const { field, input } = nameField(name, 'name.hinweis.info', 'name.label.info');
  const save = async (next: string) => {
    const saved = await actions.saveName(next);
    if (saved !== null) input.value = saved;
  };
  const form = el(
    'form',
    { class: 'stack' },
    field,
    el(
      'div',
      { class: 'btn-row' },
      el('button', { class: 'btn btn--primary btn--small', type: 'submit' }, t('name.speichern')),
      el('button', { class: 'btn btn--ghost btn--small', type: 'button', 'data-remove-name': '' }, t('name.entfernen')),
    ),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void save(input.value);
  });
  form.querySelector('[data-remove-name]')?.addEventListener('click', () => void save(''));

  const remove = el(
    'button',
    { class: 'btn btn--danger-outline btn--block', type: 'button' },
    icon('trash'),
    t('loeschen.titel'),
  );
  remove.addEventListener('click', () => {
    void actions.deleteData().then((done) => {
      if (done) input.value = '';
    });
  });

  return [
    el('h1', { tabindex: '-1' }, t('info.titel')),
    updateCard(actions.update),
    infoCard('user', 'name.titel', form),
    // In der installierten App kein Vorschlag, nur der Satz; sonst die Auswahl mit Anleitung.
    isStandalone()
      ? infoCard('download', 'install.titel', ...installContent('info'))
      : foldedCard('download', 'install.titel', ...installContent('info')),
    infoCard(
      'lightbulb',
      'vorlieben.titel',
      el('p', {}, t('info.vorlieben.text')),
      el('a', { class: 'btn btn--secondary btn--block', href: PREFS_HREF, 'data-info-vorlieben': '' }, t('info.vorlieben.oeffnen')),
    ),
    infoCard(
      'warning',
      'info.sicherheit.titel',
      bullets('sicherheit.satz', 'info.sicherheit.rezept', 'info.sicherheit.werte', 'allergen.pflicht', 'info.sicherheit.arzt'),
    ),
    infoCard('cup-soda', 'info.aufbewahrung.titel', el('p', {}, t('info.aufbewahrung.text'))),
    infoCard('hard-drive', 'info.offline.titel', el('p', {}, t('info.offline.text'))),
    infoCard('image', 'info.bilder.titel', el('p', {}, t('info.bilder.text'))),
    foldedCard('file-text', 'info.quellen.titel', sources()),
    ...legalCards(legal),
    backupCard(actions, (next) => (input.value = next)),
    infoCard('trash', 'loeschen.titel', el('p', {}, t('loeschen.text')), remove),
    infoCard('hard-drive', 'info.version.titel', el('p', {}, t('info.version.daten.wert'))),
    aboutSection(version, ueber.name),
  ];
}

export function welcomeView(onDone: (name: string) => void): Node[] {
  const { field, input } = nameField('', 'name.hinweis.start', 'name.label.start');
  const skip = el('button', { class: 'btn btn--ghost btn--block', type: 'button' }, t('start.ueberspringen'));
  const form = el(
    'form',
    { class: 'stack' },
    el('div', { class: 'card' }, field),
    el('button', { class: 'btn btn--primary btn--block', type: 'submit' }, t('start.weiter')),
    skip,
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    onDone(input.value);
  });
  skip.addEventListener('click', () => onDone(''));

  return [
    el('h1', { tabindex: '-1' }, t('start.willkommen')),
    el('p', { class: 'muted' }, t('start.motto')),
    form,
  ];
}

export function loadErrorView(actions: { retry(): void; reset(): void; proceed(): void }): Node[] {
  const button = (style: string, key: TextKey, action: () => void) => {
    const element = el('button', { class: `btn ${style}`, type: 'button' }, t(key));
    element.addEventListener('click', action);
    return element;
  };
  return [
    el(
      'div',
      { class: 'empty-state empty-state--danger' },
      el('span', { class: 'empty-state__icon' }, icon('exclamation')),
      el('h1', { tabindex: '-1' }, t('speicher.titel')),
      el('p', {}, t('speicher.text')),
      el(
        'div',
        { class: 'empty-state__actions' },
        button('btn--primary', 'speicher.erneut', actions.retry),
        button('btn--danger-outline', 'speicher.zuruecksetzen', actions.reset),
        button('btn--ghost', 'speicher.weiter', actions.proceed),
      ),
    ),
  ];
}

/** Rückfrage vor dem Löschen oder Überschreiben. Abbrechen hat den Anfangsfokus, Esc bricht ab. */
function confirmDialog(title: string, text: string, acceptIcon: IconName, acceptLabel: string): Promise<boolean> {
  const cancel = el('button', { class: 'btn btn--secondary btn--block', type: 'submit', value: 'nein', autofocus: '' }, t('loeschen.abbrechen'));
  const accept = el('button', { class: 'btn btn--danger btn--block', type: 'submit', value: 'ja' }, icon(acceptIcon), acceptLabel);
  const dialog = el(
    'dialog',
    { class: 'dialog', role: 'alertdialog', 'aria-labelledby': 'dlg-titel', 'aria-describedby': 'dlg-text' },
    el('h2', { id: 'dlg-titel' }, title),
    el('p', { id: 'dlg-text' }, text),
    el('form', { class: 'stack', method: 'dialog' }, accept, cancel),
  );
  document.body.append(dialog);
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'ja');
    });
    dialog.showModal();
  });
}

export function confirmDelete(): Promise<boolean> {
  return confirmDialog(t('loeschen.frage'), t('loeschen.folge'), 'trash', t('loeschen.ja'));
}

export function confirmRestore(backup: Backup): Promise<boolean> {
  return confirmDialog(t('sicherung.frage.titel'), restoreQuestion(backup), 'refresh-cw', t('sicherung.frage.ja'));
}

/** Sagt genau, was ersetzt wird; ältere Sicherungen lassen die Shakes stehen. */
export function restoreQuestion(backup: Backup): string {
  const count = backup.favorites.length;
  const shakes = backup.shakes?.length;
  const photos = backup.fotos?.length;
  return [
    t('sicherung.frage.stand', new Date(backup.erstellt).toLocaleDateString('de-DE')),
    count === 1 ? t('sicherung.frage.favorit') : t('sicherung.frage.favoriten', count),
    backup.name ? t('sicherung.frage.name', backup.name) : t('sicherung.frage.ohnename'),
    ...(shakes === undefined
      ? [t('sicherung.frage.folge'), t('sicherung.frage.shakesbleiben')]
      : [
          shakes === 1 ? t('sicherung.frage.shake') : t('sicherung.frage.shakes', shakes),
          t('sicherung.frage.folgeshakes'),
          photos === undefined
            ? t('sicherung.frage.fotosbleiben')
            : photos === 1
              ? t('sicherung.frage.foto')
              : t('sicherung.frage.fotos', photos),
        ]),
    ...(backup.allergenfilter === undefined
      ? []
      : [
          backup.allergenfilter.length > 0
            ? t('sicherung.frage.filter', backup.allergenfilter.map((group) => t(`gruppe.${group}`)).join(', '))
            : t('sicherung.frage.ohnefilter'),
        ]),
    ...(backup.vorlieben === undefined
      ? []
      : [
          activeSummary(backup.vorlieben) === null
            ? t('sicherung.frage.ohnevorlieben')
            : t('sicherung.frage.vorlieben', activeSummary(backup.vorlieben) ?? ''),
        ]),
  ].join(' ');
}

/** Vor dem Ersetzen einer nicht leeren Mischung. `editing`: Name des Shakes in Bearbeitung. */
export function confirmReplaceMix(editing?: string): Promise<boolean> {
  const text = editing === undefined ? t('ersetzen.folge') : t('ersetzen.folge.bearbeiten', editing);
  return confirmDialog(t('ersetzen.frage'), text, 'refresh-cw', t('sicherung.frage.ja'));
}

export function confirmPrefsReset(): Promise<boolean> {
  return confirmDialog(t('vorlieben.zuruecksetzen.frage'), t('vorlieben.zuruecksetzen.folge'), 'trash', t('vorlieben.zuruecksetzen.ja'));
}

export function confirmPhotoDelete(): Promise<boolean> {
  return confirmDialog(t('foto.frage'), t('foto.frage.folge'), 'trash', t('shakes.frage.ja'));
}

/** Nennt, in wie vielen gespeicherten Shakes die Zutat steckt; diese Shakes bleiben unverändert. */
export function confirmCustomDelete(name: string, usedIn: number): Promise<boolean> {
  const text =
    usedIn < 0
      ? t('eigen.loeschfolge.unbekannt')
      : usedIn === 0
        ? t('eigen.loeschfolge.keine')
        : usedIn === 1
          ? t('eigen.loeschfolge.eins')
          : t('eigen.loeschfolge.mehrere', usedIn);
  return confirmDialog(t('eigen.loeschfrage', name), text, 'trash', t('shakes.frage.ja'));
}

export function confirmShakeDelete(name: string): Promise<boolean> {
  return confirmDialog(t('shakes.frage', name), t('shakes.frage.folge'), 'trash', t('shakes.frage.ja'));
}
