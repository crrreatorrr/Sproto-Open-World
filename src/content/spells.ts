/**
 * The spells (plan §4.4; the C3 powers are in packs/c3.ts). Pure data. Damage = SPELL_BASE × staff.spellPower × mv
 * (× the §4.6 multipliers). Release and cooldown in 60 Hz ticks; woven casts (within
 * WOVEN.window ticks of landing a melee hit) release in half the time and hit 20% harder.
 */
import { C3_SPELLS, type C3SpellId } from './packs/c3';
import type { PachaSpellId } from './packs/pacha/spells';
import { EMERALD } from './world/starwell';
import type { StatusId } from './statuses';

/** Every spell: the base game's, and Pacha's, which join `SPELLS` when the packs load after Play. */
export type SpellId = 'bolt' | 'blast' | 'frostNova' | 'chainZap' | C3SpellId | PachaSpellId;

/**
 * What one of Pacha's spells does (sim/combat/pachaSpells.ts), past the shapes every spell has.
 * Lengths are metres, times ticks. `rain`: strikes on a circle `range` away at most, every `every`
 * ticks for `ticks`, each `strike` m wide (as wide as the circle: the whole circle at once).
 * `orb`: drifts `range` m at `speed` m/s, pulsing on everything within `radius` every `every`
 * ticks. `familiar`: a mote `orbit` m from you that shoots a Bolt at the nearest foe within `range`
 * every `every` ticks, for `ticks`. `shield`: takes blows worth `hpFrac` of max health, for `ticks`.
 * `teleport`: to clear ground up to `distance` m along the stick (or ahead), untouchable as it goes.
 */
export type SpellEffect =
  | { kind: 'rain'; range: number; radius: number; ticks: number; every: number; strike: number }
  | { kind: 'orb'; speed: number; range: number; radius: number; every: number }
  | { kind: 'familiar'; ticks: number; every: number; range: number; orbit: number }
  | { kind: 'shield'; hpFrac: number; ticks: number }
  | { kind: 'teleport'; distance: number };

/** What a spell is for (the shrine's spell book and the quick wheel group and rate by it). */
export type SpellCategory = 'damage' | 'stun' | 'heal' | 'defense' | 'mobility' | 'buff';

export const SPELL_CATEGORIES: Record<SpellCategory, { name: string }> = {
  damage: { name: 'Damage' },
  stun: { name: 'Stun' },
  heal: { name: 'Heal' },
  defense: { name: 'Defense' },
  mobility: { name: 'Mobility' },
  buff: { name: 'Buff' },
};

/**
 * The element of a spell that hits enemies (the owner's six, plus Ice, Nature, Arcane, Shadow and
 * Light). Shown on the spell card; the elements no spell uses yet are for Pacha's spells.
 */
export type SpellElement = 'fire' | 'earth' | 'water' | 'air' | 'spirit' | 'lightning' | 'ice' | 'nature' | 'arcane' | 'shadow' | 'light';

export const SPELL_ELEMENTS: Record<SpellElement, { name: string; color: string }> = {
  fire: { name: 'Fire', color: '#ff7a3d' },
  earth: { name: 'Earth', color: '#b08550' },
  water: { name: 'Water', color: '#3d9bff' },
  air: { name: 'Air', color: '#cfe8f0' },
  spirit: { name: 'Spirit', color: '#b9a4ff' },
  lightning: { name: 'Lightning', color: '#ffe04d' },
  ice: { name: 'Ice', color: '#9fe7ff' },
  nature: { name: 'Nature', color: '#6fd36a' },
  arcane: { name: 'Arcane', color: '#d77dff' },
  shadow: { name: 'Shadow', color: '#8a6aa8' },
  light: { name: 'Light', color: '#fff3b0' },
};

export interface SpellDef {
  id: SpellId;
  name: string;
  /**
   * What it is for, and how good it is at that (0–100), set by hand: Defense, Mobility and Buff
   * have no one number to compute it from. The other stats are computed (content/spellStats.ts).
   */
  category: { kind: SpellCategory; rating: number };
  /** One line for the spell card. */
  blurb: string;
  /** Every spell that hits enemies has one; support spells (a ward, a heal, a buff) have none. */
  element?: SpellElement;
  /** Home slot 1–4: where it's equipped when learned, if free. The loadout decides what casts. */
  slot: 1 | 2 | 3 | 4;
  cost: number;
  release: number;
  wovenRelease: number;
  /** Ticks after release before it can be cast again. */
  cooldown: number;
  mv: number;
  /** Upper-body clip, scrubbed so the release lands on the release tick (`shoot`: the gun classes' trigger pull). */
  clip: 'cast' | 'cast_big' | 'shoot';
  /** Ticks after release until the caster is free again. */
  recovery: number;
  status?: { id: StatusId; stacks: number };
  /** `pierce`: bodies it flies on through before it stops (Ice Lance). */
  projectile?: { speed: number; radius: number; range: number; explodeRadius?: number; pierce?: number };
  /** Frost Nova: a ring around the caster. */
  nova?: { radius: number; push: number };
  /** Chain Zap: first target within `range`, then up to `jumps` more within `jumpRange`, each ×`falloff`. */
  chain?: { range: number; jumps: number; jumpRange: number; falloff: number };
  /** Knocks down non-elite enemies it hits. */
  knockdown?: boolean;
  /** Interrupts a ranged enemy's wind-up. */
  interruptsRanged?: boolean;
  /** Paid for with the Surge meter instead of mana. */
  meter?: boolean;
  poise: number;
  /** A Pacha spell's own mechanic (sim/combat/pachaSpells.ts). */
  effect?: SpellEffect;
  /** The expansion effect and sound it plays: `vfx_spell_<fx>` and `sfx_spell_<fx>` (content/expansionAssets.ts). */
  fx?: string;
}

