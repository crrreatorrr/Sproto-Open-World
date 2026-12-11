/**
 * "Mastery Trials" (expansion plan §6.10): one Rank Construct for each Magic Mastery rank from 3 to
 * 10, at the Spellcourt. Each is a practice construct immune to every hit but the answer its rune
 * shows now (`EnemyDef.runes`, sim/combat/sigils.ts), so each asks for a different mix of elements,
 * as the Grand Wizard's lines say (docs/dialogue-drafts/pacha.md, `mt_3` to `mt_10`):
 *
 * - 3: fire, frost, then a heavy blow;   - 4: storm, then fire;
 * - 5: arcane, frost, then storm;        - 6: a woven spell, fire, a woven spell, storm;
 * - 7: all four elements in turn;        - 8: any element but the last one that landed (it copies you);
 * - 9: its rune changes colour on a clock; - 10: everything, on a faster clock.
 *
 * The rune's colour shows on the construct (`syncRunes`). Broken, it drops its rank sigil
 * (`itm_rank_sigil_<n>`); the Wizard calls it with `spawnUnique: 'rank_construct_<n>'`. Levels and
 * health climb through Pacha's band (20–30). Pure data; only `import type` from the registries.
 */
import type { EnemyDef, RuneLock } from '../../enemies';
import type { ItemDef } from '../../items';
import type { DropTable } from '../../loot';
import type { SpellElement } from '../../spells';

/** The Mastery Trials' ranks. */
export const RANKS = [3, 4, 5, 6, 7, 8, 9, 10] as const;
export type TrialRank = (typeof RANKS)[number];

/** Each rank's lock, and the placeholder's colour. */
const LOCKS: Record<TrialRank, RuneLock> = {
  3: { runes: ['fire', 'ice', 'heavy'], shift: 'hit' },
  4: { runes: ['lightning', 'fire'], shift: 'hit' },
  5: { runes: ['arcane', 'ice', 'lightning'], shift: 'hit' },
  6: { runes: ['woven', 'fire', 'woven', 'lightning'], shift: 'hit' },
  7: { runes: ['fire', 'ice', 'lightning', 'arcane'], shift: 'hit' },
  8: { runes: ['fire', 'ice', 'lightning', 'arcane'], shift: 'mirror' },
  9: { runes: ['fire', 'ice', 'lightning', 'arcane'], shift: { every: 180 } },
  10: { runes: ['fire', 'woven', 'ice', 'heavy', 'lightning', 'arcane'], shift: { every: 150 } },
};

/** The Rank Construct of a rank: its enemy id, and the `spawnUnique` id the Wizard calls it by. */
export const rankConstruct = (n: TrialRank): string => `rank_construct_${n}`;
/** The sigil it drops. */
export const rankSigil = (n: TrialRank): string => `itm_rank_sigil_${n}`;
/** Its quest. */
export const masteryTrial = (n: TrialRank): string => `q_mastery_trial_${n}`;

export const PACHA_RANK_ENEMIES: Record<string, EnemyDef> = Object.fromEntries(RANKS.map((n): [string, EnemyDef] => {
  const id = rankConstruct(n);
  return [id, {
    id, name: `Rank Construct ${n}`, model: 'placeholder', placeholder: { shape: 'crystal', color: 0xd8c890, glow: 0xffe08a },
    runes: LOCKS[n], dummy: 'passive', breakable: true, hp: 120 + 40 * (n - 3), poise: 60, elite: false, xp: 60 * n,
    body: { radius: 0.55, height: 2.1 }, defense: { physical: 0, arcane: 0 },
    // No status gets past the rune: a Burn ticking would answer nothing.
    profile: { damage: { physical: 'immune', arcane: 'immune' }, status: { burn: 'immune', chill: 'immune', shock: 'immune' } },
    level: 18 + n, moveSpeed: 0, turnRate: Math.PI / 2, staggerTicks: 50, aggroRange: 14, leashRange: 999, respawnTicks: 300, moves: [],
  }];
}));

/** Constructs are neutral: no element to read off the chart. */
export const PACHA_RANK_ELEMENTS: Record<string, SpellElement | null> = Object.fromEntries(RANKS.map((n) => [rankConstruct(n), null]));

export const PACHA_RANK_DROPS: Record<string, DropTable> = Object.fromEntries(RANKS.map((n): [string, DropTable] => [
  rankConstruct(n), { sprouts: [0, 0], heartChance: 0, items: [{ item: rankSigil(n), chance: 1 }] },
]));

export const PACHA_RANK_ITEMS: Record<string, ItemDef> = Object.fromEntries(RANKS.map((n): [string, ItemDef] => {
  const id = rankSigil(n);
  return [id, { id, name: `Rank Sigil ${n}`, kind: 'quest', rarity: n >= 8 ? 'epic' : 'rare', blurb: `The Grand Wizard's test of Mastery rank ${n}, passed.` }];
}));
