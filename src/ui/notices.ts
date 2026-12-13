/**
 * The HUD's banner ("Level up!", "Quest complete") and its toasts, as state: what shows, what waits,
 * and for how long. Hud.ts draws it. Pure (no DOM), so tests/ui covers it.
 *
 * While a full menu is open (a shrine, a shop, the Brick Phone) both are held (QA QST-07): a reward
 * that levels you up as the shrine menu opens would otherwise play its banner and toast under the
 * menu. The banner and every toast that came in wait, and show when the menu closes. A toast that
 * answers what the player just did in the menu (a refusal: "Not enough Sprouts") is `now`, and shows
 * at once all the same.
 */

export interface Toast {
  text: string;
  rarity?: string;
  icon?: string;
  iconUrl?: string;
  /** Shown even while held: the answer to something just done in the menu. */
  now?: boolean;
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
/** How long the banner's animation runs (s): styles.css `.wave-banner.go`. */
export const BANNER_SEC = 2.2;

export class Notices {
  private queue: Toast[] = [];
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
    if (this.queue.some((q) => q.text === t.text)) return;
    if (t.now && this.held) {
      // In front of whatever waits for the menu to close.
      this.queue.unshift(t);
      if (this.left <= 0) this.next();
      return;
    }
    this.queue.push(t);
    if (this.left <= 0 && !this.held) this.next();
  }

  /** Once a frame. */
  tick(dt: number): void {
    if (this.shown && !this.held) {
      this.shown.age += dt;
      if (this.shown.age >= BANNER_SEC) this.shown = null;
    }
    if (this.left <= 0) return;
    this.left -= dt;
    if (this.left > 0) return;
    this.view.hideToast();
    this.current = null;
    if (this.queue.length && (!this.held || this.queue[0].now)) this.next();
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
        this.queue.unshift(this.current);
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
    const t = this.queue.shift();
    if (!t) return;
    this.current = t;
    this.left = TOAST_SEC;
    this.view.showToast(t);
  }
}
