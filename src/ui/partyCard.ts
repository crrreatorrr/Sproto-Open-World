import type { Trip, TripEnd } from '../hub/party';
import { PARTY_TRIP } from '../hub/config';
import { touchBack, type MenuNav, type Screen } from './MenuNav';
import './partyCard.css';

/**
 * What was held down, or on its way down, as "Go" and "Stay here" came up was not meant for them: a press
 * counts only if it began this long (ms) after they did.
 */
export const FRESH_MS = 500;
/** How far (px) a finger may slip and still tap. */
const TAP_SLOP = 12;

const slipped = (from: { x: number; y: number }, e: PointerEvent): number => Math.hypot(e.clientX - from.x, e.clientY - from.y);

export const tripText = (trip: Trip): string => `Your party is going to ${trip.game}.`;
export const END_TEXT: Readonly<Record<TripEnd, string>> = {
  over: 'This trip is over.',
  answered: 'You have answered this on another page.',
  // Said of the player's visit only: the party may still be on its way.
  'visit-ended': 'Your visit from the hub has ended, so this game cannot see your party any more.',
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

/** Each to the trip that the player saw as they pressed. */
export interface Answers {
  go(id: string): void;
  /** False: there is another trip by now, or none. */
  stay(id: string): boolean;
  /** The screen is closed. */
  closed(): void;
}

/**
 * The card over the game. It stands where the quest tracker stands, which steps aside, and takes neither
 * the focus nor a key nor a button of the game: a finger presses its two buttons, and for the keys and a
 * controller it names the button of the pause menu, where the same two are (`PartyScreen`).
 */
export class PartyCard {
  readonly el = el('div', 'tracker party-card');
  private readonly line = el('div', 'title');
  private readonly hint = el('div', 'step');
  private readonly buttons = el('div', 'party-acts');
  private shown: string | null = null;
  /** Since when it can be seen (performance.now()). */
  private since = 0;
  /** The finger on it, where it landed, and the button it may press. */
  private press: { id: number; on: HTMLElement | null; x: number; y: number } | null = null;

  constructor(hud: HTMLElement, answers: Answers) {
    this.el.setAttribute('role', 'group');
    this.el.setAttribute('aria-label', PARTY_TRIP);
    this.line.setAttribute('role', 'status');
    this.buttons.append(this.button('Go', (id) => answers.go(id)), this.button('Stay here', (id) => void answers.stay(id)));
    this.el.append(this.line, this.buttons, this.hint);
    this.el.addEventListener('pointerdown', (e) => {
      if (this.press?.id !== e.pointerId) this.press = { id: e.pointerId, on: null, x: e.clientX, y: e.clientY };
    });
    // On a phone held sideways the card lies on the upper part of the stick's ground. A finger that moves on
    // is no answer: it goes over to the HUD, as if it had landed there.
    this.el.addEventListener('pointermove', (e) => {
      const { press } = this;
      if (press?.id !== e.pointerId || e.pointerType === 'mouse' || slipped(press, e) <= TAP_SLOP) return;
      this.press = null;
      hud.dispatchEvent(new PointerEvent('pointerdown', { pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, clientX: press.x, clientY: press.y, cancelable: true }));
    });
    for (const type of ['pointerup', 'pointercancel'] as const) this.el.addEventListener(type, () => (this.press = null));
    // The rest of the HUD is for steering and looking round (input/touch/TouchSurface.ts): a finger that rests
    // here does neither, and one that goes over is not lost to the HUD because the card lets go of it.
    for (const type of ['pointerdown', 'touchstart', 'mousedown', 'lostpointercapture'] as const) {
      this.el.addEventListener(type, (e) => {
        e.stopPropagation();
        if (e.cancelable) e.preventDefault();
      }, { passive: false });
    }
    hud.append(this.el);
  }

  /** Once a frame: the trip, or null while there is none or the moment is bad. `key`: what opens the pause menu; null for a finger. */
  frame(trip: Trip | null, key: string | null): void {
    if (!trip) return this.hide();
    if (this.shown !== trip.id) {
      this.shown = trip.id;
      this.since = performance.now();
      this.spoil();
      this.line.textContent = tripText(trip);
      this.el.classList.add('active');
    }
    const hint = key ? `${key}, then “${PARTY_TRIP}”` : '';
    if (this.hint.textContent !== hint) this.hint.textContent = hint;
    this.hint.hidden = !key;
    this.buttons.hidden = !!key;
    // A small window has one place for a message and for this: the message comes first (hudCompact.css).
    if (getComputedStyle(this.el).visibility === 'hidden') {
      this.since = performance.now();
      this.spoil();
    }
  }

  /** A finger that is on it answers nothing any more. It can still go over to the stick. */
  private spoil(): void {
    if (this.press) this.press.on = null;
  }

  private hide(): void {
    if (this.shown === null) return;
    this.shown = null;
    this.spoil();
    this.el.classList.remove('active');
  }

  /** Its own taps: with another finger on the stick a browser makes no click of this one. */
  private button(text: string, run: (id: string) => void): HTMLElement {
    const b = el('button', 'btn', text);
    b.type = 'button';
    b.tabIndex = -1;
    const act = () => {
      const id = this.shown!;
      this.hide();
      run(id);
    };
    b.addEventListener('pointerdown', (e) => {
      this.press = { id: e.pointerId, on: this.fresh() ? b : null, x: e.clientX, y: e.clientY };
    });
    b.addEventListener('pointerup', (e) => {
      const { press } = this;
      if (press?.id !== e.pointerId) return;
      this.press = null;
      if (press.on === b && slipped(press, e) <= TAP_SLOP) act();
    });
    // A screen reader's press has no finger.
    b.addEventListener('click', (e) => {
      if (e.detail === 0 && this.fresh()) act();
    });
    return b;
  }

  private fresh(): boolean {
    return this.shown !== null && performance.now() - this.since >= FRESH_MS;
  }
}

/** The same question as a screen over the title or the pause menu, for the keys, a controller and a finger. */
export class PartyScreen {
  private readonly screen: Screen;
  private readonly note = el('p', 'note');
  private readonly list = el('div', 'list');
  private readonly go: HTMLButtonElement;
  private readonly stay: HTMLButtonElement;
  private readonly back = this.button('Back', () => this.close(), true);
  /** The trip on the screen, and since when. */
  private shown: string | null = null;
  private since = 0;
  /** "Go" was pressed, and the hub is being asked. */
  private asking = false;

  constructor(host: HTMLElement, private readonly nav: MenuNav, private readonly party: { readonly trip: Trip | null; readonly end: TripEnd }, answers: Answers) {
    const section = el('section', 'screen rpg');
    section.id = 'screen-party';
    this.note.setAttribute('role', 'status');
    this.go = this.button('Go', () => answers.go(this.shown ?? ''));
    this.stay = this.button('Stay here', () => {
      if (answers.stay(this.shown ?? '')) this.close();
      else this.redraw();
    });
    section.append(el('h2', '', PARTY_TRIP), this.note, this.list, touchBack(nav));
    host.append(section);
    this.screen = { el: section, render: () => this.render(), onClose: () => {
      this.shown = null;
      this.asking = false;
      answers.closed();
    } };
  }

  open(): void {
    this.nav.push(this.screen);
    // The answer that changes nothing for the player.
    this.nav.focusWhere((item) => item === this.stay);
  }

  get up(): boolean {
    return this.nav.top === this.screen;
  }

  /** The trip has changed, or is gone: the screen stays, and says so. `asking`: the hub is asked whether it has. */
  redraw(asking = false): void {
    if (!this.up || ((this.party.trip?.id ?? '') === this.shown && asking === this.asking)) return;
    this.asking = asking;
    this.nav.refresh();
  }

  private render(): void {
    const { trip, end } = this.party;
    if (this.shown !== (trip?.id ?? '')) this.since = performance.now();
    this.shown = trip?.id ?? '';
    this.note.textContent = trip && this.asking ? 'Asking the hub…' : trip ? `${tripText(trip)} “Go” takes you to the hub, and on from there with them.` : END_TEXT[end];
    this.list.replaceChildren(...(trip ? [this.go, this.stay] : []), this.back);
  }

  private close(): void {
    if (this.nav.top === this.screen) this.nav.back();
  }

  private button(text: string, run: () => void, always = false): HTMLButtonElement {
    const b = el('button', 'btn', text);
    b.type = 'button';
    b.dataset.nav = '';
    b.dataset.row = text;
    b.addEventListener('click', () => {
      if (always || performance.now() - this.since >= FRESH_MS) run();
    });
    return b;
  }
}
