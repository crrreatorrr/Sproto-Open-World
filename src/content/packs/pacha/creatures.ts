/**
 * Pacha's creatures and bosses (expansion plan §6.8, §10.7): fifteen creatures and eight bosses, every
 * one a placeholder and every one **warded** (§6.3): staff swings and gunfire do a tenth, spells do
 * full damage. The Sigil Construct, the sixteenth creature of §6.8, is the lessons' practice target
 * and is `immune` rather than warded, so it lives with the lessons (P2), not here.
 *
 * Ids follow the regional packs: §10.7's `mon_<name>` with the prefix dropped (`mon_kiln_toad` is
 * `kiln_toad`). Shapes and colours are §6.8's shape column and the HD brief's colours for each id.
 *
 * Elements are picked so the element chart (elements.ts) agrees with §6.8's weak and resists column:
 * Emberbloom's kiln creatures are `earth` (resist fire, weak to ice) rather than `fire` (which the
 * chart has resisting ice), and the Moonlit Library is `arcane`, so Arcane Bolt alone is the slow
 * way through it. The status affinities say the same thing again.
 *
 * Tuned for levels 20–30 (owner decision 6). The bosses are camp elites, as the regional packs'
 * are: grown ×1.5 (enemyScale.ts), each dropping its heart or trophy every time. Which boss also
 * drops a quest item, and where the bosses and hunts stand, is P5's (the trials and hunts). What
 * §6.8 describes that the sim has no rule for yet (the Conductor Totem's shields, the Glass Moth's
 * reflection, the Page Wraith's copy, the Glacier Shell's front, the Inkling's split) is noted on
 * each creature and left to the quests' build.
 *
 * Pure data, and only `import type` from the registries.
 */
import type { EnemyDef, EnemyMoveDef } from '../../enemies';
import type { ItemDef } from '../../items';
import type { DropTable } from '../../loot';
import type { SpellElement } from '../../spells';
import type { CampDef } from '../../world/sproutvaleContent';

/** The lowest and highest level a Pacha creature or boss is (owner decision 6: Pacha is the end-game). */
export const PACHA_LEVEL_BAND = [20, 30] as const;

/** The magic-only rule (§6.3): physical hits are warded, spells land in full. */
const WARDED = { physical: 'warded', arcane: 'normal' } as const;

type Move = Partial<EnemyMoveDef> & { id: string };

/** A blow struck with the body. */
const blow = (m: Move): EnemyMoveDef => ({
  windup: 22, active: 6, recovery: 26, damage: 30, kind: 'physical', poise: 14, hitbox: { forward: 1, up: 0.8, radius: 0.8 }, range: 2.2,
  weight: 3, cooldown: 0, trackUntil: 0.6, hitstop: 4, token: { pool: 'melee', cost: 1 }, ...m,
});

/** A shot: fires from the end of the wind-up. */
const shot = (m: Move & Pick<EnemyMoveDef, 'projectile'>): EnemyMoveDef => ({
  windup: 28, active: 1, recovery: 36, damage: 24, kind: 'arcane', poise: 10, hitbox: { forward: 0.6, up: 1.2, radius: 0.3 }, range: 16,
  weight: 3, cooldown: 90, trackUntil: 1, hitstop: 3, token: { pool: 'ranged', cost: 1 }, ...m,
});

/** A circle on the ground under the target, shown by its decal through the wind-up. */
const circle = (m: Move & Pick<EnemyMoveDef, 'area'>): EnemyMoveDef => ({
  windup: 44, active: 6, recovery: 40, damage: 36, kind: 'arcane', poise: 18, hitbox: { forward: 0, up: 0.5, radius: 0 }, range: 14,
  minRange: 3, weight: 1.5, cooldown: 220, trackUntil: 0, hitstop: 5, decal: 'circle', token: { pool: 'ranged', cost: 1 }, ...m,
});

/** What every ordinary Pacha creature shares. */
const creature = {
  model: 'placeholder',
  elite: false,
  defense: { physical: 0, arcane: 0 },
  turnRate: Math.PI * 1.3,
  staggerTicks: 50,
  aggroRange: 18,
  leashRange: 34,
  respawnTicks: 300,
  usesTokens: true,
} as const;

/** A boss fights alone, outside the attack-token pools, so its moves take no token. */
const solo = (moves: EnemyMoveDef[]): EnemyMoveDef[] => moves.map(({ token: _token, ...m }) => m);

/** What every boss shares: a camp elite that comes back when the player rests (never `unique`). */
const boss = {
  model: 'placeholder',
  elite: true,
  turnRate: Math.PI * 0.8,
  brokenDamage: 1.3,
  aggroRange: 20,
  leashRange: 50,
  respawnTicks: 600,
} as const;

// ---------------------------------------------------------------- the Glade and the Spellcourt

/** Mote: a moonstone bead of light. Swarms of 6–10 orbit and poke; one Bolt pops each. */
const MOTE: EnemyDef = {
  ...creature,
  id: 'mote',
  name: 'Mote',
  placeholder: { shape: 'swarmMote', color: 0xd9d6f0, glow: 0xfff6d8 },
  // Balance Q1: 30 → 12. A Mote dies to one Bolt, so 30 was 4–5× any other creature's XP for its health.
  xp: 12,
  // One Arcane Bolt from the first staff at level 1: 20 × 0.6 = 12, × 0.8 for the level gap
  // (computeDamage clamps it there) = 9.6, which rounds to 10.
  hp: 10,
  poise: 4,
  body: { radius: 0.2, height: 0.4 },
  profile: { damage: WARDED, status: { burn: 'normal', chill: 'normal', shock: 'normal' } },
  level: 20,
  moveSpeed: 5.2,
  turnRate: Math.PI * 2,
  hover: 1.2,
  moves: [
    blow({ id: 'poke', windup: 18, active: 5, recovery: 20, damage: 10, poise: 4, hitbox: { forward: 0.4, up: 0.2, radius: 0.5 }, range: 4, minRange: 1, cooldown: 40, trackUntil: 0.7, hitstop: 2, charge: { speed: 9 } }),
  ],
};

