import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEYS, GUN_KEYS } from '../../src/input/bindings';
import { CommandBuilder } from '../../src/input/CommandBuilder';
import { Input } from '../../src/input/Input';
import { promptLabel } from '../../src/input/glyphs';
import { readThrow } from '../../src/input/throwing';
import { STICK, stickMove, TouchSurface, type Held } from '../../src/input/touch/TouchSurface';
import { TOUCH_KEYS } from '../../src/input/touch/TouchInput';
import { BTN } from '../../src/sim/commands';

/** Fingers, from landing to the command the sim gets: several at once, and nothing left held. */

type Fn = (e: unknown) => void;
class Target {
  private readonly fns = new Map<string, Fn[]>();
  addEventListener(type: string, fn: Fn): void {
    this.fns.set(type, [...(this.fns.get(type) ?? []), fn]);
  }
  send(type: string, e: object = {}): void {
    for (const fn of this.fns.get(type) ?? []) fn({ preventDefault() {}, defaultPrevented: false, repeat: false, ...e });
  }
}

/** A button on the page: just enough of an element for the surface. */
class Button {
  dataset: Record<string, string>;
  isConnected = true;
  shown = true;
  classes = new Set<string>();
  classList = { add: (c: string) => this.classes.add(c), remove: (c: string) => this.classes.delete(c) };
  constructor(name: string, look = false) {
    this.dataset = { touch: name, ...(look ? { touchLook: '' } : {}) };
  }
  closest(): this {
    return this;
  }
  getClientRects(): unknown[] {
    return this.shown ? [1] : [];
  }
}
const GROUND = { closest: () => null };

let win: Target & { innerWidth: number }, doc: Target & { hidden: boolean }, root: Target & { contains: () => boolean; setPointerCapture: () => void };
let input: Input, surface: TouchSurface, builder: CommandBuilder, actions: Record<string, Held>, coarse: boolean;

function boot(): void {
  win = Object.assign(new Target(), { innerWidth: 844 });
  doc = Object.assign(new Target(), { hidden: false });
  root = Object.assign(new Target(), { contains: () => true, setPointerCapture: () => {} });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('HTMLInputElement', class {});
  vi.stubGlobal('matchMedia', () => ({ matches: coarse }));
  input = new Input(new Target() as unknown as HTMLElement);
  builder = new CommandBuilder(input);
  actions = { jump: KEYS.jump, light: KEYS.light, heavy: KEYS.heavy, block: KEYS.block, gallop: KEYS.sprint, throw: KEYS.throw };
  surface = new TouchSurface(root as unknown as HTMLElement, input.touch, {
    action: (n) => actions[n] ?? null,
    inStickZone: (x) => x < 340,
    sprint: () => KEYS.sprint,
  });
}
beforeEach(() => {
  coarse = true;
  boot();
});
afterEach(() => vi.unstubAllGlobals());

const down = (id: number, target: unknown, x: number, y: number, pointerType = 'touch') => root.send('pointerdown', { pointerId: id, target, clientX: x, clientY: y, pointerType });
const move = (id: number, x: number, y: number) => root.send('pointermove', { pointerId: id, clientX: x, clientY: y });
const up = (id: number, type = 'pointerup') => win.send(type, { pointerId: id });
/** One rendered frame and the tick after it. */
const tick = (locked = false) => {
  builder.frame({ locked, mouseDx: 0, dt: 1 / 60 });
  input.endFrame();
  return builder.take(0);
};

