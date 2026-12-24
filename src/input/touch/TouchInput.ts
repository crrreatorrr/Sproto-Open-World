/**
 * What the fingers are doing, in the game's own terms: which actions are held, where the stick is and
 * how far the look drag went. `Input` asks it beside the keyboard and mouse.
 *
 * An action is its binding array (`KEYS.jump`, `GUN_KEYS.fire`…), which keeps its identity for the life
 * of the page (bindings.ts). So a finger holds the action itself, whatever keys it is bound to.
 */
export type Action = readonly string[];

/** Actions with no key of their own. */
export const TOUCH_KEYS = {
  /** On a pad they are a tap of a bumper (CommandBuilder, two guns). */
  reloadLeft: [] as string[],
  reloadRight: [] as string[],
  /** Held with Interact by the button "Totem": it plants the totem, and does nothing else that Interact can. */
  totem: [] as string[],
};

/** After a tap the browser also sends mouse events, up to a few hundred ms late: those are not a mouse. */
const MOUSE_ECHO_MS = 800;

/** Drag to turn, against the mouse: a thumb crosses less of a small screen than a hand does of a desk. */
export const TOUCH_LOOK_GAIN = 2.5;

export class TouchInput {
  /** The stick: +x right, +y forward, up to 1 long. */
  readonly move = { x: 0, y: 0 };
  /** Multiplies the look drag (App sets it from Settings). */
  lookGain = TOUCH_LOOK_GAIN;
  /** Everything was let go from outside: the fingers still down must not start again (TouchSurface). */
  onClear: (() => void) | null = null;
  /** Fingers on each held action: two on the same one hold it until both lift. */
  private readonly held = new Map<Action, number>();
  private readonly pressed = new Set<Action>();
  /** Actions whose hold ended with no finger lifting (`cutOff`). */
  private readonly cut = new Set<Action>();
  private lookX = 0;
  private lookY = 0;
  private flick = 0;
  private last = -Infinity;

  press(action: Action): void {
    const n = this.held.get(action) ?? 0;
    this.held.set(action, n + 1);
    this.cut.delete(action);
    if (n === 0) this.pressed.add(action);
  }

  release(action: Action): void {
    const n = this.held.get(action) ?? 0;
    if (n > 1) this.held.set(action, n - 1);
    else this.held.delete(action);
  }

  /** Let go, but not by the finger: its button went away, the screen turned, or the system took the touch. */
  cutOff(action: Action): void {
    this.release(action);
    if (!this.isDown(action)) this.cut.add(action);
  }

  /** Whether the last hold ended that way, asked once: what goes off when a button is let go must not then. */
  takeCut(action: Action): boolean {
    return this.cut.delete(action);
  }

  isDown(action: Action): boolean {
    return this.held.has(action);
  }

  /** Went down this frame. */
  wasPressed(action: Action): boolean {
    return this.pressed.has(action);
  }

  addLook(dx: number, dy: number): void {
    this.lookX += dx;
    this.lookY += dy;
  }

  /** The look drag since the last call, scaled. */
  takeLook(): { x: number; y: number } {
    const d = { x: this.lookX * this.lookGain, y: this.lookY * this.lookGain };
    this.lookX = this.lookY = 0;
    return d;
  }

  /** A sideways swipe: with a target locked, it moves the lock that way (−1 or 1). */
  swipe(dir: number): void {
    this.flick = Math.sign(dir);
  }

  takeSwipe(): number {
    const f = this.flick;
    this.flick = 0;
    return f;
  }

  /** A finger touched or left the screen. */
  touched(now = performance.now()): void {
    this.last = now;
  }

  /** Whether a mouse event now is only the echo of a tap. */
  echo(now = performance.now()): boolean {
    return now - this.last < MOUSE_ECHO_MS;
  }

  /** Let go of everything: a menu opened, the page lost focus, the screen turned. */
  clear(): void {
    this.held.clear();
    this.pressed.clear();
    this.move.x = this.move.y = 0;
    this.lookX = this.lookY = 0;
    this.flick = 0;
    this.onClear?.();
  }

  endFrame(): void {
    this.pressed.clear();
  }
}

/** A device whose main way in is a finger: a phone or a tablet, not a laptop that also has a touchscreen. */
export function touchFirst(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches;
}
