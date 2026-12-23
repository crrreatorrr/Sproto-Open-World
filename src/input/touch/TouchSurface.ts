import type { Action, TouchInput } from './TouchInput';

/** The stick (CSS px and shares of its radius). */
export const STICK = {
  radius: 52,
  /** Under this share of the radius the player stands still. */
  dead: 0.16,
  /** Pushed this far past the rim, the player sprints; back under `walk`, they stop sprinting. */
  sprint: 1.45,
  walk: 1.15,
  /** The base follows the thumb from here, so turning back is always a short way. */
  follow: 1.9,
} as const;

/** A sideways drag this long (px) moves the lock to the next target. One per swipe. */
const SWIPE_PX = 44;

/** Where a finger's stick is, for drawing it. `null`: no finger on it. */
export interface StickState {
  /** The base's centre and the knob's offset from it (px, in the page). */
  x: number;
  y: number;
  dx: number;
  dy: number;
  sprint: boolean;
}

/** What a button holds: one action, or a list of them held together (both guns' triggers). */
export type Held = Action | readonly Action[];
const each = (h: Held | null): readonly Action[] => (!h ? [] : Array.isArray(h[0]) ? (h as readonly Action[]) : [h as Action]);

export interface SurfaceOptions {
  /** What a `data-touch` name stands for right now, or null for one that does nothing. A list must keep its identity. */
  action: (name: string) => Held | null;
  /** Whether a finger landing here (page px) takes the stick. Anywhere else it turns the camera. */
  inStickZone: (x: number, y: number) => boolean;
  /** What pushing the stick past its rim holds, or null (in the saddle the gallop has its own button). */
  sprint: () => Action | null;
  onStick?: (s: StickState | null) => void;
  /** A named button went down (a light buzz, a menu that opens by name). */
  onPress?: (name: string) => void;
}

/** One finger, from landing to lifting: its job never changes in between. */
type Finger =
  | { kind: 'button'; el: HTMLElement; action: Held | null; look: boolean; x: number; y: number }
  | { kind: 'stick'; ox: number; oy: number; sprint: Action | null }
  | { kind: 'look'; x: number; y: number; swipe: number; swiped: number }
  /** Let go from outside while still on the glass: it does nothing until it lifts. */
  | { kind: 'spent' };

/** The stick's reading for a thumb `dx, dy` px from its base (screen y grows downward). */
export function stickMove(dx: number, dy: number): { x: number; y: number } {
  const len = Math.hypot(dx, dy) / STICK.radius;
  if (len <= STICK.dead) return { x: 0, y: 0 };
  const k = Math.min(1, (len - STICK.dead) / (1 - STICK.dead)) / (len * STICK.radius);
  return { x: dx * k, y: -dy * k || 0 };
}

/**
 * Reads the fingers on `root` and its children. Every finger gets one job when it lands: a button
 * (`data-touch="name"`), the stick, or the camera. A button with `data-touch-look` turns the camera
 * too, so one thumb fires and aims. Any number of fingers work at once.
 */
export class TouchSurface {
  private readonly fingers = new Map<number, Finger>();
  private width = window.innerWidth;

  constructor(private readonly root: HTMLElement, private readonly touch: TouchInput, private readonly opts: SurfaceOptions) {
    root.addEventListener('pointerdown', (e) => this.down(e));
    root.addEventListener('pointermove', (e) => this.moved(e));
    // On the window as well: a finger must be let go even if the page changed under it.
    window.addEventListener('pointerup', (e) => this.up(e.pointerId), true);
    window.addEventListener('pointercancel', (e) => this.up(e.pointerId, true), true);
    root.addEventListener('lostpointercapture', (e) => this.up(e.pointerId));
    // No scroll, zoom or late click from a touch on the controls: a menu a button opens would get that click.
    root.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('visibilitychange', () => { if (document.hidden) touch.clear(); });
    // Turning the screen moves every button out from under its finger. A browser bar only changes the height.
    window.addEventListener('resize', () => {
      if (window.innerWidth === this.width) return;
      this.width = window.innerWidth;
      touch.clear();
    });
    touch.onClear = () => this.drop();
  }

  /** Fingers doing something right now. */
  get busy(): boolean {
    return [...this.fingers.values()].some((f) => f.kind !== 'spent');
  }

