/**
 * Items (plan §5): staffs, robes, charms, consumables and quest items, with fixed stats per item
 * (no procedural affixes). Pure data.
 */
import { GUN_ITEMS, type GunDef } from './classes';
import { C2_ITEMS } from './packs/c2';
import { C4_ITEMS } from './packs/c4';
import { C5_ITEMS } from './packs/c5';
import { C6_ITEMS } from './packs/c6';
import { DREAM_LAYER_ITEMS } from './dream';
import { ROOTDEEP_ITEMS } from './packs/rootdeep';
import type { FindingTool } from './finding';
import type { PachaTraitId } from './pachaTraits';
import type { SpellId } from './spells';

export type ItemKind = 'staff' | 'robe' | 'charm' | 'part' | 'consumable' | 'quest';
export type Rarity = 'common' | 'rare' | 'epic';
export type Slot = 'staff' | 'robe' | 'charm';

export interface CharmEffects {
  /** Dodge stamina cost multiplier. */
  dodgeStamina?: number;
  /** Extra Sprout Tonic charges. */
  tonicCharges?: number;
  /** Extra woven damage bonus (added to WOVEN.damage − 1). */
  wovenBonus?: number;
  /** Defense multiplier (both kinds). */
  defense?: number;
  /** Extra mana per landed melee hit. */
  manaPerHit?: number;
  /** Mana back each time a woven spell is released (the Echo of Pip's charm, expansion plan §6.10). */
  manaPerWoven?: number;
  /** A parry applies Burn to the attacker. */
  burnOnParry?: boolean;
  /** A jetpack on the back: hold Jump in the air to fly on its fuel (sim/systems/jetpack.ts). */
  jetpack?: boolean;
}

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  rarity: Rarity;
  /** One line for the inventory. */
  blurb: string;
  /** Staff: melee damage and spell power (plan §4.6 table); model key for the view. */
  staff?: {
    damage: number;
    spellPower: number;
    model: string;
    /** A Pacha staff's trait (content/pachaTraits.ts). The older staffs' traits are in packs/c2.ts. */
    trait?: PachaTraitId;
  };
  /** A gun (content/classes.ts): it is held in the staff slot by the gun classes, and its own trigger fires it. */
  gun?: GunDef;
  /** A weapon-slot tool every class can hold (the Brick Phone), not a staff or a gun. */
  anyClass?: boolean;
  /** Robe: defense and a body tint. */
  robe?: { physical: number; arcane: number; tint: number };
  charm?: CharmEffects;
  /** Sale price at the merchant (Sprouts). */
  price?: number;
  /** Stacks in the inventory (consumables, quest items). */
  stacks?: boolean;
  /** A tome: buying it teaches this spell at once, and no item goes in the bags. */
  teaches?: SpellId;
  /** One of the Grand Wizard's finding tools (content/finding.ts): carried, or worn for the Seer's Eye. */
  tool?: FindingTool;
}

