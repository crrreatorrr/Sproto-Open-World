import type { Input } from '../input/Input';

/** One menu screen: its element, its navigable items in order, and what Back does. */
export interface Screen {
  el: HTMLElement;
  /** Called when the screen is shown, to (re)build its items. */
  render?(): void;
  /** Back (Esc, pad B). Default: pop the screen. */
  onBack?(): void;
  /** The screen has left the stack, however it went. Not called while another screen is over it. */
  onClose?(): void;
  /** Left/right on the focused item (sliders and toggles). */
  onAdjust?(item: HTMLElement, dir: -1 | 1): void;
  /** While true, the screen is capturing a key or button (rebinding): navigation is off. */
  capturing?(): boolean;
  /** A tabbed screen: LB / RB (Q / E) switch tabs. The screen re-renders itself on the new tab. */
  onTab?(dir: -1 | 1): void;
  /** The key focus is remembered under (one per tab), so switching back lands where you left. */
  focusKey?(): string;
  /**
   * 2-D grid mode: while true, items with `data-gx` / `data-gy` are a grid, and up / down / left /
   * right (D-pad, left stick, arrows, WASD) move the focus in that direction.
   */
  grid?(): boolean;
  /**
   * A key or pad button this screen uses itself (the Relics tab's compare and jump). Return true
   * when the press was used, so the menu does not also treat it as navigation.
   */
  onExtra?(input: string): boolean;
}

export type NavDir = 'up' | 'down' | 'left' | 'right';
/** What a navigation step did: moved the focus, switched tabs, or stepped a slider or toggle. */
export type NavKind = 'move' | 'tab' | 'adjust';

const REPEAT_DELAY = 0.38;
const REPEAT_RATE = 0.09;
const ONE_SHOT_KEYS: ReadonlySet<string> = new Set(['Enter', 'NumpadEnter', 'Space', 'Escape', 'KeyQ', 'KeyE']);
/** Lists that scroll inside a screen and are built anew with it. */
const LISTS = '.book-index, .book-page, .controls-table, .phone-list';

/** How long a finger's click may take after it lifts (a busy phone); a swipe or a long press sends none. */
const CLICK_WAIT_MS = 350;

/** A button came up under a finger or a thumb: what is pressed this soon (ms) was meant for the one that was there before. */
export const ARRIVAL_MS = 400;

/** How far (px) a finger may slip and still tap. */
const TAP_SLOP = 12;
/** A second finger down: what it is on, where, and what `downOn` and `tappedBefore` are for it. */
interface SecondTap { id: number; el: Element; x: number; y: number; on: Screen | undefined; before: string }
/** What a finger on `target` would press, in a menu or a panel over the game (null: neither). */
function pressable(target: EventTarget | null): Element | null {
  const el = target as Element | null;
  return el?.closest('.screen.active, .error-panel, .lazy-reload') ? (el.closest('button, .tab') ?? el) : null;
}

/** The same item after a re-render: what it stands for, not its element. */
const itemKey = (item: HTMLElement): string => JSON.stringify(item.dataset);

/**
 * A way back for a finger, which has no Esc and no B: a cross in the screen's corner. smallScreen.css
 * shows it on a touch screen only, and it is no `data-nav` item, so the pad and the keys never meet it.
 */
export function touchBack(nav: MenuNav, before?: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'touch-back';
  b.textContent = '✕';
  b.ariaLabel = 'Go back';
  b.addEventListener('click', () => {
    before?.();
    nav.back();
  });
  return b;
}

/**
 * Menu navigation for keyboard, mouse and gamepad (owner: pad support from the start). Items are
 * elements with `data-nav`; the focused one gets `.focused` and real DOM focus. Up/down (d-pad,
 * left stick, arrows, W/S) move with key repeat, left/right adjust, A/Enter/Space confirm, B/Esc
 * go back. Hovering with the mouse focuses too. A tabbed screen switches tabs with LB/RB (Q/E),
 * remembering the focus per tab; a grid screen moves in four directions (`Screen.grid`).
 *
 * A finger has no hover, so its tap moves the focus too. An item that spends something says so in
 * `data-tap` ("Tap again to buy"): the first tap only shows it, the next one does it.
 */
