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
 *
 * A small window has one place for both (QA PLAY-10, `oneAtATime`): the banner plays first and a toast
 * follows it. A `now` toast still shows at once: the banner steps aside and plays again after it.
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
  /** The banner waits for a toast to leave the place they share. */
  private bannerWaits = false;
  private held = false;
  /** Something else has the place (`cover`): for how long yet (s), and how to take it away. */
  private covered: { left: number; stop: () => void } | null = null;

  /** `oneAtATime`: the window has room for the banner or a toast, not both (asked each time: it resizes). */
  constructor(private readonly view: NoticeView, private readonly oneAtATime: () => boolean = () => false) {}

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
    if (this.held) return;
    if (this.covered) {
      this.bannerWaits = true;
      return;
    }
    if (this.left > 0 && this.oneAtATime()) {
      // An answer or a warning finishes first; tick() plays the banner after it.
      if (this.current?.now) {
        this.bannerWaits = true;
        return;
      }
      this.putBack();
    }
    this.bannerWaits = false;
    this.view.showBanner(title, sub);
  }

  /**
   * Something else has their place for `sec` (a boss's name across the screen, where there is room for
   * one): they wait, and even a line of the moment keeps. A warning still shows at once: `stop` takes
   * the other thing away.
   */
  cover(sec: number, stop: () => void): void {
    if (!this.oneAtATime()) return;
    if (this.left > 0 && this.current?.now) return stop();
    if (this.left > 0 && this.current) {
      this.queue.unshift({ t: this.current, waited: 0 });
      this.current = null;
      this.left = 0;
      this.view.hideToast();
    }
    if (this.shown && !this.bannerWaits && !this.held) {
      this.bannerWaits = true;
      this.view.hideBanner();
    }
    this.covered = { left: sec, stop };
  }

  /** Take the toast off the screen; it plays again in full, unless it was of the moment. */
  private putBack(): void {
    if (this.current && this.current.fresh === undefined && this.left > READ_SEC) this.queue.unshift({ t: this.current, waited: 0 });
    this.current = null;
    this.left = 0;
    this.view.hideToast();
  }

  toast(t: Toast): void {
    if (t.now) {
      this.covered?.stop();
      this.covered = null;
      this.queue = this.queue.filter((q) => q.t.text !== t.text);
      // An answer or a hint cut off is out of date; anything else goes back to play in full.
      const cut = this.left > READ_SEC ? this.current : null;
      if (cut && !cut.now && cut.fresh === undefined && cut.text !== t.text) this.queue.unshift({ t: cut, waited: 0 });
      if (this.shown && !this.held && !this.bannerWaits && this.oneAtATime()) {
        this.bannerWaits = true;
        this.view.hideBanner();
      }
      this.show(t);
      return;
    }
    if (this.queue.some((q) => q.t.text === t.text)) return;
    this.queue.push({ t, waited: 0 });
    this.next();
  }

  /** Once a frame. */
  tick(dt: number): void {
    if (this.shown && !this.held && !this.bannerWaits) {
      this.shown.age += dt;
      if (this.shown.age >= BANNER_SEC) {
        this.shown = null;
        this.view.hideBanner();
      }
    }
    if (this.covered) {
      this.covered.left -= dt;
      if (this.covered.left > 0) return;
      this.covered = null;
    }
    for (const q of this.queue) q.waited += dt;
    this.queue = this.queue.filter((q) => q.t.fresh === undefined || q.waited <= q.t.fresh);
    if (this.left > 0) {
      this.left -= dt;
      if (this.left > 0) return;
      this.view.hideToast();
      this.current = null;
    }
    if (this.bannerWaits && !this.held) this.playBanner();
    this.next();
  }

  /** The banner from its start: it waited for a menu or a toast. */
  private playBanner(): void {
    this.bannerWaits = false;
    if (!this.shown) return;
    this.shown.age = 0;
    this.view.showBanner(this.shown.title, this.shown.sub);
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
    // A refusal still up from the menu keeps the place they share; tick() plays the banner after it.
    if (this.shown && (this.covered || (this.left > 0 && this.oneAtATime()))) this.bannerWaits = true;
    else this.playBanner();
    this.next();
  }

  /** Drop everything: a session's notices never carry into the next. */
  clear(): void {
    this.queue = [];
    this.current = null;
    this.left = 0;
    this.shown = null;
    this.bannerWaits = false;
    this.covered = null;
    this.view.hideToast();
    this.view.hideBanner();
  }

  /** The next toast in the queue, if its place is free. */
  private next(): void {
    if (this.held || this.covered || this.left > 0 || (this.shown && this.oneAtATime())) return;
    const q = this.queue.shift();
    if (q) this.show(q.t);
  }

  private show(t: Toast): void {
    this.current = t;
    this.left = TOAST_SEC;
    this.view.showToast(t);
  }
}
