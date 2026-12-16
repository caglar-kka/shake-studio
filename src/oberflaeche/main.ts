import './css/tokens.css';
import './css/components.css';
import './css/layout.css';
import './css/mixer.css';
import './css/schmal.css';
import legal from 'virtual:rechtliches';
import lebensmittel from '../inhalte/lebensmittel.json';
import rezepte from '../inhalte/rezepte.json';
import { parseFoods, type EuGroup, type Food } from '../kern/lebensmittel';
import {
  createUserStore,
  DATA_KEY,
  DRAFT_KEY,
  defaultData,
  localStorageStore,
  SHAKES_KEY,
  FILTER_KEY,
  type FilterLoad,
  type LoadResult,
  type SaveResult,
  type UserData,
} from '../kern/nutzerdaten';
import { parseDraft, type DraftState } from '../kern/entwurf';
import { mixIngredients } from '../kern/mixer';
import { copyName } from '../kern/uebernehmen';
import { parseCollection, type Collection } from '../kern/rezepte';
import type { SavedShake } from '../kern/shakes';
import { backupFileName, createBackup } from '../kern/sicherung';
import { registerSW } from 'virtual:pwa-register';
import { loadVersionInfo, updateSheet } from './aktualisierung';
import { installView, isStandalone } from './installation';
import { watchSpace } from './platz';
import { draftIngredients, editDraft, emptyDraft, loadDraft, mixerFoods, mixerView, savedView, shakeList, shakesProblem, shakesView, shakeView, summaryView, type Draft } from './mixer';
import { confirmDelete, confirmPhotoDelete, confirmReplaceMix, confirmRestore, confirmShakeDelete, favoritesView, infoView, loadErrorView, welcomeView } from './ansichten';
import type { Photo, PhotoEntry } from '../kern/foto';
import { photoSection, preparePhoto, releasePhotoUrls, type PhotoActions } from './foto';
import { indexedDbPhotos } from './foto-speicher';
import { registerRecipes, showMarks } from './markierung';
import { detail } from './detail';
import { el, icon, type IconName } from './dom';
import { showFavorites } from './herz';
import {
  FAVORITES_HREF,
  IMPRINT_HREF,
  INFO_HREF,
  MIXER_DONE_HREF,
  MIXER_HREF,
  MIXER_SAVED_HREF,
  OVERVIEW_HREF,
  PRIVACY_HREF,
  SHAKES_HREF,
  pageFromHash,
  recipeHref,
  recipeIdFromHash,
  shakeHref,
  shakeIdFromHash,
  type ListPage,
} from './routen';
import { imprintView, privacyView } from './rechtliches';
import { deliver, restore } from './sicherung';
import { requestPersistence } from './speicherschutz';
import { t, type TextKey } from './texte';
import { dataError, notFound, overview } from './uebersicht';

const root = document.querySelector('#app');
if (!root) throw new Error('#app fehlt in index.html');

function load(): { foods: Food[]; collection: Collection } | null {
  const foods = parseFoods(lebensmittel);
  if (!foods.ok) {
    console.error('Lebensmitteldaten ungültig:', foods.errors);
    return null;
  }
  const collection = parseCollection(rezepte, foods.data);
  if (!collection.ok) {
    console.error('Rezeptdaten ungültig:', collection.errors);
    return null;
  }
  return { foods: foods.data, collection: collection.data };
}

const PAGES: { page: ListPage; href: string; icon: IconName; label: TextKey }[] = [
  { page: 'rezepte', href: OVERVIEW_HREF, icon: 'utensils', label: 'nav.rezepte' },
  { page: 'mixer', href: MIXER_HREF, icon: 'blender', label: 'nav.mixer' },
  { page: 'favoriten', href: FAVORITES_HREF, icon: 'heart', label: 'nav.favoriten' },
  { page: 'info', href: INFO_HREF, icon: 'info', label: 'nav.info' },
];

