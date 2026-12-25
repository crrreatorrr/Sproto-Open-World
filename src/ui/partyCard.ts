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

export const tripText = (trip: Trip): string => `Your party is going to ${trip.game}.`;
const END_TEXT: Readonly<Record<TripEnd, string>> = {
  over: 'This trip is over.',
  // Said of the player's visit only: the party may still be on its way.
  'visit-ended': 'Your visit from the hub has ended, so this game cannot see your party any more.',
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export interface Answers {
  go(): void;
  stay(): void;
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
  /** The finger that went down on one of the buttons. */
  private press: { id: number; on: HTMLElement; x: number; y: number } | null = null;

  constructor(hud: HTMLElement, answers: Answers) {
    this.el.setAttribute('role', 'group');
    this.el.setAttribute('aria-label', PARTY_TRIP);
    this.line.setAttribute('role', 'status');
    this.buttons.append(this.button('Go', () => answers.go()), this.button('Stay here', () => answers.stay()));
    this.el.append(this.line, this.buttons, this.hint);
    // The rest of the HUD is for steering and looking round (input/touch/TouchSurface.ts): a finger here does neither.
    for (const type of ['pointerdown', 'touchstart', 'mousedown'] as const) {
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
      this.press = null;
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
      this.press = null;
    }
  }

  private hide(): void {
    if (this.shown === null) return;
    this.shown = null;
    this.press = null;
    this.el.classList.remove('active');
  }

  /** Its own taps: with another finger on the stick a browser makes no click of this one. */
  private button(text: string, run: () => void): HTMLElement {
    const b = el('button', 'btn', text);
    b.type = 'button';
    b.tabIndex = -1;
    const act = () => {
      this.hide();
      run();
    };
    b.addEventListener('pointerdown', (e) => {
      if (this.fresh()) this.press = { id: e.pointerId, on: b, x: e.clientX, y: e.clientY };
    });
    b.addEventListener('pointerup', (e) => {
      const { press } = this;
      if (press?.id !== e.pointerId) return;
      this.press = null;
      if (press.on === b && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= TAP_SLOP) act();
    });
    b.addEventListener('pointercancel', () => (this.press = null));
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

  constructor(host: HTMLElement, private readonly nav: MenuNav, private readonly party: { readonly trip: Trip | null; readonly end: TripEnd }, answers: Answers) {
    const section = el('section', 'screen rpg');
    section.id = 'screen-party';
    this.note.setAttribute('role', 'status');
    this.go = this.button('Go', () => answers.go());
    this.stay = this.button('Stay here', () => {
      answers.stay();
      this.close();
    });
    section.append(el('h2', '', PARTY_TRIP), this.note, this.list, touchBack(nav));
    host.append(section);
    this.screen = { el: section, render: () => this.render(), onClose: () => (this.shown = null) };
  }

  open(): void {
    this.nav.push(this.screen);
    // The answer that changes nothing for the player.
    this.nav.focusWhere((item) => item === this.stay);
  }

  /** The trip has changed, or is gone: the screen stays, and says so. */
  redraw(): void {
    if (this.nav.top === this.screen && (this.party.trip?.id ?? '') !== this.shown) this.nav.refresh();
  }

  private render(): void {
    const { trip, end } = this.party;
    if (this.shown !== (trip?.id ?? '')) this.since = performance.now();
    this.shown = trip?.id ?? '';
    this.note.textContent = trip ? `${tripText(trip)} “Go” takes you to the hub, and on from there with them.` : END_TEXT[end];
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
