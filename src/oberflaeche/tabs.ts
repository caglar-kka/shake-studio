import { el } from './dom';

export interface TabDefinition {
  id: string;
  label: string;
  content: Node[];
}

/** Tabs nach WAI-ARIA: Pfeiltasten, Pos1 und Ende wechseln, nur der aktive Tab ist in der Tab-Folge. */
export function tabs(
  label: string,
  definitions: TabDefinition[],
  { selected = 0, onSelect }: { selected?: number; onSelect?: (index: number) => void } = {},
): HTMLElement {
  const entries = definitions.map(({ id, label: text, content }) => ({
    tab: el('button', { class: 'tab', type: 'button', role: 'tab', id: `tab-${id}`, 'aria-controls': id }, text),
    panel: el(
      'section',
      { class: 'tabpanel', role: 'tabpanel', id, 'aria-labelledby': `tab-${id}`, tabindex: '0' },
      ...content,
    ),
  }));

  const select = (index: number): void => {
    entries.forEach(({ tab, panel }, position) => {
      const active = position === index;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      panel.hidden = !active;
    });
    onSelect?.(index);
  };

  entries.forEach(({ tab }, index) => {
    tab.addEventListener('click', () => select(index));
    tab.addEventListener('keydown', (event) => {
      const last = entries.length - 1;
      const target = {
        ArrowRight: index === last ? 0 : index + 1,
        ArrowLeft: index === 0 ? last : index - 1,
        Home: 0,
        End: last,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      select(target);
      entries[target]?.tab.focus();
    });
  });
  select(selected);

  return el(
    'div',
    { class: 'stack' },
    el('div', { class: 'tabs', role: 'tablist', 'aria-label': label }, ...entries.map(({ tab }) => tab)),
    ...entries.map(({ panel }) => panel),
  );
}
