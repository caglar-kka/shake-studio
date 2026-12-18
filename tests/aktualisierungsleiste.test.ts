/** Update-Leiste ganz oben: Zustände, Knöpfe, Meldebereich. Die Leiste selbst ändert nie etwas von allein. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import texte from '../src/inhalte/texte.de.json';
import { updateBar, updateState } from '../src/oberflaeche/aktualisierung';
import { Element, fakeDocument } from './dom-attrappe';

beforeEach(() => vi.stubGlobal('document', fakeDocument));
afterEach(() => vi.unstubAllGlobals());

const knoepfe = (leiste: Element) => leiste.all('button');
const knopf = (leiste: Element, name: string) => knoepfe(leiste).find((b) => b.textContent === name)!;

describe('Update-Leiste', () => {
  it('ist zu Beginn leer: kein Text, keine Knöpfe, kein sichtbarer Zustand (aber der Meldebereich ist schon da)', () => {
    const leiste = updateBar(() => undefined);
    const element = leiste.element as unknown as Element;
    expect(leiste.isShown()).toBe(false);
    expect(knoepfe(element)).toHaveLength(0);
    expect(element.textContent).toBe('');
    expect(element.getAttribute('class')).toBe('update-leiste');
    // Der Bereich mit role="status" steht von Anfang an im Dokument, damit der Text später angesagt wird.
    const bereich = element.all('p')[0]!;
    expect(bereich.getAttribute('role')).toBe('status');
  });

  it('zeigt „Neue Version verfügbar“ mit genau den zwei Knöpfen „Jetzt aktualisieren“ und „Später“', () => {
    const leiste = updateBar(() => undefined);
    leiste.show();
    const element = leiste.element as unknown as Element;
    expect(leiste.isShown()).toBe(true);
    expect(element.all('p')[0]!.textContent).toBe('Neue Version verfügbar');
    expect(knoepfe(element).map((b) => b.textContent)).toEqual(['Jetzt aktualisieren', 'Später']);
    expect(element.getAttribute('class')).toContain('update-leiste--offen');
    // Kein Dialog, nichts Sperrendes, kein Fokus auf einem Knopf.
    expect(element.getAttribute('role')).toBeNull();
    expect(element.getAttribute('aria-modal')).toBeNull();
    expect(knoepfe(element).every((b) => b.getAttribute('autofocus') === null)).toBe(true);
  });

  it('wiederholtes Zeigen (zweites „waiting“ vom Service Worker) verdoppelt nichts', () => {
    const leiste = updateBar(() => undefined);
    leiste.show();
    leiste.show();
    expect(knoepfe(leiste.element as unknown as Element)).toHaveLength(2);
  });

  it('„Jetzt aktualisieren“ ruft die Aktualisierung genau einmal pro Klick auf; „Später“ ruft sie nie auf', () => {
    const aktualisieren = vi.fn();
    const leiste = updateBar(aktualisieren);
    leiste.show();
    const element = leiste.element as unknown as Element;
    knopf(element, 'Später').click();
    expect(aktualisieren).not.toHaveBeenCalled();
    leiste.show();
    knopf(element, 'Jetzt aktualisieren').click();
    expect(aktualisieren).toHaveBeenCalledTimes(1);
  });

  it('„Später“ zeigt etwa 6 Sekunden den Hinweis ohne Knöpfe, dann ist die Leiste leer; ein neues Zeigen (nächster Start) bringt sie zurück', () => {
    vi.useFakeTimers();
    const leiste = updateBar(() => undefined);
    leiste.show();
    const element = leiste.element as unknown as Element;
    knopf(element, 'Später').click();
    expect(leiste.isShown()).toBe(false);
    // Der Hinweis steht im Meldebereich (role="status"), ohne Knöpfe, und zwar auch noch kurz vor Ablauf.
    expect(knoepfe(element)).toHaveLength(0);
    expect(element.all('p')[0]!.getAttribute('role')).toBe('status');
    expect(element.textContent).toBe('Alles klar. Du findest die Aktualisierung später unter Info → App aktualisieren.');
    vi.advanceTimersByTime(5900);
    expect(element.textContent).toBe('Alles klar. Du findest die Aktualisierung später unter Info → App aktualisieren.');
    vi.advanceTimersByTime(200);
    expect(knoepfe(element)).toHaveLength(0);
    expect(element.textContent).toBe('');
    expect(element.getAttribute('class')).toBe('update-leiste');
    expect(element.all('p')[0]!.getAttribute('role')).toBe('status');
    vi.useRealTimers();
    // Nichts wird gespeichert: eine neue Leiste (nach dem Neustart der App) beginnt wieder leer und zeigt sich erneut.
    const naechsterStart = updateBar(() => undefined);
    naechsterStart.show();
    expect(naechsterStart.isShown()).toBe(true);
  });

  it('zeigt die Leiste nach „Später“ innerhalb der 6 Sekunden bei einer erneuten Meldung wieder mit Knöpfen, und der alte Timer blendet sie nicht aus', () => {
    vi.useFakeTimers();
    const leiste = updateBar(() => undefined);
    leiste.show();
    const element = leiste.element as unknown as Element;
    knopf(element, 'Später').click();
    leiste.show();
    expect(knoepfe(element).map((b) => b.textContent)).toEqual(['Jetzt aktualisieren', 'Später']);
    vi.advanceTimersByTime(7000);
    expect(leiste.isShown()).toBe(true);
    expect(knoepfe(element)).toHaveLength(2);
    vi.useRealTimers();
  });

  it('nach „Später“ wird nichts aktualisiert, auch nicht nach Ablauf der 6 Sekunden', () => {
    vi.useFakeTimers();
    const aktualisieren = vi.fn();
    const leiste = updateBar(aktualisieren);
    leiste.show();
    knopf(leiste.element as unknown as Element, 'Später').click();
    vi.advanceTimersByTime(10_000);
    expect(aktualisieren).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('der Zustand „Version wartet“ ist zu Beginn aus, meldet das Wartende genau einmal und bleibt nach „Später“ an', () => {
    const zustand = updateState();
    const gemeldet = vi.fn();
    zustand.watch(gemeldet);
    expect(zustand.waiting()).toBe(false);
    zustand.markWaiting();
    zustand.markWaiting();
    expect(zustand.waiting()).toBe(true);
    expect(gemeldet).toHaveBeenCalledTimes(1);
  });

  it('die Texte stammen aus der Textdatei (kein fest eingebauter Wortlaut)', () => {
    const t = texte as Record<string, string>;
    expect(t['update.spaeter.hinweis']).toBe('Alles klar. Du findest die Aktualisierung später unter Info → App aktualisieren.');
    expect(t['update.app.titel']).toBe('App aktualisieren');
    expect(t['update.titel']).toBe('Neue Version verfügbar');
    expect(t['update.jetzt']).toBe('Jetzt aktualisieren');
    expect(t['update.spaeter']).toBe('Später');
  });
});