const main = el('main', { class: 'app-main' });
const status = el('div', { class: 'status-line', role: 'status' });
const navLinks = PAGES.map(({ page, href, icon: name, label }) => ({
  page,
  link: el('a', { class: 'bottom-nav__item', href }, el('span', { class: 'nav-pill' }, icon(name)), el('span', {}, t(label))),
}));
const nav = el(
  'nav',
  { class: 'bottom-nav', 'aria-label': t('nav.label') },
  el('ul', { class: 'bottom-nav__list' }, ...navLinks.map(({ link }) => el('li', {}, link))),
);
const bottom = el(
  'div',
  { class: 'app-bottom' },
  status,
  el('div', { class: 'safety-bar', role: 'note' }, icon('info'), el('span', {}, t('sicherheit.satz'))),
  nav,
);
/** Steht über jeder Ansicht, solange der gespeicherte Filter nicht lesbar ist. */
const filterAlarm = el('p', { class: 'filter-defekt', role: 'alert' }, t('filter.defekt'));
filterAlarm.hidden = true;
root.replaceChildren(filterAlarm, main, bottom);
watchSpace(root, bottom);

const header = (...actions: Node[]) =>
  el('header', { class: 'app-header' }, el('span', { class: 'brand' }, icon('cup-soda'), el('span', {}, t('app.name'))), ...actions);
const nameLink = () =>
  el('a', { class: 'icon-btn icon-btn--plain', href: INFO_HREF, 'aria-label': t('name.aendern') }, icon('user'));
const page = (...content: Node[]) => el('div', { class: 'page page--top' }, ...content);
const setTitle = (title: string) => (document.title = `${title} – ${t('app.name')}`);
const focusHeading = () => main.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });

let statusTimer = 0;
function announce(key: TextKey): void {
  status.textContent = t(key);
  window.clearTimeout(statusTimer);
  statusTimer = window.setTimeout(() => (status.textContent = ''), 6000);
}

const photoStore = indexedDbPhotos();
const userStore = createUserStore(localStorageStore(() => window.localStorage), photoStore);
let user: UserData = defaultData();
let allergenFilter: FilterLoad = { status: 'ok', gruppen: [] };
let recentFoodIds: string[] = [];

async function loadMixerSettings(): Promise<void> {
  const [filter, recent] = await Promise.all([userStore.loadFilter(), userStore.loadRecent()]);
  recentFoodIds = recent;
  setFilterState(filter);
}

/** Jede Änderung des Filters läuft hier durch, auch in bereits gebaute Ansichten. */
function setFilterState(next: FilterLoad): void {
  allergenFilter = next;
  filterAlarm.hidden = next.status !== 'defekt';
  showMarks(next.gruppen, overviewPage, main);
}

function changeFilter(gruppen: EuGroup[]): void {
  setFilterState({ status: 'ok', gruppen });
  status.textContent = '';
  void userStore.setFilter(gruppen).then((done) => done || announce('speicher.fehler'));
}

/** Der Mixer-Entwurf zum gespeicherten Zwischenstand; ohne einen leer. */
const draftFrom = (stored: DraftState | null): Draft =>
  stored ? { ...emptyDraft(), ...stored, mix: new Map(stored.mix), frozen: new Set(stored.frozen) } : emptyDraft();

/** Zwischenstand des Mixers sichern; ein leerer Mixer entfernt ihn. */
function keepDraft(): void {
  void userStore.saveDraft(draft).then((done) => done || announce('speicher.fehler'));
}

function rememberFood(foodId: string): void {
  void userStore.addRecent(foodId).then((next) => (recentFoodIds = next));
}


const data = load();
if (data) registerRecipes(data.collection.recipes, data.foods);
// Die Übersicht wird nur einmal gebaut, damit Auswahl und Filter beim Zurückgehen erhalten bleiben.
const overviewPage = el('div', { class: 'page' }, ...(data ? overview(data.collection) : []));
const overviewView = [header(nameLink()), overviewPage];

const scroll: Record<ListPage, number> = { rezepte: 0, mixer: 0, favoriten: 0, info: 0 };
let list: ListPage = 'rezepte';
let openedRecipe: string | null = null;
let fromFavorites = false;
let draft = emptyDraft();
let lastSaved: SavedShake | null = null;
/** Das Foto zum zuletzt gespeicherten Shake ließ sich nicht speichern. */
let lastPhotoFailed = false;
/** Verwirft verspätete Antworten aus dem Speicher, wenn inzwischen neu gezeichnet wurde. */
let renderCount = 0;

