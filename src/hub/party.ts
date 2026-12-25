import { HubSdkError, type GameId, type HubSdk } from '@metaverse/hub-sdk/core';
import { runPartyArrival, socialFromSdk, type HubSocial, type PartyView, type SocialTimers, type TravelView } from '@metaverse/hub-sdk/social';
import { HUB_GAME_ID } from './config';
import type { HubLink } from './link';

/**
 * The player's party on the hub, and where it travels. This game has no room for a party: whoever comes
 * with one plays their own run, and the room of the open world's other players (src/net/presence) has
 * nothing to do with it. So all there is to know here is whether the party plays here too (`together`), and
 * whether it goes to another game and keeps a place for the player (`trip`). src/app/party.ts tells and asks.
 *
 * It is there for a hub account with a live session. A guest can be in no party, and a hub without
 * parties never has a trip.
 */
export interface Trip {
  readonly id: string;
  /** The name on that game's ring in the plaza. */
  readonly game: string;
}

/** Why there is no trip to ask about any more: it ended, the player answered on another page, or this page's own visit ended, which says nothing about the party. */
export type TripEnd = 'over' | 'answered' | 'visit-ended';

/** The names on the plaza's rings. */
const GAME_NAMES: Readonly<Record<GameId, string>> = {
  hpos10i: 'HPOS10I',
  nobu: 'NOBU: Saviour Dog',
  'peoples-bitcoin': "The People's Bitcoin",
  sproto: 'Sproto Duel',
  'sproto-fighter': 'Sproto Fighter',
  'sproto-arcade': 'Sproto Arcade',
  'sproto-coop-battle': 'Sproto Coop Battle',
  'sproto-open-world': 'Sproto Open World',
  'sproto-racer': 'Sproto Racer',
};
/** A hub that is newer than this game can name one that is not in the list. */
export const gameName = (id: string): string => (Object.hasOwn(GAME_NAMES, id) ? GAME_NAMES[id as GameId] : 'another game');

/** Whoever leaves waits no longer than this for the hub (ms). */
const WAIT_MS = 1500;
/** The hub keeps a place for this long after a trip began (ms). Counted from when this page heard of it: the device's clock may be wrong. */
const KEPT_MS = 10 * 60_000;

/** The last trip to this game that the player has read about, for the pages this tab loads next. */
const TOLD_KEY = 'sow.partyTold';
function lastTold(): string[] {
  try {
    return [sessionStorage.getItem(TOLD_KEY) ?? ''];
  } catch {
    return [];
  }
}

const REAL_TIMERS: SocialTimers = { now: () => Date.now(), set: (run, ms) => setTimeout(run, ms), clear: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>) };

export class PartyTrips {
  /** The trip that waits for the player's answer. The same object for as long as it is the same trip. */
  trip: Trip | null = null;
  /** What became of the last one. */
  end: TripEnd = 'over';
  /** The party came here with the player, or after them: each time it does, one more. 0: it does not play here. */
  together = 0;
  private times = 0;
  private social: HubSocial | null = null;
  /** The trips to this game that `together` has counted, and the last of them. */
  private readonly met = new Set(lastTold());
  private here = '';
  /** When this page first heard of each trip. */
  private readonly heard = new Map<string, number>();
  /** The trips the player stays out of, and those the hub is being told about right now. */
  private readonly stays = new Set<string>();
  private readonly telling = new Map<string, Promise<void>>();

  /** `arriving`: this page load began at a ring of the plaza, so the party may have come along. */
  constructor(private readonly link: HubLink, private arriving: boolean, private readonly changed: () => void, private readonly timers = REAL_TIMERS) {
    link.subscribe(() => this.follow());
    this.follow();
  }

  /** "Stay here", to the trip `id`: the hub gives the place back, and the party sees it. False: that is not the trip any more. */
  stay(id: string): boolean {
    if (this.trip?.id !== id) return false;
    this.stays.add(id);
    void this.decline(id);
    this.trip = null;
    this.changed();
    return true;
  }

  /**
   * Asks the hub whether the trip `id` still waits for the player: this page's news is up to a heartbeat old.
   * Without an answer the old news counts.
   */
  async still(id: string): Promise<boolean> {
    const { social } = this;
    if (social) await this.atMost(social.party.get().catch(() => null));
    return !social || social !== this.social || this.trip?.id === id;
  }

  /** The player has read that the party plays here too. */
  told(): void {
    try {
      if (this.here) sessionStorage.setItem(TOLD_KEY, this.here);
    } catch {
      /* the next page says it again */
    }
  }

