/**
 * The dream layer's tuning and its one key item (expansion plan §4.1). Sleep at an overworld
 * shrine with the Dreamcatcher and you dream there: lucidity starts full, drains every second, and
 * at 0 you wake at the shrine. The rules are in `sim/systems/dream.ts`. Pure data.
 */
import type { ItemDef } from './items';

/** Lucidity when a dream starts, and the most it can hold. */
export const LUCIDITY_START = 100;
/** Lucidity lost every second of a dream. */
export const LUCIDITY_DRAIN_PER_S = 1;
/** Lucidity a dream anchor gives back (once per anchor, per dream). */
export const ANCHOR_LUCIDITY = 30;

/** The key item that adds Sleep to an overworld shrine. Granny Nod makes it (Act One, C1). */
export const DREAMCATCHER = 'dreamcatcher';

export const DREAM_ITEMS: Record<string, ItemDef> = {
  [DREAMCATCHER]: {
    id: DREAMCATCHER, name: 'Dreamcatcher', kind: 'quest', rarity: 'epic',
    blurb: 'A willow hoop, a sky feather, moon thread. Sleep at a shrine to dream.',
  },
};
