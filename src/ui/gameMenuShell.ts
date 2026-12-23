import { lazyImport } from '../app/lazyImport';
import type { GameMenu, GameMenuSource } from './gameMenu';
import { touchBack, type MenuNav, type Screen } from './MenuNav';
import { MENU_TABS, type MenuTab } from './menuTabs';

/** Seconds between tries while the menu's code can't be fetched (a dropped connection). */
const RETRY_SEC = 3;

/**
 * The tabbed menu's stand-in until its code arrives (the budget's "deferred game menu" row,
 * scripts/check-budgets.mjs). The menu (Powers, Skills, Gear, Relics, Quests, Map, Settings, with
 * the map and the relic cards) isn't needed to reach play, so it loads once play has started
 * (`preload`), or at once if it is opened first.
 *
 * The shell owns the screen MenuNav holds, so App can open, stack and close it before the code is
 * here: it says "Loading…" and keeps the tab asked for, LB / RB still switch tabs, and Back works as
 * in the real menu. When the code arrives the menu takes the same screen over and draws in place.
 * The fetch retries under fresh URLs (app/lazyImport.ts); if that fails too the menu says so, with
 * Retry and Reload, and tries again on its own a few seconds later.
 */
export class GameMenuShell {
  readonly screen: Screen;
  private menu: GameMenu | null = null;
  private loading: Promise<void> | null = null;
  private failed = false;
  private retryAt = 0;
  private wanted: MenuTab = 'powers';

  constructor(
    host: HTMLElement,
    private readonly nav: MenuNav,
    private readonly src: GameMenuSource,
    private readonly load: () => Promise<typeof import('./gameMenu')> = () => lazyImport(() => import('./gameMenu'), { label: 'the menu', stem: 'gameMenu', offerReload: false }),
  ) {
    const root = document.createElement('div');
    root.className = 'menus game-menu-host';
    host.appendChild(root);
    const el = document.createElement('section');
    el.className = 'screen rpg game-menu';
    el.id = 'screen-menu';
    root.appendChild(el);
    this.screen = {
      el,
      render: () => this.renderWaiting(),
      onBack: () => {
        if (this.nav.depth > 1) this.nav.pop();
        else this.src.resume();
      },
      onTab: (dir) => {
        const i = MENU_TABS.findIndex((t) => t.id === this.wanted);
        this.wanted = MENU_TABS[(i + dir + MENU_TABS.length) % MENU_TABS.length].id;
      },
      focusKey: () => this.tab,
    };
  }

  /** The menu's code is here. */
  get ready(): boolean {
    return this.menu !== null;
  }

  /** The tab shown (or to be shown once the code is here). */
  get tab(): MenuTab {
    return this.menu?.tab ?? this.wanted;
  }

  /** The spell selector's pending pick (QA). */
  get pending(): string | null {
    return this.menu?.pending ?? null;
  }

  /** Show the menu on a tab; App pushes `screen` next. Starts the fetch if it hasn't started. */
  open(tab: MenuTab = this.tab): void {
    if (this.menu) this.menu.open(tab);
    else {
      this.wanted = tab;
      void this.preload();
    }
  }

  /** The sim refused what was just tried in the menu: it says why. */
  refuse(text: string): void {
    this.menu?.refuse(text);
  }

  /** Once per frame while menus are open. */
  frame(): void {
    if (this.menu) return this.menu.frame();
    if (this.failed && this.nav.top === this.screen && performance.now() >= this.retryAt) void this.preload();
  }

  /** Fetch the menu's code (once; again after a failure). Never rejects. */
  preload(): Promise<void> {
    if (this.menu) return Promise.resolve();
    if (this.loading) return this.loading;
    if (this.failed) {
      this.failed = false;
      if (this.nav.top === this.screen) this.nav.refresh();
    }
    this.loading = this.load().then(
      ({ GameMenu }) => {
        this.menu = new GameMenu(this.screen, this.nav, this.src);
        this.menu.open(this.wanted);
        this.failed = false;
        if (this.nav.top === this.screen) this.nav.refresh();
      },
      (err: unknown) => {
        console.warn('[menu] the menu could not load', err);
        this.loading = null;
        this.failed = true;
        this.retryAt = performance.now() + RETRY_SEC * 1000;
        if (this.nav.top === this.screen) this.nav.refresh();
      },
    );
    return this.loading;
  }

  private renderWaiting(): void {
    const label = MENU_TABS.find((t) => t.id === this.wanted)?.label ?? '';
    const p = document.createElement('p');
    p.className = 'note';
    p.textContent = this.failed ? `${label} could not load. Check your connection.` : `Loading ${label}…`;
    const items: HTMLElement[] = [p];
    if (this.failed) {
      const button = (name: string, run: () => void) => {
        const b = document.createElement('button');
        b.className = 'btn';
        b.type = 'button';
        b.dataset.nav = '';
        b.textContent = name;
        b.addEventListener('click', run);
        items.push(b);
      };
      button('Retry', () => void this.preload());
      // Every fresh try failed (a new deploy can remove the chunk this page knows): reloading gets it.
      button('Reload', () => location.reload());
    }
    const body = document.createElement('div');
    body.className = `tab-body tab-${this.wanted}`;
    body.append(...items);
    this.screen.el.replaceChildren(body, ...(this.nav.touch ? [touchBack(this.nav)] : []));
  }
}