  /**
   * The buttons on screen changed. One held by a finger lets go if it is gone or now means another
   * action (off the bull, the gun put away), so nothing stays held with no button to lift from.
   */
  refresh(): void {
    for (const [id, f] of this.fingers) {
      if (f.kind === 'button') {
        const name = f.el.dataset.touch;
        const shown = f.el.isConnected && f.el.getClientRects().length > 0;
        if (!shown || !name || this.opts.action(name) !== f.action) this.end(id, { kind: 'spent' });
      } else if (f.kind === 'stick' && f.sprint && f.sprint !== this.opts.sprint()) {
        this.touch.release(f.sprint);
        f.sprint = null;
      }
    }
  }

  private down(e: PointerEvent): void {
    if (e.pointerType === 'mouse') return;
    e.preventDefault();
    this.up(e.pointerId);
    // Captured here: a slot the HUD redraws under the finger must not end the press.
    try { this.root.setPointerCapture(e.pointerId); } catch { /* the finger is already gone */ }
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-touch]') ?? null;
    if (el && this.root.contains(el)) {
      const name = el.dataset.touch!;
      const action = this.opts.action(name);
      for (const a of each(action)) this.touch.press(a);
      el.classList.add('touch-down');
      this.fingers.set(e.pointerId, { kind: 'button', el, action, look: 'touchLook' in el.dataset, x: e.clientX, y: e.clientY });
      this.opts.onPress?.(name);
      return;
    }
    const free = ![...this.fingers.values()].some((f) => f.kind === 'stick');
    if (free && this.opts.inStickZone(e.clientX, e.clientY)) {
      this.fingers.set(e.pointerId, { kind: 'stick', ox: e.clientX, oy: e.clientY, sprint: null });
      this.opts.onStick?.({ x: e.clientX, y: e.clientY, dx: 0, dy: 0, sprint: false });
      return;
    }
    this.fingers.set(e.pointerId, { kind: 'look', x: e.clientX, y: e.clientY, swipe: 0, swiped: 0 });
  }

  private moved(e: PointerEvent): void {
    const f = this.fingers.get(e.pointerId);
    if (!f || f.kind === 'spent') return;
    if (f.kind === 'stick') return this.stick(f, e.clientX, e.clientY);
    const dx = e.clientX - f.x;
    const dy = e.clientY - f.y;
    f.x = e.clientX;
    f.y = e.clientY;
    if (f.kind === 'button') {
      if (f.look) this.touch.addLook(dx, dy);
      return;
    }
    this.touch.addLook(dx, dy);
    // Turning back starts a new swipe; carrying on the same way does not.
    if (Math.sign(dx) !== 0 && Math.sign(dx) !== Math.sign(f.swipe)) f.swipe = 0;
    f.swipe += dx;
    const dir = Math.sign(f.swipe);
    if (Math.abs(f.swipe) >= SWIPE_PX && dir !== f.swiped) {
      f.swiped = dir;
      this.touch.swipe(dir);
    }
  }

  private stick(f: Extract<Finger, { kind: 'stick' }>, x: number, y: number): void {
    let dx = x - f.ox;
    let dy = y - f.oy;
    const len = Math.hypot(dx, dy);
    const max = STICK.radius * STICK.follow;
    if (len > max) {
      f.ox += dx * (1 - max / len);
      f.oy += dy * (1 - max / len);
      dx = x - f.ox;
      dy = y - f.oy;
    }
    const m = stickMove(dx, dy);
    this.touch.move.x = m.x;
    this.touch.move.y = m.y;
    const far = Math.min(len, max) / STICK.radius;
    if (!f.sprint && far >= STICK.sprint) {
      f.sprint = this.opts.sprint();
      if (f.sprint) this.touch.press(f.sprint);
    } else if (f.sprint && far < STICK.walk) {
      this.touch.release(f.sprint);
      f.sprint = null;
    }
    this.opts.onStick?.({ x: f.ox, y: f.oy, dx, dy, sprint: f.sprint !== null });
  }

  private up(id: number, cancelled = false): void {
    if (this.fingers.has(id)) this.end(id, null, cancelled);
  }

  /** The finger's job is over: undo what it held, and forget it or (still on the glass) leave it spent. `cut`: it did not lift. */
  private end(id: number, next: Finger | null, cut = next !== null): void {
    const f = this.fingers.get(id)!;
    if (f.kind === 'button') {
      for (const a of each(f.action)) if (cut) this.touch.cutOff(a); else this.touch.release(a);
      f.el.classList.remove('touch-down');
    } else if (f.kind === 'stick') {
      if (f.sprint) this.touch.release(f.sprint);
      this.touch.move.x = this.touch.move.y = 0;
      this.opts.onStick?.(null);
    }
    if (next) this.fingers.set(id, next);
    else this.fingers.delete(id);
  }

  private drop(): void {
    for (const id of this.fingers.keys()) this.end(id, { kind: 'spent' });
  }
}
