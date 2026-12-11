/**
 * Pacha's staffs (expansion plan §6.9). Each is a placeholder: an existing staff mesh re-tinted, by
 * the `HeldBase` model and tint content/expansionAssets.ts gives its id (`itm_staff_<name>`), and
 * each carries one of the seven traits (content/pachaTraits.ts). P5 places them: chests, boss drops,
 * quest rewards and Fennel's shop. Pure data; only `import type` from the registries.
 */
import type { ItemDef } from '../../items';
import type { PachaTraitId } from '../../pachaTraits';

/**
 * Where each staff comes from, and the Mastery rank that opens it where §6.4 names one (the trials,
 * the Heartwood, Fennel's shop): P5's list to place them by.
 */
export const PACHA_STAFF_SOURCES: Record<string, { from: string; mastery?: number }> = {
  itm_staff_glowcap: { from: 'The Ropes of Magic' },
  itm_staff_emberbloom: { from: 'the Trial of Embers', mastery: 2 },
  itm_staff_rimepetal: { from: 'the Trial of Frost', mastery: 3 },
  itm_staff_stormthistle: { from: 'the Trial of Storms', mastery: 4 },
  itm_staff_bellwood: { from: 'the Trial of Bells', mastery: 5 },
  itm_staff_dreamers_crook: { from: 'Lost Pages' },
  itm_staff_heartwood: { from: 'the Unsung', mastery: 6 },
  itm_staff_fennel_7: { from: "Wandwright Fennel's shop", mastery: 7 },
  itm_staff_fennel_9: { from: "Wandwright Fennel's shop", mastery: 9 },
};

const staff = (
  id: string, name: string, rarity: ItemDef['rarity'], blurb: string,
  damage: number, spellPower: number, model: 'staff_sproto' | 'staff_moonward' | 'staff_momentum' | 'staff_nobu', trait: PachaTraitId, price?: number,
): ItemDef => ({ id, name, kind: 'staff', rarity, blurb, staff: { damage, spellPower, model, trait }, ...(price ? { price } : {}) });

// Spell power is §6.9's. Melee damage sits with Moonward's (a spell staff's): Pacha's creatures are
// warded, so a swing matters little there. The models match expansionAssets.ts's STAFFS table.
// Fennel's two traits are the plan's "owner's pick": Echo and Verse until the owner says otherwise.
export const PACHA_STAFF_ITEMS: Record<string, ItemDef> = Object.fromEntries([
  staff('itm_staff_glowcap', 'Glowcap Staff', 'rare', 'A mushroom that never stops glowing.', 20, 1.15, 'staff_moonward', 'lucid'),
  staff('itm_staff_emberbloom', 'Emberbloom Staff', 'epic', 'A red flower, always mid-flare.', 22, 1.25, 'staff_sproto', 'kindle'),
  staff('itm_staff_rimepetal', 'Rimepetal Staff', 'epic', 'Ice petals that will not melt.', 22, 1.25, 'staff_moonward', 'deepfrost'),
  staff('itm_staff_stormthistle', 'Stormthistle Staff', 'epic', 'A thistle that crackles when held.', 22, 1.25, 'staff_momentum', 'conductor'),
  staff('itm_staff_bellwood', 'Bellwood Staff', 'epic', 'A small bell rings on every spell.', 23, 1.3, 'staff_nobu', 'echo'),
  staff('itm_staff_dreamers_crook', "Dreamer's Crook", 'epic', 'A crook with a moon caught in it.', 22, 1.35, 'staff_moonward', 'verse'),
  staff('itm_staff_heartwood', 'Heartwood Staff', 'epic', 'Living wood around four bright stones.', 26, 1.6, 'staff_nobu', 'finishedSong'),
  staff('itm_staff_fennel_7', "Fennel's Bough", 'epic', 'Fennel calls it his second-best work.', 24, 1.4, 'staff_momentum', 'echo', 2400),
  staff('itm_staff_fennel_9', "Fennel's Masterwork", 'epic', 'Fennel will not say how long it took.', 25, 1.5, 'staff_nobu', 'verse', 3600),
].map((d) => [d.id, d]));
