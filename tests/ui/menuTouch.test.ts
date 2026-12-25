import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Input } from '../../src/input/Input';
import { MenuNav, type Screen } from '../../src/ui/MenuNav';

/**
 * Menus by finger (MenuNav `onTap`): a tap moves the focus itself, since Safari gives a tapped button
 * none, and what spends something (`data-tap`) waits for a second tap. A mouse and a pad are as before.
 */
interface Item {
  id: string;
  dataset: Record<string, string>;
  tagName: string;
  isConnected: boolean;
  classes: Set<string>;
  onfocus: (() => void) | null;
  clicked: number;
}

function makeItem(id: string, tap?: string): Item & HTMLElement {
  const classes = new Set<string>();
  const e = {
    id, tagName: 'BUTTON', isConnected: true, classes, clicked: 0, onfocus: null as (() => void) | null,
    dataset: { nav: '', id, ...(tap ? { tap } : {}) },
    classList: { add: (c: string) => void classes.add(c), remove: (...c: string[]) => c.forEach((x) => classes.delete(x)) },
    focus: () => e.onfocus?.(),
    click: () => void e.clicked++,
    scrollIntoView: vi.fn(),
    closest: () => e,
  };
  return e as unknown as Item & HTMLElement;
}

describe('a menu by finger', () => {
  const on: Record<string, ((e: unknown) => void)[]> = {};
  beforeEach(() => {
    for (const k of Object.keys(on)) delete on[k];
    vi.stubGlobal('window', { addEventListener: (type: string, fn: (e: unknown) => void) => void (on[type] ??= []).push(fn) });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const send = (type: string, pointerType = 'touch') => on[type].forEach((f) => f({ pointerType, isPrimary: true }));

  function open(device = 'touch') {
    const pad = { device };
    const items = [makeItem('a', 'Tap again to buy'), makeItem('b', 'Tap again to buy'), makeItem('leave')];
    const el = { classList: { add() {}, remove() {} }, querySelectorAll: (q: string) => (q.startsWith('[data-nav]') ? items : []), scrollTop: 90 };
    const nav = new MenuNav({ pad } as unknown as Input);
    const render = vi.fn();
    const screen = { el, render } as unknown as Screen;
    nav.push(screen);
    /** A tap as the browser sends it: the finger down, then a click unless something stops it on the way. */
    const tap = (i: number, between = () => {}) => {
      let stopped = false;
      const pointerType = pad.device === 'touch' ? 'touch' : 'mouse';
      send('pointerdown', pointerType);
      between();
      send('pointerup', pointerType);
      on.click.forEach((f) => f({ target: items[i], detail: 1, preventDefault() {}, stopPropagation: () => (stopped = true) }));
      if (!stopped) items[i].click();
    };
    return { nav, pad, items, el, tap, screen, render };
  }

  it('moves the focus to what was tapped and does it', () => {
    const { nav, items, tap } = open();
    tap(2);
    expect(nav.focused()).toBe(items[2]);
    expect(items[2].clicked).toBe(1);
  });

  it('shows what a tap would spend first, even on the item in focus as the menu opens', () => {
    const { items, tap } = open();
    tap(0);
    expect(items[0].clicked).toBe(0);
    expect(items[0].classes.has('tapped')).toBe(true);
    tap(0);
    tap(0);
    expect(items[0].clicked).toBe(2);
  });

  it('asks again once another item was tapped, or the menu was opened again', () => {
    const { nav, items, tap, screen } = open();
    tap(0);
    tap(1);
    expect(items[0].classes.has('tapped')).toBe(false);
    tap(0);
    expect(items[0].clicked + items[1].clicked).toBe(0);
    nav.reset(screen);
    tap(0);
    expect(items[0].clicked).toBe(0);
  });

  it('a card the focus redraws only shows itself', () => {
    const { items, tap } = open();
    items[2].focus = () => void ((items[2] as { isConnected: boolean }).isConnected = false);
    tap(2);
    expect(items[2].clicked).toBe(0);
  });

  it('the finger that opened the menu presses nothing as it lifts', () => {
    const { nav, items, tap, screen } = open();
    nav.reset(null);
    tap(2, () => nav.push(screen));
    expect(items[2].clicked).toBe(0);
    tap(2);
    expect(items[2].clicked).toBe(1);
  });

  it('a mouse and a pad act at once, and a pad never sees the cue', () => {
    const { nav, pad, items, tap } = open('kbm');
    tap(1);
    expect(items[1].clicked).toBe(1);
    expect(items[1].classes.has('tapped')).toBe(false);
    pad.device = 'gamepad';
    nav.focus(0);
    nav.confirm();
    expect(items[0].clicked).toBe(1);
  });

  it('is not redrawn under a finger: the tap gets through first, then the menu is drawn once', () => {
    vi.useFakeTimers();
    const { nav, items, tap, render } = open();
    render.mockClear();
    tap(2, () => {
      nav.refresh();
      nav.refresh();
      vi.advanceTimersByTime(150);
      expect(render).not.toHaveBeenCalled();
    });
    expect(items[2].clicked).toBe(1);
    expect(render).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('draws at once what the tap itself changed, and not a second time', () => {
    vi.useFakeTimers();
    const { nav, items, tap, render } = open();
    render.mockClear();
    items[2].click = () => nav.refresh();
    tap(2, () => nav.refresh());
    expect(render).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('draws what waited once a finger lifts or scrolls away without a click', () => {
    vi.useFakeTimers();
    const { nav, render } = open();
    render.mockClear();
    send('pointerdown');
    nav.refresh();
    send('pointercancel');
    vi.advanceTimersByTime(1);
    expect(render).toHaveBeenCalledTimes(1);
    send('pointerdown');
    nav.refresh();
    send('pointerup');
    vi.advanceTimersByTime(20);
    expect(render).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    expect(render).toHaveBeenCalledTimes(2);
  });

  /** A second finger's tap while the first rests elsewhere: the browser sends no click for it. */
  function second(items: (Item & HTMLElement)[]) {
    let over: unknown = null;
    vi.stubGlobal('document', { elementFromPoint: () => over });
    vi.stubGlobal('MouseEvent', class { constructor(readonly type: string, init: object) { Object.assign(this, init); } });
    for (const item of items) {
      (item as { dispatchEvent: (e: object) => void }).dispatchEvent = (e) => {
        let stopped = false;
        on.click.forEach((f) => f({ ...e, target: item, preventDefault() {}, stopPropagation: () => (stopped = true) }));
        if (!stopped) item.click();
      };
    }
    const at = (type: string, i: number, x = 0) => {
      over = items[i];
      on[type].forEach((f) => f({ pointerType: 'touch', isPrimary: false, pointerId: 7, target: items[i], clientX: x, clientY: 0, timeStamp: 100 }));
    };
    return { at, tap: (i: number) => { at('pointerdown', i); at('pointerup', i); } };
  }

  it("a second finger's tap acts once, even if the browser sends a click for it too", () => {
    const { nav, items } = open();
    const finger = second(items);
    finger.tap(2);
    expect(items[2].clicked).toBe(1);
    expect(nav.focused()).toBe(items[2]);
    let stopped = false;
    on.click.forEach((f) => f({ target: items[2], detail: 1, isTrusted: true, pointerId: 7, timeStamp: 130, preventDefault() {}, stopPropagation: () => (stopped = true) }));
    expect(stopped).toBe(true);
  });

  it("a second finger's drag, slip to another button or cancelled touch does nothing", () => {
    const { items } = open();
    const { at } = second(items);
    at('pointerdown', 2);
    at('pointerup', 2, 40);
    at('pointerdown', 2);
    at('pointerup', 1);
    at('pointerdown', 2);
    at('pointercancel', 2);
    at('pointerup', 2);
    expect(items.map((x) => x.clicked)).toEqual([0, 0, 0]);
  });

  it("a second finger confirms twice what spends, holds back a redraw, and opens nothing by lifting", () => {
    vi.useFakeTimers();
    const { nav, items, render, screen } = open();
    const { at, tap } = second(items);
    tap(0);
    expect(items[0].clicked).toBe(0);
    render.mockClear();
    at('pointerdown', 0);
    nav.refresh();
    expect(render).not.toHaveBeenCalled();
    at('pointerup', 0);
    expect(items[0].clicked).toBe(1);
    vi.runAllTimers();
    expect(render).toHaveBeenCalledTimes(1);
    nav.reset(null);
    at('pointerdown', 2);
    nav.push(screen);
    at('pointerup', 2);
    expect(items[2].clicked).toBe(0);
  });

  it("the first finger's tap still acts once, from the browser's click alone", () => {
    const { items, tap } = open();
    second(items);
    tap(2);
    expect(items[2].clicked).toBe(1);
  });

  it('another screen opens at once under the finger, and nothing is left to redraw', () => {
    vi.useFakeTimers();
    const { nav, el, render } = open();
    const next = vi.fn();
    send('pointerdown');
    nav.refresh();
    render.mockClear();
    nav.push({ el, render: next } as unknown as Screen);
    expect(next).toHaveBeenCalledTimes(1);
    // The finger went down on the screen before this one, so this one may redraw.
    nav.refresh();
    expect(next).toHaveBeenCalledTimes(2);
    send('pointerup');
    vi.runAllTimers();
    expect(next).toHaveBeenCalledTimes(2);
    expect(render).not.toHaveBeenCalled();
  });

  it('a mouse button held down, a pad and a key still redraw at once', () => {
    const { nav, pad, render } = open('kbm');
    render.mockClear();
    send('pointerdown', 'mouse');
    nav.refresh();
    expect(render).toHaveBeenCalledTimes(1);
    pad.device = 'touch';
    send('pointerdown');
    pad.device = 'gamepad';
    nav.refresh();
    expect(render).toHaveBeenCalledTimes(2);
  });

  it('a key pressed just after a finger let go of a slider redraws at once, and only once', () => {
    vi.useFakeTimers();
    const { nav, screen, render } = open();
    screen.onAdjust = () => nav.refresh();
    render.mockClear();
    // The browser makes no click of a tap on a slider, so the menu is still waiting for one.
    send('pointerdown');
    send('pointerup');
    on.keydown.forEach((f) => f({ code: 'ArrowLeft', repeat: false, preventDefault() {} }));
    expect(render).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('tells a screen once that it has closed, and not while another is over it', () => {
    const { nav, el } = open();
    const screen = (): Screen & { onClose: ReturnType<typeof vi.fn> } => ({ el, onClose: vi.fn(() => expect(nav.has(s)).toBe(false)) }) as never;
    let s = screen();
    nav.push(s);
    // Settings opens Controls on top of itself.
    nav.push({ el } as unknown as Screen);
    nav.pop();
    expect(s.onClose).not.toHaveBeenCalled();
    nav.back();
    expect(s.onClose).toHaveBeenCalledTimes(1);
    // Back to play, or to the title, clears every screen at once.
    s = screen();
    nav.push(s);
    nav.push({ el } as unknown as Screen);
    nav.reset(null);
    expect(s.onClose).toHaveBeenCalledTimes(1);
  });

  it('shows by keys what stands above the first row and below the last one', () => {
    const { nav, items, el } = open('gamepad');
    const list = { scrollTop: 40, scrollHeight: 300, parentElement: el };
    for (const item of items) Object.assign(item, { parentElement: list });
    nav.move(1);
    expect(list.scrollTop).toBe(40);
    nav.move(1);
    expect(list.scrollTop).toBe(300);
    // The row itself stays in view, however much stands below it.
    expect(items[2].scrollIntoView).toHaveBeenCalledTimes(2);
    nav.move(1);
    expect(list.scrollTop).toBe(0);
  });

  it('opens a screen at its top and never scrolls it back under the finger', () => {
    const { nav, items, el } = open();
    expect(el.scrollTop).toBe(0);
    expect(items[0].scrollIntoView).not.toHaveBeenCalled();
    nav.refresh();
    expect(items[0].scrollIntoView).not.toHaveBeenCalled();
  });
});
