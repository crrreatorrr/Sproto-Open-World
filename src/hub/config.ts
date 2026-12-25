import type { GameId } from '@metaverse/hub-sdk/core';

/**
 * Hub identity for Sproto Open World. The hub's game id, its plaza slug and the `#from=` value are
 * the same string, as in the other Sproto games. The hub lists it from hub-sdk 0.10.0 on (its ring
 * stands beside Sproto Shooter's in the plaza). It has no Relic, and one item: src/hub/scrapjawPet.ts.
 */
export const HUB_GAME_ID = 'sproto-open-world' satisfies GameId;

/**
 * The name of the screen with the items an account has from every game (src/ui/hubItems.ts), on its
 * button and its heading. Not "Items", "Relics" or "Gear": this game has its own of those.
 */
export const HUB_ITEMS_NAME = 'Hub items';

/** The name of the screen with the players seen in the open world (src/ui/playersNearby.ts), on its button and its heading. */
export const PLAYERS_NEARBY = 'Players nearby';

/** The button of a trip that the player's party makes to another game (src/ui/partyCard.ts), on the title and in the pause menu. */
export const PARTY_TRIP = 'Party trip';
