/**
 * Audio unlock (docs/audio/SOUND_ARCHITECTURE.md §3.16). Browsers start the audio context suspended
 * until a user gesture. Pointer, key, touch and click gestures on the window call `unlock()`, and so
 * does any gamepad button press, polled from this module's own animation frame while the context is
 * locked (so a pad-only player is heard too, where the browser counts that as activation). It stops
 * listening and polling once the context runs. It never creates the context itself: `unlock()` does,
 * on the gesture.
 */
export interface UnlockDeps {
  /** Where gestures are heard (window); null: none. */
  target: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
  /** requestAnimationFrame; absent: no pad polling. */
  raf?: (fn: () => void) => unknown;
  /** navigator.getGamepads(). */
  pads?: () => ArrayLike<{ readonly buttons: ArrayLike<{ readonly pressed: boolean }> } | null>;
  /** Create (on a gesture) and resume the context. */
  unlock(): void;
  /** The context is missing or not running. */
  locked(): boolean;
}

export const GESTURES = ['pointerdown', 'keydown', 'touchend', 'click'] as const;

/** Install the listeners and the pad poll. Returns the uninstall. */
export function installUnlock(deps: UnlockDeps): () => void {
  let done = false;
  const opts: AddEventListenerOptions = { capture: true, passive: true };
  const finish = (): void => {
    if (done) return;
    done = true;
    for (const t of GESTURES) deps.target?.removeEventListener(t, onGesture, opts);
  };
  const check = (): void => {
    if (!deps.locked()) finish();
  };
  function onGesture(): void {
    try {
      deps.unlock();
    } catch {
      // Audio is optional.
    }
    check();
  }
  for (const t of GESTURES) deps.target?.addEventListener(t, onGesture, opts);

  // The pad: any button edge (up → down) is a gesture. Buttons held when polling starts don't count.
  let prev: boolean[][] | null = null;
  const poll = (): void => {
    if (done) return;
    try {
      check();
      if (done) return;
      const pads = deps.pads?.() ?? [];
      const now: boolean[][] = [];
      let edge = false;
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i];
        const b: boolean[] = [];
        if (p) for (let j = 0; j < p.buttons.length; j++) b.push(!!p.buttons[j]?.pressed);
        now.push(b);
        if (prev) for (let j = 0; j < b.length; j++) if (b[j] && !prev[i]?.[j]) edge = true;
      }
      prev = now;
      if (edge) onGesture();
    } catch {
      // Audio is optional.
    }
    if (!done) deps.raf?.(poll);
  };
  if (deps.raf && deps.pads) deps.raf(poll);
  return finish;
}

/** The browser's deps: window, its animation frame and navigator.getGamepads. */
export function browserUnlock(unlock: () => void, locked: () => boolean): () => void {
  if (typeof window === 'undefined') return () => {};
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  return installUnlock({
    target: window,
    raf: typeof window.requestAnimationFrame === 'function' ? (fn) => window.requestAnimationFrame(fn) : undefined,
    pads: nav && typeof nav.getGamepads === 'function' ? () => nav.getGamepads() : undefined,
    unlock,
    locked,
  });
}