function showUser(next: UserData): void {
  user = next;
  showFavorites(user.favorites, overviewPage, main);
  const greeting = overviewPage.querySelector('#hallo');
  if (greeting) greeting.textContent = user.name ? t('start.gruss.name', user.name) : t('start.gruss');
}

/** Übernimmt ein Speicherergebnis oder sagt, warum nichts gespeichert wurde. */
function saved(result: SaveResult): boolean {
  if (result.ok) showUser(result.data);
  else announce(result.reason === 'defekt' ? 'speicher.gesperrt' : 'speicher.fehler');
  return result.ok;
}

async function deleteData(): Promise<boolean> {
  if (!(await confirmDelete())) return false;
  const done = await userStore.deleteAll();
  if (done) {
    showUser(defaultData());
    await loadMixerSettings();
    draft = emptyDraft();
    lastSaved = null;
  }
  announce(done ? 'loeschen.erledigt' : 'loeschen.fehler');
  return done;
}

/** Liest frisch aus dem Speicher; aus nicht lesbaren Daten entsteht keine leere Sicherung. */
async function exportData(): Promise<TextKey | null> {
  const current = await userStore.load();
  const own = await userStore.loadShakes();
  // Sonst fehlten die Shakes unbemerkt in der Sicherung.
  const filter = await userStore.loadFilter();
  if (current.status === 'defekt' || own.status === 'defekt' || filter.status === 'defekt') return 'sicherung.gesperrt';
  const now = new Date();
  // Nicht lesbare Fotos halten die übrige Sicherung nicht auf; die Meldung sagt es.
  const photos = await photoStore.entries().catch(() => null);
  try {
    const text = createBackup(current.data, own.shakes, now, filter.gruppen, photos);
    const file = new File([text], backupFileName(now), { type: 'application/json' });
    const delivery = await deliver(file, navigator);
    if (delivery === 'abgebrochen') return null;
    if (!photos) return 'sicherung.ohnefotos';
    return delivery === 'geteilt' ? 'sicherung.geteilt' : 'sicherung.geladen';
  } catch {
    return 'sicherung.fehler';
  }
}

async function importData(file: File): Promise<{ message: TextKey | null; name: string }> {
  const message = await restore(file, confirmRestore, async (backup) => {
    const result = await userStore.restore(backup);
    if (result.ok) {
      showUser(result.data);
      await loadMixerSettings();
      // Der Entwurf stammt aus dem Stand vor der Sicherung.
      draft = emptyDraft();
      keepDraft();
    }
    return result;
  });
  return { message, name: user.name };
}

const favoriteRecipes =() => data?.collection.recipes.filter((recipe) => user.favorites.includes(recipe.id)) ?? [];

const isLegalHash = (hash: string) => hash === IMPRINT_HREF || hash === PRIVACY_HREF;

async function saveShake(): Promise<void> {
  if (!data) return;
  const foods = mixerFoods(data.foods);
  if (draft.edit) return saveChanges(draft.edit.original, foods);
  const ingredients = mixIngredients(draftIngredients(draft, foods), foods);
  await addShake(draft.name || t('shakes.standardname'), ingredients);
}

async function saveChanges(original: SavedShake, foods: Food[]): Promise<void> {
  const result = await userStore.updateShake(original, draft.name, draftIngredients(draft, foods));
  if (!result.ok) {
    const messages = {
      defekt: 'speicher.gesperrt',
      speicher: 'speicher.fehler',
      fehlt: 'bearbeiten.fehlt',
      geaendert: 'bearbeiten.geaendert',
    } as const;
    announce(messages[result.reason]);
    return;
  }
  showShake(original.id);
  announce('bearbeiten.gespeichert');
}

/** Beendet das Bearbeiten und zeigt den Shake. */
function showShake(id: string): void {
  draft = emptyDraft();
  keepDraft();
  history.replaceState(null, '', shakeHref(id));
  render();
}

