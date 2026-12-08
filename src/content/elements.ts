/**
 * The element chart (approved by the owner on 2026-12-08, after Pokémon's type chart, tuned down
 * for a soulslike): a spell's element against an enemy's element. Weak ×1.5, resists ×0.5,
 * anything else ×1. No immunities. Melee, guns and enemy attacks have no element, and neither do
 * players, so only a spell hitting an enemy that has an element is ever changed. Pure.
 *
 * What the player is shown about an enemy's element is left for later (quest items that tell
 * you about enemies): today the chart only changes damage.
 */
import type { Affinity } from './enemies';
import { SPELLS, type SpellElement } from './spells';
import { DREAM_ELEMENTS } from './packs/dreamersPath';
import { BELL_ELEMENTS } from './packs/bellmere';
import { WILLOW_ELEMENTS } from './packs/willowrun';
import { MAPLE_ELEMENTS } from './packs/maple';
import { FROST_ELEMENTS } from './packs/frostspine';
import { LIFE_ELEMENTS } from './packs/life';
import { PACHA_ELEMENTS } from './packs/pacha';

export const ELEMENT_MULT = { weak: 1.5, normal: 1, resist: 0.5 } as const satisfies Record<Affinity, number>;

/** Each row is an enemy's element: what it is weak to and what it resists. */
export const ELEMENT_CHART: Record<SpellElement, { weak: readonly SpellElement[]; resist: readonly SpellElement[] }> = {
  fire: { weak: ['water', 'earth'], resist: ['fire', 'nature', 'ice'] },
  earth: { weak: ['water', 'nature', 'ice'], resist: ['lightning', 'fire'] },
  water: { weak: ['lightning', 'nature'], resist: ['fire', 'water', 'ice'] },
  air: { weak: ['lightning', 'ice'], resist: ['earth', 'nature'] },
  nature: { weak: ['fire', 'ice', 'air'], resist: ['water', 'earth', 'lightning', 'nature'] },
  lightning: { weak: ['earth'], resist: ['lightning', 'air'] },
  ice: { weak: ['fire', 'earth'], resist: ['ice', 'water'] },
  spirit: { weak: ['shadow', 'light'], resist: ['earth', 'air'] },
  arcane: { weak: ['spirit', 'shadow'], resist: ['arcane'] },
  shadow: { weak: ['light'], resist: ['shadow', 'arcane'] },
  light: { weak: ['shadow'], resist: ['light', 'spirit'] },
};

/**
 * Every enemy's element; null is neutral (no element: beasts, bandits, bots, dummies). Every
 * enemy in ENEMIES must be listed (tests/content/elements.test.ts), so a new one gets a decision.
 */
export const ENEMY_ELEMENTS: Record<string, SpellElement | null> = {
  dummy_passive: null,
  dummy_straw: null,
  dummy_swing: null,
  dummy_shooter: null,
  brute: 'earth',
  rd_brute: 'earth',
  grunt: 'nature',
  grunt_orchard: 'nature',
  grunt_vet: 'nature',
  rd_grunt: 'nature',
  rootdeep_digger: 'nature',
  slinger: null,
  rd_slinger: null,
  big_coin: null,
  wisp: 'spirit',
  rd_wisp: 'spirit',
  gatekeeper: null,
  rivet_gunner: 'lightning',
  lens_warden: 'light',
  hollow_giant: 'spirit',
  bramble_colossus: 'nature',
  bramble_thrall: 'nature',
  midget_swarmer: null,
  flying_midget: 'air',
  bitcoin_obama: null,
  big_bitcoin_obama: null,
  duel_obama: null,
  laser_bot: null,
  shooter_bot: null,
  mega_tinubu: null,
  hex_sahil: 'shadow',
  duel_midget: null,
  broccoli_head: 'nature',
  floret_sprout: 'nature',
  glowie: 'light',
  glowie_agent: 'light',
  blue_monster: 'water',
  sproto_beast: 'earth',
  scrapjaw: null,
  burrowmother: 'earth',
  skyfire_drake: 'fire',
  deep_warden: 'earth',
};
// The expansion packs' enemies, one line per pack so parallel packs never touch the same line.
Object.assign(ENEMY_ELEMENTS, DREAM_ELEMENTS);
Object.assign(ENEMY_ELEMENTS, BELL_ELEMENTS);
Object.assign(ENEMY_ELEMENTS, WILLOW_ELEMENTS);
Object.assign(ENEMY_ELEMENTS, MAPLE_ELEMENTS);
Object.assign(ENEMY_ELEMENTS, FROST_ELEMENTS);
Object.assign(ENEMY_ELEMENTS, LIFE_ELEMENTS);
Object.assign(ENEMY_ELEMENTS, PACHA_ELEMENTS);

/** How an enemy of element `defender` takes a hit of element `attack`. Either missing is normal. */
export function elementAffinity(attack: SpellElement | null | undefined, defender: SpellElement | null | undefined): Affinity {
  if (!attack || !defender) return 'normal';
  const row = ELEMENT_CHART[defender];
  return row.weak.includes(attack) ? 'weak' : row.resist.includes(attack) ? 'resist' : 'normal';
}

/** The element of a hit's move: a spell's own, else none (melee, guns, enemy moves). */
export const moveElement = (move: string): SpellElement | null => (Object.hasOwn(SPELLS, move) ? SPELLS[move as keyof typeof SPELLS].element ?? null : null);

/** An enemy type's element (null: neutral, or not an enemy). */
export const enemyElement = (def: string | undefined): SpellElement | null => (def ? ENEMY_ELEMENTS[def] ?? null : null);
