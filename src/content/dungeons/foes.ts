/**
 * Who a campaign dungeon's encounter really brings in (BOSS-03). The catalog keeps Sproto Shooter's
 * names; most of those enemies are in the open world under another id, and that is the one that
 * fights. `null` comes with another of its encounter and is not placed twice.
 *
 * Not here (still a stand-in, `standInFor`): enemies the open world has no definition for yet.
 */
import { DUNGEON_PORTAL_BY_ID } from '../packs/overworldMix';
import type { DungeonDef } from './types';

export const DUNGEON_FOES: Readonly<Record<string, string | null>> = {
  midget: 'midget_swarmer',
  flyingMidget: 'flying_midget',
  obama: 'bitcoin_obama',
  bigObama: 'big_bitcoin_obama',
  /** Sproto Duel's double fight: The Midget walks in with him (`duel_obama`'s summon). */
  obamaDuo: 'duel_obama',
  midgetDuo: null,
  broccoli: 'broccoli_head',
  glowie: 'glowie',
  glowieAgent: 'glowie_agent',
  tinubu: 'mega_tinubu',
};

/** The nearest of the first four enemies, for a kind with no definition of its own yet. */
export function standInFor(kind: string): string {
  return /brute|obama|boss|tinubu|gate/i.test(kind) ? 'brute'
    : /wisp|sahil|hex|fly/i.test(kind) ? 'wisp'
      : /slinger|bot|sniper|gunner/i.test(kind) ? 'slinger'
        : 'grunt';
}

/** The enemy definition a catalog kind fights as, or null when a partner brings it. */
export const dungeonFoe = (kind: string): string | null => (Object.hasOwn(DUNGEON_FOES, kind) ? DUNGEON_FOES[kind] : standInFor(kind));

/** An encounter's level: the dungeon's portal range, from its first room's to its boss's. */
export function encounterLevel(def: DungeonDef, encounterId: string): number {
  const [lo, hi] = DUNGEON_PORTAL_BY_ID[def.id].levelRange;
  const i = Math.max(0, def.encounters.findIndex((e) => e.id === encounterId));
  return Math.round(lo + ((hi - lo) * i) / Math.max(1, def.encounters.length - 1));
}