  /** Once a frame: a place is not kept for ever, and a page that cannot reach the hub does not hear that it is gone. */
  expire(): void {
    if (!this.trip || !this.late(this.trip.id)) return;
    this.trip = null;
    this.end = 'over';
    this.changed();
  }

  private late(id: string): boolean {
    return this.timers.now() - (this.heard.get(id) ?? Infinity) >= KEPT_MS;
  }

  private async atMost(answer: Promise<unknown>): Promise<void> {
    let timer: unknown;
    await Promise.race([answer, new Promise<void>((done) => (timer = this.timers.set(done, WAIT_MS)))]);
    this.timers.clear(timer);
  }

  /**
   * The player leaves for the plaza, which takes along whoever still has a place. So an answer the hub
   * never got goes out now, and the place on a trip to this game, which the player leaves, is given back.
   */
  async settle(): Promise<void> {
    const held = this.held(this.social?.party.current);
    if (!held || (held.game !== HUB_GAME_ID && !this.stays.has(held.travelId))) return;
    await this.atMost(this.decline(held.travelId));
  }

  /** A party belongs to the session it was asked for. */
  private follow(): void {
    const { link } = this;
    if (link.canTravel === !!this.social) return;
    if (this.social) {
      this.social.stop();
      this.social = null;
      if (this.trip) this.end = 'visit-ended';
      this.trip = null;
      this.together = 0;
      return this.changed();
    }
    const social = socialFromSdk(link.api as HubSdk, { timers: this.beats });
    if (!social) return;
    this.social = social;
    social.onParty((party) => social === this.social && this.take(party));
    social.start();
    if (this.arriving) void this.arrive(social);
    this.arriving = false;
  }

  /** An answer that got lost goes out again with each heartbeat of the SDK. */
  private readonly beats: SocialTimers = {
    now: () => this.timers.now(),
    set: (run, ms) => this.timers.set(() => {
      run();
      const held = this.held(this.social?.party.current);
      if (held && this.stays.has(held.travelId)) void this.decline(held.travelId);
    }, ms),
    clear: (timer) => this.timers.clear(timer),
  };

  /** Did the player come with their party? There is no room to join, so the hub's word for it is `solo`. */
  private async arrive(social: HubSocial): Promise<void> {
    const { result } = await runPartyArrival(social, { versions: {}, join: () => Promise.reject(new HubSdkError('no_room', 'This game has no room for a party')) }, this.timers);
    if (social !== this.social || result !== 'solo') return;
    // The answer can be late, and the party on its way again.
    const now = social.party.current?.travel;
    if (now && now.game !== HUB_GAME_ID) return;
    this.together = ++this.times;
    this.changed();
  }

  private take(party: PartyView | null): void {
    const travel = party?.travel ?? null, held = this.held(party);
    // Out of the party, or it goes on already: it does not play here any more.
    if (!party || (travel && travel.game !== HUB_GAME_ID)) this.together = 0;
    // It comes here, where the player is already: nobody needs to leave for that.
    if (held?.game === HUB_GAME_ID && !this.met.has(held.travelId)) {
      this.met.add((this.here = held.travelId));
      this.together = ++this.times;
    }
    if (held && !this.heard.has(held.travelId)) this.heard.set(held.travelId, this.timers.now());
    const asks = held && held.game !== HUB_GAME_ID && !this.stays.has(held.travelId) && !this.late(held.travelId) ? held : null;
    if (this.trip && !asks) {
      const seat = travel?.travelId === this.trip.id ? travel.seats.find((one) => one.userId === this.link.playerId)?.state : undefined;
      this.end = seat && seat !== 'held' && seat !== 'failed' ? 'answered' : 'over';
    }
    if (this.trip?.id !== asks?.travelId) this.trip = asks && { id: asks.travelId, game: gameName(asks.game) };
    this.changed();
  }

  /** The party's trip, while the player has an unused place on it. */
  private held(party: PartyView | null | undefined): TravelView | null {
    const travel = party?.travel;
    return travel?.seats.some((seat) => seat.userId === this.link.playerId && seat.state === 'held') ? travel : null;
  }

  /** One at a time. */
  private decline(id: string): Promise<void> {
    const { social } = this, on = this.telling.get(id);
    if (on || !social) return on ?? Promise.resolve();
    const told = social.party.stay(id)
      .catch((err: unknown) => console.warn('[party] the hub did not take the answer', err))
      .finally(() => this.telling.delete(id));
    this.telling.set(id, told);
    return told;
  }
}