/** Puffcap: a sleepy walking mushroom that puffs slowing spores. Weak to burn. */
const PUFFCAP: EnemyDef = {
  ...creature,
  id: 'puffcap',
  name: 'Puffcap',
  placeholder: { shape: 'blob', color: 0xb48cff, glow: 0xe9dcff },
  xp: 220,
  hp: 380,
  poise: 40,
  body: { radius: 0.6, height: 1.2 },
  profile: { damage: WARDED, status: { burn: 'weak', chill: 'normal', shock: 'normal' } },
  level: 20,
  moveSpeed: 2.8,
  moves: [
    blow({ id: 'bump', damage: 28, hitbox: { forward: 0.9, up: 0.6, radius: 0.8 }, range: 2 }),
    // A slow cloud of spores: each one that lands chills, so a few slow you right down.
    shot({ id: 'puff', windup: 36, damage: 16, poise: 6, range: 9, minRange: 2, weight: 2, cooldown: 160, hitbox: { forward: 0.7, up: 1, radius: 0.3 }, projectile: { speed: 6, radius: 0.8, range: 10, count: 3, interval: 6, spread: 0.3, status: { id: 'chill', stacks: 1 } } }),
  ],
};

// ---------------------------------------------------------------- the Emberbloom Fields

/** Cinderling: a fast flame with a kiln-clay mask. Darts in and bursts. Resists burn, weak to chill. */
const CINDERLING: EnemyDef = {
  ...creature,
  id: 'cinderling',
  name: 'Cinderling',
  placeholder: { shape: 'floater', color: 0xff6a2a, glow: 0xffb060 },
  xp: 210,
  hp: 260,
  poise: 20,
  body: { radius: 0.35, height: 0.8 },
  profile: { damage: WARDED, status: { burn: 'resist', chill: 'weak', shock: 'normal' } },
  level: 21,
  moveSpeed: 6.2,
  turnRate: Math.PI * 1.8,
  hover: 1.2,
  moves: [
    blow({ id: 'dart', windup: 26, active: 16, recovery: 30, damage: 26, hitbox: { forward: 0.6, up: 0.4, radius: 0.6 }, range: 9, minRange: 3, weight: 3, cooldown: 120, trackUntil: 0.45, charge: { speed: 11 } }),
    circle({ id: 'burst', windup: 40, damage: 38, range: 5, minRange: 0, weight: 2, cooldown: 260, area: { radius: 2.6 }, decal: 'jagged', unblockable: true, token: { pool: 'melee', cost: 2 } }),
  ],
};

/** Ashbloom: a rooted turret flower that lobs seed bombs. It never leaves its spot. Weak to chill. */
const ASHBLOOM: EnemyDef = {
  ...creature,
  id: 'ashbloom',
  name: 'Ashbloom',
  placeholder: { shape: 'rootedPlant', color: 0xc8361f, glow: 0xff6a2a },
  xp: 230,
  hp: 340,
  poise: 60,
  body: { radius: 0.6, height: 1.8 },
  profile: { damage: WARDED, status: { burn: 'normal', chill: 'weak', shock: 'normal' } },
  level: 21,
  moveSpeed: 0,
  turnRate: Math.PI,
  keepRange: [6, 18],
  moves: [
    shot({ id: 'seed', damage: 22, kind: 'physical', range: 18, cooldown: 70, hitbox: { forward: 0.4, up: 1.6, radius: 0.3 }, projectile: { speed: 13, radius: 0.35, range: 22, count: 2, interval: 8, spread: 0.12 } }),
    // The seed bomb: it lands where you stand when the wind-up starts.
    circle({ id: 'seed_bomb', windup: 48, damage: 40, kind: 'physical', range: 18, minRange: 4, weight: 2, cooldown: 200, area: { radius: 2.6 } }),
  ],
};

/** Kiln Toad: a heavy toad with a kiln for a back. Belly-flops in a ring of fire. Weak to chill. */
const KILN_TOAD: EnemyDef = {
  ...creature,
  id: 'kiln_toad',
  name: 'Kiln Toad',
  placeholder: { shape: 'quadruped', color: 0xa87444, glow: 0xffb060 },
  xp: 280,
  hp: 560,
  poise: 70,
  body: { radius: 0.9, height: 1.4 },
  defense: { physical: 4, arcane: 0 },
  profile: { damage: WARDED, status: { burn: 'resist', chill: 'weak', shock: 'normal' } },
  level: 22,
  moveSpeed: 3,
  turnRate: Math.PI * 1.1,
  staggerTicks: 60,
  moves: [
    blow({ id: 'tongue', windup: 20, damage: 30, hitbox: { forward: 1.4, up: 0.7, radius: 0.8 }, range: 2.6 }),
    blow({ id: 'belly_flop', windup: 40, active: 14, recovery: 44, damage: 46, poise: 30, hitbox: { forward: 0.6, up: 0.5, radius: 1.6 }, range: 8, minRange: 3, weight: 2, cooldown: 220, trackUntil: 0.8, hitstop: 6, decal: 'circle', leap: { distance: 6 }, hyperArmor: true, token: { pool: 'melee', cost: 2 } }),
  ],
};

// ---------------------------------------------------------------- the Rimepetal Mire

/** Frostmoth: a glass-winged moth whose chill dust builds to a freeze. Resists chill, weak to burn. */
const FROSTMOTH: EnemyDef = {
  ...creature,
  id: 'frostmoth',
  name: 'Frostmoth',
  placeholder: { shape: 'floater', color: 0xe2fbff, glow: 0x66c8f8 },
  xp: 240,
  hp: 300,
  poise: 24,
  body: { radius: 0.45, height: 1 },
  profile: { damage: WARDED, status: { burn: 'weak', chill: 'resist', shock: 'normal' } },
  level: 22,
  moveSpeed: 3.4,
  hover: 1.4,
  keepRange: [6, 11],
  moves: [
    shot({ id: 'dust', damage: 18, range: 13, cooldown: 80, projectile: { speed: 8, radius: 0.6, range: 15, count: 2, interval: 10, spread: 0.2, homing: 1, status: { id: 'chill', stacks: 1 } } }),
    circle({ id: 'dust_cloud', windup: 46, damage: 30, range: 10, cooldown: 240, area: { radius: 2.8 } }),
  ],
};