export class MenuNav {
  private readonly stack: Screen[] = [];
  /** Focus index per open screen, so going back lands where you left. */
  private readonly focusMemory: number[] = [];
  private index = 0;
  /** The pad press that woke the pad is ignored until every menu button is released. */
  private swallow = false;
  private holdDir: NavDir | null = null;
  private holdTime = 0;
  /** The item (`itemKey`) a finger last chose, and the same as the finger now down found it. */
  private tapped = '';
  private tappedBefore = '';
  /** The screen on top as the finger went down. */
  private downOn: Screen | undefined;
  /** A finger is down on a menu, or its click is still to come. */
  private finger = false;
  /** A redraw was asked for meanwhile (`refresh`). */
  private owed = false;
  private liftTimer: ReturnType<typeof setTimeout> | undefined;
  /** A second finger's press, while the first rests on the stick, say: browsers make no click of it (`secondUp`). */
  private second: SecondTap | null = null;
  /** The last tap made of one: should a browser send its own click for it after all, that one is dropped. */
  private made: { id: number; at: number } | null = null;
  /** Focused index per `Screen.focusKey` (tabs). */
  private readonly keyMemory = new Map<string, number>();
  /**
   * Called after a focus move, a tab switch or a slider/toggle step, with which it was (UI sounds and
   * rumble hook in here: docs/audio/SOUND_ARCHITECTURE.md §3.13).
   */
  onMove: ((kind: NavKind) => void) | null = null;
  onConfirm: (() => void) | null = null;
  onBackSound: (() => void) | null = null;
  /** While true something covers the menus (the error panel, the feedback window): they take no keys. */
  blocked: (() => boolean) | null = null;

  constructor(private readonly input: Input) {
    window.addEventListener('keydown', (e) => {
      if (!this.top || this.top.capturing?.() || this.blocked?.()) return;
      // A redraw from here on is the key's own: it doesn't wait for a finger's click (`refresh`).
      this.finger = false;
      // Holding a key repeats moves only: one press is one confirm, one Back, one tab.
      if (e.repeat && ONE_SHOT_KEYS.has(e.code) && (this.top.onTab || (e.code !== 'KeyQ' && e.code !== 'KeyE'))) {
        e.preventDefault();
        return;
      }
      switch (e.code) {
        case 'ArrowUp':
        case 'KeyW':
          this.dir('up');
          break;
        case 'ArrowDown':
        case 'KeyS':
          this.dir('down');
          break;
        case 'ArrowLeft':
        case 'KeyA':
          this.dir('left');
          break;
        case 'ArrowRight':
        case 'KeyD':
          this.dir('right');
          break;
        case 'KeyQ':
        case 'KeyE':
          if (!this.top.onTab) return;
          this.tab(e.code === 'KeyQ' ? -1 : 1);
          break;
        case 'Enter':
        case 'NumpadEnter':
        case 'Space':
          this.confirm();
          break;
        case 'Escape':
          this.back();
          break;
        default:
          if (!this.top.onExtra?.(e.code)) return;
          break;
      }
      // The press is used by the menu: gameplay must not also see it (Input skips handled keys).
      e.preventDefault();
    }, { capture: true });
    window.addEventListener('pointerdown', (e) => {
      this.made = null;
      this.second = null;
      if (e.pointerType === 'touch' && !e.isPrimary) {
        const el = pressable(e.target);
        if (el) this.second = { id: e.pointerId, el, x: e.clientX, y: e.clientY, on: this.top, before: this.tapped };
        return;
      }
      this.tappedBefore = this.tapped;
      this.downOn = this.top;
      if (!this.top || e.pointerType === 'mouse') return;
      clearTimeout(this.liftTimer);
      this.finger = true;
    }, { capture: true });
    const lift = (e: PointerEvent, wait: number) => {
      if (this.second && this.second.id === e.pointerId) this.secondUp(this.second, e, wait > 0);
      else if (this.finger && e.isPrimary && e.pointerType !== 'mouse') this.lifted(wait);
    };
    window.addEventListener('pointerup', (e) => lift(e, CLICK_WAIT_MS), { capture: true });
    // The browser took the finger for a scroll: no click comes.
    window.addEventListener('pointercancel', (e) => lift(e, 0), { capture: true });
    window.addEventListener('click', (e) => {
      const made = this.made;
      if (made && e.isTrusted && ((e as PointerEvent).pointerId ?? made.id) === made.id && e.timeStamp - made.at < CLICK_WAIT_MS) {
        e.preventDefault();
        return e.stopPropagation();
      }
      if (this.finger) {
        // From here on a redraw is the tap's own, and is drawn at once.
        this.finger = false;
        this.lifted(0);
      }
      this.onTap(e);
    }, { capture: true });
  }

