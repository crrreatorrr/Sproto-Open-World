import { keepsakeIcon } from '../content/relics';
import { CARDINALS, compassOffset, levelProgress, type QuestLine } from './rpgText';

/** The compass bar shows this far either side of straight ahead (radians). */
const COMPASS_SPAN = (100 * Math.PI) / 180;
/** A compass letter this near the quest marker (px) hides: half of "1240 m" and half a letter. */
const MARKER_CLEAR = 28;
/** Feed lines (item gained, quest updated…) stay this long (s), at most this many at once. */
const FEED_SEC = 4.5;
const FEED_MAX = 5;
/** In a compact window (hudCompact.css) this many, and the next ones wait their turn (at most FEED_MAX of them). */
const FEED_COMPACT = 2;
/** The "Saved" mark stays up this long (s). */
const SAVED_SEC = 2.2;

type FeedKind = 'item' | 'quest' | 'level' | 'info';

export interface HudRpgState {
  level: number;
  xp: number;
  /** Attribute points waiting at a shrine. */
  points: number;
  sprouts: number;
  tonics: { charges: number; max: number };
  tracker: QuestLine | null;
  /** Camera yaw for the compass, and the tracked step's marker (heading offset in radians, metres away). */
  compass: { camYaw: number; marker: { offset: number; dist: number } | null; ley?: { offset: number; dist: number } | null };
  /** The interact prompt: the device's glyph and the verb ("Talk to Elder Pepe"), or null. */
  prompt: { key: string; text: string } | null;
  /** In the saddle: the gallop button on the active device, and what it does next. */
  ride: { key: string; text: string } | null;
}

