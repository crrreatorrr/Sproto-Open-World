/**
 * Audio unlock (docs/audio/SOUND_ARCHITECTURE.md §3.16, AUDIO_SPEC §9). Browsers start the audio
 * context suspended until a user gesture, and may stop it again later: iOS reports `'interrupted'`
 * after a call or Siri, a tab back from the back-forward cache can come back suspended, and the hub
 * may close it. So this module never stops listening:
 *
 * - **Gestures:** `pointerdown`, `keydown`, `touchend` and `click` on the window call `unlock()`
 *   whenever the context is locked (missing or in any state but `'running'`). The listeners stay for
 *   the page's life; they cost one `locked()` read per gesture once the context runs.
 * - **Pad:** any gamepad button edge (up → down) is a gesture too, polled from this module's own
 *   animation frame while the context is locked, so a pad-only player is heard (where the browser
 *   counts that as activation). Buttons held when polling starts, or when the context locks again,
 *   don't count. While the context runs the frame only reads `locked()`.
 * - **Visibility:** `visibilitychange` (to visible) and `pageshow` (the back-forward cache) call
 *   `resume()`, which resumes a context that already exists, without a gesture where the browser
 *   allows it. It never creates one.
 *
 * It never creates the context itself: `unlock()` does, on the gesture.
 */
export interface UnlockDeps {
  /** Where gestures are heard (window); null: none. `pageshow` is heard here too. */
  target: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
  /** The document, for `visibilitychange`; absent: no visibility path. */
  doc?: { readonly hidden: boolean; addEventListener(t: 'visibilitychange', fn: () => void): void; removeEventListener(t: 'visibilitychange', fn: () => void): void } | null;
  /** requestAnimationFrame; absent: no pad polling. */
  raf?: (fn: () => void) => unknown;
  /** navigator.getGamepads(). */
  pads?: () => ArrayLike<{ readonly buttons: ArrayLike<{ readonly pressed: boolean }> } | null>;
  /** Create (on a gesture) and resume the context. */
  unlock(): void;
  /** Resume an existing context outside a gesture (visible again, pageshow). Absent: unlock() is not called there. */
  resume?(why: 'visible' | 'pageshow'): void;
  /** The context is missing or not running. */
  locked(): boolean;
}

export const GESTURES = ['pointerdown', 'keydown', 'touchend', 'click'] as const;

/** Install the listeners and the pad poll. Returns the uninstall. */
export function installUnlock(deps: UnlockDeps): () => void {
  let removed = false;
  const opts: AddEventListenerOptions = { capture: true, passive: true };
  const isLocked = (): boolean => {
    try {
      return deps.locked();
    } catch {
      return false;
    }
  };
  function onGesture(): void {
    if (!isLocked()) return;
    try {
      deps.unlock();
    } catch {
      // Audio is optional.
    }
  }
  const onShow = (why: 'visible' | 'pageshow'): void => {
    try {
      if (deps.doc?.hidden || !isLocked()) return;
      deps.resume?.(why);
    } catch {
      // Audio is optional.
    }
  };
  const onVisible = (): void => onShow('visible');
  const onPageShow = (): void => onShow('pageshow');
  for (const t of GESTURES) deps.target?.addEventListener(t, onGesture, opts);
  deps.target?.addEventListener('pageshow', onPageShow);
  deps.doc?.addEventListener('visibilitychange', onVisible);

  // The pad: any button edge (up → down) is a gesture. Buttons held when polling starts don't count.
  let prev: boolean[][] | null = null;
  const poll = (): void => {
    if (removed) return;
    try {
      if (!isLocked()) {
        // Running: nothing to read. A later lock starts from a fresh baseline.
        prev = null;
      } else {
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
      }
    } catch {
      // Audio is optional.
    }
    if (!removed) deps.raf?.(poll);
  };
  if (deps.raf && deps.pads) deps.raf(poll);
  return () => {
    if (removed) return;
    removed = true;
    for (const t of GESTURES) deps.target?.removeEventListener(t, onGesture, opts);
    deps.target?.removeEventListener('pageshow', onPageShow);
    deps.doc?.removeEventListener('visibilitychange', onVisible);
  };
}

/** The browser's deps: window, document, its animation frame and navigator.getGamepads. */
export function browserUnlock(unlock: () => void, locked: () => boolean, resume?: (why: 'visible' | 'pageshow') => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  return installUnlock({
    target: window,
    doc: typeof document !== 'undefined' ? document : null,
    raf: typeof window.requestAnimationFrame === 'function' ? (fn) => window.requestAnimationFrame(fn) : undefined,
    pads: nav && typeof nav.getGamepads === 'function' ? () => nav.getGamepads() : undefined,
    unlock,
    resume,
    locked,
  });
}