async function addShake(name: string, ingredients: Parameters<typeof userStore.addShake>[1]): Promise<void> {
  const result = await userStore.addShake(name, ingredients);
  if (!result.ok) {
    const messages = { defekt: 'speicher.gesperrt', speicher: 'speicher.fehler', voll: 'shakes.voll' } as const;
    announce(messages[result.reason]);
    return;
  }
  const { photo } = draft;
  lastSaved = result.shake;
  draft = emptyDraft();
  // Vor dem Foto: Ein Neustart dazwischen darf den Shake nicht noch einmal anbieten.
  keepDraft();
  // Erst der Shake, dann das Foto: Scheitert das Foto, bleibt der Shake.
  lastPhotoFailed = photo ? !(await userStore.savePhoto(result.shake.id, photo)).ok : false;
  history.replaceState(null, '', MIXER_SAVED_HREF);
  render();
}

/** Kopie des bearbeiteten Standes; das Original bleibt, wie es ist. */
async function saveCopy(): Promise<void> {
  if (!data || !draft.edit) return;
  const ingredients = draftIngredients(draft, mixerFoods(data.foods));
  await addShake(copyName(draft.name, draft.edit.original.name), ingredients);
}

const cancelEdit = () => {
  if (draft.edit) showShake(draft.edit.original.id);
};

/** Ersetzt den Entwurf im Mixer; ist er nicht leer, erst nach Rückfrage. */
async function replaceDraft(next: Draft, hash: string): Promise<void> {
  const editing = draft.edit?.original.name;
  if ((draft.mix.size > 0 || draft.edit) && !(await confirmReplaceMix(editing))) return;
  draft = next;
  keepDraft();
  location.hash = hash;
}

/** Rezept (1 Portion) oder eigenen Shake als neue Mischung laden; der Allergenfilter gilt. */
async function loadToMixer(ingredients: Parameters<typeof loadDraft>[0], source: Draft['source']): Promise<void> {
  if (!data) return;
  // Frisch lesen: Der Filter kann in einem anderen Tab gesetzt worden sein.
  await loadMixerSettings();
  await replaceDraft(loadDraft(ingredients, mixerFoods(data.foods), allergenFilter.gruppen, source), MIXER_HREF);
}

/** „Bearbeiten“: Läuft die Bearbeitung dieses Shakes schon, geht sie weiter. */
function startEdit(shake: SavedShake): void {
  if (!data) return;
  if (draft.edit?.original.id === shake.id) location.hash = MIXER_DONE_HREF;
  else void replaceDraft(editDraft(shake, mixerFoods(data.foods)), MIXER_DONE_HREF);
}

async function removeShake(shake: SavedShake): Promise<void> {
  if (!(await confirmShakeDelete(shake.name))) return;
  const result = await userStore.deleteShake(shake.id);
  if (!result.ok) {
    announce(result.reason === 'defekt' ? 'speicher.gesperrt' : 'speicher.fehler');
    return;
  }
  if (result.data) showUser(result.data);
  if (lastSaved?.id === shake.id) lastSaved = null;
  if (draft.edit?.original.id === shake.id) {
    draft = emptyDraft();
    keepDraft();
  }
  history.replaceState(null, '', SHAKES_HREF);
  render();
  announce(result.photoLeft ? 'shakes.geloescht.fotorest' : 'shakes.geloescht');
}

const photoActions = (id: string): PhotoActions => ({
  async save(file) {
    const prepared = await preparePhoto(file);
    if (!prepared.ok) return { ok: false, message: `foto.fehler.${prepared.reason}` };
    const result = await userStore.savePhoto(id, prepared.photo);
    if (result.ok) return { ok: true, photo: prepared.photo };
    const messages = { defekt: 'speicher.gesperrt', speicher: 'foto.fehler.speicher', fehlt: 'shakes.fehlt' } as const;
    return { ok: false, message: messages[result.reason] };
  },
  async remove() {
    return (await confirmPhotoDelete()) ? userStore.deletePhoto(id) : null;
  },
});

/** Fotos für die Listen; `failed`, wenn der Fotospeicher nicht lesbar ist. */
async function loadPhotos(): Promise<{ photos: Map<string, Photo>; failed: boolean }> {
  const entries: PhotoEntry[] | null = await photoStore.entries().catch(() => null);
  return { photos: new Map(entries ?? []), failed: entries === null };
}