/** Bog Sleeper: a long serpent asleep in the mire. Rises and grabs. Weak to burn and shock. */
const BOG_SLEEPER: EnemyDef = {
  ...creature,
  id: 'bog_sleeper',
  name: 'Bog Sleeper',
  placeholder: { shape: 'serpent', color: 0x3d5a5e, glow: 0xa3ecff },
  xp: 300,
  hp: 640,
  poise: 60,
  body: { radius: 0.7, height: 2 },
  defense: { physical: 4, arcane: 0 },
  profile: { damage: WARDED, status: { burn: 'weak', chill: 'resist', shock: 'weak' } },
  level: 23,
  moveSpeed: 2.6,
  turnRate: Math.PI,
  staggerTicks: 60,
  // Asleep until you are close, and it has to see you.
  aggroRange: 10,
  needsSight: true,
  moves: [
    blow({ id: 'grab', windup: 30, damage: 40, poise: 20, hitbox: { forward: 1.6, up: 1, radius: 0.9 }, range: 3, cooldown: 60, knockback: 2, hitstop: 6 }),
    blow({ id: 'lunge', windup: 36, active: 12, recovery: 40, damage: 44, poise: 24, hitbox: { forward: 1, up: 0.8, radius: 1 }, range: 7, minRange: 3, weight: 2, cooldown: 200, trackUntil: 0.7, hitstop: 6, leap: { distance: 4.5 }, token: { pool: 'melee', cost: 2 } }),
  ],
};

/**
 * Glacier Shell: a low crawler under a great ice shield, its back soft and glowing. The shell's
 * arcane defence and the back weak spot stand in for "the front takes nothing" (§6.8) until the sim
 * has a rule for facing.
 */
const GLACIER_SHELL: EnemyDef = {
  ...creature,
  id: 'glacier_shell',
  name: 'Glacier Shell',
  placeholder: { shape: 'crystal', color: 0x66c8f8, glow: 0xb48cff },
  xp: 300,
  hp: 600,
  poise: 90,
  body: { radius: 1, height: 1.2 },
  defense: { physical: 10, arcane: 20 },
  profile: { damage: WARDED, status: { burn: 'weak', chill: 'resist', shock: 'normal' } },
  level: 23,
  moveSpeed: 2,
  turnRate: Math.PI * 0.6,
  staggerTicks: 70,
  // The soft back.
  weakSpots: [{ forward: -0.9, up: 0.7, radius: 0.7, mult: 2 }],
  moves: [
    blow({ id: 'butt', windup: 32, damage: 40, poise: 30, hitbox: { forward: 1.4, up: 0.6, radius: 0.9 }, range: 2.6, cooldown: 60, knockback: 3, hyperArmor: true, hitstop: 6 }),
  ],
};

// ---------------------------------------------------------------- the Stormthistle Heights

/** Thistle Imp: a grinning imp with a thorn spear. Blinks about and stabs. Weak to chill. */
const THISTLE_IMP: EnemyDef = {
  ...creature,
  id: 'thistle_imp',
  name: 'Thistle Imp',
  placeholder: { shape: 'biped', color: 0x6a7a40, glow: 0xffe04a },
  xp: 260,
  hp: 300,
  poise: 24,
  body: { radius: 0.3, height: 1.1 },
  profile: { damage: WARDED, status: { burn: 'normal', chill: 'weak', shock: 'resist' } },
  level: 24,
  moveSpeed: 4.6,
  turnRate: Math.PI * 1.8,
  blink: { hits: 2, distance: 5 },
  moves: [
    blow({ id: 'stab', windup: 18, damage: 30, hitbox: { forward: 1.1, up: 0.7, radius: 0.6 }, range: 2.2 }),
    // Out of sight, then at your side: the jump is short and fast.
    blow({ id: 'blink_stab', windup: 26, active: 10, recovery: 28, damage: 36, poise: 18, hitbox: { forward: 0.8, up: 0.7, radius: 0.8 }, range: 8, minRange: 3, weight: 2, cooldown: 180, trackUntil: 0.8, leap: { distance: 6 }, token: { pool: 'melee', cost: 1 } }),
  ],
};

/** Static Kite: a living kite on the wind. Dives in a zigzag. Resists shock, weak to burn. */
const STATIC_KITE: EnemyDef = {
  ...creature,
  id: 'static_kite',
  name: 'Static Kite',
  placeholder: { shape: 'floater', color: 0x7b6bd8, glow: 0xffe04a },
  xp: 260,
  hp: 320,
  poise: 24,
  body: { radius: 0.6, height: 1.2 },
  profile: { damage: WARDED, status: { burn: 'weak', chill: 'normal', shock: 'resist' } },
  level: 24,
  moveSpeed: 5,
  turnRate: Math.PI * 1.4,
  aggroRange: 22,
  leashRange: 36,
  hover: 2.2,
  moves: [
    // It stops tracking early, so the line is set well before it lands.
    blow({ id: 'dive', windup: 40, active: 24, recovery: 50, damage: 38, poise: 16, hitbox: { forward: 1.2, up: 1, radius: 0.9 }, range: 16, minRange: 5, weight: 3, cooldown: 150, trackUntil: 0.35, hitstop: 5, charge: { speed: 13 } }),
    shot({ id: 'spark', damage: 20, range: 14, weight: 1.5, cooldown: 120, projectile: { speed: 16, radius: 0.3, range: 18, status: { id: 'shock', stacks: 1 } } }),
  ],
};

/**
 * Conductor Totem: a crystal pillar ringed by floating rings. §6.8 has it shield every creature
 * within 10 m until it breaks: that needs a sim rule, so today it only zaps. Weak to shock.
 */
const CONDUCTOR_TOTEM: EnemyDef = {
  ...creature,
  id: 'conductor_totem',
  name: 'Conductor Totem',
  placeholder: { shape: 'crystal', color: 0x9a9ab0, glow: 0xfffbe0 },
  xp: 280,
  hp: 500,
  poise: 200,
  body: { radius: 0.6, height: 3 },
  defense: { physical: 8, arcane: 0 },
  profile: { damage: WARDED, status: { burn: 'normal', chill: 'resist', shock: 'weak' } },
  level: 24,
  moveSpeed: 0,
  turnRate: Math.PI,
  staggerTicks: 40,
  keepRange: [4, 16],
  moves: [
    shot({ id: 'zap', damage: 24, range: 16, cooldown: 90, hitbox: { forward: 0.4, up: 2.4, radius: 0.3 }, projectile: { speed: 18, radius: 0.3, range: 20, status: { id: 'shock', stacks: 1 } } }),
  ],
};

// ---------------------------------------------------------------- the Moonlit Library

