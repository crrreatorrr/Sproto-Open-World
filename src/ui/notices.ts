/**
 * The HUD's banner ("Level up!", "Quest complete") and its toasts, as state: what shows, what waits,
 * and for how long. Hud.ts draws it. Pure (no DOM), so tests/ui covers it.
 *
 * While a full menu is open (a shrine, a shop, the Brick Phone) both are held (QA QST-07): a reward
 * that levels you up as the shrine menu opens would otherwise play its banner and toast under the
 * menu. The banner and every toast that came in wait, and show when the menu closes. A toast that
 * answers what the player just did in the menu (a refusal: "Not enough Sprouts") is `now`, and shows
 * at once all the same.
 *
 * Toasts play one at a time, so one that belongs to a moment must not wait behind the rest (QA NEW-4):
 * a `now` toast takes the screen at once, and one with `fresh` is dropped once it has waited that
 * long. A reward's toast (neither) always gets its full time: one cut short plays again after.
 */

export interface Toast {
  text: string;
  rarity?: string;
  icon?: string;
  iconUrl?: string;
  /** Shown at once, over whatever is up and even while held: the answer to something just done, or a warning. */
  now?: boolean;
  /** Only worth showing about the moment it came in: dropped after waiting this long (s). */
  fresh?: number;
}

/** How Hud.ts shows and hides them. */
export interface NoticeView {
  showToast(t: Toast): void;
  hideToast(): void;
  showBanner(title: string, sub: string): void;
  hideBanner(): void;
}

/** How long a toast stays up (s). */
export const TOAST_SEC = 5;
/** `fresh` for a line about the fight or the place you are in: a bark, a hint, a call for help. */
export const MOMENT_SEC = 3;
/** A toast with no more than this left (s) has been read: a `now` toast cuts it short for good. */
const READ_SEC = 1;
/** How long the banner's animation runs (s): styles.css `.wave-banner.go`. */
export const BANNER_SEC = 2.2;

export class Notices {
  /** What waits, and how long each has (s). */
  private queue: { t: Toast; waited: number }[] = [];
  private current: Toast | null = null;
  private left = 0;
  private shown: { title: string; sub: string; age: number } | null = null;
  private held = false;

  constructor(private readonly view: NoticeView) {}

  /** The toast on screen, if any. */
  get toastText(): string | null {
    return this.left > 0 ? (this.current?.text ?? null) : null;
  }

  /** Whether the banner and the toasts are being held. */
  get holding(): boolean {
    return this.held;
  }

  /** The big centred card: it plays once, and fades by itself. */
  banner(title: string, sub = ''): void {
    this.shown = { title, sub, age: 0 };
    if (!this.held) this.view.showBanner(title, sub);
  }

  toast(t: Toast): void {
    if (t.now) {
      this.queue = this.queue.filter((q) => q.t.text !== t.text);
      // An answer or a hint cut off is out of date; anything else goes back to play in full.
      const cut = this.left > READ_SEC ? this.current : null;
      if (cut && !cut.now && cut.fresh === undefined && cut.text !== t.text) this.queue.unshift({ t: cut, waited: 0 });
      this.show(t);
      return;
    }
    if (this.queue.some((q) => q.t.text === t.text)) return;
    this.queue.push({ t, waited: 0 });
    if (this.left <= 0 && !this.held) this.next();
  }

  /** Once a frame. */
  tick(dt: number): void {
    if (this.shown && !this.held) {
      this.shown.age += dt;
      if (this.shown.age >= BANNER_SEC) this.shown = null;
    }
    for (const q of this.queue) q.waited += dt;
    this.queue = this.queue.filter((q) => q.t.fresh === undefined || q.waited <= q.t.fresh);
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left > 0) return;
    this.view.hideToast();
    this.current = null;
    if (this.queue.length && !this.held) this.next();
  }

  /**
   * Hold (a full menu opened) or let go (it closed). Held, the banner and a toast on screen are taken
   * off and kept; let go, the banner plays from its start and the toasts go on in order.
   */
  hold(on: boolean): void {
    if (on === this.held) return;
    this.held = on;
    if (on) {
      if (this.shown) this.view.hideBanner();
      if (this.left > 0 && this.current && !this.current.now) {
        this.queue.unshift({ t: this.current, waited: 0 });
        this.current = null;
        this.left = 0;
        this.view.hideToast();
      }
      return;
    }
    if (this.shown) {
      this.shown.age = 0;
      this.view.showBanner(this.shown.title, this.shown.sub);
    }
    if (this.left <= 0 && this.queue.length) this.next();
  }

  /** Drop everything: a session's notices never carry into the next. */
  clear(): void {
    this.queue = [];
    this.current = null;
    this.left = 0;
    this.shown = null;
    this.view.hideToast();
    this.view.hideBanner();
  }

  private next(): void {
    const q = this.queue.shift();
    if (q) this.show(q.t);
  }

  private show(t: Toast): void {
    this.current = t;
    this.left = TOAST_SEC;
    this.view.showToast(t);
  }
}