describe('fingers', () => {
  it('moves, looks and attacks at the same time, each finger on its own', () => {
    down(1, GROUND, 100, 300);
    move(1, 100, 300 - STICK.radius);
    down(2, GROUND, 600, 200);
    move(2, 630, 190);
    down(3, new Button('light'), 800, 340);
    const cmd = tick();
    expect(cmd.move.x).toBeCloseTo(0);
    expect(cmd.move.y).toBeCloseTo(1);
    expect(cmd.pressed & BTN.light).toBeTruthy();
    const look = input.touch.takeLook();
    expect(look.x).toBeCloseTo(30 * input.touch.lookGain);
    expect(look.y).toBeCloseTo(-10 * input.touch.lookGain);
    // The attack lifts; the other two carry on.
    up(3);
    const next = tick();
    expect(next.held & BTN.light).toBeFalsy();
    expect(next.move.y).toBeCloseTo(1);
  });

  it('a tap shorter than a frame still reaches the sim, once', () => {
    down(1, new Button('jump'), 700, 300);
    up(1);
    expect(tick().pressed & BTN.jump).toBeTruthy();
    expect(tick().pressed & BTN.jump).toBeFalsy();
  });

  it('the stick is analogue, and past its rim it sprints until it comes back', () => {
    expect(stickMove(STICK.radius * STICK.dead * 0.9, 0)).toEqual({ x: 0, y: 0 });
    const half = stickMove(STICK.radius * 0.58, 0);
    expect(half.x).toBeGreaterThan(0.3);
    expect(half.x).toBeLessThan(0.7);
    down(1, GROUND, 100, 200);
    move(1, 100 + STICK.radius, 200);
    expect(tick().held & BTN.sprint).toBeFalsy();
    move(1, 100 + STICK.radius * 1.6, 200);
    const cmd = tick();
    expect(cmd.held & BTN.sprint).toBeTruthy();
    expect(Math.hypot(cmd.move.x, cmd.move.y)).toBeCloseTo(1);
    move(1, 100 + STICK.radius, 200);
    expect(tick().held & BTN.sprint).toBeFalsy();
    up(1);
    expect(Math.hypot(tick().move.x, tick().move.y)).toBe(0);
  });

  it('two fingers on one action hold it until both lift', () => {
    const b = new Button('block');
    down(1, b, 700, 300);
    down(2, b, 705, 305);
    up(1);
    expect(tick().held & BTN.block).toBeTruthy();
    up(2);
    expect(tick().held & BTN.block).toBeFalsy();
  });

  it('a button that also looks turns the camera while it is held', () => {
    down(1, new Button('light', true), 780, 320);
    move(1, 770, 320);
    expect(tick().held & BTN.light).toBeTruthy();
    expect(input.touch.takeLook().x).toBeLessThan(0);
  });

  it('one sideways swipe moves the lock once, whatever its length', () => {
    down(1, GROUND, 600, 200);
    for (let x = 600; x <= 760; x += 10) move(1, x, 200);
    expect(tick(true).lockSwitch).toBe(1);
    move(1, 800, 200);
    expect(tick(true).lockSwitch).toBe(0);
    for (let x = 790; x >= 700; x -= 10) move(1, x, 200);
    expect(tick(true).lockSwitch).toBe(-1);
    // With nothing locked, a swipe is only a look.
    up(1);
    down(1, GROUND, 600, 200);
    move(1, 700, 200);
    expect(tick(false).lockSwitch).toBe(0);
    expect(tick(true).lockSwitch).toBe(0);
  });

  it('a real mouse is not a finger', () => {
    down(9, new Button('light'), 800, 340, 'mouse');
    expect(tick().held).toBe(0);
  });
});

describe('letting go', () => {
  const holdAll = () => {
    down(1, GROUND, 100, 300);
    move(1, 100, 300 - STICK.radius * 1.7);
    down(2, new Button('block'), 700, 300);
    const c = tick();
    expect(c.held & (BTN.block | BTN.sprint)).toBe(BTN.block | BTN.sprint);
  };
  const idle = () => {
    const c = tick();
    expect(c.held).toBe(0);
    expect(Math.hypot(c.move.x, c.move.y)).toBe(0);
  };

  it('a cancelled touch lets go of its own button only', () => {
    holdAll();
    up(2, 'pointercancel');
    const c = tick();
    expect(c.held & BTN.block).toBeFalsy();
    expect(c.move.y).toBeCloseTo(1);
    up(1, 'pointercancel');
    idle();
  });

  for (const [what, act] of [
    ['the page loses focus', () => win.send('blur')],
    ['the page is hidden', () => { doc.hidden = true; doc.send('visibilitychange'); }],
    ['the screen turns', () => { win.innerWidth = 390; win.send('resize'); }],
    ['a menu opens (clear)', () => input.touch.clear()],
  ] as [string, () => void][]) {
    it(`${what}: everything goes, and the fingers still down do nothing until they lift`, () => {
      holdAll();
      act();
      idle();
      move(1, 100, 200);
      idle();
      expect(surface.busy).toBe(false);
      up(1);
      up(2);
      down(1, GROUND, 100, 300);
      move(1, 100, 300 - STICK.radius);
      expect(tick().move.y).toBeCloseTo(1);
    });
  }

  it('a throw goes when the thumb lifts, and is called off when anything else ends the hold', () => {
    const b = new Button('throw', true), read = () => { const p = readThrow(input, false); input.endFrame(); return p; };
    const ends: [what: string, end: () => void][] = [
      ['the button goes away', () => { b.shown = false; surface.refresh(); }],
      ['the screen turns', () => { win.innerWidth = win.innerWidth === 844 ? 390 : 844; win.send('resize'); }],
      ['a pad takes over', () => input.touch.clear()],
      ['the system takes the touch', () => up(1, 'pointercancel')],
    ];
    down(1, b, 700, 300);
    expect(read()).toMatchObject({ down: true, pressed: true, off: false });
    up(1);
    expect(read()).toMatchObject({ down: false, off: false });
    for (const [what, end] of ends) {
      b.shown = true;
      down(1, b, 700, 300);
      expect(read(), what).toMatchObject({ down: true, off: false });
      end();
      expect(read(), what).toMatchObject({ down: false, off: true });
      // Said once: a pad or a key may be throwing by now.
      expect(read(), what).toMatchObject({ down: false, off: false });
      up(1);
      expect(read(), what).toMatchObject({ down: false, off: false });
    }
    // Pressed again before anything asked: that is a new throw.
    down(1, b, 700, 300);
    up(1, 'pointercancel');
    down(1, b, 700, 300);
    expect(read()).toMatchObject({ down: true, off: false });
  });

  it('a browser bar sliding away (only the height changes) is not a turn', () => {
    holdAll();
    win.send('resize');
    expect(tick().held & BTN.block).toBeTruthy();
  });

  it('a button that goes away, or means something else now, lets go', () => {
    const b = new Button('gallop');
    down(1, b, 700, 300);
    expect(tick().held & BTN.sprint).toBeTruthy();
    b.shown = false;
    surface.refresh();
    expect(tick().held & BTN.sprint).toBeFalsy();
    const c = new Button('light');
    down(2, c, 700, 300);
    expect(tick().held & BTN.light).toBeTruthy();
    actions.light = GUN_KEYS.fire;
    surface.refresh();
    expect(tick().held & BTN.light).toBeFalsy();
  });
});

