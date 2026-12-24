import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Input } from '../../src/input/Input';
import { MenuNav, type Screen } from '../../src/ui/MenuNav';
import { Panels } from '../../src/ui/panels';

/** Just enough DOM for the error panel. */
function fakeEl(): Record<string, unknown> {
  const classes = new Set<string>();
  const attrs: Record<string, string> = {};
  return {
    className: '', textContent: '', dataset: {}, attrs,
    setAttribute: (k: string, v: string) => void (attrs[k] = v),
    classList: {
      add: (c: string) => classes.add(c),
      remove: (c: string) => classes.delete(c),
      contains: (c: string) => classes.has(c),
      toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)),
    },
    append() {}, replaceChildren() {}, addEventListener() {}, focus() {},
  };
}

describe('the error panel on the keyboard', () => {
  let press: (code: string, repeat?: boolean) => void;
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: fakeEl });
    vi.stubGlobal('window', {
      addEventListener: (_: string, f: (e: unknown) => void) => {
        press = (code, repeat = false) => f({ code, repeat, preventDefault() {} });
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('a held key moves the focus once', () => {
    const p = new Panels(fakeEl() as unknown as HTMLElement);
    p.showChoice('Slow ground', [{ label: 'Retry', run() {} }, { label: 'Return', run() {} }]);
    press('KeyW', true);
    press('KeyW', true);
    press('KeyW', true);
    expect(p.focusedAction).toBe('Retry');
    press('KeyS');
    expect(p.focusedAction).toBe('Return');
  });

  it('a held Enter confirms nothing', () => {
    const run = vi.fn();
    const p = new Panels(fakeEl() as unknown as HTMLElement);
    p.showChoice('Slow ground', [{ label: 'Retry', run }]);
    press('Enter', true);
    expect(run).not.toHaveBeenCalled();
    press('Enter');
    expect(run).toHaveBeenCalledOnce();
  });

  it('the press on a menu that brings up a question does not answer it too', () => {
    const heard: ((e: unknown) => void)[] = [];
    vi.stubGlobal('window', { addEventListener: (type: string, f: (e: unknown) => void) => void (type === 'keydown' && heard.push(f)) });
    const enter = () => {
      const e = { code: 'Enter', repeat: false, defaultPrevented: false, preventDefault: () => void (e.defaultPrevented = true) };
      for (const f of heard) f(e);
    };
    // As in App: the menus hear a key first, and take none while the panel is up.
    const nav = new MenuNav({} as Input);
    const p = new Panels(fakeEl() as unknown as HTMLElement);
    nav.blocked = () => p.errorOpen;
    const stay = vi.fn(() => p.hideError());
    const button = Object.assign(fakeEl(), { dataset: { nav: '' }, click: () => p.showChoice('Leave the run?', [{ label: 'Stay', run: stay }, { label: 'Leave', run() {} }]) });
    vi.spyOn(nav, 'focused').mockReturnValue(button as unknown as HTMLElement);
    vi.spyOn(nav, 'top', 'get').mockReturnValue({ el: fakeEl(), render() {} } as unknown as Screen);
    enter();
    expect([p.errorOpen, stay.mock.calls.length]).toEqual([true, 0]);
    enter();
    expect([p.errorOpen, stay.mock.calls.length]).toEqual([false, 1]);
  });

  it('leaves the keys to the feedback window over it', () => {
    const run = vi.fn();
    const p = new Panels(fakeEl() as unknown as HTMLElement);
    p.showChoice('Slow ground', [{ label: 'Retry', run }, { label: 'Return', run() {} }]);
    let covered = true;
    p.blocked = () => covered;
    press('KeyS');
    press('Enter');
    expect(p.focusedAction).toBe('Retry');
    expect(run).not.toHaveBeenCalled();
    covered = false;
    press('Enter');
    expect(run).toHaveBeenCalledOnce();
  });

  it('a restored WebGL context lifts only its own veil and error, not the loading veil or another error', () => {
    const p = new Panels(fakeEl() as unknown as HTMLElement);
    p.showVeil('Loading…');
    p.setGraphicsVeil(true);
    expect(p.veilOpen).toBe(true);
    p.setGraphicsVeil(false);
    expect(p.veilOpen).toBe(true); // the loading veil is still up
    p.hideVeil();
    expect(p.veilOpen).toBe(false);

    const other = p.showError('Sproutvale could not load', 'Retry', () => {});
    const lost = p.showError('The graphics device was lost', 'Reload', () => {});
    expect(other).not.toBe(lost);
    p.hideError(other); // stale: the lost-context panel is the one up
    expect(p.errorOpen).toBe(true);
    p.hideError(lost);
    expect(p.errorOpen).toBe(false);
    p.showError('Physics failed', 'Retry', () => {});
    p.hideError(lost); // the context's panel is gone: the physics error stays
    expect(p.errorOpen).toBe(true);
  });
});

// QA EDGE-11: neither panel told a screen reader anything.
describe('the panels for a screen reader', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: fakeEl });
    vi.stubGlobal('window', { addEventListener() {} });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('the error is an alert dialog, named and described; the veil is a live status, spoken again each time', () => {
    const added: ReturnType<typeof fakeEl>[] = [];
    const host = { ...fakeEl(), append: (...c: ReturnType<typeof fakeEl>[]) => void added.push(...c) };
    const made: ReturnType<typeof fakeEl>[] = [];
    vi.stubGlobal('document', { createElement: () => { const e = fakeEl(); made.push(e); return e; } });
    const p = new Panels(host as unknown as HTMLElement);
    const [veil, error] = added;
    expect(veil.attrs).toMatchObject({ role: 'status', 'aria-live': 'polite' });
    const attrs = error.attrs as Record<string, string>;
    expect(attrs.role).toBe('alertdialog');
    p.showError('It broke', 'Retry', () => {});
    expect(made.find((e) => e.id === attrs['aria-labelledby'])?.textContent).toBe('Something went wrong');
    expect(made.find((e) => e.id === attrs['aria-describedby'])?.textContent).toBe('It broke');
    p.showChoice('The run is lost.', [{ label: 'Stay', run() {} }], 'Leave the dungeon?');
    expect(made.find((e) => e.id === attrs['aria-labelledby'])?.textContent).toBe('Leave the dungeon?');
    p.showError('It broke again', 'Retry', () => {});
    expect(made.find((e) => e.id === attrs['aria-labelledby'])?.textContent).toBe('Something went wrong');
    p.showVeil('Loading…');
    expect(made.some((e) => e.textContent === 'Loading…')).toBe(true);
    p.hideVeil();
    expect(made.some((e) => e.textContent === 'Loading…')).toBe(false);
  });
});