export const ITEMS: Record<string, ItemDef> = {
  // Staffs.
  staff_starwell: { id: 'staff_starwell', name: 'Starwell Emerald', kind: 'staff', rarity: 'epic', anyClass: true,
    blurb: 'Tap Light Attack to fire rapid green lasers. Each shot costs 6 mana.', staff: { damage: 20, spellPower: 1.5, model: 'staff_starwell' } },
  staff_sproto: { id: 'staff_sproto', name: 'Sprout Staff', kind: 'staff', rarity: 'common', blurb: 'Your first staff. Balanced.', staff: { damage: 20, spellPower: 1.0, model: 'staff_sproto' } },
  staff_momentum: { id: 'staff_momentum', name: 'Momentum', kind: 'staff', rarity: 'rare', blurb: 'Quick in the hand.', staff: { damage: 22, spellPower: 0.9, model: 'staff_momentum' } },
  staff_nobu: { id: 'staff_nobu', name: 'Nobu', kind: 'staff', rarity: 'rare', blurb: 'Heavy, honest wood.', staff: { damage: 26, spellPower: 1.0, model: 'staff_nobu' }, price: 120 },
  staff_moonward: { id: 'staff_moonward', name: 'Moonward', kind: 'staff', rarity: 'rare', blurb: 'Hums with spellwork.', staff: { damage: 18, spellPower: 1.35, model: 'staff_moonward' } },
  // S1's reward (plan §4.6): the Sprout Staff's model, tinted; its perk (L3 applies Burn) comes with C2's staff traits.
  staff_gourd: { id: 'staff_gourd', name: 'Gourd Staff', kind: 'staff', rarity: 'rare', blurb: 'Smells faintly of pie.', staff: { damage: 22, spellPower: 1.0, model: 'staff_sproto' } },
  staff_fighters_might: { id: 'staff_fighters_might', name: "Fighter's Might", kind: 'staff', rarity: 'epic', blurb: 'Scrapjaw\'s bane.', staff: { damage: 32, spellPower: 1.1, model: 'staff_fighters_might' } },
  // Rootdeep's greatsword. It uses the staff slot. Its damage is deliberately past the weapon rule.
  staff_rootcleaver: { id: 'staff_rootcleaver', name: 'Rootcleaver', kind: 'staff', rarity: 'epic', blurb: 'Cut from the heart of the Rootdeep.', staff: { damage: 52, spellPower: 0.6, model: 'staff_rootcleaver' } },
  // Robes (tints of the player's material).
  robe_apprentice: { id: 'robe_apprentice', name: 'Apprentice Robe', kind: 'robe', rarity: 'common', blurb: 'Patched at the elbows.', robe: { physical: 0, arcane: 0, tint: 0x222222 } },
  robe_warden: { id: 'robe_warden', name: 'Warden Robe', kind: 'robe', rarity: 'rare', blurb: 'Watchtower issue.', robe: { physical: 8, arcane: 4, tint: 0x2b4a7a } },
  robe_thornweave: { id: 'robe_thornweave', name: 'Thornweave', kind: 'robe', rarity: 'rare', blurb: 'Woven with briar.', robe: { physical: 12, arcane: 2, tint: 0x3d5a2a } },
  robe_quarryproof: { id: 'robe_quarryproof', name: 'Quarry-proof', kind: 'robe', rarity: 'epic', blurb: 'Dust never settles on it.', robe: { physical: 16, arcane: 10, tint: 0x6b4a2a } },
  // Charms.
  charm_quick_step: { id: 'charm_quick_step', name: 'Quick Step', kind: 'charm', rarity: 'rare', blurb: 'Rolls cost 15% less stamina.', charm: { dodgeStamina: 0.85 }, price: 80 },
  charm_second_wind: { id: 'charm_second_wind', name: 'Second Wind', kind: 'charm', rarity: 'rare', blurb: '+1 Sprout Tonic charge.', charm: { tonicCharges: 1 }, price: 90 },
  charm_scholars_knot: { id: 'charm_scholars_knot', name: "Scholar's Knot", kind: 'charm', rarity: 'epic', blurb: 'Woven spells hit 25% harder.', charm: { wovenBonus: 0.25 } },
  charm_iron_root: { id: 'charm_iron_root', name: 'Iron Root', kind: 'charm', rarity: 'rare', blurb: '+10% defense.', charm: { defense: 1.1 } },
  charm_spark_catcher: { id: 'charm_spark_catcher', name: 'Spark Catcher', kind: 'charm', rarity: 'rare', blurb: '+2 mana per melee hit.', charm: { manaPerHit: 2 } },
  charm_ember_heart: { id: 'charm_ember_heart', name: 'Ember Heart', kind: 'charm', rarity: 'epic', blurb: 'A parry sets the attacker burning.', charm: { burnOnParry: true } },
  // A prototype, for trying the mechanics: worn in the charm slot. The village merchant sells it (god mode hands it out too).
  charm_jetpack: { id: 'charm_jetpack', name: 'Jetpack', kind: 'charm', rarity: 'epic', blurb: 'Hold Jump in the air to fly. Fuel refills on the ground.', charm: { jetpack: true }, price: 300 },
  // Its parts (content/jetpack.ts): the village merchant sells them, and they install from the Gear tab, for good.
  jet_fuel_cell: { id: 'jet_fuel_cell', name: 'Fuel Cell', kind: 'part', rarity: 'rare', blurb: 'Jetpack part: +1 s of fuel.', stacks: true, price: 60 },
  jet_fuel_purifier: { id: 'jet_fuel_purifier', name: 'Fuel Purifier', kind: 'part', rarity: 'rare', blurb: 'Jetpack part: +12% flying speed.', stacks: true, price: 90 },
  // Consumables and quest items.
  tonic_upgrade: { id: 'tonic_upgrade', name: 'Tonic Flask', kind: 'consumable', rarity: 'rare', blurb: '+1 Sprout Tonic charge, for good.', price: 150 },
  heart: { id: 'heart', name: 'Heart', kind: 'consumable', rarity: 'common', blurb: 'A little health.', stacks: true },
  stolen_pumpkin: { id: 'stolen_pumpkin', name: 'Stolen Pumpkin', kind: 'quest', rarity: 'common', blurb: "Farmer Broccoli's.", stacks: true },
  quarry_key: { id: 'quarry_key', name: 'Quarry Key', kind: 'quest', rarity: 'epic', blurb: 'Opens the Quarry Gate.' },
  sprout_seed: { id: 'sprout_seed', name: 'Sprout Seed', kind: 'quest', rarity: 'common', blurb: 'For the Elder.', stacks: true },
  // The north pass. Knowledge, not a weapon: it greens only once the valley is behind you.
  rim_moss: { id: 'rim_moss', name: 'Rim-Moss', kind: 'quest', rarity: 'rare', blurb: 'It only greens when the valley is behind you.' },
  // The fast-travel device. Wielded in the staff slot: Light attack opens it, to call a shrine you have used and go there.
  staff_brick_phone: { id: 'staff_brick_phone', name: 'Brick Phone', kind: 'staff', rarity: 'epic', blurb: 'Light attack: call a shrine you have used, and go.', staff: { damage: 6, spellPower: 0.5, model: 'staff_brick_phone' }, price: 150, anyClass: true },
  // The Grand Wizard's finding tools (expansion plan §6.6). He gives them; no one sells them.
  charm_seers_eye: { id: 'charm_seers_eye', name: "Seer's Eye", kind: 'charm', rarity: 'epic', blurb: 'While worn, shows illusion walls and hidden caches nearby.', charm: {}, tool: 'seersEye' },
  ley_compass: { id: 'ley_compass', name: 'Ley Compass', kind: 'quest', rarity: 'epic', blurb: "Its needle points to the nearest Ley Stone you haven't touched.", tool: 'leyCompass' },
  starlit_map: { id: 'starlit_map', name: 'Starlit Map', kind: 'quest', rarity: 'epic', blurb: 'Marks the groves and Ley Stones you have been near.', tool: 'starlitMap' },
  waystone: { id: 'waystone', name: 'Waystone', kind: 'quest', rarity: 'epic', blurb: 'At a shrine: to the Waking Glade, and back.', tool: 'waystone' },
  ...C2_ITEMS,
};

