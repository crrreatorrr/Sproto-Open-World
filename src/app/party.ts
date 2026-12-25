import type { HubLink } from '../hub/link';
import { PartyTrips } from '../hub/party';
import type { MenuNav } from '../ui/MenuNav';
import { END_TEXT, PartyCard, PartyScreen } from '../ui/partyCard';

/**
 * The player's party, as one thing for App: the line that says it plays here too, and the question when it
 * goes to another game, on a card over the game and on a screen of the title and the pause menu. A chunk of
 * its own, fetched once a visit of a hub account has settled. Play never waits for it, and nothing of it
 * reaches the sim or the save. What the hub is told is in src/hub/party.ts.
 */
export interface PartyHost {
  nav: MenuNav;
  /** Where the menus are, and where the HUD is. */
  menus: HTMLElement;
  hud: HTMLElement;
  /** A text over the game for its full time, after what is up (`Hud.toast`), and the one that is up now. */
  tell(text: string): void;
  told(): string | null;
  /** The title and the pause menu have something new to show: `news` or `trip`. */
  changed(): void;
  /** Return to Hub, as the pause menu has it: it saves first, and asks where something would be lost. */
  leave(): void;
}

/** One frame of the page. */
export interface PartyFrame {
  /** The title is on top, and can be seen. */
  title: boolean;
  /** The game is played, and can be seen: no veil, no loading. */
  playing: boolean;
  /** No moment for a question: a fight, a menu, a talk, the player is down. */
  busy: boolean;
  /** What opens the pause menu, in the hands of the player; null for a finger. */
  key: string | null;
}

export const TOGETHER = 'Your party plays here too. Everyone has their own run.';
/** The line counts as read once it stood on the title for this long (ms), as a toast does. */
const READ_MS = 5000;
/** It has been quiet for so long (ms) before the card comes. A fight itself ends 5 s after the last enemy looked away. */
export const CALM_MS = 2000;

export class PartyFeature {
  readonly trips: PartyTrips;
  private readonly card: PartyCard;
  private readonly screen: PartyScreen;
  /** The last arrival of the party that the player has read about, and for how long the title has shown this one. */
  private read = 0;
  private stood = 0;
  /** This one was given to the HUD, whose turn may come later. */
  private queued = 0;
  private busyAt: number;
  private last: number;
  /** "Go" was pressed, and the hub is asked about that trip. */
  private going: object | null = null;

  constructor(link: HubLink, private readonly host: PartyHost, arriving: boolean) {
    this.busyAt = this.last = performance.now();
    const answers = {
      go: (id: string) => void this.go(id),
      stay: (id: string) => this.trips.stay(id),
      closed: () => (this.going = null),
    };
    this.trips = new PartyTrips(link, arriving, () => {
      this.screen?.redraw();
      host.changed();
    });
    this.card = new PartyCard(host.hud, answers);
    this.screen = new PartyScreen(host.menus, host.nav, this.trips, answers);
  }

  /** Before anything is saved or given up: is there still that trip? Its place then waits for the player in the plaza. */
  private async go(id: string): Promise<void> {
    if (this.going) return;
    const mine = (this.going = {});
    this.screen.redraw(true);
    const still = await this.trips.still(id);
    // Back, "Stay here", or another way out was quicker.
    if (this.going !== mine) return;
    this.going = null;
    this.screen.redraw();
    if (still) this.host.leave();
    else if (!this.trips.trip && !this.screen.up) this.host.tell(END_TEXT[this.trips.end]);
  }

  /** The button on the title and in the pause menu. */
  get trip(): boolean {
    return this.trips.trip !== null;
  }

  /** What the title has to say. */
  get news(): string {
    return this.untold ? TOGETHER : '';
  }

  private get untold(): boolean {
    return this.trips.together > this.read;
  }

  /**
   * Every frame, whatever covers the game and whether there is a trip or not: a trip that comes between two
   * blows must find a fight that is known.
   */
  frame(f: PartyFrame): void {
    // A page that was hidden drew nothing, and nobody read it.
    const now = performance.now(), passed = Math.min(100, now - this.last);
    this.last = now;
    if (f.busy || !f.playing) this.busyAt = now;
    this.trips.expire();
    this.card.frame(now - this.busyAt >= CALM_MS && !this.going ? this.trips.trip : null, f.key);
    if (this.untold) this.tellTogether(f, passed);
  }

  /** On the title it stands among its notes until play starts. A player who went on before they could read it gets it in play. */
  private tellTogether(f: PartyFrame, passed: number): void {
    const { together } = this.trips;
    if (f.title) {
      this.queued = 0;
      this.stood += passed;
    } else if (this.stood >= READ_MS) this.done(together);
    else if (f.playing) {
      if (this.queued !== together) this.host.tell(TOGETHER);
      this.queued = together;
      if (this.host.told() === TOGETHER) this.done(together);
    }
  }

  private done(together: number): void {
    this.read = together;
    this.trips.told();
    this.stood = this.queued = 0;
  }

  open(): void {
    this.screen.open();
  }

  /** The player leaves for the plaza: what the hub must know before that goes out. */
  settle(): Promise<void> {
    this.going = null;
    return this.trips.settle();
  }
}