/** Inkling: a blob of living ink with a quill-nib horn. (§6.8's split, once, waits for a sim rule.) Weak to burn. */
const INKLING: EnemyDef = {
  ...creature,
  id: 'inkling',
  name: 'Inkling',
  placeholder: { shape: 'blob', color: 0x1c1830, glow: 0x6b4fa0 },
  xp: 270,
  hp: 360,
  poise: 30,
  body: { radius: 0.5, height: 0.9 },
  profile: { damage: WARDED, status: { burn: 'weak', chill: 'normal', shock: 'normal' } },
  level: 25,
  moveSpeed: 3.6,
  moves: [
    blow({ id: 'bump', damage: 30, hitbox: { forward: 0.8, up: 0.5, radius: 0.7 }, range: 1.9 }),
    shot({ id: 'spit', damage: 24, range: 12, weight: 2, cooldown: 120, hitbox: { forward: 0.6, up: 0.7, radius: 0.3 }, projectile: { speed: 12, radius: 0.35, range: 14 } }),
  ],
};

/** Glass Moth: a moth of leaded glass. (§6.8's reflected Bolts wait for a sim rule; it is arcane, so a Bolt is resisted.) Weak to chill. */
const GLASS_MOTH: EnemyDef = {
  ...creature,
  id: 'glass_moth',
  name: 'Glass Moth',
  placeholder: { shape: 'floater', color: 0xe9dcff, glow: 0x7ff4ff },
  xp: 270,
  hp: 300,
  poise: 24,
  body: { radius: 0.45, height: 1 },
  profile: { damage: WARDED, status: { burn: 'normal', chill: 'weak', shock: 'normal' } },
  level: 25,
  moveSpeed: 3.6,
  hover: 1.4,
  keepRange: [6, 11],
  moves: [
    shot({ id: 'shard', damage: 22, range: 13, cooldown: 90, projectile: { speed: 14, radius: 0.3, range: 16, count: 3, interval: 4, spread: 0.18 } }),
    blow({ id: 'dive', windup: 34, active: 18, recovery: 40, damage: 32, hitbox: { forward: 0.9, up: 0.8, radius: 0.7 }, range: 10, minRange: 4, weight: 1.5, cooldown: 200, trackUntil: 0.4, charge: { speed: 11 } }),
  ],
};

/** Page Wraith: a hooded drift of loose pages. (§6.8's copy of your last spell waits for a sim rule.) Weak to arcane. */
const PAGE_WRAITH: EnemyDef = {
  ...creature,
  id: 'page_wraith',
  name: 'Page Wraith',
  placeholder: { shape: 'floater', color: 0xefe6cf, glow: 0x6b4fa0 },
  xp: 320,
  hp: 420,
  poise: 30,
  body: { radius: 0.5, height: 2 },
  profile: { damage: { physical: 'warded', arcane: 'weak' }, status: { burn: 'normal', chill: 'normal', shock: 'normal' } },
  level: 26,
  moveSpeed: 3,
  turnRate: Math.PI * 1.2,
  hover: 1,
  keepRange: [7, 12],
  moves: [
    shot({ id: 'page_bolt', damage: 28, range: 15, cooldown: 80, hitbox: { forward: 0.6, up: 1.5, radius: 0.3 }, projectile: { speed: 10, radius: 0.35, range: 18, homing: 1.4 } }),
    circle({ id: 'page_circle', damage: 38, range: 12, cooldown: 220, area: { radius: 3 } }),
  ],
};

// ---------------------------------------------------------------- the Heartwood

/** Nightmare Sprout: the Unsung's shadow of a village Sprout, in packs. A little weak to every element. */
const NIGHTMARE_SPROUT: EnemyDef = {
  ...creature,
  id: 'nightmare_sprout',
  name: 'Nightmare Sprout',
  placeholder: { shape: 'biped', color: 0x1a1530, glow: 0x3b2766, dream: true },
  xp: 300,
  hp: 340,
  poise: 26,
  body: { radius: 0.35, height: 1.3 },
  profile: { damage: WARDED, status: { burn: 'weak', chill: 'weak', shock: 'weak' } },
  level: 28,
  // Balance Q1: 300 → 1200. They're summoned for the Unsung's fight and come back while it lasts:
  // every 5 s, six of them never went away (and paid 900 Mastery XP a kill, again and again).
  respawnTicks: 1200,
  moveSpeed: 4.6,
  turnRate: Math.PI * 1.6,
  moves: [
    blow({ id: 'swipe', windup: 20, active: 5, recovery: 22, damage: 30, poise: 12, hitbox: { forward: 0.9, up: 0.7, radius: 0.65 }, range: 1.5, hitstop: 3 }),
    blow({ id: 'leap', windup: 30, active: 14, recovery: 26, damage: 38, poise: 16, hitbox: { forward: 0.6, up: 0.6, radius: 0.8 }, range: 6, minRange: 3, weight: 1, cooldown: 240, trackUntil: 0.8, decal: 'circle', leap: { distance: 5.5 } }),
  ],
};

// ---------------------------------------------------------------- the Wardens

/** The Thrice-Burnt: a kiln-clay giant in three shells of glowing armour. Chill puts its armour out. Authored at 3.4 m, grown ×1.5. */
const THRICE_BURNT: EnemyDef = {
  ...boss,
  id: 'thrice_burnt',
  name: 'The Thrice-Burnt',
  placeholder: { shape: 'biped', color: 0xa87444, glow: 0xff6a2a, boss: true },
  xp: 3200,
  hp: 5200,
  poise: 360,
  body: { radius: 1, height: 3.4 },
  defense: { physical: 10, arcane: 6 },
  profile: { damage: WARDED, status: { burn: 'resist', chill: 'weak', shock: 'normal' } },
  // Balance Q1: 26 → 23. The first trial opens at Mastery 2, around level 21–23: at 26 it took the
  // level gap's whole −20 % / +20 % against a player still in its land's band (21–22).
  level: 23,
  moveSpeed: 3,
  staggerTicks: 140,
  cameraScale: 1.4,
  moves: solo([
    blow({ id: 'slam', windup: 40, active: 8, recovery: 46, damage: 48, poise: 40, hitbox: { forward: 2, up: 1.2, radius: 1.6 }, range: 3.2, cooldown: 60, knockback: 2, hyperArmor: true, trackUntil: 0.55, hitstop: 8 }),
    blow({ id: 'backhand', windup: 26, active: 6, recovery: 30, damage: 36, poise: 26, hitbox: { forward: 1.6, up: 1.2, radius: 1.3 }, range: 2.8, weight: 2.5, cooldown: 40, trackUntil: 0.7, hitstop: 5 }),
    // The flame wave: a burning circle under you.
    circle({ id: 'flame_wave', windup: 50, damage: 54, kind: 'physical', poise: 40, range: 16, minRange: 4, weight: 2, cooldown: 260, area: { radius: 4 }, decal: 'jagged', unblockable: true, hyperArmor: true, hitstop: 8 }),
  ]),
};

