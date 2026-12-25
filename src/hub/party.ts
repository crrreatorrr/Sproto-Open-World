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

/** Why there is no trip any more: the party's trip ended, or this page's own visit did, which says nothing about the party. */
export type TripEnd = 'over' | 'visit-ended';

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

/** Leaving for the plaza waits no longer than this for the hub to take the last answer (ms). */
const SETTLE_MS = 1500;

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
  /** The trips to this game that `together` has counted. */
  private readonly met = new Set<string>();
  /** The trips the player stays out of, and those the hub is being told about right now. */
  private readonly stays = new Set<string>();
  private readonly telling = new Map<string, Promise<void>>();

  /** `arriving`: this page load began at a ring of the plaza, so the party may have come along. */
  constructor(private readonly link: HubLink, private arriving: boolean, private readonly changed: () => void, private readonly timers = REAL_TIMERS) {
    link.subscribe(() => this.follow());
    this.follow();
  }

  /** "Stay here": the hub gives the place back, and the party sees it. */
  stay(): void {
    const { trip } = this;
    if (!trip) return;
    this.stays.add(trip.id);
    void this.decline(trip.id);
    this.trip = null;
    this.changed();
  }

  /**
   * The player leaves for the plaza, which takes along whoever still has a place. So an answer the hub
   * never got goes out now, and the place on a trip to this game, which the player leaves, is given back.
   */
  async settle(): Promise<void> {
    const held = this.held(this.social?.party.current);
    if (!held || (held.game !== HUB_GAME_ID && !this.stays.has(held.travelId))) return;
    let timer: unknown;
    await Promise.race([this.decline(held.travelId), new Promise<void>((done) => (timer = this.timers.set(done, SETTLE_MS)))]);
    this.timers.clear(timer);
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
    this.together = ++this.times;
    this.changed();
  }

  private take(party: PartyView | null): void {
    const travel = party?.travel ?? null, held = this.held(party);
    // Out of the party, or it goes on already: it does not play here any more.
    if (!party || (travel && travel.game !== HUB_GAME_ID)) this.together = 0;
    // It comes here, where the player is already: nobody needs to leave for that.
    if (held?.game === HUB_GAME_ID && !this.met.has(held.travelId)) {
      this.met.add(held.travelId);
      this.together = ++this.times;
    }
    const asks = held && held.game !== HUB_GAME_ID && !this.stays.has(held.travelId) ? held : null;
    if (this.trip && !asks) this.end = 'over';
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