/** Spell power before the staff and MV (the starter staff's melee damage, so the two tools match). */
export const SPELL_BASE = 20;

export const WOVEN = {
  /** A spell cast within this many ticks of a landed melee hit is woven. */
  window: 30,
  damage: 1.2,
} as const;

/** Spells can cancel a light attack's recovery from its activeEnd, never a heavy's (plan §4.4). */
export const SPELL_CANCELS_LIGHTS = true;

/** Moving while casting: speed multiplier (spells are upper body only). */
export const CAST_WALK_SCALE = 0.6;

const BASE_SPELLS: Record<Exclude<SpellId, PachaSpellId>, SpellDef> = {
  bolt: {
    id: 'bolt', element: 'arcane', name: 'Arcane Bolt', category: { kind: 'damage', rating: 15 }, blurb: 'A quick shot of arcane force. Interrupts ranged wind-ups.', slot: 1, cost: 6, release: 10, wovenRelease: 5, cooldown: 8, mv: 0.6, clip: 'cast', recovery: 8,
    projectile: { speed: 40, radius: 0.22, range: 30 }, interruptsRanged: true, poise: 6,
  },
  blast: {
    id: 'blast', element: 'fire', name: 'Blast', category: { kind: 'damage', rating: 50 }, blurb: 'A slow orb that bursts, burns and knocks down.', slot: 2, cost: 30, release: 24, wovenRelease: 12, cooldown: 180, mv: 2.0, clip: 'cast_big', recovery: 14,
    projectile: { speed: 14, radius: 0.35, range: 25, explodeRadius: 3.5 }, knockdown: true, status: { id: 'burn', stacks: 1 }, poise: 30,
  },
  frostNova: {
    id: 'frostNova', element: 'ice', name: 'Frost Nova', category: { kind: 'stun', rating: 45 }, blurb: 'A ring of frost around you. Chills and pushes back.', slot: 3, cost: 25, release: 14, wovenRelease: 7, cooldown: 480, mv: 0.8, clip: 'cast_big', recovery: 12,
    nova: { radius: 5, push: 2 }, status: { id: 'chill', stacks: 2 }, poise: 15,
  },
  chainZap: {
    id: 'chainZap', element: 'lightning', name: 'Chain Zap', category: { kind: 'damage', rating: 60 }, blurb: 'Lightning that jumps to up to three more enemies. Shocks.', slot: 4, cost: 35, release: 18, wovenRelease: 9, cooldown: 360, mv: 1.0, clip: 'cast', recovery: 10,
    chain: { range: 15, jumps: 3, jumpRange: 8, falloff: 0.7 }, status: { id: 'shock', stacks: 1 }, poise: 12,
  },
  ...C3_SPELLS,
};

/**
 * Every spell the game has. Pacha's (packs/pacha/spells.ts) are not here until the expansion packs
 * load after Play and join (expansionRegistry.ts): a Pacha id can't be known, sold or cast before.
 */
export const SPELLS = BASE_SPELLS as Record<SpellId, SpellDef>;

// The emerald keeps Bolt's cost and range. Its shot takes nine ticks from one
// attack to the next, including recovery. Use the same timing for the arm pose.
const EMERALD_LASER: SpellDef = {
  ...SPELLS.bolt, mv: 4.8, poise: 36, release: 5, wovenRelease: 3, recovery: 4, cooldown: 4,
};

export function weaponSpell(staff: string | undefined, id: SpellId): SpellDef {
  return staff === EMERALD && id === 'bolt' ? EMERALD_LASER : SPELLS[id];
}

/** Each spell's home slot: where a newly learned spell goes when that slot is free (and the v2 save layout). */
export const SPELL_BY_SLOT: Record<1 | 2 | 3 | 4, SpellId> = { 1: 'bolt', 2: 'blast', 3: 'frostNova', 4: 'chainZap' };

/** The loadout (expansion plan §1.1): four slots you fill from the spells you have attuned. */
export const LOADOUT_SLOTS = 4;

/** How many known spells a shrine lets you attune: the set the quick wheel puts on the buttons. */
export const ATTUNE_SLOTS = 9;
export type Loadout = (SpellId | null)[];

/** A power swapped into the loadout waits max(remaining, max(full cooldown, this)) ticks: at least 3 s. */
export const SWAP_MIN_COOLDOWN = 180;

/** The default loadout for a set of known spells: each in its home slot. */
export const defaultLoadout = (known: readonly SpellId[]): Loadout => ([1, 2, 3, 4] as const).map((n) => (known.includes(SPELL_BY_SLOT[n]) ? SPELL_BY_SLOT[n] : null));