/** Old Winterbloom: a giant frozen flower that freezes the floor in rings. Authored at 4.6 m, grown ×1.5. Weak to burn. */
const OLD_WINTERBLOOM: EnemyDef = {
  ...boss,
  id: 'old_winterbloom',
  name: 'Old Winterbloom',
  placeholder: { shape: 'crystal', color: 0xa3ecff, glow: 0x66c8f8, boss: true },
  xp: 3400,
  hp: 6000,
  poise: 420,
  body: { radius: 1.4, height: 4.6 },
  defense: { physical: 14, arcane: 8 },
  profile: { damage: WARDED, status: { burn: 'weak', chill: 'resist', shock: 'normal' } },
  level: 27,
  moveSpeed: 2.6,
  staggerTicks: 160,
  // The heart, in its chest.
  weakSpots: [{ forward: 0.8, up: 2.8, radius: 1, mult: 1.6 }],
  lockPoint: { up: 2.8 },
  cameraScale: 1.7,
  moves: solo([
    blow({ id: 'slam', windup: 44, active: 8, recovery: 50, damage: 50, poise: 40, hitbox: { forward: 2.4, up: 1.4, radius: 1.8 }, range: 4, cooldown: 90, knockback: 2, trackUntil: 0.55, hitstop: 8 }),
    // The ring: the floor round its feet freezes. Step out.
    blow({ id: 'ring_freeze', windup: 56, active: 8, recovery: 56, damage: 54, poise: 50, hitbox: { forward: 0, up: 0.6, radius: 4.4 }, range: 5, weight: 2.5, cooldown: 260, unblockable: true, hyperArmor: true, trackUntil: 0, decal: 'jagged', hitstop: 10 }),
    shot({ id: 'petals', windup: 46, active: 50, recovery: 56, damage: 26, poise: 18, hitbox: { forward: 2, up: 4, radius: 0.3 }, range: 26, minRange: 8, weight: 2, cooldown: 300, hyperArmor: true, hitstop: 4, projectile: { speed: 15, radius: 0.5, range: 30, count: 5, interval: 10, spread: 0.18, status: { id: 'chill', stacks: 1 }, reflectBonus: { hpFrac: 0.03, stagger: 70 } } }),
  ]),
};

/** The Stormherd: a horned grazer with a crackling mane. Charges. (Its healing totems are P5's fight.) Authored at 2.7 m, grown ×1.5. */
const STORMHERD: EnemyDef = {
  ...boss,
  id: 'stormherd',
  name: 'The Stormherd',
  placeholder: { shape: 'quadruped', color: 0x4b4766, glow: 0xffe04a, boss: true },
  xp: 3400,
  hp: 5600,
  poise: 380,
  body: { radius: 1.3, height: 2.7 },
  defense: { physical: 10, arcane: 4 },
  profile: { damage: WARDED, status: { burn: 'normal', chill: 'normal', shock: 'resist' } },
  level: 28,
  moveSpeed: 4,
  turnRate: Math.PI,
  staggerTicks: 140,
  cameraScale: 1.4,
  moves: solo([
    blow({ id: 'rear_strike', windup: 30, active: 6, recovery: 34, damage: 46, poise: 34, hitbox: { forward: 1.8, up: 1.2, radius: 1.3 }, range: 3, cooldown: 50, knockback: 2, trackUntil: 0.65, hitstop: 7 }),
    // A straight rush: it stops turning early, so a sidestep beats it.
    blow({ id: 'charge', windup: 44, active: 30, recovery: 56, damage: 56, poise: 40, hitbox: { forward: 1.6, up: 1.2, radius: 1.4 }, range: 22, minRange: 6, weight: 2.5, cooldown: 200, knockback: 4, hyperArmor: true, trackUntil: 0.35, hitstop: 8, charge: { speed: 15 } }),
    shot({ id: 'mane_bolts', windup: 36, active: 30, damage: 24, kind: 'arcane', hitbox: { forward: 1.2, up: 2.2, radius: 0.3 }, range: 22, minRange: 6, weight: 1.5, cooldown: 240, hitstop: 4, projectile: { speed: 20, radius: 0.35, range: 26, count: 4, interval: 7, spread: 0.2, status: { id: 'shock', stacks: 1 } } }),
  ]),
};

/** The Unwritten: a whirling column of the Library's lost pages. Mixing elements beats it (it is arcane). Authored at 3.4 m, grown ×1.5. */
const UNWRITTEN: EnemyDef = {
  ...boss,
  id: 'unwritten',
  name: 'The Unwritten',
  placeholder: { shape: 'floater', color: 0xefe6cf, glow: 0x6b4fa0, boss: true },
  xp: 3600,
  hp: 5400,
  poise: 320,
  body: { radius: 1.1, height: 3.4 },
  defense: { physical: 6, arcane: 0 },
  profile: { damage: WARDED, status: { burn: 'normal', chill: 'normal', shock: 'normal' } },
  level: 28,
  moveSpeed: 3,
  staggerTicks: 120,
  hover: 1.2,
  cameraScale: 1.3,
  moves: solo([
    shot({ id: 'copied_bolts', windup: 40, active: 30, damage: 26, hitbox: { forward: 0.6, up: 2.2, radius: 0.3 }, range: 24, weight: 3, cooldown: 120, hyperArmor: true, hitstop: 4, projectile: { speed: 12, radius: 0.45, range: 28, count: 3, interval: 10, spread: 0.16, reflectBonus: { hpFrac: 0.03, stagger: 60 } } }),
    circle({ id: 'page_storm', windup: 56, damage: 44, poise: 30, range: 16, minRange: 0, weight: 2.5, cooldown: 220, area: { radius: 4.5 }, unblockable: true, hyperArmor: true, hitstop: 6 }),
    shot({ id: 'ink_chase', windup: 46, active: 40, damage: 22, hitbox: { forward: 0.6, up: 2.2, radius: 0.3 }, range: 26, weight: 2, cooldown: 180, hyperArmor: true, hitstop: 4, projectile: { speed: 9, radius: 0.5, range: 30, count: 4, interval: 12, spread: 0.24, homing: 2, reflectBonus: { hpFrac: 0.03, stagger: 60 } } }),
  ]),
};

