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
  CUSTOM_KEY,
  PREFS_KEY,
  type FilterLoad,
  type LoadResult,
  type PrefsLoad,
  type SaveResult,
  type UserData,
} from '../kern/nutzerdaten';
import { emptyPrefs } from '../kern/vorlieben';
import { prefsView } from './vorlieben';
import { parseDraft, type DraftState } from '../kern/entwurf';
import { customToFood, usageCount, type CustomFood, type CustomInput } from '../kern/eigene-zutaten';
import { changeAmount, mixIngredients } from '../kern/mixer';
import { copyName } from '../kern/uebernehmen';
import { isNameTooLong } from '../kern/name';
import { parseCollection, type Collection } from '../kern/rezepte';
import type { SavedShake } from '../kern/shakes';
import { backupFileName, createBackup } from '../kern/sicherung';
import { registerSW } from 'virtual:pwa-register';
import { updateBar, updateState } from './aktualisierung';
import { installView, isStandalone } from './installation';
import { revealAboveBar, watchSpace } from './platz';
import { draftIngredients, editDraft, emptyDraft, loadDraft, mixerFoods, mixerView, savedView, shakeList, shakesProblem, shakesView, shakeView, summaryView, type Draft } from './mixer';
import { confirmCustomDelete, confirmDelete, confirmPhotoDelete, confirmPrefsReset, confirmReplaceMix, confirmRestore, confirmShakeDelete, favoritesView, infoView, loadErrorView, welcomeView } from './ansichten';
import { customFormView, customListView } from './eigene-zutaten';
import generatorJson from '../inhalte/generator.json';
import templatesJson from '../inhalte/vorlagen.json';
import { parseGeneratorData, parseTemplates, type GeneratorData, type TemplateData } from '../kern/generator';
import { chooseIdeaIngredient, ideasView, resetIdeas } from './ideen';
import { registerCustomNutrition } from './werte';
import type { Photo, PhotoEntry } from '../kern/foto';
import { photoSection, preparePhoto, releasePhotoUrls, type PhotoActions } from './foto';
import { indexedDbPhotos } from './foto-speicher';
import { registerRecipes, showMarks } from './markierung';
import { detail } from './detail';
import { el, icon, type IconName } from './dom';
import { showFavorites } from './herz';
import {
  CUSTOM_HREF,
  CUSTOM_NEW_HREF,
  customIdFromHash,
  isCustomHash,
  FAVORITES_HREF,
  IDEAS_HREF,
  IMPRINT_HREF,
  INFO_HREF,
  MIXER_DONE_HREF,
  MIXER_HREF,
  MIXER_SAVED_HREF,
  OVERVIEW_HREF,
  PREFS_HREF,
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
import { dataError, notFound, overview, type OwnShakes } from './uebersicht';
import { infoLink } from './info-knopf';
import { trenneAnzeige } from './trennstellen';

const root = document.querySelector('#app');
if (!root) throw new Error('#app fehlt in index.html');
// Lange Wörter bekommen weiche Trennstellen, damit sie auch ohne Silbentrennungs-Wörterbuch des Geräts sinnvoll umbrechen.
trenneAnzeige();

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
  { page: 'ideen', href: IDEAS_HREF, icon: 'lightbulb', label: 'nav.ideen' },
  { page: 'favoriten', href: FAVORITES_HREF, icon: 'heart', label: 'nav.favoriten' },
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
// Eine Fußleiste (Bereich contentinfo): Sicherheitssatz, Mixer-Leiste und Navigation liegen so in einem Bereich der Seite.
const bottom = el(
  'footer',
  { class: 'app-bottom' },
  status,
  el('div', { class: 'safety-bar', role: 'note' }, icon('info'), el('span', {}, t('sicherheit.satz'))),
  nav,
);
/** Steht über jeder Ansicht, solange der gespeicherte Filter nicht lesbar ist. */
const filterAlarm = el('p', { class: 'filter-defekt', role: 'alert' }, t('filter.defekt'));
filterAlarm.hidden = true;
/** Ganz oben: „Neue Version verfügbar“. Leer, solange keine neue Version bereitsteht. */
const updateNotice = updateBar(() => void applyUpdate());
/** Wartet eine neue Version? Steuert den Eintrag „App aktualisieren“ auf der Info-Seite. */
const updateWaiting = updateState();
root.replaceChildren(updateNotice.element, filterAlarm, main, bottom);
watchSpace(root, bottom);

const header = (...actions: Node[]) =>
  el('header', { class: 'app-header' }, el('span', { class: 'brand' }, icon('cup-soda'), el('span', {}, t('app.name'))), ...actions);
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
/** Geschmacksvorlieben für die Shake-Ideen; `defekt`: gespeichert, aber nicht lesbar. */
let prefs: PrefsLoad = { status: 'ok', prefs: emptyPrefs() };

async function loadPrefs(): Promise<void> {
  prefs = await userStore.loadPrefs();
}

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
  // Die Karten eigener Shakes auf der Startseite tragen die Markierung schon beim Bauen.
  overviewState?.redrawOwn();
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

/** Eigene Zutaten der Person; `defekt`: gespeichert, aber nicht lesbar (nichts wird überschrieben). */
let customs: CustomFood[] = [];
let customsStatus: 'ok' | 'defekt' = 'ok';
/** Gespeicherte Shakes: `defekt` heißt gespeichert, aber nicht lesbar (der Mixer warnt davor). */
let shakesStatus: 'ok' | 'defekt' = 'ok';

async function loadShakesStatus(): Promise<void> {
  shakesStatus = (await userStore.loadShakes()).status;
}
/** Alle Zutaten des Mixers: die mitgelieferten und die eigenen. */
const mixFoods = (): Food[] => mixerFoods([...(data?.foods ?? []), ...customs.map(customToFood)]);

async function loadCustoms(): Promise<void> {
  const loaded = await userStore.loadCustoms();
  customs = loaded.customs;
  customsStatus = loaded.status;
  registerCustomNutrition(customs);
}
/** Eigene Shakes für „Meine“ und die Suche der Startseite, frisch aus dem Speicher. */
async function loadOwnShakes(): Promise<OwnShakes> {
  const [own] = await Promise.all([userStore.loadShakes(), loadMixerSettings(), loadCustoms()]);
  shakesStatus = own.status;
  const { photos } = await loadPhotos();
  releasePhotoUrls();
  const foods = mixFoods();
  return {
    readable: own.status !== 'defekt',
    shakes: own.shakes,
    foods: [...(data?.foods ?? []), ...customs.map(customToFood)],
    // Filter und Fotos gelten beim Zeichnen, damit eine spätere Änderung des Filters sofort wirkt.
    list: (shakes, inOrder) => shakeList(shakes, foods, allergenFilter.gruppen, photos, inOrder),
  };
}

// Die Übersicht wird nur einmal gebaut, damit Auswahl und Filter beim Zurückgehen erhalten bleiben.
const overviewState = data ? overview(data.collection, data.foods, { load: loadOwnShakes }) : null;
const overviewPage = el('div', { class: 'page' }, ...(overviewState?.nodes ?? []));
const overviewView = [header(infoLink()), overviewPage];

const scroll: Record<ListPage, number> = { rezepte: 0, mixer: 0, ideen: 0, favoriten: 0, info: 0 };
/** Hauptseiten, von denen aus „Info“ erreichbar ist; dorthin führt „Zurück“ auf der Info-Seite. */
const MAIN_HREFS: string[] = [OVERVIEW_HREF, MIXER_HREF, IDEAS_HREF, FAVORITES_HREF];
let infoReturn = OVERVIEW_HREF;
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
  else announce(result.reason === 'defekt' ? 'speicher.gesperrt' : result.reason === 'platz' ? 'speicher.voll' : 'speicher.fehler');
  return result.ok;
}

