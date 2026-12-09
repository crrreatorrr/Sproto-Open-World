/**
 * Drop tables (plan §5, rng stream `loot`): Sprouts always, a heart 15% of the time, then items from
 * a short list. Chests have fixed contents. The merchant's stock.
 */
import { ITEMS } from './items';
import { DREAM_DROPS } from './packs/dreamersPath';
import { BELL_DROPS } from './packs/bellmere';
import { WILLOW_DROPS } from './packs/willowrun';
import { MAPLE_DROPS } from './packs/maple';
import { FROST_DROPS } from './packs/frostspine';
import { LIFE_DROPS } from './packs/life';
import { PACHA_DROPS, PACHA_MERCHANTS } from './packs/pacha';
import { C4_DROPS, C4_EXTRA_DROPS, C4_STOCK, C4_STOCK_AFTER } from './packs/c4';
import { DUEL_BOSS_LOOT } from './packs/duelBosses';
import { WEAPON_BOX_SHOPS } from './packs/overworldMix';
import { SHOOTER_LOOT } from './shooterEnemies';

export interface DropTable {
  sprouts: [number, number];
  heartChance: number;
  items?: {
    item: string;
    chance: number;
    /** `spell`: only a spell's kill. `stagger`: only a kill while staggered. */
    when?: 'spell' | 'stagger';
    /** With `when`: the chance on a kill that doesn't meet it (absent: 0). One roll either way. */
    otherwise?: number;
  }[];
}

export const DROPS: Record<string, DropTable> = {
  grunt: { sprouts: [3, 6], heartChance: 0.15 },
  slinger: { sprouts: [5, 9], heartChance: 0.15, items: [{ item: 'charm_spark_catcher', chance: 0.03 }] },
  wisp: { sprouts: [5, 9], heartChance: 0.15, items: [{ item: 'charm_iron_root', chance: 0.03 }] },
  brute: { sprouts: [15, 25], heartChance: 0.3, items: [{ item: 'robe_thornweave', chance: 0.1 }] },
  dummy_straw: { sprouts: [1, 2], heartChance: 0 },
  // M4: the Orchard Grunts carry Farmer Broccoli's pumpkins (S1: 60%, plan §6.3).
  // Pumpkins sit on the carriers' heads and fall off when they're struck (encounters.ts), not as a roll.
  grunt_orchard: { sprouts: [3, 6], heartChance: 0.15 },
  grunt_vet: { sprouts: [6, 10], heartChance: 0.2 },
  big_coin: { sprouts: [40, 60], heartChance: 1, items: [{ item: 'charm_spark_catcher', chance: 0.5 }] },
  gatekeeper: { sprouts: [80, 120], heartChance: 1 },
};

Object.assign(DROPS, C4_DROPS);
Object.assign(DROPS, DREAM_DROPS);
Object.assign(DROPS, BELL_DROPS);
Object.assign(DROPS, WILLOW_DROPS);
Object.assign(DROPS, MAPLE_DROPS);
Object.assign(DROPS, FROST_DROPS);
Object.assign(DROPS, LIFE_DROPS);
Object.assign(DROPS, PACHA_DROPS);
for (const [id, items] of Object.entries(C4_EXTRA_DROPS)) (DROPS[id].items ??= []).push(...items);

/**
 * `onKill` reads `DROPS[def.id]` and nothing else, so a variant does not inherit by id. Each cave
 * enemy gets a copy of the table its base drops in the game, including extras already pushed on
 * (a Hex Wisp's Thorn Seed). The copy is taken once, here, after those extras.
 */
function inheritDrop(id: string, base: string): void {
  const src = DROPS[base];
  DROPS[id] = {
    sprouts: [src.sprouts[0], src.sprouts[1]],
    heartChance: src.heartChance,
    ...(src.items ? { items: src.items.map((it) => ({ ...it })) } : {}),
  };
}
inheritDrop('rd_grunt', 'grunt_vet');
inheritDrop('rd_slinger', 'slinger');
inheritDrop('rd_wisp', 'wisp');
inheritDrop('rd_brute', 'brute');
inheritDrop('rootdeep_digger', 'grunt_vet');
inheritDrop('deep_warden', 'hollow_giant');
Object.assign(DROPS, SHOOTER_LOOT, DUEL_BOSS_LOOT);

export interface ChestDef {
  id: string;
  items: { item: string; count: number }[];
  sprouts?: number;
  /**
   * The chest's look: an expansion prop id that re-tints the chest (content/expansionAssets.ts, e.g.
   * `prop_dreamers_cache`). Omitted: the plain chest.
   */
  model?: string;
}

export interface MerchantDef {
  id: string;
  /** Item → how many the merchant has (each bought once at most when 1). */
  stock: Record<string, number>;
  /** Stock that is only on sale once this world flag is set (item → flag). */
  after?: Record<string, string>;
  /** This merchant's own price for an item (item → Sprouts), over the item's `price`. */
  prices?: Record<string, number>;
  /** The player level an item needs before this merchant sells it (item → level). */
  minLevel?: Record<string, number>;
}

export const MERCHANTS: Record<string, MerchantDef> = {
  // The Jetpack, and as many of each of its parts as fit on it (content/jetpack.ts).
  merchant_village: { id: 'merchant_village', stock: { staff_nobu: 1, charm_quick_step: 1, charm_second_wind: 1, tonic_upgrade: 1, staff_brick_phone: 1, charm_jetpack: 1, jet_fuel_cell: 5, jet_fuel_purifier: 5 } },
};

Object.assign(MERCHANTS, PACHA_MERCHANTS);
Object.assign(MERCHANTS.merchant_village.stock, C4_STOCK);
MERCHANTS.merchant_village.after = { ...MERCHANTS.merchant_village.after, ...C4_STOCK_AFTER };
for (const b of WEAPON_BOX_SHOPS) {
  MERCHANTS[b.id] = {
    id: b.id,
    stock: Object.fromEntries(b.guns.map((g) => [g.item, 1])),
    prices: Object.fromEntries(b.guns.map((g) => [g.item, g.price])),
    minLevel: Object.fromEntries(b.guns.filter((g) => g.minLevel).map((g) => [g.item, g.minLevel!])),
  };
}

/** What `item` costs at `merchant` in Sprouts: its stock line's price, else the item's. Undefined is a content error. */
export function merchantPrice(merchant: string, item: string): number | undefined {
  return MERCHANTS[merchant]?.prices?.[item] ?? ITEMS[item]?.price;
}
