import type { Block, Inline, Legal } from '../kern/rechtliches';
import { el, icon } from './dom';
import { IMPRINT_HREF, INFO_HREF, PRIVACY_HREF } from './routen';
import { t, type TextKey } from './texte';

const link = (href: string, key: TextKey) => el('a', { class: 'btn btn--secondary btn--block', href }, t(key));

const card = (...content: Node[]) => el('section', { class: 'card info-card' }, ...content);

const head = (name: 'shield-check' | 'file-text', key: TextKey) =>
  el('div', { class: 'info-card__head' }, icon(name), el('h2', {}, t(key)));

/** Karten unter „Info“. Ohne vollständige Angaben nur der kurze Datenschutzhinweis. */
export function legalCards(legal: Legal | null): HTMLElement[] {
  const short = el(
    'ul',
    { class: 'bullets' },
    ...(['info.datenschutz.konto', 'info.datenschutz.lokal', 'info.datenschutz.netlify'] as const).map((key) =>
      el('li', {}, t(key)),
    ),
  );
  const privacy = card(
    head('shield-check', 'info.datenschutz.titel'),
    short,
    ...(legal ? [link(PRIVACY_HREF, 'datenschutz.oeffnen')] : []),
  );
  return legal ? [privacy, card(head('file-text', 'impressum.titel'), link(IMPRINT_HREF, 'impressum.oeffnen'))] : [privacy];
}

const inline = (parts: Inline[]): (Node | string)[] =>
  parts.map((part) => {
    if (typeof part === 'string') return part;
    if ('href' in part) return el('a', { href: part.href, target: '_blank', rel: 'noopener noreferrer' }, part.text);
    return 'bold' in part ? el('strong', {}, part.bold) : el('code', {}, part.code);
  });

const lines = (content: Inline[][]) => content.map((line) => el('p', {}, ...inline(line)));

function block(entry: Block): Node {
  if (entry.type === 'heading') return el('h2', {}, ...inline(entry.content));
  if (entry.type === 'paragraph') return el('div', { class: 'legal__text' }, ...lines(entry.lines));
  if (entry.type === 'notice') return el('div', { class: 'card legal__notice', role: 'note' }, ...lines(entry.lines));
  // Tabellen als Liste je Zeile: auf schmalen Bildschirmen lesbar.
  return el(
    'div',
    { class: 'stack' },
    ...entry.rows.map((row) =>
      el(
        'dl',
        { class: 'card legal__row' },
        ...row.flatMap((cell, column) => [el('dt', {}, entry.head[column] ?? ''), el('dd', {}, ...inline(cell))]),
      ),
    ),
  );
}

function legalPage(title: TextKey, ...content: Node[]): Node[] {
  return [
    el('a', { class: 'btn btn--ghost btn--small', href: INFO_HREF }, icon('arrow-left'), t('zurueck.info')),
    el('h1', { tabindex: '-1' }, t(title)),
    el('div', { class: 'legal' }, ...content),
  ];
}

export function privacyView(legal: Legal): Node[] {
  return legalPage('datenschutz.titel', el('p', { class: 'draft-mark' }, t('datenschutz.entwurf')), ...legal.privacy.map(block));
}

export function imprintView({ provider }: Legal): Node[] {
  const { name, street, zip, city, email, phone } = provider;
  return legalPage(
    'impressum.titel',
    el('h2', {}, t('impressum.angaben')),
    el('div', { class: 'legal__text' }, el('p', {}, name), el('p', {}, street), el('p', {}, `${zip} ${city}`)),
    el('h2', {}, t('impressum.kontakt')),
    el(
      'div',
      { class: 'legal__text' },
      el('p', {}, `${t('impressum.email')} `, el('a', { href: `mailto:${email}` }, email)),
      ...(phone ? [el('p', {}, `${t('impressum.telefon')} ${phone}`)] : []),
    ),
  );
}
