/**
 * The Grand Wizard's finding tools (expansion plan §6.6), and the places they find. The tools are
 * items (`ItemDef.tool`); Ley Stones and groves are objects (`ObjectDef.tag`); illusion walls and
 * hidden caches are placements with `hidden: 'illusion'`. sim/systems/finding.ts runs them. Pure.
 */

export type FindingTool = 'seersEye' | 'leyCompass' | 'starlitMap' | 'waystone';

/** What an object is to the finding tools: a Ley Stone, or a hidden grove's heart. */
export type FindingTag = 'ley' | 'grove';

/** The Seer's Eye, while worn, shows illusion placements this close (m, on the ground). */
export const SEER_RADIUS = 15;

/** Being this close (m) to a grove or a Ley Stone marks it seen, for the Starlit Map. */
export const SEEN_RADIUS = 30;

/**
 * The Waking Glade's shrine, in Pacha: where the Waystone goes from any other shrine. It is
 * `PACHA_GLADE_SHRINE` (content/packs/pacha/region.ts), written out because the packs load only
 * after Play; tests/sim/finding-tools.test.ts holds the two equal.
 */
export const GLADE_SHRINE = 'shrine_pacha_glade';

/** The world flag a touched Ley Stone sets. */
export const leyFlag = (id: string): string => `ley.${id}`;

/** The world flag a grove or Ley Stone you have been near sets. */
export const seenFlag = (id: string): string => `seen.${id}`;
