import { describe, expect, it } from 'vitest';
import { GESTURES, installUnlock } from '../../src/audio/unlock';

/** Unlock (docs/audio/SOUND_ARCHITECTURE.md §3.16): gestures and pad edges resume the context. */
function setup() {
  const listeners = new Map<string, () => void>();
  const target = {
    addEventListener: (t: string, fn: () => void) => listeners.set(t, fn),
    removeEventListener: (t: string) => listeners.delete(t),
  } as unknown as Pick<Window, 'addEventListener' | 'removeEventListener'>;
  let frames: (() => void)[] = [];
  const raf = (fn: () => void) => frames.push(fn);
  const pads: { buttons: { pressed: boolean }[] }[] = [{ buttons: [{ pressed: false }, { pressed: false }] }];
  /** The "context": created by the first unlock, running from the second unlock call on. */
  let created = false;
  let running = false;
  let unlocks = 0;
  const uninstall = installUnlock({
    target,
    raf,
    pads: () => pads,
    unlock: () => {
      unlocks++;
      if (created) running = true;
      created = true;
    },
    locked: () => !running,
  });
  const frame = () => {
    const f = frames;
    frames = [];
    for (const fn of f) fn();
  };
  return { listeners, pads, frame, frames: () => frames.length, unlocks: () => unlocks, created: () => created, uninstall, run: () => (running = true) };
}

describe('audio unlock', () => {
  it('listens for pointer, key, touch and click gestures, and creates nothing before one', () => {
    const t = setup();
    expect([...t.listeners.keys()].sort()).toEqual([...GESTURES].sort());
    t.frame();
    t.frame();
    expect(t.created()).toBe(false);
    expect(t.unlocks()).toBe(0);
  });

  it('a gesture calls unlock; once the context runs the listeners go', () => {
    const t = setup();
    t.listeners.get('keydown')!();
    expect(t.unlocks()).toBe(1);
    expect(t.listeners.size).toBe(4); // created, not running yet
    t.listeners.get('click')!();
    expect(t.unlocks()).toBe(2);
    expect(t.listeners.size).toBe(0);
  });

  it('a pad button edge calls unlock; a button held from the start does not', () => {
    const t = setup();
    t.pads[0].buttons[1].pressed = true; // held before polling began
    t.frame();
    t.frame();
    expect(t.unlocks()).toBe(0);
    t.pads[0].buttons[0].pressed = true;
    t.frame();
    expect(t.unlocks()).toBe(1);
    t.frame(); // still held: no new edge
    expect(t.unlocks()).toBe(1);
  });

  it('stops polling the pad once the context runs', () => {
    const t = setup();
    t.frame();
    expect(t.frames()).toBe(1);
    t.run();
    t.frame();
    expect(t.frames()).toBe(0);
    expect(t.listeners.size).toBe(0);
  });

  it('can be uninstalled', () => {
    const t = setup();
    t.uninstall();
    expect(t.listeners.size).toBe(0);
    t.frame();
    expect(t.frames()).toBe(0);
  });
});
