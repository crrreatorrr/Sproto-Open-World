/**
 * The seven Pacha staff traits (expansion plan §6.9): their words for the Gear tab, their numbers,
 * and the lookups the sim and the menus share. A staff names its trait in `ItemDef.staff.trait`; the
 * staffs themselves are in packs/pacha/staffs.ts, and the rules in sim/systems/staffTraits.ts. This
 * file is not a pack, so the sim and the menus may import it before the packs load. Pure.
 */
import { ITEMS } from './items';
import { staffCostMult } from './packs/c2';

export type PachaTraitId = 'lucid' | 'kindle' | 'deepfrost' | 'conductor' | 'echo' | 'verse' | 'finishedSong';

export const PACHA_TRAIT_IDS: readonly PachaTraitId[] = ['lucid', 'kindle', 'deepfrost', 'conductor', 'echo', 'verse', 'finishedSong'];

/** Each trait in words, for the Gear tab. */
export const PACHA_TRAITS: Record<PachaTraitId, { name: string; text: string }> = {
  lucid: { name: 'Lucid', text: 'Mana comes back twice as fast after 3 s without being hit.' },
  kindle: { name: 'Kindle', text: 'Your Burns last 50% longer. Blast bursts 20% wider.' },
  deepfrost: { name: 'Deepfrost', text: 'Frost Nova adds 2 more Chill stacks: enough to freeze.' },
  conductor: { name: 'Conductor', text: 'Chain Zap jumps 2 more times.' },
  echo: { name: 'Echo', text: 'A woven spell repeats once, at 40% damage.' },
  verse: { name: 'Verse', text: 'Each spell of a different element than the last adds +10% spell damage, up to +40%. The same element twice starts over.' },
  finishedSong: { name: 'Finished Song', text: 'Lucid, and spells cost 10% less mana.' },
};

/** The trait numbers (ticks at 60 Hz). */
export const PACHA_TRAIT = {
  /** Ticks without being hit before mana comes back faster, and how much faster. */
  lucid: { quietTicks: 180, regen: 2 },
  /** Burn length from the wielder's spells and blows, and Blast's burst radius. */
  kindle: { burn: 1.5, blastRadius: 1.2 },
  deepfrost: { stacks: 2 },
  conductor: { jumps: 2 },
  /** The repeat's share of the cast's damage, and the ticks after the release it fires (at most the spell's recovery). */
  echo: { power: 0.4, delay: 6 },
  /** Damage per element change in a row, and the most changes that count. */
  verse: { step: 0.1, max: 4 },
  finishedSong: { cost: 0.9 },
} as const;

/** A staff item's trait, or null. Saves are outside data: an inherited name like `constructor` is no staff. */
export const pachaTraitOf = (staff: string | undefined): PachaTraitId | null =>
  (staff !== undefined && Object.hasOwn(ITEMS, staff) ? ITEMS[staff].staff?.trait ?? null : null);

/** Whether a staff has a trait's effect: Finished Song carries Lucid. */
export function staffHasTrait(staff: string | undefined, trait: PachaTraitId): boolean {
  const t = pachaTraitOf(staff);
  return t === trait || (trait === 'lucid' && t === 'finishedSong');
}

/** What the staff's trait multiplies spell costs by (Finished Song). */
export const traitCostMult = (staff: string | undefined): number => (staffHasTrait(staff, 'finishedSong') ? PACHA_TRAIT.finishedSong.cost : 1);

/** Everything the staff multiplies spell costs by: Moonward's discount and Finished Song's. The sim and the menus share it. */
export const spellCostMult = (staff: string | undefined): number => staffCostMult(staff) * traitCostMult(staff);
