import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEYS } from '../../src/input/bindings';
import type { UiAction } from '../../src/sim/commands';
import { SpellWheel, wheelIndex, type WheelFrame } from '../../src/ui/SpellWheel';

describe('the quick spell wheel picks by direction', () => {
  it('0 is at the top, then clockwise; the centre picks nothing', () => {
    expect(wheelIndex(0, -1, 4)).toBe(0);
    expect(wheelIndex(1, 0, 4)).toBe(1);
    expect(wheelIndex(0, 1, 4)).toBe(2);
    expect(wheelIndex(-1, 0, 4)).toBe(3);
    expect(wheelIndex(0.1, 0.1, 9, 0.5)).toBeNull();
    expect(wheelIndex(0, 1, 0)).toBeNull();
  });

  it('nine spells: each direction lands on the nearest one', () => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      expect(wheelIndex(Math.sin(a), -Math.cos(a), 9)).toBe(i);
    }
  });
});

describe('the spell wheel by touch', () => {
  let land: (e: unknown) => void;
  let html: string;
  let sent: UiAction[];
  let wheel: SpellWheel;
  beforeEach(() => {
    sent = [];
    const root = {
      className: '', classList: { add() {}, remove() {} }, setAttribute() {}, replaceChildren() {},
      addEventListener: (_: string, fn: (e: unknown) => void) => { land = fn; },
      set innerHTML(v: string) { html = v; },
    };
    vi.stubGlobal('document', { createElement: () => root });
    wheel = new SpellWheel({ appendChild() {} } as unknown as HTMLElement, (a) => sent.push(a));
  });
  afterEach(() => vi.unstubAllGlobals());

  const frame = (press = false, o: { device?: string; held?: boolean; mouse?: number; blocked?: boolean } = {}) => wheel.frame({
    input: {
      pad: { device: o.device ?? 'touch', style: 'xbox', look: { x: 0, y: 0 }, isDown: () => false, wasPressed: () => false },
      isDown: (a: unknown) => a === KEYS.spellWheel && !!(o.held ?? press), wasPressed: (a: unknown) => a === KEYS.spellWheel && press,
    },
    progress: { attuned: ['bolt', 'blast', 'frostNova', 'chainZap', 'vinePull'], loadout: ['bolt', 'blast', 'frostNova', 'chainZap'] },
    gunLayout: false, mouse: { x: o.mouse ?? 0, y: 0 }, blocked: !!o.blocked, costMult: 1, cooldowns: {},
  } as unknown as WheelFrame);
  const tap = (data: Record<string, string>) => land({ target: { closest: () => ({ dataset: data }) } });

  it('one press opens it, it stays open with nothing held, and the next press shuts it', () => {
    expect(frame()).toBe(false);
    expect(frame(true)).toBe(true);
    expect(frame()).toBe(true);
    expect(frame()).toBe(true);
    expect(frame(true)).toBe(false);
    expect(frame()).toBe(false);
  });

  it('a tap picks a spell and a tap on a slot puts it there: no dragging, and the mouse a tap leaves behind picks nothing', () => {
    frame(true);
    // It opens on the one that is on no button yet.
    expect(wheel.selected).toBe('vinePull');
    frame(false, { mouse: 90 });
    expect(wheel.selected).toBe('vinePull');
    tap({ put: '1' });
    frame();
    frame();
    expect(sent).toEqual([{ kind: 'equipSpell', slot: 1, spell: 'vinePull' }]);
    tap({ pick: '0' });
    frame();
    expect(wheel.selected).toBe('bolt');
    tap({ put: '3' });
    frame();
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual({ kind: 'equipSpell', slot: 3, spell: 'bolt' });
  });

  it('its spells and slots are buttons to the touch surface, and its words are for a finger', () => {
    frame(true);
    expect(html).toContain('data-touch="wheelPick1"');
    expect(html).toContain('data-touch="wheelPut4"');
    expect(html).toMatch(/Tap a spell/);
    expect(html).not.toMatch(/Mouse|stick|let go/);
  });

  it('a menu shuts it, and so does picking up a pad or a key', () => {
    frame(true);
    expect(frame(false, { blocked: true })).toBe(false);
    frame(true);
    expect(frame(false, { device: 'gamepad' })).toBe(false);
  });

  it('on a keyboard it is still held open, and has nothing to tap', () => {
    expect(frame(true, { device: 'kbm' })).toBe(true);
    expect(html).not.toContain('data-touch');
    tap({ put: '0' });
    expect(frame(false, { device: 'kbm', held: true })).toBe(true);
    expect(sent).toEqual([]);
    expect(frame(false, { device: 'kbm' })).toBe(false);
  });
});