/** „Meine Shakes“: Liste oder ein einzelner Shake, frisch aus dem Speicher. */
async function renderShakes(id: string | null, initial: boolean): Promise<void> {
  if (!data) return;
  const current = renderCount;
  const foods = mixerFoods(data.foods);
  main.replaceChildren();
  const own = await userStore.loadShakes();
  await loadMixerSettings();
  const { photos, failed } = await loadPhotos();
  if (current !== renderCount) return;
  releasePhotoUrls();
  const filter = allergenFilter.gruppen;
  const shake = own.shakes.find((entry) => entry.id === id);
  if (own.status === 'defekt') main.replaceChildren(...shakesProblem('shakes.defekt'));
  else if (id === null) {
    const problem = failed ? 'foto.fehler.laden' : undefined;
    main.replaceChildren(...shakesView(own.shakes, foods, filter, photos, problem));
  } else if (shake) {
    const back = fromFavorites ? ({ href: FAVORITES_HREF, label: 'zurueck.favoriten' } as const) : undefined;
    const photo = photoSection(shake.name, photos.get(shake.id) ?? null, failed, photoActions(shake.id));
    const actions = { edit: () => startEdit(shake), load: () => void loadToMixer(shake.ingredients, { name: shake.name, portion: false }) };
    main.replaceChildren(...shakeView(shake, foods, () => void removeShake(shake), filter, back, photo, actions));
  }
  else main.replaceChildren(...shakesProblem('shakes.fehlt'));
  setTitle(shake?.name ?? t('shakes.titel'));
  window.scrollTo(0, 0);
  if (!initial) focusHeading();
}

/** Favoriten: Rezepte und eigene Shakes, die Shakes frisch aus dem Speicher. */
async function renderFavorites(): Promise<boolean> {
  if (!data) return false;
  const current = renderCount;
  const own = await userStore.loadShakes();
  await loadMixerSettings();
  const { photos } = await loadPhotos();
  if (current !== renderCount) return false;
  releasePhotoUrls();
  const shakes = own.shakes.filter((shake) => user.favorites.includes(shake.id));
  const list = shakeList(shakes, mixerFoods(data.foods), allergenFilter.gruppen, photos);
  const problem = own.status === 'defekt' ? 'shakes.defekt' : undefined;
  main.replaceChildren(page(...favoritesView(favoriteRecipes(), { list, count: shakes.length }, problem)));
  return true;
}

/** Scrollstand und Fokus, nachdem eine Liste gezeichnet ist. */
function restorePosition(initial: boolean): void {
  window.scrollTo(0, scroll[list]);
  const href = openedRecipe === null ? null : recipeHref(openedRecipe);
  const card = href === null ? null : main.querySelector<HTMLElement>(`a[href="${href}"]`);
  openedRecipe = null;
  if (card) card.focus({ preventScroll: true });
  else if (!initial) focusHeading();
}

/** Die Adresse vor dem letzten Wechsel. */
let cameFrom = '';

/**
 * Unter der Prüfseite liegt im Verlauf immer der Mixer, auch wenn sie anders erreicht wurde
 * („Bearbeiten“, Start der App). So führt jedes Zurück dorthin und keines wieder hierher.
 */
function keepMixerBelow(): void {
  if (history.state?.mixerBelow) return;
  if (cameFrom !== MIXER_HREF) {
    history.replaceState(null, '', MIXER_HREF);
    history.pushState(null, '', MIXER_DONE_HREF);
  }
  history.replaceState({ mixerBelow: true }, '');
}

function renderMixer(initial: boolean): void {
  if (!data) return;
  const foods = mixerFoods(data.foods);
  const filter = allergenFilter.gruppen;
  const id = shakeIdFromHash(location.hash);
  if (id !== null || location.hash === SHAKES_HREF) {
    void renderShakes(id, initial);
    return;
  }
  if (location.hash === MIXER_SAVED_HREF && lastSaved) {
    const problem = lastPhotoFailed ? 'shakes.gespeichert.ohnefoto' : undefined;
    main.replaceChildren(...savedView(lastSaved, foods, filter, problem));
    setTitle(t('mixer.gespeichert'));
  } else if (location.hash === MIXER_DONE_HREF && (draft.mix.size > 0 || (draft.edit && draftIngredients(draft, foods).length > 0))) {
    releasePhotoUrls();
    keepMixerBelow();
    const edit = { copy: saveCopy, cancel: cancelEdit };
    main.replaceChildren(...summaryView(draft, foods, saveShake, filter, edit, keepDraft, () => history.back()));
    setTitle(t(draft.edit ? 'bearbeiten.titel' : 'mixer.pruefen'));
  } else {
    if (location.hash !== MIXER_HREF) history.replaceState(null, '', MIXER_HREF);
    const { content, bar } = mixerView(draft, foods, {
      filter,
      recent: recentFoodIds,
      onFilter: changeFilter,
      onUsed: rememberFood,
      onChange: keepDraft,
      onCancelEdit: cancelEdit,
    });
    root!.setAttribute('data-ansicht', 'mixer');
    main.replaceChildren(...content);
    bottom.insertBefore(bar, status);
    setTitle(t(draft.edit ? 'bearbeiten.titel' : 'mixer.titel'));
  }
  window.scrollTo(0, 0);
  if (!initial) focusHeading();
}

