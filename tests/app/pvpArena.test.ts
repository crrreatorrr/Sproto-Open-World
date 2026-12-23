import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Three from 'three';
import { startPvpArena } from '../../src/app/PvpArenaMode';
import { decodeInput, OP } from '../../src/net/pvpProtocol';
import { createMatch, snapshot } from '../../src/sim/pvp/sim';
import { TouchInput } from '../../src/input/touch/TouchInput';
import { ARENA } from '../../src/ui/touch/arenaTouch';

/** The camera the arena last drew with: where the player's eyes are, and how wide they see. */
const view = vi.hoisted(() => ({ y: 0, fov: 0 }));
/** The fingers on the arena's buttons, without the buttons. */
let fingers: TouchInput;
vi.mock('../../src/ui/touch/arenaTouch', async (load) => ({
  ...(await load<object>()),
  createArenaTouch: () => ({ input: fingers, show() {}, gun() {}, dispose() {} }),
}));
vi.mock('three', async (load) => ({
  ...(await load<typeof Three>()),
  WebGLRenderer: class {
    domElement = { requestPointerLock() {} };
    setPixelRatio() {}
    setSize() {}
    dispose() {}
    render(_: unknown, camera: Three.PerspectiveCamera) { view.y = camera.position.y; view.fov = camera.fov; }
  },
}));

/** Just enough DOM: elements with text, children, styles and a click. */
class El {
  style = {
    display: '',
    set cssText(css: string) { this.display = /display:(\w+)/.exec(css)?.[1] ?? ''; },
  };
  children: El[] = [];
  own = '';
  onclick: (() => void) | null = null;
  append(...els: El[]) { this.children.push(...els); }
  replaceChildren(...els: El[]) { this.children = els; }
  set textContent(t: string) { this.own = t; }
  get textContent(): string {
    return this.style.display === 'none' ? '' : [this.own, ...this.children.map((c) => c.textContent ?? '')].join(' ');
  }
}

class FakeSocket {
  static OPEN = 1;
  static CONNECTING = 0;
  static last: FakeSocket;
  readyState = 0;
  sent: { opCode: number; data: unknown }[] = [];
  private on: Record<string, ((e: unknown) => void)[]> = {};
  constructor(readonly url: string) {
    if (url.includes(' ')) throw new SyntaxError('bad url');
    FakeSocket.last = this;
  }
  addEventListener(type: string, fn: (e: unknown) => void) { (this.on[type] ??= []).push(fn); }
  emit(type: string, e: unknown = {}) { for (const fn of this.on[type] ?? []) fn(e); }
  open() { this.readyState = 1; this.emit('open'); }
  drop() { this.readyState = 3; this.emit('close'); }
  send(raw: string) { this.sent.push(JSON.parse(raw)); }
  say(opCode: number, data: object) { this.emit('message', { data: JSON.stringify({ opCode, data }) }); }
  close() { this.readyState = 3; }
}

let host: El;
let now: number;
let frame: ((t: number) => void) | null;
let pads: unknown[];
let left: string[];
let listeners: Record<string, ((e: unknown) => void)[]>;
let stop: () => void;

function start(search: string) {
  const location = { href: `http://127.0.0.1/${search}`, search, assign: (u: string) => { left.push(u); } };
  vi.stubGlobal('window', {
    location, devicePixelRatio: 1, innerWidth: 800, innerHeight: 600,
    addEventListener: (type: string, fn: (e: unknown) => void) => { (listeners[type] ??= []).push(fn); },
    removeEventListener() {},
  });
  stop = startPvpArena(host as unknown as HTMLElement);
}
const fire = (type: string, e: object) => { for (const fn of listeners[type] ?? []) fn(e); };
const down = (code: string, repeat = false) => fire('keydown', { code, repeat, preventDefault() {} });
const up = (code: string) => fire('keyup', { code });
/** Draw frames for `ms`, `step` ms apart. */
function run(ms: number, step = 1000 / 60, each?: () => void) {
  for (let t = 0; t < ms; t += step) {
    now += step;
    each?.();
    const fn = frame!;
    fn(now);
  }
}
function pad(...pressed: number[]) {
  pads = [{ connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) }];
}
const text = () => host.textContent;
const ENDED = /VICTORY|DEFEAT|DRAW/;
/** Stand still until the bot wins. */
function untilOver(each?: () => void) {
  for (let i = 0; i < 1500 && !ENDED.test(text()); i++) run(16, 16, each);
  expect(text()).toMatch(ENDED);
}
/** The highest the player got while `ms` passed. */
function apex(ms: number, step?: number): number {
  let top = 0;
  run(ms, step, () => { top = Math.max(top, view.y - 1.6); });
  return top;
}

