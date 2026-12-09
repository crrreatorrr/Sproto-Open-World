/**
 * Magic Mastery (expansion plan §6.4): a magic level from 1 to 10, earned by spell kills (the
 * killing hit is a spell). Each rank gives one Magic branch point, +5 % max mana, and the world flag
 * `mastery.<n>` that opens Pacha's shop spells and trials. Pure data.
 */

import { zoneAt } from './world/zones';

export const MASTERY_MAX_RANK = 10;

/**
 * The cumulative mastery XP to reach each rank: `MASTERY_XP[r - 1]` is rank r's. A first draft, to be
 * tuned from a balance run.
 *
 * A spell kill gives the enemy's own kill XP (`EnemyDef.xp`, with its affix bonus), three times that
 * in Pacha. The level curve needs `xpForLevel(15)` = 17,139 and `xpForLevel(28)` = 82,273. Say about
 * half of that comes from kills (the rest from quests and bosses' first-kill rewards) and a player who
 * leans on magic lands about a third of their kills with a spell: about 2,900 mastery XP by level 15
 * outside Pacha. Act Two puts them in Pacha from around level 12, where it is ×3, so rank 5 at 3,500
 * lands near level 15. Past that most spell kills are in Pacha and its trials (about 12,000 kill XP
 * a third of the way, ×3): rank 10 at 24,000 lands near level 28, with the cap (30) left to spare.
 * The steps grow from 300 to 7,000 so the early trial ranks (2–5) come quickly.
 */
export const MASTERY_XP: readonly number[] = [0, 300, 900, 1_900, 3_500, 5_600, 8_400, 12_000, 17_000, 24_000];

/** Spell kills in Pacha give this many times the mastery XP. */
export const PACHA_MASTERY_MULT = 3;

/** Max mana grows by this fraction for each rank above 1. */
export const MANA_PER_RANK = 0.05;

/** The world flag a rank sets when it is reached (ranks 2–10). */
export const masteryFlag = (rank: number): string => `mastery.${rank}`;

/**
 * Pacha's bounds: 12 × 12 cells at cells (80, 0), world x 5120–5888, z 0–768 (plan §6.1). A stand-in
 * for `zoneAt(x, z) === 'pacha'` (Task T0.1), which replaces it when that lands.
 */
export const inPacha = (x: number, z: number): boolean => zoneAt(x, z) === 'pacha';
