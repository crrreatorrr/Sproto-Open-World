import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Input } from '../../src/input/Input';

/** The keyboard and mouse as the browser really reports them: QA EDGE-06 and EDGE-07. */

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

let win: Target, doc: Target & { pointerLockElement?: unknown }, canvas: Target & { requestPointerLock: () => unknown };
let input: Input;

beforeEach(() => {
  win = new Target();
  doc = new Target();
  canvas = Object.assign(new Target(), { requestPointerLock: () => Promise.reject(new Error('denied')) });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('HTMLInputElement', class {});
  input = new Input(canvas as unknown as HTMLElement);
});
afterEach(() => vi.unstubAllGlobals());

const key = (type: 'keydown' | 'keyup', code: string, k = code): void => win.send(type, { code, key: k });
const click = (): void => canvas.send('mousedown', { button: 0 });
const move = (target: unknown): void => win.send('mousemove', { movementX: 12, movementY: 4, target });
const ask = async (): Promise<void> => {
  input.requestLock();
  await Promise.resolve();
  await Promise.resolve();
};

describe('held keys', () => {
  it('a key let go while Cmd is down does not stay held (macOS sends no key-up for it)', () => {
    key('keydown', 'KeyW');
    key('keydown', 'MetaLeft', 'Meta');
    // W is let go here: nothing arrives.
    key('keyup', 'MetaLeft', 'Meta');
    expect(input.isDown(['KeyW'])).toBe(false);
  });

  it('other keys going up leave it held', () => {
    key('keydown', 'KeyW');
    key('keydown', 'ShiftLeft', 'Shift');
    key('keyup', 'ShiftLeft', 'Shift');
    expect(input.isDown(['KeyW'])).toBe(true);
  });
});

describe('a browser that refuses to capture the mouse', () => {
  it('plays with the mouse uncaptured, over the game only', async () => {
    await ask();
    click();
    move(canvas);
    // One refusal can be only a missing click: nothing changes yet.
    expect(input.lockRefused).toBe(false);
    expect(input.isDown(['Mouse0'])).toBe(false);
    expect(input.consumeMouseDelta()).toEqual({ x: 0, y: 0 });
    await ask();
    expect(input.lockRefused).toBe(true);
    click();
    expect(input.isDown(['Mouse0'])).toBe(true);
    move({ menu: true });
    expect(input.consumeMouseDelta()).toEqual({ x: 0, y: 0 });
    move(canvas);
    expect(input.consumeMouseDelta()).toEqual({ x: 12, y: 4 });
  });

  it('refusals after a capture has worked (too soon after Esc) change nothing', async () => {
    doc.pointerLockElement = canvas;
    doc.send('pointerlockchange');
    doc.pointerLockElement = null;
    doc.send('pointerlockchange');
    await ask();
    await ask();
    await ask();
    expect(input.lockRefused).toBe(false);
    click();
    expect(input.isDown(['Mouse0'])).toBe(false);
  });

  it('a capture that works after all goes back to the captured mouse', async () => {
    await ask();
    await ask();
    doc.pointerLockElement = canvas;
    doc.send('pointerlockchange');
    expect(input.lockRefused).toBe(false);
    expect(input.locked).toBe(true);
  });
});
