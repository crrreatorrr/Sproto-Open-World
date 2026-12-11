/**
 * Pacha's eight spells (expansion plan §6.5). Their tomes are sold only by the Grand Wizard
 * (`shop.ts`); no drop, chest or quest effect gives one (tests/content/expansion-rules.test.ts).
 *
 * Pure data, and only `import type` from the registries. The defs join `SPELLS` when the packs load
 * after Play (expansionRegistry.ts); until then a save that knows one is held (src/save/expansionHold.ts).
 * What each does is in sim/combat/pachaSpells.ts, read from its `effect`; Ice Lance and Thunderclap
 * need none (a piercing projectile, and Frost Nova's ring). Damage is SPELL_BASE × staff × `mv`, so a
 * spell that strikes again and again (a rain, an orb's pulse, a familiar's Bolt) has a small `mv` per
 * strike. `fx` names the placeholder effect and sound (content/expansionAssets.ts, `vfx_spell_<fx>`
 * and `sfx_spell_<fx>`). Ticks are 60 Hz. First-pass numbers: QA tunes them (implementation plan §8 Q1).
 */
import type { SpellDef, SpellId } from '../../spells';

export type PachaSpellId = 'iceLance' | 'emberfall' | 'thunderclap' | 'moonstep' | 'petalWard' | 'arcaneOrb' | 'moteFamiliar' | 'starfall';

export const PACHA_SPELLS: Record<PachaSpellId, SpellDef> = {
  iceLance: {
    id: 'iceLance', element: 'ice', name: 'Ice Lance', category: { kind: 'damage', rating: 55 }, blurb: 'A lance of ice that flies through up to three foes. Chills.', slot: 1,
    cost: 14, release: 12, wovenRelease: 6, cooldown: 90, mv: 1.1, clip: 'cast', recovery: 8,
    projectile: { speed: 46, radius: 0.22, range: 30, pierce: 3 }, status: { id: 'chill', stacks: 2 }, poise: 12, fx: 'ice_lance',
  },
  emberfall: {
    id: 'emberfall', element: 'fire', name: 'Emberfall', category: { kind: 'damage', rating: 70 }, blurb: 'Embers rain on a place for 4 s. Burns.', slot: 2,
    cost: 32, release: 20, wovenRelease: 10, cooldown: 600, mv: 0.35, clip: 'cast_big', recovery: 14,
    effect: { kind: 'rain', range: 20, radius: 4, ticks: 240, every: 20, strike: 4 }, status: { id: 'burn', stacks: 1 }, poise: 6, fx: 'emberfall',
  },
  thunderclap: {
    id: 'thunderclap', element: 'lightning', name: 'Thunderclap', category: { kind: 'stun', rating: 65 }, blurb: 'A clap of thunder around you. Knocks down, throws back and shocks.', slot: 3,
    cost: 26, release: 12, wovenRelease: 6, cooldown: 420, mv: 1.0, clip: 'cast_big', recovery: 12,
    nova: { radius: 4.5, push: 4 }, status: { id: 'shock', stacks: 1 }, knockdown: true, poise: 30, fx: 'thunderclap',
  },
  moonstep: {
    id: 'moonstep', element: 'arcane', name: 'Moonstep', category: { kind: 'mobility', rating: 75 }, blurb: 'Step through moonlight to a spot 7 m away. Nothing touches you as you go.', slot: 4,
    cost: 12, release: 4, wovenRelease: 2, cooldown: 300, mv: 0, clip: 'cast', recovery: 4,
    effect: { kind: 'teleport', distance: 7 }, poise: 0, fx: 'moonstep',
  },
  petalWard: {
    id: 'petalWard', element: 'arcane', name: 'Petal Ward', category: { kind: 'defense', rating: 75 }, blurb: 'A ward of petals takes blows worth 30% of your health, for 6 s.', slot: 1,
    cost: 28, release: 8, wovenRelease: 4, cooldown: 900, mv: 0, clip: 'cast', recovery: 8,
    effect: { kind: 'shield', hpFrac: 0.3, ticks: 360 }, poise: 0, fx: 'petal_ward',
  },
  arcaneOrb: {
    id: 'arcaneOrb', element: 'arcane', name: 'Arcane Orb', category: { kind: 'damage', rating: 75 }, blurb: 'A slow orb that pulses arcane force at everything near it as it drifts.', slot: 2,
    cost: 34, release: 18, wovenRelease: 9, cooldown: 540, mv: 0.45, clip: 'cast_big', recovery: 12,
    effect: { kind: 'orb', speed: 5, range: 20, radius: 2.5, every: 20 }, poise: 8, fx: 'arcane_orb',
  },
  moteFamiliar: {
    id: 'moteFamiliar', element: 'arcane', name: 'Mote Familiar', category: { kind: 'damage', rating: 60 }, blurb: 'A mote circles you for 20 s and shoots Bolts at what comes near.', slot: 3,
    cost: 36, release: 16, wovenRelease: 8, cooldown: 1320, mv: 0.6, clip: 'cast', recovery: 10,
    effect: { kind: 'familiar', ticks: 1200, every: 45, range: 20, orbit: 1.2 }, poise: 6, fx: 'mote_familiar',
  },
  starfall: {
    id: 'starfall', element: 'arcane', name: 'Starfall', category: { kind: 'damage', rating: 95 }, blurb: 'Stars fall across a wide circle for 3 s. Knocks down. A long wait before the next.', slot: 4,
    cost: 40, release: 30, wovenRelease: 15, cooldown: 1320, mv: 1.2, clip: 'cast_big', recovery: 20,
    effect: { kind: 'rain', range: 24, radius: 8, ticks: 180, every: 8, strike: 2.2 }, knockdown: true, poise: 25, fx: 'starfall',
  },
};

/** The spell ids Pacha adds, in the order the Spellbook sells them. */
export const PACHA_SPELL_IDS: readonly SpellId[] = Object.keys(PACHA_SPELLS) as PachaSpellId[];
