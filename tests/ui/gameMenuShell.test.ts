import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameMenuSource } from '../../src/ui/gameMenu';
import { GameMenuShell } from '../../src/ui/gameMenuShell';
import type { MenuNav, Screen } from '../../src/ui/MenuNav';
import type { MenuTab } from '../../src/ui/menuTabs';

/** Just enough DOM for the shell's stand-in. */
interface FakeEl { tag: string; className: string; id: string; type: string; textContent: string; dataset: Record<string, string>; children: FakeEl[]; click?: () => void }
function fakeEl(tag: string): FakeEl & Record<string, unknown> {
  const e: FakeEl & Record<string, unknown> = {
    tag, className: '', id: '', type: '', textContent: '', dataset: {}, children: [],
    appendChild(c: FakeEl) {
      e.children.push(c);
    },
    append(...c: FakeEl[]) {
      e.children.push(...c);
    },
    replaceChildren(...c: FakeEl[]) {
      e.children = c;
    },
    addEventListener(_: string, f: () => void) {
      e.click = f;
    },
  };
  return e;
}
const text = (e: FakeEl): string => [e.textContent, ...e.children.map(text)].join(' ').trim();

/** A stand-in MenuNav: a stack, and a count of re-renders. */
function fakeNav() {
  const stack: Screen[] = [];
  const nav = {
    stack,
    refreshes: 0,
    get top() {
      return stack[stack.length - 1] ?? null;
    },
    get depth() {
      return stack.length;
    },
    push(s: Screen) {
      stack.push(s);
      s.render?.();
    },
    pop: vi.fn(() => void stack.pop()),
    refresh() {
      nav.refreshes++;
      nav.top?.render?.();
    },
  };
  return nav;
}

/** The real menu's stand-in: it takes the shell's screen over, as GameMenu does. */
class FakeMenu {
  tab: MenuTab = 'powers';
  constructor(screen: Screen) {
    Object.assign(screen, { render: () => screen.el.replaceChildren(Object.assign(fakeEl('p'), { textContent: `menu on ${this.tab}` }) as never) });
  }
  open(tab: MenuTab = this.tab) {
    this.tab = tab;
  }
  frame() {}
  get pending() {
    return null;
  }
}

describe('the tabbed menu shell (its code loads after play starts)', () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: fakeEl }));
  afterEach(() => vi.unstubAllGlobals());
  const src = { resume: vi.fn() } as unknown as GameMenuSource;

  it('opens at once on the tab asked for, says it is loading, and becomes the menu in place', async () => {
    let arrive!: (m: unknown) => void;
    const load = () => new Promise((r) => (arrive = r)) as never;
    const nav = fakeNav();
    const shell = new GameMenuShell(fakeEl('div') as never, nav as unknown as MenuNav, src, load);
    shell.open('quests');
    nav.push(shell.screen);
    expect(shell.ready).toBe(false);
    expect(shell.tab).toBe('quests');
    expect(text(shell.screen.el as never)).toBe('Loading Quests…');
    // LB / RB still switch tabs while it loads.
    shell.screen.onTab!(1);
    nav.refresh();
    expect(shell.tab).toBe('map');
    expect(text(shell.screen.el as never)).toBe('Loading Map…');
    arrive({ GameMenu: FakeMenu });
    await shell.preload();
    expect(shell.ready).toBe(true);
    expect(nav.top).toBe(shell.screen);
    expect(text(shell.screen.el as never)).toBe('menu on map');
  });

  it('Back while loading returns to play (or to the screen under it)', () => {
    const nav = fakeNav();
    const shell = new GameMenuShell(fakeEl('div') as never, nav as unknown as MenuNav, src, () => new Promise(() => {}) as never);
    shell.open('gear');
    nav.push(shell.screen);
    shell.screen.onBack!();
    expect(src.resume).toHaveBeenCalledTimes(1);
    nav.stack.unshift({ el: fakeEl('section') as never });
    shell.screen.onBack!();
    expect(nav.pop).toHaveBeenCalledTimes(1);
  });

  it('a failed fetch says so with Retry and Reload, and is tried again on its own', async () => {
    let tries = 0;
    const load = () => (++tries === 1 ? Promise.reject(new Error('offline')) : Promise.resolve({ GameMenu: FakeMenu })) as never;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const nav = fakeNav();
    const shell = new GameMenuShell(fakeEl('div') as never, nav as unknown as MenuNav, src, load);
    shell.open('skills');
    nav.push(shell.screen);
    await shell.preload();
    expect(shell.ready).toBe(false);
    expect(text(shell.screen.el as never)).toContain('Skills could not load');
    const buttons: FakeEl[] = [];
    const all = (e: FakeEl) => (e.tag === 'button' ? buttons.push(e) : e.children.forEach(all));
    all(shell.screen.el as never);
    // Retry, and Reload for a chunk that no fresh URL brings back (a new deploy replaced it).
    expect(buttons.map((b) => b.textContent)).toEqual(['Retry', 'Reload']);
    const retry = buttons[0];
    retry!.click!();
    await shell.preload();
    expect(tries).toBe(2);
    expect(shell.ready).toBe(true);
    expect(text(shell.screen.el as never)).toBe('menu on skills');
  });
});