  /** The player is using the touch screen (a key, a mouse or a pad takes over again when used). */
  get touch(): boolean {
    return this.input.pad?.device === 'touch';
  }

  /** The finger is gone: after `wait` ms, what was asked for under it is drawn (unless the tap drew the menu itself). */
  private lifted(wait: number): void {
    clearTimeout(this.liftTimer);
    this.liftTimer = setTimeout(() => {
      this.finger = false;
      if (this.owed) this.refresh();
    }, wait);
  }

  /** A second finger lifted: over what it pressed, that is a tap, and goes the way of any other as a click. */
  private secondUp(tap: SecondTap, e: PointerEvent, up: boolean): void {
    this.second = null;
    const { clientX, clientY } = e;
    const still = up && Math.hypot(clientX - tap.x, clientY - tap.y) <= TAP_SLOP;
    if (still && pressable(document.elementFromPoint(clientX, clientY)) === tap.el && !(tap.el as HTMLButtonElement).disabled) {
      this.made = { id: tap.id, at: e.timeStamp };
      const { downOn, tappedBefore } = this;
      this.downOn = tap.on;
      this.tappedBefore = tap.before;
      tap.el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX, clientY }));
      this.downOn = downOn;
      this.tappedBefore = tappedBefore;
    }
    if (this.owed) setTimeout(() => this.owed && this.refresh(), 0);
  }

  /** A tap, before the item's own click: Safari gives a tapped button no focus, so it is moved here. */
  private onTap(e: MouseEvent): void {
    if (!this.top || !this.touch || this.blocked?.()) return;
    // The finger that opened this screen lifts over it: that is no tap on what is there now (a script's click has no `detail`).
    if (e.detail && this.downOn !== this.top) {
      e.preventDefault();
      return e.stopPropagation();
    }
    const item = (e.target as Element).closest<HTMLElement>('[data-nav]');
    const i = item ? this.items().indexOf(item) : -1;
    if (!item || i < 0) return;
    const key = itemKey(item);
    const again = this.tappedBefore === key;
    this.tapped = key;
    this.focus(i);
    // Not connected: the focus redrew the screen, and that is all this tap does.
    if ((item.dataset.tap && !again) || !item.isConnected) {
      e.preventDefault();
      e.stopPropagation();
      this.onMove?.('move');
    } else if (item.tagName === 'BUTTON') this.onConfirm?.();
  }

  get top(): Screen | undefined {
    return this.stack[this.stack.length - 1];
  }

  get open(): boolean {
    return this.stack.length > 0;
  }

  /** Screens on the stack (a screen opened straight from play backs out to play, not to a parent). */
  get depth(): number {
    return this.stack.length;
  }

  /** The screen is somewhere on the stack. */
  has(screen: Screen): boolean {
    return this.stack.includes(screen);
  }

  push(screen: Screen): void {
    if (this.top) {
      this.top.el.classList.remove('active');
      this.focusMemory[this.stack.length - 1] = this.index;
    }
    this.stack.push(screen);
    this.show(screen, this.remembered(screen));
  }

  /** Where a tabbed screen's current tab was left (0 for others). */
  private remembered(screen: Screen): number {
    const k = screen.focusKey?.();
    return k !== undefined ? (this.keyMemory.get(k) ?? 0) : 0;
  }

  private remember(): void {
    const k = this.top?.focusKey?.();
    if (k !== undefined) this.keyMemory.set(k, this.index);
  }

  /** Switch tabs on the top screen (LB / RB, Q / E), keeping each tab's focus. */
  tab(dir: -1 | 1): void {
    const s = this.top;
    if (!s?.onTab) return;
    this.remember();
    s.onTab(dir);
    this.show(s, this.remembered(s));
    this.onMove?.('tab');
  }

  /** The top screen re-rendered for a new tab chosen some other way (a click): restore its focus. */
  retab(save: () => void): void {
    const s = this.top;
    if (!s) return;
    this.remember();
    save();
    this.show(s, this.remembered(s));
  }

  /** Replace the whole stack with one screen. */
  reset(screen: Screen | null): void {
    this.remember();
    const closed = this.stack.splice(0);
    for (const s of closed) s.el.classList.remove('active');
    this.focusMemory.length = 0;
    for (const s of closed) s.onClose?.();
    if (screen) this.push(screen);
  }

  pop(): void {
    this.remember();
    const s = this.stack.pop();
    s?.el.classList.remove('active');
    s?.onClose?.();
    if (this.top) this.show(this.top, this.focusMemory[this.stack.length - 1] ?? 0);
  }

  /**
   * Re-render the top screen, keeping focus where it was (and, for a finger, the lists where it left them).
   * Not while a finger is down on it: with its button replaced the tap would be lost. That waits for the lift.
   */
  refresh(): void {
    const s = this.top;
    if (!s) return;
    if (this.touch && ((this.finger && this.downOn === s) || this.second?.on === s)) {
      this.owed = true;
      return;
    }
    const at = this.touch ? [...s.el.querySelectorAll(LISTS)].map((e) => e.scrollTop) : [];
    this.show(s, this.index, false);
    if (at.length) s.el.querySelectorAll(LISTS).forEach((e, i) => (e.scrollTop = at[i] ?? 0));
  }

  private show(screen: Screen, focus: number, fresh = true): void {
    if (fresh) this.tapped = '';
    this.owed = false;
    screen.render?.();
    screen.el.classList.add('active');
    // For a finger a screen opens at its top, and only a finger scrolls what is open.
    if (fresh && this.touch) screen.el.scrollTop = 0;
    for (const item of this.items()) {
      // A rerender can put a fresh node under a stationary pointer. Only deliberate motion
      // switches back to the mouse after a keyboard/pad adjustment or a nested screen.
      item.onpointermove = (e) => {
        if (e.pointerType === 'mouse' && (e.movementX || e.movementY) && this.focused() !== item) {
          this.focus(this.items().indexOf(item));
        }
      };
      // Tab, screen readers and scripted DOM focus share the same active item as the pad.
      item.onfocus = () => {
        const index = this.items().indexOf(item);
        if (index < 0 || index === this.index) return;
        if (this.touch) this.tapped = itemKey(item);
        this.focus(index);
      };
    }
    this.focus(focus, !this.touch || (fresh && focus > 0));
  }

  items(): HTMLElement[] {
    return this.top ? [...this.top.el.querySelectorAll<HTMLElement>('[data-nav]:not([disabled])')] : [];
  }

  focused(): HTMLElement | undefined {
    return this.items()[this.index];
  }

  /** Focus the first item that matches (after a re-render moved what matters). */
  focusWhere(pred: (el: HTMLElement) => boolean): void {
    const i = this.items().findIndex(pred);
    if (i >= 0) this.focus(i);
  }

  focus(i: number, scroll = true): void {
    const items = this.items();
    if (!items.length) return;
    this.index = Math.max(0, Math.min(items.length - 1, i));
    for (const it of items) it.classList.remove('focused', 'tapped');
    const el = items[this.index];
    el.classList.add('focused');
    // Anything else in focus, or another device: what a finger chose must be tapped twice again.
    if (!this.touch || this.tapped !== itemKey(el)) this.tapped = '';
    if (this.tapped) el.classList.add('tapped');
    el.focus({ preventScroll: true });
    if (scroll) el.scrollIntoView({ block: 'nearest' });
  }

  move(dir: number): void {
    const n = this.items().length;
    if (!n) return;
    this.focus((this.index + dir + n) % n);
    // On the first item what stands above it, the heading and a note, comes back into view as well, and on
    // the last one what stands below it: the pause menu has its words about the save there.
    const first = this.index === 0;
    const end = first || this.index === n - 1 ? this.focused() : undefined;
    if (end) {
      for (let p = end.parentElement; p; p = p === this.top?.el ? null : p.parentElement) p.scrollTop = first ? 0 : p.scrollHeight;
      end.scrollIntoView({ block: 'nearest' });
    }
    this.onMove?.('move');
  }

  /** A direction press: a grid moves in 2-D; a list moves up / down and adjusts left / right. */
  dir(d: NavDir): void {
    if (this.top?.grid?.() && this.focused()?.dataset.gx !== undefined) return this.move2d(d);
    if (d === 'up') this.move(-1);
    else if (d === 'down') this.move(1);
    else this.adjust(d === 'left' ? -1 : 1);
  }

  /**
   * Grid move: left / right go along the focused item's row (wrapping), up / down to the nearest
   * row above or below (wrapping), landing on the item whose column is closest.
   */
  move2d(d: NavDir): void {
    const items = this.items();
    const at = (e: HTMLElement) => ({ x: Number(e.dataset.gx), y: Number(e.dataset.gy) });
    const cells = items.map((e, i) => ({ i, ...at(e) })).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y));
    const cur = cells.find((c) => c.i === this.index);
    if (!cur) return;
    let pick: number;
    if (d === 'left' || d === 'right') {
      const row = cells.filter((c) => c.y === cur.y).sort((a, b) => a.x - b.x);
      if (row.length < 2) return;
      const k = row.findIndex((c) => c.i === cur.i);
      pick = row[(k + (d === 'right' ? 1 : -1) + row.length) % row.length].i;
    } else {
      const ys = [...new Set(cells.map((c) => c.y))].sort((a, b) => a - b);
      if (ys.length < 2) return;
      const k = ys.indexOf(cur.y);
      const ty = ys[(k + (d === 'down' ? 1 : -1) + ys.length) % ys.length];
      const row = cells.filter((c) => c.y === ty);
      pick = row.reduce((b, c) => (Math.abs(c.x - cur.x) < Math.abs(b.x - cur.x) ? c : b)).i;
    }
    this.focus(pick);
    this.onMove?.('move');
  }

  adjust(dir: -1 | 1): void {
    const item = this.focused();
    if (item && this.top?.onAdjust) {
      this.top.onAdjust(item, dir);
      this.onMove?.('adjust');
    }
  }

  confirm(): void {
    const item = this.focused();
    if (!item) return;
    this.onConfirm?.();
    item.click();
  }

  back(): void {
    const s = this.top;
    if (!s) return;
    this.onBackSound?.();
    // A screen's own Back decides where to go; the default is the previous screen.
    if (s.onBack) s.onBack();
    else this.pop();
  }

  /** Poll the pad once per frame while a menu is open. */
  frame(dt: number): void {
    const s = this.top;
    if (!s || s.capturing?.()) return;
    const pad = this.input.pad;
    pad.update();
    const navButtons = ['a', 'b', 'up', 'down', 'left', 'right', 'lb', 'rb'];
    if (pad.justActivated) this.swallow = true; // the press that woke the pad is not also a menu action
    if (this.swallow) {
      if (pad.isDown(navButtons) || Math.hypot(pad.move.x, pad.move.y) > 0.3) return;
      this.swallow = false;
      this.holdDir = null;
    }
    if (pad.wasPressed(['a'])) this.confirm();
    else if (pad.wasPressed(['b'])) this.back();
    else if (s.onTab && pad.wasPressed(['lb'])) this.tab(-1);
    else if (s.onTab && pad.wasPressed(['rb'])) this.tab(1);
    else if (pad.wasPressed(['x'])) s.onExtra?.('x');
    else if (pad.wasPressed(['y'])) s.onExtra?.('y');
    if (this.top !== s) return; // the press changed screens
    const grid = !!s.grid?.();
    let dir: NavDir | null = null;
    if (pad.isDown(['up']) || pad.move.y < -0.55) dir = 'up';
    else if (pad.isDown(['down']) || pad.move.y > 0.55) dir = 'down';
    else if (grid && (pad.isDown(['left']) || pad.move.x < -0.6)) dir = 'left';
    else if (grid && (pad.isDown(['right']) || pad.move.x > 0.6)) dir = 'right';
    if (dir !== null) {
      if (dir !== this.holdDir) {
        this.holdDir = dir;
        this.holdTime = 0;
        this.dir(dir);
      } else {
        this.holdTime += dt;
        if (this.holdTime > REPEAT_DELAY) {
          this.holdTime -= REPEAT_RATE;
          this.dir(dir);
        }
      }
    } else this.holdDir = null;
    if (!grid) {
      if (pad.wasPressed(['left']) || (pad.move.x < -0.6 && this.lastX >= -0.6)) this.adjust(-1);
      if (pad.wasPressed(['right']) || (pad.move.x > 0.6 && this.lastX <= 0.6)) this.adjust(1);
    }
    this.lastX = pad.move.x;
  }

  private lastX = 0;
}
