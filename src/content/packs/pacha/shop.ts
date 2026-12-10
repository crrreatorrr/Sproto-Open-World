/**
 * The Spellbook (expansion plan §6.5): the Grand Wizard's shop, the one seller of Pacha's spells.
 * Each spell is a tome (`ItemDef.teaches`): buying it teaches the spell at once (sim/systems/rpg.ts
 * `buy`), and it opens at a Magic Mastery rank (`after: mastery.<n>`, set by sim/systems/mastery.ts).
 * The best two open at ranks 7 and 9. The Grand Wizard himself (his NPC, and the dialogue line that
 * opens the shop with `openShop: 'grand_wizard'`) comes with Pacha's quests (P5).
 *
 * Prices are in Sprouts, past anything sold today (the village's Seeker Swarm tome is 150, the
 * Jetpack 300), because Pacha is the end-game (levels 20–30). First-pass numbers: QA tunes them.
 *
 * Pure data; only `import type` from the registries. Tome ids are the placeholder icons' own
 * (`itm_tome_<spell>`, content/expansionAssets.ts).
 */
import type { ItemDef } from '../../items';
import type { MerchantDef } from '../../loot';
import { masteryFlag } from '../../mastery';
import { PACHA_SPELLS, type PachaSpellId } from './spells';

/** The Grand Wizard's merchant key. */
export const GRAND_WIZARD = 'grand_wizard';

/** Each spell's tome: its icon id's spell part, the Mastery rank it opens at, and its price. */
export const PACHA_TOMES: readonly { spell: PachaSpellId; tome: string; rank: number; price: number }[] = ([
  ['iceLance', 'ice_lance', 2, 300],
  ['emberfall', 'emberfall', 3, 400],
  ['thunderclap', 'thunderclap', 3, 400],
  ['moonstep', 'moonstep', 4, 500],
  ['petalWard', 'petal_ward', 5, 600],
  ['arcaneOrb', 'arcane_orb', 6, 700],
  ['moteFamiliar', 'mote_familiar', 7, 900],
  ['starfall', 'starfall', 9, 1500],
] as const).map(([spell, id, rank, price]) => ({ spell, tome: `itm_tome_${id}`, rank, price }));

export const PACHA_SHOP_ITEMS: Record<string, ItemDef> = Object.fromEntries(PACHA_TOMES.map((t): [string, ItemDef] => [t.tome, {
  id: t.tome, name: `${PACHA_SPELLS[t.spell].name} Tome`, kind: 'consumable', rarity: 'epic', price: t.price, teaches: t.spell,
  blurb: `Teaches ${PACHA_SPELLS[t.spell].name}. Sold only in the Grand Wizard's Spellbook.`,
}]));

export const PACHA_MERCHANTS: Record<string, MerchantDef> = {
  [GRAND_WIZARD]: {
    id: GRAND_WIZARD,
    stock: Object.fromEntries(PACHA_TOMES.map((t) => [t.tome, 1])),
    after: Object.fromEntries(PACHA_TOMES.map((t) => [t.tome, masteryFlag(t.rank)])),
  },
};