Object.assign(ITEMS, C4_ITEMS);
Object.assign(ITEMS, C5_ITEMS);
Object.assign(ITEMS, C6_ITEMS);
Object.assign(ITEMS, ROOTDEEP_ITEMS);
Object.assign(ITEMS, GUN_ITEMS);
Object.assign(ITEMS, DREAM_LAYER_ITEMS);

/** The item that is this finding tool. */
export const findingToolItem = (tool: FindingTool): string | undefined => Object.values(ITEMS).find((d) => d.tool === tool)?.id;

/** The fast-travel device: wield it, and Light attack opens its shrine list (sim/systems/travel.ts). */
export const TRAVEL_DEVICE = 'staff_brick_phone';

/** A charm id (or none) is the Jetpack: it flies (sim/systems/jetpack.ts) and shows on the back. */
export const isJetpack = (charm: string | null | undefined): boolean => !!charm && !!ITEMS[charm]?.charm?.jetpack;

export const STARTING_GEAR = { staff: 'staff_sproto', robe: 'robe_apprentice', charm: null } as const;

export const TONIC = {
  charges: 3,
  /** Heals this fraction of max HP over `healTicks`, during a drink lock of `lockTicks`. */
  heal: 0.45,
  healTicks: 30,
  lockTicks: 40,
} as const;

/**
 * Inventory cap (plan §5): kinds of item held at once. Raised from 60, then from 96 for Pacha's staffs,
 * people and Act One, so a class still owns fewer kinds than this and no quest item is ever refused
 * (tests/content/quests-content).
 */
export const INVENTORY_CAP = 160;

/** A heart pickup heals this fraction of max HP. */
export const HEART_HEAL = 0.15;