/** The Unsung: the nightmare that feeds on Pacha, a drowned moon in torn shadow. The final boss. Authored at 7 m, grown ×1.5 to 10.5 m: the brief's 12 m would push its crown out of the lock-on camera's frame (tests/sim/enemy-size-camera.test.ts). */
const UNSUNG: EnemyDef = {
  ...boss,
  id: 'unsung',
  name: 'The Unsung',
  placeholder: { shape: 'floater', color: 0x3b2766, glow: 0xfff6d8, boss: true, dream: true },
  xp: 6000,
  // Balance Q1: 9000 → 7500 and its volleys trimmed (below). It outlasted a caster's mana by far
  // and its homing volleys hit twice as hard as the Unwritten's; the bot lost it in every kit.
  hp: 7500,
  poise: 520,
  body: { radius: 2.4, height: 7 },
  defense: { physical: 12, arcane: 4 },
  profile: { damage: WARDED, status: { burn: 'normal', chill: 'normal', shock: 'normal' } },
  level: 30,
  moveSpeed: 2.6,
  turnRate: Math.PI * 0.6,
  staggerTicks: 160,
  aggroRange: 24,
  hover: 1.5,
  moves: solo([
    // The element wave: a circle in the phase's colour.
    circle({ id: 'element_wave', windup: 60, damage: 50, poise: 40, range: 22, minRange: 0, weight: 3, cooldown: 200, area: { radius: 5 }, decal: 'jagged', unblockable: true, hyperArmor: true, hitstop: 8 }),
    shot({ id: 'shadow_hands', windup: 44, active: 40, damage: 26, hitbox: { forward: 1.2, up: 5, radius: 0.4 }, range: 28, weight: 3, cooldown: 120, hyperArmor: true, hitstop: 5, projectile: { speed: 11, radius: 0.6, range: 32, count: 4, interval: 8, spread: 0.3, homing: 1.4, reflectBonus: { hpFrac: 0.02, stagger: 60 } } }),
    shot({ id: 'moon_tears', windup: 50, active: 50, damage: 24, hitbox: { forward: 1, up: 5.5, radius: 0.4 }, range: 30, minRange: 6, weight: 2, cooldown: 260, hyperArmor: true, hitstop: 4, projectile: { speed: 15, radius: 0.5, range: 34, count: 5, interval: 8, spread: 0.4 } }),
  ]),
};

// ---------------------------------------------------------------- the hunts

/** Nightcap: a giant Puffcap in a droopy nightcap. Its spores slow you to a stop. Authored at 2.7 m, grown ×1.5. Weak to burn. */
const NIGHTCAP: EnemyDef = {
  ...boss,
  id: 'nightcap',
  name: 'Nightcap',
  placeholder: { shape: 'blob', color: 0x6b4fa0, glow: 0xf2c4e0, boss: true },
  xp: 2400,
  hp: 3600,
  poise: 300,
  body: { radius: 1.4, height: 2.7 },
  defense: { physical: 6, arcane: 0 },
  profile: { damage: WARDED, status: { burn: 'weak', chill: 'normal', shock: 'normal' } },
  level: 24,
  moveSpeed: 2.4,
  staggerTicks: 130,
  cameraScale: 1.3,
  moves: solo([
    blow({ id: 'bump', windup: 30, active: 6, recovery: 36, damage: 42, poise: 34, hitbox: { forward: 1.8, up: 1, radius: 1.3 }, range: 3, cooldown: 50, knockback: 3, trackUntil: 0.6, hitstop: 6 }),
    shot({ id: 'spore_cloud', windup: 44, active: 30, damage: 18, poise: 8, hitbox: { forward: 1, up: 2.2, radius: 0.3 }, range: 14, minRange: 3, weight: 2.5, cooldown: 180, hitstop: 3, projectile: { speed: 6, radius: 1, range: 16, count: 5, interval: 6, spread: 0.5, status: { id: 'chill', stacks: 1 } } }),
    // The yawn: a great puff round where you stand.
    circle({ id: 'yawn', windup: 54, damage: 40, poise: 30, range: 12, weight: 1.5, cooldown: 260, area: { radius: 4 }, unblockable: true, hyperArmor: true, hitstop: 6 }),
  ]),
};

/** The Ink Tyrant: a giant Inkling with a great quill. Below half its health it spills four Inklings. Authored at 2.7 m, grown ×1.5. Weak to burn. */
const INK_TYRANT: EnemyDef = {
  ...boss,
  id: 'ink_tyrant',
  name: 'The Ink Tyrant',
  placeholder: { shape: 'blob', color: 0x1c1830, glow: 0x6b4fa0, boss: true },
  xp: 2600,
  hp: 3800,
  poise: 300,
  body: { radius: 1.4, height: 2.7 },
  defense: { physical: 6, arcane: 0 },
  profile: { damage: WARDED, status: { burn: 'weak', chill: 'normal', shock: 'normal' } },
  level: 26,
  moveSpeed: 2.8,
  staggerTicks: 130,
  cameraScale: 1.3,
  // §6.8's four splits, as the adds rule has it: once, below half.
  adds: { below: 0.5, def: 'inkling', count: 4, cue: 'bell' },
  moves: solo([
    blow({ id: 'slam', windup: 32, active: 6, recovery: 38, damage: 44, poise: 34, hitbox: { forward: 1.8, up: 1, radius: 1.3 }, range: 3, cooldown: 50, knockback: 2, trackUntil: 0.6, hitstop: 6 }),
    shot({ id: 'ink_spit', windup: 36, active: 20, damage: 26, kind: 'arcane', hitbox: { forward: 1, up: 2.2, radius: 0.3 }, range: 18, minRange: 3, weight: 2.5, cooldown: 140, hitstop: 4, projectile: { speed: 13, radius: 0.45, range: 22, count: 3, interval: 8, spread: 0.2 } }),
  ]),
};

