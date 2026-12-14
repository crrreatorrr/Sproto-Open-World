import { describe, expect, it } from 'vitest';
import { GESTURES, installUnlock } from '../../src/audio/unlock';

/**
 * Unlock (docs/audio/SOUND_ARCHITECTURE.md §3.16, AUDIO_SPEC §9): gestures and pad edges resume the
 * context from any state but running, the listeners stay for the page's life (iOS interrupts, the hub
 * closes), and a visible tab or a back-forward-cache pageshow resumes it without a gesture.
 */
function setup(o: { resume?: boolean } = {}) {
  const listeners = new Map<string, () => void>();
  const target = {
    addEventListener: (t: string, fn: () => void) => listeners.set(t, fn),
    removeEventListener: (t: string) => listeners.delete(t),
  } as unknown as Pick<Window, 'addEventListener' | 'removeEventListener'>;
  const docListeners = new Map<string, () => void>();
  const doc = {
    hidden: false,
    addEventListener: (t: string, fn: () => void) => docListeners.set(t, fn),
    removeEventListener: (t: string) => docListeners.delete(t),
  };
  let frames: (() => void)[] = [];
  const raf = (fn: () => void) => frames.push(fn);
  const pads: { buttons: { pressed: boolean }[] }[] = [{ buttons: [{ pressed: false }, { pressed: false }] }];
  /** The "context": created by the first unlock, running from the second unlock call on. */
  let created = false;
  let running = false;
  let unlocks = 0;
  let padReads = 0;
  const resumes: string[] = [];
  const uninstall = installUnlock({
    target,
    doc,
    raf,
    pads: () => {
      padReads++;
      return pads;
    },
    unlock: () => {
      unlocks++;
      if (created) running = true;
      created = true;
    },
    resume: o.resume === false ? undefined : (why) => resumes.push(why),
    locked: () => !running,
  });
  const frame = () => {
    const f = frames;
    frames = [];
    for (const fn of f) fn();
  };
  return {
    listeners, docListeners, doc, pads, frame, resumes, uninstall,
    frames: () => frames.length, unlocks: () => unlocks, created: () => created, padReads: () => padReads,
    run: () => (running = true),
    /** iOS interrupts it, or the hub closes it: locked again. */
    lock: () => (running = false),
  };
}

describe('audio unlock', () => {
  it('listens for pointer, key, touch and click gestures, pageshow and visibility, and creates nothing before one', () => {
    const t = setup();
    expect([...t.listeners.keys()].sort()).toEqual([...GESTURES, 'pageshow'].sort());
    expect([...t.docListeners.keys()]).toEqual(['visibilitychange']);
    t.frame();
    t.frame();
    expect(t.created()).toBe(false);
    expect(t.unlocks()).toBe(0);
  });

  it('a gesture calls unlock while locked; the listeners stay once the context runs', () => {
    const t = setup();
    t.listeners.get('keydown')!();
    expect(t.unlocks()).toBe(1);
    t.listeners.get('click')!();
    expect(t.unlocks()).toBe(2);
    expect(t.listeners.size).toBe(GESTURES.length + 1);
    // Running: a gesture costs a locked() read and nothing else.
    t.listeners.get('pointerdown')!();
    expect(t.unlocks()).toBe(2);
  });

  it('a gesture resumes the context again after it locks (iOS interrupted, closed for the hub)', () => {
    const t = setup();
    t.listeners.get('keydown')!();
    t.listeners.get('keydown')!();
    expect(t.unlocks()).toBe(2);
    t.lock();
    t.listeners.get('touchend')!();
    expect(t.unlocks()).toBe(3);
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

  it('stops reading the pad while the context runs, and reads it again (fresh) once it locks', () => {
    const t = setup();
    t.frame();
    const reads = t.padReads();
    t.run();
    t.frame();
    t.frame();
    expect(t.padReads()).toBe(reads);
    expect(t.frames()).toBe(1); // the frame keeps going, cheaply
    t.pads[0].buttons[0].pressed = true; // held as the context locks: not an edge
    t.lock();
    t.frame();
    t.frame();
    expect(t.padReads()).toBeGreaterThan(reads);
    expect(t.unlocks()).toBe(0);
    t.pads[0].buttons[1].pressed = true;
    t.frame();
    expect(t.unlocks()).toBe(1);
  });

  it('a visible tab and a pageshow resume a locked context; hidden or running does not', () => {
    const t = setup();
    t.doc.hidden = true;
    t.docListeners.get('visibilitychange')!();
    expect(t.resumes).toEqual([]);
    t.doc.hidden = false;
    t.docListeners.get('visibilitychange')!();
    t.listeners.get('pageshow')!();
    expect(t.resumes).toEqual(['visible', 'pageshow']);
    t.run();
    t.docListeners.get('visibilitychange')!();
    expect(t.resumes).toEqual(['visible', 'pageshow']);
    // Never unlock() (which may create a context) outside a gesture.
    expect(t.unlocks()).toBe(0);
  });

  it('without a resume dep, visibility does nothing', () => {
    const t = setup({ resume: false });
    t.docListeners.get('visibilitychange')!();
    t.listeners.get('pageshow')!();
    expect(t.unlocks()).toBe(0);
  });

  it('can be uninstalled', () => {
    const t = setup();
    t.uninstall();
    expect(t.listeners.size).toBe(0);
    expect(t.docListeners.size).toBe(0);
    t.frame();
    expect(t.frames()).toBe(0);
  });
});
