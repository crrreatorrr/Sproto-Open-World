/**
 * The dream layer's tuning and its one key item (expansion plan §4.1). Sleep at an overworld
 * shrine with the Dreamcatcher and you dream there: lucidity starts full, drains every second, and
 * at 0 you wake at the shrine. The rules are in `sim/systems/dream.ts`. Pure data.
 */
import type { ItemDef } from './items';
import type { ObstaclePlacement } from './world/sproutvaleContent';

/** Lucidity when a dream starts, and the most it can hold. */
export const LUCIDITY_START = 100;
/** Lucidity lost every second of a dream. */
export const LUCIDITY_DRAIN_PER_S = 1;
/** Lucidity a dream anchor gives back (once per anchor, per dream). */
export const ANCHOR_LUCIDITY = 30;

/** The key item that adds Sleep to an overworld shrine. Granny Nod makes it (Act One, C1). */
export const DREAMCATCHER = 'dreamcatcher';

export const DREAM_LAYER_ITEMS: Record<string, ItemDef> = {
  [DREAMCATCHER]: {
    id: DREAMCATCHER, name: 'Dreamcatcher', kind: 'quest', rarity: 'epic',
    blurb: 'A willow hoop, a sky feather, moon thread. Sleep at a shrine to dream.',
  },
};

/** The dream stairs' first step, on Watchtower Hill beside its shrine (world metres; y is settled). */
const STAIRS_FROM: [number, number, number] = [244, 31, 246];
/** Each step rises this much (m), under the 0.4 m a body steps up by itself, and runs this far. */
const STAIR_RISE = 0.35;
const STAIR_RUN = 1;

/**
 * Placeholder dream-only stairs (`bld_dream_stairs`) climbing north off Watchtower Hill: one
 * moonlight block per step, each a column from the ground, solid and drawn only in a dream. Act One
 * (C1, "Beyond the Plane") moves them, makes them climb to the Sky Tear and gates them.
 */
export const DREAM_STAIRS: ObstaclePlacement[] = Array.from({ length: 10 }, (_, i) => {
  const top = STAIR_RISE * (i + 1);
  // An obstacle's box sinks 1 m into the ground (sim/physics): its top is the feet + 2 × half − 1.
  const half: [number, number, number] = [1.2, (top + 1) / 2, STAIR_RUN / 2];
  return {
    id: `dream_stairs_${i}`, model: 'dream_stairs', layer: 'dream',
    pos: [STAIRS_FROM[0], STAIRS_FROM[1], STAIRS_FROM[2] + i * STAIR_RUN], yaw: 0,
    shape: { kind: 'box', half, yaw: 0 },
  };
});