beforeEach(() => {
  host = new El();
  now = 1000;
  frame = null;
  pads = [];
  left = [];
  listeners = {};
  vi.stubGlobal('document', { createElement: () => new El(), pointerLockElement: null, exitPointerLock() {} });
  vi.stubGlobal('requestAnimationFrame', (fn: (t: number) => void) => { frame = fn; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('navigator', { getGamepads: () => pads });
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('WebSocket', FakeSocket);
});
afterEach(() => {
  stop();
  vi.unstubAllGlobals();
});

describe('arena jump (APP-07)', () => {
  const press: Record<string, [() => void, () => void]> = {
    Space: [() => down('Space'), () => up('Space')],
    'pad A': [() => pad(0), () => pad()],
  };
  for (const [name, [hold, release]] of Object.entries(press)) {
    it(`${name}: one held press is one jump, and the second press still double-jumps`, () => {
      start('?pvp=1');
      pad();
      run(100);
      hold();
      const first = apex(200);
      release();
      const between = apex(150);
      hold();
      const second = apex(500);
      release();
      expect(Math.max(first, between)).toBeLessThan(1.5);
      expect(second).toBeGreaterThan(2);
    });
  }

  it('a tap between two sim ticks is not lost', () => {
    start('?pvp=1');
    run(100, 5);
    down('Space');
    up('Space');
    expect(apex(300, 5)).toBeGreaterThan(0.8);
  });

  it('a pad tap seen for a single 5 ms frame is not lost', () => {
    start('?pvp=1');
    pad();
    run(100, 5);
    pad(0);
    run(5, 5);
    pad();
    expect(apex(300, 5)).toBeGreaterThan(0.8);
  });
});

describe('zoom by touch', () => {
  const tap = () => {
    fingers.press(ARENA.zoom);
    run(20);
    fingers.release(ARENA.zoom);
    run(100);
  };
  beforeEach(async () => {
    fingers = new TouchInput();
    start('?pvp=1');
    fire('touchstart', {});
    // The buttons are a chunk of their own.
    await vi.waitFor(() => {
      fingers.press(ARENA.gun1);
      run(20);
      fingers.release(ARENA.gun1);
      expect(fingers.wasPressed(ARENA.gun1)).toBe(false);
    });
  });

  it('one tap zooms, the next lets go', () => {
    run(100);
    const wide = view.fov;
    tap();
    expect(view.fov).toBeLessThan(wide);
    tap();
    expect(view.fov).toBe(wide);
  });

  it('a sprint lets go of it, and the first tap after that zooms again', () => {
    run(100);
    const wide = view.fov;
    tap();
    fingers.move.y = 1;
    fingers.press(ARENA.sprint);
    run(300);
    fingers.release(ARENA.sprint);
    fingers.move.y = 0;
    run(200);
    expect(view.fov).toBe(wide);
    tap();
    expect(view.fov).toBeLessThan(wide);
  });
});

describe('leaving the arena (APP-08)', () => {
  it('Esc leaves in the middle of a match', () => {
    start('?pvp=1');
    run(500);
    down('Escape');
    expect(left).toEqual(['http://127.0.0.1/']);
  });

  it('Start leaves in the middle of a match; B is the dash there', () => {
    start('?pvp=1');
    pad();
    run(500);
    pad(1);
    run(100);
    expect(left).toEqual([]);
    pad(9);
    run(20);
    expect(left).toHaveLength(1);
  });

  it('a Start still held from the title does not leave', () => {
    start('?pvp=1');
    pad(9);
    run(200);
    expect(left).toEqual([]);
  });
});

describe('the result stays until a new press (APP-09)', () => {
  it('R held from before the end does not start a rematch; a new press does', () => {
    start('?pvp=1');
    down('KeyR');
    untilOver(() => down('KeyR', true));
    run(1000, 16, () => down('KeyR', true));
    expect(text()).toMatch(ENDED);
    up('KeyR');
    down('KeyR');
    run(50);
    expect(text()).not.toMatch(ENDED);
  });

  it('pad A and B held from before the end do nothing; new presses rematch and leave', () => {
    start('?pvp=1');
    pad(0, 1);
    untilOver();
    run(1000);
    expect(text()).toMatch(ENDED);
    expect(left).toEqual([]);
    pad();
    run(50);
    pad(0);
    run(50);
    expect(text()).not.toMatch(ENDED);
    expect(view.y).toBeLessThan(1.7); // that press was for the menu, not a jump
    untilOver();
    pad();
    run(50);
    pad(1);
    run(50);
    expect(left).toHaveLength(1);
  });
});

describe('an online arena that fails says so and can be left (APP-12)', () => {
  const online = () => { start('?pvp=1&ws=ws://127.0.0.1:6149&account=me'); return FakeSocket.last; };
  const live = (ws: FakeSocket) => {
    ws.open();
    ws.say(OP.WELCOME, { accountId: 'me', seat: 0, phase: 'lobby' });
    ws.say(OP.PHASE, { phase: 'live', clockTick: 0 });
    ws.say(OP.SNAPSHOT, snapshot(createMatch(1)));
  };
  const failed = (reason: RegExp) => {
    run(50);
    expect(text()).toMatch(reason);
    pad();
    run(50);
    pad(1);
    run(50);
    down('Escape');
    expect(left).toHaveLength(2);
  };

  it('no server', () => { online().drop(); failed(/Could not reach the server/); });
  it('an address the browser refuses', () => { start('?pvp=1&ws=ws://not an address'); failed(/Could not reach the server/); });
  it('a refused join, with the server\'s reason', () => {
    const ws = online();
    ws.open();
    ws.say(OP.REJECT, { accountId: 'me', reason: 'version_mismatch' });
    failed(/version_mismatch/);
  });
  it('a refusal while the match is up is shown without ending it', () => {
    const ws = online();
    live(ws);
    ws.say(OP.REJECT, { accountId: 'me', reason: 'sequence' });
    run(50);
    expect(text()).toMatch(/LIVE.*Server refused: sequence/);
    expect(text()).not.toMatch(/Back to Title/);
  });
  it('a dropped connection', () => {
    const ws = online();
    live(ws);
    run(500);
    expect(text()).toMatch(/LIVE/);
    ws.drop();
    failed(/connection was lost/i);
  });
  it('a server that never answers', () => { online().open(); run(11_000); failed(/not answering/); });

  it('a server that answers again takes the message away', () => {
    const ws = online();
    live(ws);
    run(11_000);
    expect(text()).toMatch(/not answering/);
    ws.say(OP.SNAPSHOT, { ...snapshot(createMatch(1)), tick: 2 });
    run(50);
    expect(text()).not.toMatch(/not answering/);
  });

  it('Esc and B leave while waiting to join', () => {
    online();
    pad();
    run(100);
    down('Escape');
    pad(1);
    run(20);
    expect(left).toHaveLength(2);
  });

  it('the result still shows when the server closes after it', () => {
    const ws = online();
    live(ws);
    ws.say(OP.RESULT, { outcome: 'ko', winner: 0, reason: 'ko', tick: 5 });
    ws.drop();
    run(100);
    expect(text()).toMatch(/VICTORY/);
    expect(text()).not.toMatch(/connection was lost/i);
  });

  it('inputs arrive as bytes the game\'s own decoder takes, with quick taps in them (APP-13, APP-07)', () => {
    const ws = online();
    live(ws);
    run(100, 5);
    ws.sent.length = 0;
    down('Space');
    up('Space');
    run(200, 5);
    const inputs = ws.sent.filter((m) => m.opCode === OP.INPUT).map((m) => decodeInput(Uint8Array.from(m.data as number[])));
    expect(inputs.length).toBeGreaterThan(4);
    expect(inputs.filter((i) => i.jump)).toHaveLength(1);
  });
});