/** Spark of the Herd: a Stormherd calf. Fast, alone and skittish: it bolts when it is hit. Authored at 2 m (horn-buds and all), grown ×1.5. */
const SPARK_OF_THE_HERD: EnemyDef = {
  ...boss,
  id: 'spark_of_the_herd',
  name: 'Spark of the Herd',
  placeholder: { shape: 'quadruped', color: 0x6a6a88, glow: 0xffe04a, boss: true },
  xp: 2400,
  hp: 2400,
  poise: 200,
  body: { radius: 0.9, height: 2 },
  defense: { physical: 4, arcane: 0 },
  profile: { damage: WARDED, status: { burn: 'normal', chill: 'normal', shock: 'resist' } },
  level: 25,
  moveSpeed: 6.4,
  turnRate: Math.PI * 1.4,
  staggerTicks: 100,
  blink: { hits: 3, distance: 9 },
  moves: solo([
    blow({ id: 'kick', windup: 22, active: 6, recovery: 28, damage: 36, poise: 26, hitbox: { forward: 1, up: 0.7, radius: 0.8 }, range: 1.9, cooldown: 40, knockback: 3, trackUntil: 0.6, hitstop: 5 }),
    blow({ id: 'charge', windup: 34, active: 24, recovery: 44, damage: 42, poise: 30, hitbox: { forward: 1, up: 0.7, radius: 0.9 }, range: 18, minRange: 5, weight: 2, cooldown: 160, knockback: 3, trackUntil: 0.4, hitstop: 6, charge: { speed: 16 } }),
  ]),
};

export const PACHA_CREATURES: Record<string, EnemyDef> = {
  mote: MOTE,
  puffcap: PUFFCAP,
  cinderling: CINDERLING,
  ashbloom: ASHBLOOM,
  kiln_toad: KILN_TOAD,
  frostmoth: FROSTMOTH,
  bog_sleeper: BOG_SLEEPER,
  glacier_shell: GLACIER_SHELL,
  thistle_imp: THISTLE_IMP,
  static_kite: STATIC_KITE,
  conductor_totem: CONDUCTOR_TOTEM,
  inkling: INKLING,
  glass_moth: GLASS_MOTH,
  page_wraith: PAGE_WRAITH,
  nightmare_sprout: NIGHTMARE_SPROUT,
  thrice_burnt: THRICE_BURNT,
  old_winterbloom: OLD_WINTERBLOOM,
  stormherd: STORMHERD,
  unwritten: UNWRITTEN,
  unsung: UNSUNG,
  nightcap: NIGHTCAP,
  ink_tyrant: INK_TYRANT,
  spark_of_the_herd: SPARK_OF_THE_HERD,
};

/** The eight bosses of §6.8: the four Wardens, the Unsung, and the three hunts. */
export const PACHA_BOSS_IDS = ['thrice_burnt', 'old_winterbloom', 'stormherd', 'unwritten', 'unsung', 'nightcap', 'ink_tyrant', 'spark_of_the_herd'] as const;

/** Each creature's element; every id in PACHA_CREATURES needs one. See the file's note on why Emberbloom is earth. */
export const PACHA_CREATURE_ELEMENTS: Record<string, SpellElement | null> = {
  mote: 'light',
  puffcap: 'nature',
  cinderling: 'earth',
  ashbloom: 'nature',
  kiln_toad: 'earth',
  frostmoth: 'ice',
  bog_sleeper: 'ice',
  glacier_shell: 'ice',
  thistle_imp: 'air',
  static_kite: 'lightning',
  conductor_totem: 'air',
  inkling: 'arcane',
  glass_moth: 'arcane',
  page_wraith: 'spirit',
  nightmare_sprout: 'shadow',
  thrice_burnt: 'earth',
  old_winterbloom: 'ice',
  stormherd: 'lightning',
  unwritten: 'arcane',
  unsung: 'shadow',
  nightcap: 'nature',
  ink_tyrant: 'arcane',
  spark_of_the_herd: 'lightning',
};

/** Every boss is an elite, so it stands 1.5 times its authored size (enemyScale.ts). */
export const PACHA_CREATURE_SIZES: Record<string, number> = Object.fromEntries(PACHA_BOSS_IDS.map((id) => [id, 1.5]));

/** Each fighter's AI style, named by an existing AI_STYLES key. */
export const PACHA_CREATURE_AI_STYLES: Record<string, string> = {
  mote: 'grunt',
  puffcap: 'grunt_vet',
  cinderling: 'grunt',
  ashbloom: 'slinger',
  kiln_toad: 'brute',
  frostmoth: 'wisp',
  bog_sleeper: 'brute',
  glacier_shell: 'brute',
  thistle_imp: 'grunt_vet',
  static_kite: 'grunt_vet',
  conductor_totem: 'slinger',
  inkling: 'grunt_vet',
  glass_moth: 'wisp',
  page_wraith: 'wisp',
  nightmare_sprout: 'grunt',
  thrice_burnt: 'gatekeeper',
  old_winterbloom: 'gatekeeper',
  stormherd: 'gatekeeper',
  unwritten: 'gatekeeper',
  unsung: 'gatekeeper',
  nightcap: 'gatekeeper',
  ink_tyrant: 'gatekeeper',
  spark_of_the_herd: 'grunt_vet',
};

// ---------------------------------------------------------------- what they drop

/** What each boss always drops (§6.8's Drops column; ids as content/expansionAssets.ts has them). */
export const PACHA_BOSS_TROPHIES: Record<(typeof PACHA_BOSS_IDS)[number], string> = {
  thrice_burnt: 'itm_heart_ember',
  old_winterbloom: 'itm_heart_frost',
  stormherd: 'itm_heart_storm',
  unwritten: 'itm_heart_ink',
  unsung: 'itm_last_verse',
  nightcap: 'itm_nightcap_spore',
  ink_tyrant: 'itm_tyrants_quill',
  spark_of_the_herd: 'itm_calfs_spark',
};