async function deleteData(): Promise<boolean> {
  if (!(await confirmDelete())) return false;
  const done = await userStore.deleteAll();
  if (done) {
    showUser(defaultData());
    await loadMixerSettings();
    await loadCustoms();
    await loadShakesStatus();
    await loadPrefs();
    draft = emptyDraft();
    lastSaved = null;
    resetIdeas();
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
  const own2 = await userStore.loadCustoms();
  const tastes = await userStore.loadPrefs();
  if (current.status === 'defekt' || own.status === 'defekt' || filter.status === 'defekt' || own2.status === 'defekt' || tastes.status === 'defekt') {
    return 'sicherung.gesperrt';
  }
  const now = new Date();
  // Nicht lesbare Fotos halten die übrige Sicherung nicht auf; die Meldung sagt es.
  const photos = await photoStore.entries().catch(() => null);
  try {
    const text = createBackup(current.data, own.shakes, now, filter.gruppen, photos, own2.customs, tastes.prefs);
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
      await loadCustoms();
      await loadShakesStatus();
      await loadPrefs();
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
  // Nie still kürzen: Ein zu langer Name (etwa aus einem alten Zwischenstand) wird nicht gespeichert.
  if (isNameTooLong(draft.name)) return announce('shakes.name.zulang');
  const foods = mixFoods();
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
      platz: 'speicher.voll',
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
    const messages = { defekt: 'speicher.gesperrt', speicher: 'speicher.fehler', platz: 'speicher.voll', voll: 'shakes.voll' } as const;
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
  if (isNameTooLong(draft.name)) return announce('shakes.name.zulang');
  const ingredients = draftIngredients(draft, mixFoods());
  // Frisch gelesen: Der Name darf auch keinem anderen gespeicherten Shake gleichen.
  const existing = (await userStore.loadShakes()).shakes.map((shake) => shake.name);
  await addShake(copyName(draft.name, draft.edit.original.name, existing), ingredients);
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
  await replaceDraft(loadDraft(ingredients, mixFoods(), allergenFilter.gruppen, source), MIXER_HREF);
}

/** „Bearbeiten“: Läuft die Bearbeitung dieses Shakes schon, geht sie weiter. */
function startEdit(shake: SavedShake): void {
  if (!data) return;
  if (draft.edit?.original.id === shake.id) location.hash = MIXER_DONE_HREF;
  else void replaceDraft(editDraft(shake, mixFoods()), MIXER_DONE_HREF);
}

async function removeShake(shake: SavedShake): Promise<void> {
  if (!(await confirmShakeDelete(shake.name))) return;
  const result = await userStore.deleteShake(shake.id);
  if (!result.ok) {
    announce(result.reason === 'defekt' ? 'speicher.gesperrt' : result.reason === 'platz' ? 'speicher.voll' : 'speicher.fehler');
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
    const messages = { defekt: 'speicher.gesperrt', speicher: 'foto.fehler.speicher', platz: 'foto.fehler.speicher', fehlt: 'shakes.fehlt' } as const;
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
  main.replaceChildren();
  const own = await userStore.loadShakes();
  shakesStatus = own.status;
  await loadMixerSettings();
  const foods = mixFoods();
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
  const list = shakeList(shakes, mixFoods(), allergenFilter.gruppen, photos);
  const problem = own.status === 'defekt' ? 'shakes.defekt' : undefined;
  main.replaceChildren(
    header(infoLink()),
    el('div', { class: 'page' }, ...favoritesView(favoriteRecipes(), { list, count: shakes.length }, problem)),
  );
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

/** Der in der Mixer-Suche nicht gefundene Begriff, mit dem das Formular „Neue eigene Zutat“ beginnt. */
let pendingCustomName: string | null = null;
/** Wohin es nach dem Anlegen, Übernehmen oder Abbrechen zurückgeht: zum Mixer oder zu den Ideen. */
let pendingCustomBack: typeof MIXER_HREF | typeof IDEAS_HREF = MIXER_HREF;

const CUSTOM_PROBLEMS = {
  defekt: 'speicher.gesperrt',
  speicher: 'speicher.fehler',
  platz: 'speicher.voll',
  voll: 'eigen.fehler.voll',
  ungueltig: 'eigen.fehler.ungueltig',
  fehlt: 'eigen.fehler.fehlt',
} as const;

/** Eigene Zutaten: Liste, Formular zum Anlegen und Bearbeiten; frisch aus dem Speicher. */
async function renderCustoms(initial: boolean, notice?: string): Promise<void> {
  if (!data) return;
  const current = renderCount;
  main.replaceChildren();
  await loadCustoms();
  const own = await userStore.loadShakes();
  if (current !== renderCount) return;
  const hash = location.hash;
  const editId = customIdFromHash(hash);
  const existing = editId === null ? undefined : customs.find((entry) => entry.id === editId);
  const everything = [...data.foods, ...customs.map(customToFood)];
  if (customsStatus === 'defekt' || (hash !== CUSTOM_HREF && editId !== null && !existing)) {
    main.replaceChildren(
      ...customListView(customs, { remove: () => undefined }, customsStatus === 'defekt' ? 'eigen.defekt' : 'eigen.fehler.fehlt'),
    );
    setTitle(t('eigen.titel'));
  } else if (hash === CUSTOM_HREF) {
    const remove = async (custom: CustomFood): Promise<void> => {
      // Nicht lesbare Shakes lassen sich nicht zählen; sie werden beim Löschen nie angefasst.
      const used = own.status === 'defekt' ? -1 : usageCount(custom.id, own.shakes);
      if (!(await confirmCustomDelete(custom.name, used))) return;
      const result = await userStore.deleteCustom(custom.id);
      if (!result.ok) {
        announce(
          result.reason === 'fehlt'
            ? 'eigen.fehler.fehlt'
            : result.reason === 'defekt'
              ? 'speicher.gesperrt'
              : result.reason === 'platz'
                ? 'speicher.voll'
                : 'speicher.fehler',
        );
        return;
      }
      // Der Mixer-Zwischenstand bleibt unberührt: Eine nicht mehr bekannte Zutat wird beim Speichern eines neuen Shakes nicht übernommen, beim Bearbeiten bleibt sie im gespeicherten Shake.
      await renderCustoms(false, t('eigen.geloescht'));
    };
    main.replaceChildren(...customListView(customs, { remove: (custom) => void remove(custom) }, undefined, notice));
    setTitle(t('eigen.titel'));
  } else {
    const fromUnknown = existing === undefined && pendingCustomName !== null;
    main.replaceChildren(
      ...customFormView({
        ...(existing ? { existing } : {}),
        ...(pendingCustomName !== null ? { name: pendingCustomName, fromUnknown } : {}),
        foods: everything,
        save: async (input: CustomInput) => {
          const result = existing ? await userStore.updateCustom(existing.id, input) : await userStore.addCustom(input);
          if (!result.ok) return CUSTOM_PROBLEMS[result.reason];
          const backToMixer = pendingCustomName !== null;
          const backTo = pendingCustomBack;
          pendingCustomName = null;
          pendingCustomBack = MIXER_HREF;
          await loadCustoms();
          // Eine neu angelegte Zutat ist gleich gewählt: im Mixer mit einer Schrittweite, in den Ideen als gewählte Zutat.
          if (backToMixer && 'custom' in result) {
            const created = customToFood(result.custom);
            if (backTo === IDEAS_HREF) chooseIdeaIngredient(created.id);
            else if (created.mixer) {
              draft.mix = changeAmount(draft.mix, created, 1, mixFoods());
              if (draft.mix.has(created.id)) rememberFood(created.id);
              keepDraft();
            }
          }
          history.replaceState(null, '', backToMixer ? backTo : CUSTOM_HREF);
          render();
          announce('eigen.gespeichert');
          return null;
        },
        useExisting: (food) => {
          // Die Person nimmt die vorhandene Zutat: Beim Anlegen kommt sie in den Mixer, beim Bearbeiten ändert sich nichts.
          const backTo = pendingCustomBack;
          if (!existing && backTo === IDEAS_HREF) chooseIdeaIngredient(food.id);
          else if (!existing && food.mixer) {
            draft.mix = changeAmount(draft.mix, food, 1, mixFoods());
            if (draft.mix.has(food.id)) rememberFood(food.id);
            keepDraft();
          }
          const backToMixer = pendingCustomName !== null || !existing;
          pendingCustomName = null;
          pendingCustomBack = MIXER_HREF;
          location.hash = backToMixer ? backTo : CUSTOM_HREF;
        },
        cancel: () => {
          const backToMixer = pendingCustomName !== null;
          const backTo = pendingCustomBack;
          pendingCustomName = null;
          pendingCustomBack = MIXER_HREF;
          location.hash = backToMixer ? backTo : CUSTOM_HREF;
        },
      }),
    );
    setTitle(t(existing ? 'eigen.form.bearbeiten' : 'eigen.form.neu'));
  }
  window.scrollTo(0, 0);
  if (!initial) focusHeading();
}

/** Daten und Vorlagen der Shake-Ideen; einmal geprüft, bei Fehlern gibt es keine Ideen statt falscher. */
let generatorData: { data: GeneratorData; templates: TemplateData } | null | undefined;
function ideaData(): { data: GeneratorData; templates: TemplateData } | null {
  if (generatorData !== undefined || !data) return generatorData ?? null;
  const parsed = parseGeneratorData(generatorJson, data.foods);
  const templates = parseTemplates(templatesJson, data.foods);
  if (!parsed.ok) console.error('Generatordaten ungültig:', parsed.errors);
  if (!templates.ok) console.error('Vorlagen ungültig:', templates.errors);
  generatorData = parsed.ok && templates.ok ? { data: parsed.data, templates: templates.data } : null;
  return generatorData;
}

/** Shake-Ideen: Allergenfilter und eigene Zutaten frisch aus dem Speicher. */
async function renderIdeas(initial: boolean): Promise<void> {
  if (!data) return;
  const current = renderCount;
  main.replaceChildren();
  await Promise.all([loadMixerSettings(), loadCustoms(), loadPrefs()]);
  if (current !== renderCount) return;
  const generator = ideaData();
  if (!generator) {
    main.replaceChildren(header(), page(...dataError()));
    return;
  }
  main.replaceChildren(
    ...ideasView({
      data: generator.data,
      templates: generator.templates,
      foods: mixFoods(),
      filter: allergenFilter.gruppen,
      filterReadable: allergenFilter.status === 'ok',
      prefs: prefs.prefs,
      prefsReadable: prefs.status === 'ok',
      create: (name) => {
        pendingCustomName = name;
        pendingCustomBack = IDEAS_HREF;
        location.hash = CUSTOM_NEW_HREF;
      },
      adjust: (ingredients) => void loadToMixer(ingredients, { name: t('ideen.mixer.name'), portion: false }),
    }),
  );
  setTitle(t('ideen.titel'));
  window.scrollTo(0, 0);
  if (!initial) focusHeading();
  // Das Freitextfeld liegt nie halb hinter der festen Navigation.
  const wish = main.querySelector<HTMLElement>('#ideen-wunsch');
  if (wish) revealAboveBar(wish, bottom);
}

/** Wohin „Zurück“ in den Vorlieben führt: zu den Ideen oder zu Info, je nachdem, woher die Person kam. */
let prefsReturn: string = IDEAS_HREF;

/** Vorlieben für die Shake-Ideen: Allergenfilter und Vorlieben frisch aus dem Speicher. */
async function renderPrefs(initial: boolean): Promise<void> {
  if (!data) return;
  const current = renderCount;
  main.replaceChildren();
  await Promise.all([loadMixerSettings(), loadPrefs()]);
  if (current !== renderCount) return;
  const view = prefsView({
    foods: data.foods.filter((food) => food.mixer !== undefined),
    filter: allergenFilter.gruppen,
    prefs: prefs.prefs,
    readable: prefs.status === 'ok',
    add: async (list, id) => {
      const result = await userStore.addPref(list, id);
      if (result.ok) prefs = { status: 'ok', prefs: result.prefs };
      return result;
    },
    remove: async (list, id) => {
      const result = await userStore.removePref(list, id);
      if (result.ok) prefs = { status: 'ok', prefs: result.prefs };
      return result;
    },
    reset: async () => {
      if (!(await confirmPrefsReset())) return null;
      const done = await userStore.resetPrefs();
      if (done) prefs = { status: 'ok', prefs: emptyPrefs() };
      return done;
    },
  });
  const info = prefsReturn === INFO_HREF;
  const back = el('a', { class: 'btn btn--primary btn--block', href: prefsReturn, 'data-vorlieben-zurueck': '' }, icon('arrow-left'), t(info ? 'zurueck.info' : 'vorlieben.zurueck.ideen'));
  stepBack(back, 'prefsFrom', prefsReturn);
  main.replaceChildren(page(back, ...view));
  setTitle(t('vorlieben.titel'));
  window.scrollTo(0, 0);
  if (!initial) focusHeading();
}

/** Die Adresse vor dem letzten Wechsel. */
let cameFrom = '';

/**
 * „Zurück“ auf Info und den Rechtsseiten ist ein Schritt im Verlauf, kein neuer Eintrag: Sonst
 * führte die Zurück-Taste von Android wieder auf die Seite, die gerade verlassen wurde. Der
 * Eintrag trägt eine Marke, wenn die Seite davor sicher aus der App stammt (siehe hashchange).
 * Ohne Marke (direkt geöffnet, neu geladen) ersetzt „Zurück“ den Eintrag durch `fallback`.
 */
function stepBack(link: HTMLElement, marker: 'infoFrom' | 'legalFrom' | 'prefsFrom', fallback: string): void {
  link.addEventListener('click', (event) => {
    // Neuer Tab, Strg-Klick und Ähnliches bleiben ein gewöhnlicher Link.
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (history.state?.[marker]) history.back();
    else location.replace(fallback);
  });
}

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
  const foods = mixFoods();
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
      onCreate: (name) => {
        pendingCustomName = name;
        pendingCustomBack = MIXER_HREF;
        location.hash = CUSTOM_NEW_HREF;
      },
      problems: [
        ...(customsStatus === 'defekt' ? (['mixer.problem.eigene'] as const) : []),
        ...(shakesStatus === 'defekt' ? (['mixer.problem.shakes'] as const) : []),
      ],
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
    const view = page(...(imprint ? imprintView(legal) : privacyView(legal)));
    const back = view.querySelector<HTMLElement>(`a[href="${INFO_HREF}"]`);
    if (back) stepBack(back, 'legalFrom', INFO_HREF);
    main.replaceChildren(view);
    setTitle(t(imprint ? 'impressum.titel' : 'datenschutz.titel'));
    window.scrollTo(0, 0);
    if (!initial) focusHeading();
    return;
  }

  if (location.hash !== CUSTOM_NEW_HREF) {
    pendingCustomName = null;
    pendingCustomBack = MIXER_HREF;
  }
  if (isCustomHash(location.hash)) {
    openedRecipe = null;
    void renderCustoms(initial);
    return;
  }
  if (location.hash === IDEAS_HREF) {
    openedRecipe = null;
    void renderIdeas(initial);
    return;
  }
  if (location.hash === PREFS_HREF) {
    openedRecipe = null;
    void renderPrefs(initial);
    return;
  }

  if (list === 'mixer') {
    openedRecipe = null;
    renderMixer(initial);
    return;
  }

  if (list === 'rezepte') {
    main.replaceChildren(...overviewView);
    overviewState?.refreshOwn();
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
      update: { waiting: updateWaiting.waiting, watch: updateWaiting.watch, apply: () => void applyUpdate() },
    });
    const back = el('a', { class: 'btn btn--ghost btn--small', href: infoReturn }, icon('arrow-left'), t('info.zurueck'));
    stepBack(back, 'infoFrom', OVERVIEW_HREF);
    main.replaceChildren(page(back, ...info));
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
          // Der Schritt kommt nur hier vor und nur einmal: „welcomed“ ist schon gespeichert, auch nach „Später“.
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
let applyServiceWorker: ((reload?: boolean) => Promise<void>) | undefined;
let updating = false;

/**
 * „Jetzt aktualisieren“ (Leiste oben und Info-Seite): Nur auf Knopfdruck, nie von selbst.
 * Der Mixer-Entwurf liegt schon nach jeder Änderung im Speicher (keepDraft) und kommt nach dem Neuladen zurück;
 * hier wird der letzte Stand vor dem Neuladen noch einmal festgehalten. Gelingt das nicht, bleibt die App, wie sie ist.
 */
async function applyUpdate(): Promise<void> {
  if (updating) return;
  updating = true;
  window.setTimeout(() => (updating = false), 5000);
  const kept = await userStore.saveDraft(draft);
  if (!kept && draft.mix.size > 0) {
    updating = false;
    announce('speicher.fehler');
    return;
  }
  await applyServiceWorker?.(true);
}

function watchForUpdates(): void {
  applyServiceWorker = registerSW({
    onNeedRefresh: () => {
      // Die Leiste oben und der Eintrag auf der Info-Seite; einen festen Hinweis über der Navigation gibt es nicht mehr.
      updateWaiting.markWaiting();
      updateNotice.show();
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
  // Vor dem Zwischenstand: Er kann eigene Zutaten enthalten.
  await loadCustoms();
  await loadShakesStatus();
  // Nur beim Start: Später gilt, was im Mixer steht.
  if (initial && data) draft = draftFrom(await userStore.loadDraft(mixFoods()));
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
  // Wer „Info“ von einer Hauptseite aus öffnet, kommt mit „Zurück“ dorthin; sonst zu den Rezepten.
  if (pageFromHash(location.hash) === 'info' && pageFromHash(old) !== 'info') {
    // Ohne Adressteil ist es die Übersicht.
    const from = old === '' ? OVERVIEW_HREF : old;
    infoReturn = MAIN_HREFS.includes(from) ? from : OVERVIEW_HREF;
    // Marke: Der Eintrag davor ist diese Hauptseite, „Zurück“ darf also einen Schritt zurückgehen.
    if (location.hash === INFO_HREF && MAIN_HREFS.includes(from)) history.replaceState({ ...history.state, infoFrom: from }, '');
  }
  // Vorlieben, von Ideen oder Info aus geöffnet: „Zurück“ geht dorthin einen Schritt zurück.
  if (location.hash === PREFS_HREF) {
    prefsReturn = old === INFO_HREF ? INFO_HREF : IDEAS_HREF;
    if (old === INFO_HREF || old === IDEAS_HREF) history.replaceState({ ...history.state, prefsFrom: old }, '');
  }
  // Impressum und Datenschutz, von Info aus geöffnet: „Zurück zu Info“ geht einen Schritt zurück.
  if (isLegalHash(location.hash) && old === INFO_HREF) history.replaceState({ ...history.state, legalFrom: true }, '');
  if (recipeIdFromHash(old) === null && !isLegalHash(old)) scroll[pageFromHash(old)] = window.scrollY;
  render();
});
// Änderungen aus einem zweiten Tab übernehmen.
window.addEventListener('storage', (event) => {
  const onShakes = [SHAKES_HREF, FAVORITES_HREF].includes(location.hash) || shakeIdFromHash(location.hash) !== null;
  if (onShakes && (event.key === null || event.key === SHAKES_KEY)) render();
  // Die Startseite liest die eigenen Shakes beim nächsten Bedarf neu.
  if (pageFromHash(location.hash) === 'rezepte' && recipeIdFromHash(location.hash) === null && (event.key === null || event.key === SHAKES_KEY)) {
    overviewState?.refreshOwn();
  }
  if (event.key === null || event.key === SHAKES_KEY) {
    void loadShakesStatus().then(() => {
      if (pageFromHash(location.hash) === 'mixer' && location.hash === MIXER_HREF) render();
    });
  }
  if (event.key === null || event.key === FILTER_KEY) {
    // Ein in einem anderen Tab gesetzter Filter gilt sofort auch hier.
    void loadMixerSettings().then(() => {
      // Übersicht und Rezept sind schon nachgezogen; die übrigen Ansichten neu zeichnen.
      if (['mixer', 'ideen'].includes(pageFromHash(location.hash)) || onShakes) render();
    });
  }
  // Es gibt genau einen Entwurf: Was ein anderer Tab ändert oder entfernt, gilt auch hier.
  // Sonst schriebe dieser Tab einen gespeicherten oder gelöschten Stand zurück.
  if (data && (event.key === null || event.key === DRAFT_KEY)) {
    draft = draftFrom(parseDraft(event.newValue, mixFoods()));
    if (pageFromHash(location.hash) === 'mixer') render();
  }
  // Vorlieben aus einem anderen Tab.
  if (event.key === null || event.key === PREFS_KEY) {
    void loadPrefs().then(() => {
      if (pageFromHash(location.hash) === 'ideen') render();
    });
  }
  // Eigene Zutaten aus einem anderen Tab; ein offenes Formular wird nicht neu gezeichnet.
  if (event.key === null || event.key === CUSTOM_KEY) {
    const editing = location.hash === CUSTOM_NEW_HREF || customIdFromHash(location.hash) !== null;
    void loadCustoms().then(() => {
      if (!editing && ['mixer', 'ideen'].includes(pageFromHash(location.hash))) render();
    });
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
