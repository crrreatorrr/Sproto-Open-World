/**
 * "The Wizard's Gifts" (expansion plan §6.6, §6.10): what its steps find. The illusion wall by the
 * Glade's cliff (behind the baked illusion hedge at the Glade Grove's mouth), the Glade Grove's heart
 * and its hidden cache (the Ley Compass and the Waystone), and Sproutvale's first Ley Stone with its
 * Wizard's Cache beside it. The other four groves and eleven Ley Stones are P5b's.
 *
 * Pure data; only `import type` from the registries.
 */
import type { ObjectDef } from '../../objects';
import type { Placement, RegionContent } from '../../world/sproutvaleContent';

export const GIFTS = {
  /** The illusion wall the Seer's Eye shows (an object: touching it is the step). */
  wall: 'illusion_glade',
  /** The Glade Grove's heart, for the Starlit Map. */
  grove: 'grove_glade',
  /** The hidden cache in the Glade Grove. */
  groveCache: 'grove_cache_glade',
  /** Sproutvale's first Ley Stone, and the Wizard's Cache beside it. */
  ley: 'ley_sproutvale_1',
  leyCache: 'cache_ley_sproutvale_1',
} as const;

const onGifts = (step: number) => [{ quest: 'q_wizards_gifts', status: 'active' as const, step }];

export const PACHA_GIFT_OBJECTS: Record<string, ObjectDef> = {
  [GIFTS.wall]: {
    id: GIFTS.wall, name: 'Illusion Wall', verb: 'Part', model: 'prop_illusion_rune',
    requires: onGifts(1), refusal: 'The hedge ripples like heat over a road. It is not ready to be found.',
  },
  [GIFTS.grove]: { id: GIFTS.grove, name: 'Glade Grove', verb: 'Touch', model: 'prop_pacha_flora', tag: 'grove' },
  [GIFTS.ley]: {
    id: GIFTS.ley, name: 'Ley Stone', verb: 'Touch', model: 'prop_ley_stone', tag: 'ley',
  },
};

/** Ground y guesses: the sim settles each one. */
const GLADE_Y = 40;
const SPROUTVALE_Y = 12;

const at = (id: string, pos: [number, number, number], yaw = 0): Placement => ({ id, pos, yaw });

export const PACHA_GIFT_REGION: Partial<RegionContent> = {
  objects: [
    // On the illusion hedge (world-src/pacha: pacha_illusion_hedge at 5612, 78.8), facing the Glade.
    { ...at(GIFTS.wall, [5612, GLADE_Y, 79.6]), hidden: 'illusion' },
    at(GIFTS.grove, [5612, GLADE_Y, 70]),
    // Below the mill's waterfall, by the relic chest's ledge: off every path, and out of the camps' leashes.
    at(GIFTS.ley, [410, SPROUTVALE_Y, 220], 0.6),
  ],
  chests: [
    {
      ...at(GIFTS.groveCache, [5614.5, GLADE_Y, 73], Math.PI), hidden: 'illusion',
      chest: { id: GIFTS.groveCache, items: [{ item: 'ley_compass', count: 1 }, { item: 'waystone', count: 1 }], sprouts: 60, model: 'prop_pacha_caches' },
    },
    {
      ...at(GIFTS.leyCache, [412.5, SPROUTVALE_Y, 217.5], 0.6),
      chest: { id: GIFTS.leyCache, items: [], sprouts: 120, model: 'prop_pacha_caches' },
    },
  ],
};