/** The bosses' hearts and trophies. Their icons are already in content/expansionAssets.ts. */
export const PACHA_CREATURE_ITEMS: Record<string, ItemDef> = {
  itm_heart_ember: { id: 'itm_heart_ember', name: 'Ember Heart', kind: 'quest', rarity: 'epic', blurb: 'The Thrice-Burnt\'s heart. Still warm, three times over.' },
  itm_heart_frost: { id: 'itm_heart_frost', name: 'Frost Heart', kind: 'quest', rarity: 'epic', blurb: 'Old Winterbloom\'s heart, a bud of ice that will not melt.' },
  itm_heart_storm: { id: 'itm_heart_storm', name: 'Storm Heart', kind: 'quest', rarity: 'epic', blurb: 'The Stormherd\'s heart. It crackles in the hand.' },
  itm_heart_ink: { id: 'itm_heart_ink', name: 'Ink Heart', kind: 'quest', rarity: 'epic', blurb: 'The Unwritten\'s heart: an inkwell that never runs dry.' },
  itm_last_verse: { id: 'itm_last_verse', name: 'The Last Verse', kind: 'quest', rarity: 'epic', blurb: 'A page of light. The end of an old song.' },
  itm_nightcap_spore: { id: 'itm_nightcap_spore', name: 'Nightcap Spore', kind: 'quest', rarity: 'rare', blurb: 'A hunt\'s trophy. Hold it too long and you yawn.' },
  itm_tyrants_quill: { id: 'itm_tyrants_quill', name: 'Tyrant\'s Quill', kind: 'quest', rarity: 'rare', blurb: 'A hunt\'s trophy: the Ink Tyrant\'s great quill.' },
  itm_calfs_spark: { id: 'itm_calfs_spark', name: 'Calf\'s Spark', kind: 'quest', rarity: 'rare', blurb: 'A hunt\'s trophy: a spark from a skittish calf.' },
};

/** Fresh tables each time, so changing one creature's drops (P5 adds quest items) changes no other. */
const common = (): DropTable => ({ sprouts: [16, 26], heartChance: 0.2 });
const tough = (): DropTable => ({ sprouts: [22, 34], heartChance: 0.25 });
const trophy = (id: (typeof PACHA_BOSS_IDS)[number], sprouts: [number, number]): DropTable =>
  ({ sprouts, heartChance: 1, items: [{ item: PACHA_BOSS_TROPHIES[id], chance: 1 }] });

export const PACHA_CREATURE_DROPS: Record<string, DropTable> = {
  mote: { sprouts: [2, 4], heartChance: 0.05 },
  puffcap: common(),
  cinderling: common(),
  ashbloom: common(),
  kiln_toad: tough(),
  frostmoth: common(),
  bog_sleeper: tough(),
  glacier_shell: tough(),
  thistle_imp: common(),
  static_kite: common(),
  conductor_totem: tough(),
  inkling: common(),
  glass_moth: common(),
  page_wraith: tough(),
  nightmare_sprout: common(),
  thrice_burnt: trophy('thrice_burnt', [300, 420]),
  old_winterbloom: trophy('old_winterbloom', [320, 440]),
  stormherd: trophy('stormherd', [320, 440]),
  unwritten: trophy('unwritten', [340, 460]),
  unsung: trophy('unsung', [600, 800]),
  nightcap: trophy('nightcap', [200, 300]),
  ink_tyrant: trophy('ink_tyrant', [220, 320]),
  spark_of_the_herd: trophy('spark_of_the_herd', [220, 320]),
};

// ---------------------------------------------------------------- where they live

/** A ring of `n` members `r` m from the centre, facing out. */
const ring = (def: string, n: number, r: number, from = 0): CampDef['members'] =>
  Array.from({ length: n }, (_, i) => {
    const a = from + (i / n) * Math.PI * 2;
    return { def, at: [Math.round(Math.sin(a) * r * 10) / 10, Math.round(Math.cos(a) * r * 10) / 10] as [number, number], yaw: a };
  });

/** A camp at (x, z) on Pacha's baked ground; the sim settles each member onto it, so y is only a guess. */
const camp = (id: string, x: number, y: number, z: number, members: CampDef['members']): CampDef => ({ id, pos: [x, y, z], members });

/**
 * The ordinary creatures' camps, each in its own land (spec §6.8's Land column), clear of the
 * Warden's ring at the land's centre. The lands are behind their root walls, so a camp is met only
 * once its verse has opened the way. The bosses, the hunts and the Heartwood's Nightmare Sprouts
 * are placed with the quests that wake them (P5).
 */
export const PACHA_CREATURE_CAMPS: readonly CampDef[] = [
  // The Waking Glade and the Spellcourt: motes on both, and puffcaps south-east of the Spire.
  camp('pacha_camp_glade_motes', 5450, 40, 95, ring('mote', 6, 2.5)),
  camp('pacha_camp_spellcourt_motes', 5300, 40, 125, ring('mote', 6, 3)),
  camp('pacha_camp_glade_puffcaps', 5575, 40, 95, ring('puffcap', 3, 3)),
  // The Emberbloom Fields (east).
  camp('pacha_camp_embers_cinderlings', 5745, 42, 365, ring('cinderling', 3, 3)),
  camp('pacha_camp_embers_ashblooms', 5790, 42, 450, ring('ashbloom', 2, 5)),
  camp('pacha_camp_embers_toads', 5730, 42, 470, [...ring('kiln_toad', 2, 3), { def: 'cinderling', at: [0, 0], yaw: 0 }]),
  // The Rimepetal Mire (west).
  camp('pacha_camp_frost_moths', 5260, 30, 370, ring('frostmoth', 3, 3)),
  camp('pacha_camp_frost_sleeper', 5215, 30, 450, [{ def: 'bog_sleeper', at: [0, 0], yaw: 0 }, ...ring('frostmoth', 2, 4)]),
  camp('pacha_camp_frost_shells', 5270, 30, 475, ring('glacier_shell', 2, 3.5)),
  // The Stormthistle Heights (north-east, high).
  camp('pacha_camp_storms_imps', 5615, 80, 615, ring('thistle_imp', 3, 3)),
  camp('pacha_camp_storms_kites', 5680, 80, 620, ring('static_kite', 2, 4)),
  camp('pacha_camp_storms_totem', 5650, 80, 690, [{ def: 'conductor_totem', at: [0, 0], yaw: 0 }, ...ring('thistle_imp', 2, 4)]),
  // The Moonlit Library (north-west).
  camp('pacha_camp_library_inklings', 5345, 46, 575, ring('inkling', 3, 3)),
  camp('pacha_camp_library_moths', 5290, 46, 625, ring('glass_moth', 2, 3.5)),
  camp('pacha_camp_library_wraith', 5345, 46, 640, [{ def: 'page_wraith', at: [0, 0], yaw: 0 }, ...ring('inkling', 2, 4)]),
];
