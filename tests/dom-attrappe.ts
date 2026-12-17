/** Kleine DOM-Attrappe: gerade genug für el(), icon() und die Rezeptseite, ohne zusätzliches Paket. */
export class Element {
  attributes: Record<string, string> = {};
  children: (Element | string)[] = [];
  style = { setProperty: (_name: string, _value: string) => undefined };
  hidden = false;
  tabIndex = 0;
  private listeners: Record<string, (() => void)[]> = {};

  constructor(readonly tag: string) {}

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }

  removeAttribute(name: string): void {
    delete this.attributes[name];
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }

  addEventListener(type: string, listener: () => void): void {
    (this.listeners[type] ??= []).push(listener);
  }

  click(): void {
    this.fire('click');
  }

  fire(type: string): void {
    for (const listener of this.listeners[type] ?? []) listener();
  }

  append(...nodes: (Element | string)[]): void {
    this.children.push(...nodes);
  }

  replaceChildren(...nodes: (Element | string)[]): void {
    this.children = nodes;
  }

  get childElementCount(): number {
    return this.children.filter((child) => typeof child !== 'string').length;
  }

  get textContent(): string {
    return this.children.map((child) => (typeof child === 'string' ? child : child.textContent)).join('');
  }

  set textContent(value: string) {
    this.children = [value];
  }

  descendants(): Element[] {
    return this.children.flatMap((child) => (typeof child === 'string' ? [] : [child, ...child.descendants()]));
  }

  /** Alle Nachfahren mit diesem Tag, in Dokumentreihenfolge. */
  all(tag: string): Element[] {
    return this.descendants().filter((node) => node.tag === tag);
  }
}

export const fakeDocument = {
  createElementNS(_namespace: string, tag: string): unknown {
    return new Element(tag);
  },
  createElement(tag: string): unknown {
    if (tag === 'template') return { content: { firstElementChild: new Element('svg') } };
    return new Element(tag);
  },
};
