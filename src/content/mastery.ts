/**
 * Magic Mastery (expansion plan §6.4): a magic level from 1 to 10, earned by spell kills (the
 * killing hit is a spell). Each rank gives one Magic branch point, +5 % max mana, and the world flag
 * `mastery.<n>` that opens Pacha's shop spells and trials. Pure data.
 */

import { zoneAt } from './world/zones';

export const MASTERY_MAX_RANK = 10;

/**
 * The cumulative mastery XP to reach each rank: `MASTERY_XP[r - 1]` is rank r's. Tuned from the Q1
 * balance run (docs/qa/2026-12-11-pacha-balance.md; `tests/balance/schedule.ts` walks the route).
 *
 * A spell kill gives the enemy's own kill XP (`EnemyDef.xp`, with its affix bonus), three times that
 * in Pacha, where every creature is warded and so nearly every kill is a spell's. Act Two's route pays
 * about 16,000–19,000 mastery XP for each trial (its land's camps and its Warden) and 23,000 for the
 * Unsung, so each rank from 3 to 6 is about one trial: rank 3 comes with the Thrice-Burnt, just in
 * time for the Trial of Frost, and rank 6 with the Unwritten, for the Heartwood. Rank 2 is "The Ropes
 * of Magic"'s reward (or a few camps). Ranks 7–10 are the end-game: the hunts, the Mastery Trials and
 * the side quests' caches reach about rank 8 at the end of the story, and rank 10 is about fifteen
 * camp clears past that. Spell kills outside Pacha (×1) can't skip a trial's rank on the way in.
 */
export const MASTERY_XP: readonly number[] = [0, 1_500, 15_000, 32_000, 50_000, 68_000, 95_000, 120_000, 145_000, 170_000];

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
