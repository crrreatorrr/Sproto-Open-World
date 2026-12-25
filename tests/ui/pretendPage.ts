/** As much of a page as a screen of rows needs: elements that keep their place, their words and their clicks. */
export interface El {
  tagName: string; id: string; className: string; type: string; hidden: boolean; textContent: string; isConnected: boolean;
  dataset: Record<string, string>; attrs: Record<string, string>; style: Record<string, string>; children: El[]; parentElement: El | null;
  scrollTop: number; offsetWidth: number; offsetHeight: number;
  classList: { add(c: string): void; remove(...c: string[]): void; toggle(c: string, on?: boolean): void; contains(c: string): boolean };
  append(...c: El[]): void; insertBefore(c: El, before: El | null): void; remove(): void; click(): void;
  replaceChildren(...c: El[]): void;
  /** Any other event but a click: what listens for it here, and then above. */
  fire(type: string, event?: object): void;
  dispatchEvent(event: { type: string }): void;
}

export function el(tag: string): El {
  const clicks: ((e: object) => void)[] = [], heard = new Map<string, ((e: object) => void)[]>(), classes = () => e.className.split(' ').filter(Boolean);
  let own = '';
  const take = (c: El) => {
    c.remove();
    c.parentElement = e;
    return c;
  };
  const e = {
    tagName: tag.toUpperCase(), id: '', className: '', type: '', hidden: false, isConnected: true, dataset: {}, attrs: {}, style: {}, children: [] as El[], parentElement: null as El | null,
    scrollTop: 0, offsetWidth: 160, offsetHeight: 28, onfocus: null as (() => void) | null,
    get textContent(): string { return e.hidden ? '' : own + e.children.map((c) => c.textContent).filter(Boolean).join(' | '); },
    set textContent(text: string) { own = text; },
    classList: {
      add: (c: string) => void (e.className = [...new Set([...classes(), c])].join(' ')),
      remove: (...c: string[]) => void (e.className = classes().filter((x) => !c.includes(x)).join(' ')),
      toggle: (c: string, on = !classes().includes(c)) => (on ? e.classList.add(c) : e.classList.remove(c)),
      contains: (c: string) => classes().includes(c),
    },
    append: (...c: El[]) => void e.children.push(...c.map(take)),
    insertBefore: (c: El, before: El | null) => {
      take(c);
      e.children.splice(before ? e.children.indexOf(before) : e.children.length, 0, c);
    },
    replaceChildren: (...c: El[]) => {
      for (const old of [...e.children]) old.remove();
      e.append(...c);
    },
    remove: () => {
      const siblings = e.parentElement?.children;
      if (siblings) siblings.splice(siblings.indexOf(e), 1);
      e.parentElement = null;
    },
    setAttribute: (name: string, value: string) => void ((e.attrs as Record<string, string>)[name] = value),
    addEventListener: (type: string, fn: (e: object) => void) => void (type === 'click' ? clicks.push(fn) : heard.set(type, [...(heard.get(type) ?? []), fn])),
    querySelectorAll: (q: string) => (q.startsWith('[data-nav]') ? all(e).filter((x) => 'nav' in x.dataset) : []),
    focus: () => e.onfocus?.(),
    scrollIntoView() {},
    click: () => clicks.forEach((fn) => fn({ detail: 0 })),
    fire: (type: string, event: object = {}) => {
      let on = true;
      const sent = { cancelable: true, preventDefault() {}, stopPropagation: () => (on = false), ...event };
      for (let at: El | null = e; at && on; at = at.parentElement) (at as unknown as { hears(t: string, e: object): void }).hears(type, sent);
    },
    dispatchEvent: (event: { type: string }) => e.fire(event.type, event),
    hears: (type: string, event: object) => heard.get(type)?.forEach((fn) => fn(event)),
  } as unknown as El & { onfocus: (() => void) | null };
  return e;
}
export const all = (e: El): El[] => [e, ...e.children.flatMap(all)];