function render(initial = false): void {
  renderCount += 1;
  status.textContent = '';
  document.querySelector('dialog')?.close();
  bottom.querySelector('.mixer-bar')?.remove();
  root!.removeAttribute('data-ansicht');
  nav.hidden = false;
  if (!data) {
    main.replaceChildren(header(), page(...dataError()));
    return;
  }

  const id = recipeIdFromHash(location.hash);
  // Ein aus den Favoriten geöffneter Shake führt dorthin zurück.
  if (shakeIdFromHash(location.hash) === null) fromFavorites = false;
  else if (list === 'favoriten') fromFavorites = true;
  if (id === null) list = pageFromHash(location.hash);
  for (const { page: target, link } of navLinks) {
    if (target === list) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }

  if (id !== null) {
    const recipe = data.collection.recipes.find((entry) => entry.id === id);
    if (recipe) {
      openedRecipe = recipe.id;
      const back = list === 'favoriten' ? { href: FAVORITES_HREF, label: t('zurueck.favoriten') } : undefined;
      const ingredients = recipe.ingredients.map(({ foodId, amount }) => ({ foodId, amount }));
      main.replaceChildren(detail(recipe, data.foods, back, () => void loadToMixer(ingredients, { name: recipe.title.de, portion: true })));
      setTitle(recipe.title.de);
    } else {
      main.replaceChildren(header(), page(...notFound(OVERVIEW_HREF)));
      setTitle(t('fehlt.titel'));
    }
    window.scrollTo(0, 0);
    if (!initial) focusHeading();
    return;
  }

  if (legal && isLegalHash(location.hash)) {
    const imprint = location.hash === IMPRINT_HREF;
    main.replaceChildren(page(...(imprint ? imprintView(legal) : privacyView(legal))));
    setTitle(t(imprint ? 'impressum.titel' : 'datenschutz.titel'));
    window.scrollTo(0, 0);
    if (!initial) focusHeading();
    return;
  }

  if (list === 'mixer') {
    openedRecipe = null;
    renderMixer(initial);
    return;
  }

  if (list === 'rezepte') {
    main.replaceChildren(...overviewView);
    setTitle(t('seite.titel'));
  } else if (list === 'favoriten') {
    setTitle(t('favoriten.titel'));
    main.replaceChildren();
    void renderFavorites().then((shown) => shown && restorePosition(initial));
    return;
  } else {
    const info = infoView(user.name, {
      saveName: async (name) => {
        if (!saved(await userStore.setName(name))) return null;
        announce(user.name ? 'name.gespeichert' : 'name.entfernt');
        return user.name;
      },
      deleteData,
      exportData,
      importData,
    });
    main.replaceChildren(page(...info));
    setTitle(t('info.titel'));
  }

  restorePosition(initial);
}

/** Herz in Übersicht, Detail, Favoriten und bei eigenen Shakes. */
main.addEventListener('click', (event) => {
  const button = (event.target as Element).closest('[data-favorite]');
  const id = button?.getAttribute('data-favorite');
  if (!id) return;
  void userStore.toggleFavorite(id).then((result) => {
    if (!saved(result) || list !== 'favoriten' || recipeIdFromHash(location.hash) !== null) return;
    // In der Favoritenansicht verschwindet die Karte; der Fokus geht zur Überschrift.
    void renderFavorites().then((shown) => shown && focusHeading());
  });
});