const div = (cls: string, html = ''): HTMLDivElement => {
  const d = document.createElement('div');
  d.className = cls;
  if (html) d.innerHTML = html;
  return d;
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * The RPG half of the HUD (plan §5): level and XP, Sprouts and tonic charges, the quest tracker,
 * the compass bar with the tracked step's marker, the interact prompt, a feed of small
 * notifications, and the autosave mark. It lives inside the Hud's root, so it shows and hides
 * with it. Writes to the DOM only when a value changes; no layout reads.
 */
export class RpgHud {
  private readonly root: HTMLElement;
  private readonly levelEl: HTMLElement;
  private readonly xpFill: HTMLElement;
  private readonly counters: HTMLElement;
  private readonly tracker: HTMLElement;
  private readonly compass: HTMLElement;
  private readonly marks: { el: HTMLElement; heading: number; x: number; shown: boolean }[];
  private readonly marker: HTMLElement;
  /** The Ley Compass needle (expansion plan §6.6): the nearest Ley Stone not yet touched. */
  private readonly ley: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly feedEl: HTMLElement;
  private readonly savedEl: HTMLElement;
  private readonly feedItems: { el: HTMLElement; left: number }[] = [];
  private readonly compact = window.matchMedia('(max-width: 1139px), (max-height: 699px)');
  /** Lines waiting for room in a compact window. */
  private readonly feedNext: { text: string; kind: FeedKind }[] = [];
  /** The last line tried found no room: the next waits until one goes. */
  private feedFull = false;
  private savedLeft = 0;
  private last = { level: '', xp: -1, counters: '', tracker: '', prompt: '', marker: '', ley: '' };
  private compassWidth = 440;
  private markerX = NaN;
  private leyX = NaN;

  constructor(host: HTMLElement) {
    this.root = div('rpg-hud');
    const level = div('rpg-level');
    this.levelEl = div('lv');
    const xp = div('xp');
    this.xpFill = div('fill');
    xp.append(this.xpFill);
    level.append(this.levelEl, xp);
    this.counters = div('rpg-counters');
    this.tracker = div('tracker');
    this.compass = div('compass');
    const strip = div('strip');
    this.marks = CARDINALS.map((c) => {
      const el = div(`mark${c.label.length === 1 ? ' cardinal' : ''}`, c.label);
      strip.append(el);
      return { el, heading: c.heading, x: NaN, shown: true };
    });
    this.marker = div('quest-marker');
    this.ley = div('ley-needle');
    strip.append(this.marker, this.ley);
    this.compass.append(strip, div('centre'));
    this.prompt = div('interact-prompt');
    this.feedEl = div('feed');
    this.savedEl = div('saved', 'Saved');
    this.root.append(level, this.counters, this.tracker, this.compass, this.prompt, this.feedEl, this.savedEl);
    host.appendChild(this.root);
  }

  /** Show or hide the RPG layer (the yard and the wave sandbox have no RPG state). */
  set enabled(on: boolean) {
    this.root.classList.toggle('active', on);
  }

  /** The tracker's text as shown (QA). */
  get trackerText(): string {
    return this.tracker.textContent ?? '';
  }

  /** The interact prompt as shown, or null (QA). */
  get promptText(): string | null {
    return this.last.prompt ? (this.prompt.textContent ?? null) : null;
  }

  /** The feed's lines (QA). */
  get feedText(): string[] {
    return this.feedItems.map((f) => f.el.textContent ?? '');
  }

  /** The compass marker is on the bar (QA). */
  get markerShown(): boolean {
    return this.last.marker !== '';
  }

  /** The Ley Compass needle is on the bar (QA). */
  get leyShown(): boolean {
    return this.last.ley !== '';
  }

  update(s: HudRpgState, dt: number): void {
    const lp = levelProgress(s.level, s.xp);
    const level = `Lv ${s.level}${s.points > 0 ? '<b title="Skill points to spend on the Skills tab">+</b>' : ''}`;
    if (level !== this.last.level) {
      this.last.level = level;
      this.levelEl.innerHTML = level;
    }
    const xp = Math.round(lp.frac * 1000) / 1000;
    if (xp !== this.last.xp) {
      this.last.xp = xp;
      this.xpFill.style.transform = `scaleX(${xp})`;
    }
    const counters = `<span class="sprouts"><i></i>${s.sprouts}</span><span class="tonics${s.tonics.charges === 0 ? ' empty' : ''}"><i></i>${s.tonics.charges}/${s.tonics.max}</span>`;
    if (counters !== this.last.counters) {
      const gained = this.last.counters !== '' && this.counters.querySelector('.sprouts')?.textContent !== String(s.sprouts);
      this.last.counters = counters;
      this.counters.innerHTML = counters;
      if (gained) this.counters.querySelector('.sprouts')?.classList.add('pulse');
    }
    this.trackerState(s.tracker);
    this.compassState(s.compass);
    const ride = s.ride ? `<span class="ride-hint"><kbd>${esc(s.ride.key)}</kbd>${esc(s.ride.text)}</span>` : '';
    const prompt = (s.prompt ? `<kbd>${esc(s.prompt.key)}</kbd>${esc(s.prompt.text)}` : '') + ride;
    if (prompt !== this.last.prompt) {
      this.last.prompt = prompt;
      this.prompt.innerHTML = prompt;
      this.prompt.classList.toggle('active', !!prompt);
    }
    this.tick(dt);
  }

  /** Fade the feed and the saved mark (also while the RPG state is missing, e.g. dead). */
  tick(dt: number): void {
    for (let i = this.feedItems.length - 1; i >= 0; i--) {
      const f = this.feedItems[i];
      f.left -= dt;
      if (f.left <= 0) {
        f.el.remove();
        this.feedItems.splice(i, 1);
        this.feedFull = false;
      }
    }
    while (this.feedNext.length && this.feedRoom()) {
      const n = this.feedNext.shift()!;
      if (!this.addLine(n.text, n.kind)) this.feedNext.unshift(n);
    }
    if (this.savedLeft > 0) {
      this.savedLeft -= dt;
      if (this.savedLeft <= 0) this.savedEl.classList.remove('active');
    }
  }

  /** A small line in the feed ("Got Sprout Seed", "Quest updated"); `kind` colours it. */
  feed(text: string, kind: FeedKind = 'info'): void {
    if ((!this.compact.matches || !this.feedNext.length) && this.feedRoom() && this.addLine(text, kind)) return;
    this.feedNext.push({ text, kind });
    if (this.feedNext.length > FEED_MAX) this.feedNext.shift();
  }

  private feedRoom(): boolean {
    return !this.compact.matches || (!this.feedFull && this.feedItems.length < FEED_COMPACT);
  }

  /** False when it did not fit under the lines there: how many rows a text takes is the font's say. */
  private addLine(text: string, kind: FeedKind): boolean {
    const el = div(`line ${kind}`);
    el.textContent = text;
    this.feedEl.append(el);
    if (this.compact.matches && this.feedItems.length && this.feedEl.scrollHeight > this.feedEl.clientHeight + 1) {
      el.remove();
      this.feedFull = true;
      return false;
    }
    this.feedItems.push({ el, left: FEED_SEC });
    while (this.feedItems.length > FEED_MAX) this.feedItems.shift()!.el.remove();
    return true;
  }

  /** The autosave went through. */
  saved(): void {
    this.savedLeft = SAVED_SEC;
    this.savedEl.classList.remove('active');
    void this.savedEl.offsetWidth;
    this.savedEl.classList.add('active');
  }

  /** The bar's width in px (App passes it on resize, so the frame loop never reads layout). */
  setCompassWidth(px: number): void {
    this.compassWidth = px;
    for (const m of this.marks) m.x = NaN;
    this.markerX = NaN;
    this.leyX = NaN;
  }

  clearFeed(): void {
    for (const f of this.feedItems) f.el.remove();
    this.feedItems.length = 0;
    this.feedNext.length = 0;
    this.feedFull = false;
  }

  private trackerState(q: QuestLine | null): void {
    const svg = q?.mark ? keepsakeIcon(q.mark.id)?.svg : undefined;
    const mark = svg ? `<span class="quest-mark" title="Something waits on this quest." style="mask-image:url(${svg});-webkit-mask-image:url(${svg})"></span>` : '';
    const html = q
      ? `<div class="title">${mark}${esc(q.title)}</div><div class="step">${esc(q.step)}</div>${q.lines.map((l) => `<div class="obj${l.done ? ' done' : ''}">${esc(l.text)}</div>`).join('')}`
      : '';
    if (html === this.last.tracker) return;
    this.last.tracker = html;
    this.tracker.innerHTML = html;
    this.tracker.classList.toggle('active', !!q);
    if (q) {
      this.tracker.classList.remove('bump');
      void this.tracker.offsetWidth;
      this.tracker.classList.add('bump');
    }
  }

  private compassState(c: HudRpgState['compass']): void {
    const half = this.compassWidth / 2;
    const place = (offset: number) => half + (offset / COMPASS_SPAN) * half;
    const mk = c.marker;
    const markerX = mk ? Math.round(place(Math.max(-COMPASS_SPAN, Math.min(COMPASS_SPAN, mk.offset))) * 2) / 2 : NaN;
    for (const m of this.marks) {
      const off = compassOffset(c.camYaw, m.heading);
      // The quest's marker and its distance take a letter's place, rather than print over it.
      const shown = Math.abs(off) < COMPASS_SPAN && !(Math.abs(place(off) - markerX) < MARKER_CLEAR);
      if (shown !== m.shown) {
        m.shown = shown;
        m.el.style.visibility = shown ? '' : 'hidden';
      }
      if (!shown) continue;
      const x = Math.round(place(off) * 2) / 2;
      if (x !== m.x) {
        m.x = x;
        m.el.style.transform = `translateX(${x}px) translateX(-50%)`;
      }
    }
    // Off the bar: the marker waits at the nearer edge, pointing the way to turn.
    const side = mk ? (mk.offset > COMPASS_SPAN ? 'right' : mk.offset < -COMPASS_SPAN ? 'left' : 'on') : '';
    const label = mk ? `${side}|${Math.round(mk.dist)}` : '';
    if (label !== this.last.marker) {
      this.last.marker = label;
      this.marker.className = `quest-marker${mk ? ` active ${side}` : ''}`;
      this.marker.innerHTML = mk ? `<span>${Math.round(mk.dist)} m</span>` : '';
    }
    if (mk && markerX !== this.markerX) {
      this.markerX = markerX;
      this.marker.style.transform = `translateX(${markerX}px) translateX(-50%)`;
    }
    // The Ley Compass needle: like the marker, it waits at the nearer edge when the stone is behind you.
    const ley = c.ley ?? null;
    const leySide = ley ? (ley.offset > COMPASS_SPAN ? 'right' : ley.offset < -COMPASS_SPAN ? 'left' : 'on') : '';
    if (leySide !== this.last.ley) {
      this.last.ley = leySide;
      this.ley.className = `ley-needle${ley ? ` active ${leySide}` : ''}`;
    }
    if (ley) {
      const x = Math.round(place(Math.max(-COMPASS_SPAN, Math.min(COMPASS_SPAN, ley.offset))) * 2) / 2;
      if (x !== this.leyX) {
        this.leyX = x;
        this.ley.style.transform = `translateX(${x}px) translateX(-50%)`;
      }
    }
  }
}