describe('devices', () => {
  it('a phone starts on touch and never asks for the mouse', () => {
    expect(input.pad.device).toBe('touch');
    expect(promptLabel('touch', 'xbox', KEYS.interact, [])).toBe('Tap');
    coarse = false;
    boot();
    expect(input.pad.device).toBe('kbm');
  });

  it('the mouse events a tap leaves behind are not a mouse', () => {
    win.send('touchstart');
    win.send('mousemove', { movementX: 9, movementY: 9 });
    win.send('mousedown', { button: 0 });
    expect(input.pad.device).toBe('touch');
    win.send('keydown', { code: 'KeyW', key: 'w' });
    expect(input.pad.device).toBe('kbm');
  });

  it('a brush of the screen does not take the captured mouse away', () => {
    const el = new Target();
    input = new Input(el as unknown as HTMLElement);
    Object.assign(doc, { pointerLockElement: el });
    doc.send('pointerlockchange');
    win.send('touchstart');
    win.send('mousemove', { movementX: 9, movementY: 0 });
    el.send('mousedown', { button: 0 });
    expect(input.consumeMouseDelta().x).toBe(9);
    expect(input.isDown(KEYS.light)).toBe(true);
    expect(input.pad.device).toBe('kbm');
  });

  it('with the staff out a tapped weapon slot picks the weapon, while the digit key still casts', () => {
    actions.slot2 = GUN_KEYS.slot2;
    down(1, new Button('slot2'), 420, 20);
    let c = tick();
    expect(c.weaponSlot).toBe(1);
    expect(c.pressed & BTN.spell2).toBe(0);
    up(1);
    win.send('keydown', { code: 'Digit2' });
    c = tick();
    expect(c.weaponSlot).toBeUndefined();
    expect(c.pressed & BTN.spell2).not.toBe(0);
  });

  it('two guns: each hand reloads by itself', () => {
    builder.gunLayout = builder.dualWield = true;
    actions.reloadLeft = TOUCH_KEYS.reloadLeft;
    actions.reloadRight = TOUCH_KEYS.reloadRight;
    down(1, new Button('reloadLeft'), 700, 300);
    const c = tick();
    expect(c.pressed & BTN.reloadLeft).toBeTruthy();
    expect(c.pressed & BTN.reloadRight).toBeFalsy();
  });

  it('two guns: one button holds both triggers, and lets go of both', () => {
    builder.gunLayout = builder.dualWield = true;
    actions.fireBoth = [GUN_KEYS.fire, GUN_KEYS.aim];
    down(1, new Button('fireBoth', true), 780, 320);
    expect(tick().held & (BTN.aim | BTN.light)).toBe(BTN.aim | BTN.light);
    expect(surface.busy).toBe(true);
    surface.refresh();
    expect(tick().held & (BTN.aim | BTN.light)).toBe(BTN.aim | BTN.light);
    up(1);
    expect(tick().held & (BTN.aim | BTN.light)).toBe(0);
  });
});