function showWelcome(): void {
  nav.hidden = true;
  setTitle(t('start.willkommen'));
  main.replaceChildren(
    header(),
    page(
      ...welcomeView((name) => {
        void userStore.finishWelcome(name).then((result) => {
          if (result.ok) showUser(result.data);
          const proceed = () => {
            render();
            if (!result.ok) saved(result);
          };
          if (isStandalone()) proceed();
          else showInstall(proceed);
        });
      }),
    ),
  );
}

/** Zweiter Schritt beim ersten Start. */
function showInstall(onDone: () => void): void {
  nav.hidden = true;
  setTitle(t('install.titel'));
  main.replaceChildren(header(), page(...installView(onDone)));
  window.scrollTo(0, 0);
  focusHeading();
}

/** Neue Version anbieten. Gespeicherte Nutzerdaten liegen getrennt vom App-Cache und bleiben. */
function watchForUpdates(): void {
  const update = registerSW({
    onNeedRefresh: () => {
      void loadVersionInfo().then((info) => {
        bottom.querySelector('.sheet')?.remove();
        bottom.prepend(updateSheet(info, () => void update(true)));
      });
    },
    onRegisteredSW: (_url, registration) => {
      // Eine lange geöffnete App sucht sonst nie nach einer neuen Version.
      const check = () => {
        if (navigator.onLine && document.visibilityState === 'visible') void registration?.update().catch(() => undefined);
      };
      document.addEventListener('visibilitychange', check);
      window.setInterval(check, 60 * 60 * 1000);
    },
  });
}

function showLoadError(): void {
  nav.hidden = false;
  setTitle(t('speicher.titel'));
  main.replaceChildren(
    header(),
    page(
      ...loadErrorView({
        retry: () => void start(false),
        reset: () => void deleteData().then((done) => done && render()),
        proceed: () => render(),
      }),
    ),
  );
}

async function start(initial: boolean): Promise<void> {
  const result: LoadResult = await userStore.load();
  await loadMixerSettings();
  // Nur beim Start: Später gilt, was im Mixer steht.
  if (initial && data) draft = draftFrom(await userStore.loadDraft(mixerFoods(data.foods)));
  showUser(result.data);
  if (data && result.status === 'defekt') {
    showLoadError();
    if (!initial) focusHeading();
  } else if (data && !result.data.welcomed && location.hash.length <= OVERVIEW_HREF.length) {
    showWelcome();
  } else {
    render(initial);
  }
}

history.scrollRestoration = 'manual';
window.addEventListener('hashchange', (event) => {
  const old = new URL(event.oldURL).hash;
  cameFrom = old;
  if (recipeIdFromHash(old) === null && !isLegalHash(old)) scroll[pageFromHash(old)] = window.scrollY;
  render();
});
// Änderungen aus einem zweiten Tab übernehmen.
window.addEventListener('storage', (event) => {
  const onShakes = [SHAKES_HREF, FAVORITES_HREF].includes(location.hash) || shakeIdFromHash(location.hash) !== null;
  if (onShakes && (event.key === null || event.key === SHAKES_KEY)) render();
  if (event.key === null || event.key === FILTER_KEY) {
    // Ein in einem anderen Tab gesetzter Filter gilt sofort auch hier.
    void loadMixerSettings().then(() => {
      // Übersicht und Rezept sind schon nachgezogen; die übrigen Ansichten neu zeichnen.
      if (pageFromHash(location.hash) === 'mixer' || onShakes) render();
    });
  }
  // Es gibt genau einen Entwurf: Was ein anderer Tab ändert oder entfernt, gilt auch hier.
  // Sonst schriebe dieser Tab einen gespeicherten oder gelöschten Stand zurück.
  if (data && (event.key === null || event.key === DRAFT_KEY)) {
    draft = draftFrom(parseDraft(event.newValue, mixerFoods(data.foods)));
    if (pageFromHash(location.hash) === 'mixer') render();
  }
  if (event.key !== null && event.key !== DATA_KEY) return;
  void userStore.load().then((result) => showUser(result.data));
});
void start(true);
// Reste gelöschter Shakes entfernen, falls das beim Löschen nicht gelang.
void userStore.cleanupPhotos();
// Ohne await: Die Antwort ändert nichts am Ablauf.
void requestPersistence(navigator.storage);
watchForUpdates();
