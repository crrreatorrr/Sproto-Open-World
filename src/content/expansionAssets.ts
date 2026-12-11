/**
 * The Pacha expansion's placeholder assets (expansion plan §9, §10): every item icon, prop, effect,
 * sound and interface piece the expansion names that is not a creature (EnemyDef.placeholder), a
 * building (greyboxed in world-src) or a character (NpcView's greybox villager). Pure data.
 *
 * Each id's design brief, for the art pass, is in content/expansionBriefs.ts, apart so the game never
 * downloads it. Each id resolves to its placeholder until the real art exists. Real art replaces a placeholder
 * with one line in `EXPANSION_FILES` (src/assets/expansionFiles.ts), id → file under public/assets; the
 * resolvers (ui/expansionIcons.ts, render/views/expansionViews.ts, world/placeholderProps.ts,
 * render/fx/expansionFx.ts, audio/expansionSounds.ts) then load the file instead. All of them, and
 * this registry, load after Play in one deferred chunk (render/placeholderLoader.ts): import this
 * module only from inside that chunk (tests/architecture-placeholders.test.ts), so content packs
 * name these assets by their id strings.
 *
 * Ids written in the plan as a pattern (`itm_tome_<spell>` ×8) are spelled out here; the names are
 * the plan's own (§6.5 spells, §6.8 bosses, §6.9 staffs, §6.10 lessons).
 */

export type ExpansionAssetKind = 'I' | 'P' | 'V' | 'A' | 'U';

/** The coloured glyphs an item icon or an interface placeholder is drawn with (ui/expansionIcons.ts GLYPHS). */
export type Glyph =
  | 'ring' | 'feather' | 'thread' | 'page' | 'crystal' | 'seed' | 'incense' | 'bell' | 'ingot' | 'heart'
  | 'stone' | 'wing' | 'purse' | 'key' | 'scroll' | 'fork' | 'robe' | 'map' | 'shell' | 'straw' | 'jar'
  | 'bolt' | 'charm' | 'flame' | 'pearl' | 'pie' | 'book' | 'locket' | 'boot' | 'stew' | 'tome' | 'disc'
  | 'staff' | 'eye' | 'compass' | 'trophy' | 'powder' | 'painting' | 'tonic' | 'rune' | 'flake' | 'hood';

/** The existing meshes a held or worn item re-tints (ItemDef.staff.model / robe.tint). */
export type HeldBase = 'staff_sproto' | 'staff_moonward' | 'staff_momentum' | 'staff_nobu';

export interface IconPlaceholder {
  glyph: Glyph;
  /** The glyph's colour (0xRRGGBB). */
  color: number;
  /** A staff, robe or charm: the existing mesh it is drawn with, re-tinted. */
  held?: { slot: 'staff'; model: HeldBase; tint: number } | { slot: 'robe'; tint: number } | { slot: 'charm' };
}

/** Primitive props (render/views/placeholderProps.ts). Sizes are metres: width (x), height (y), depth (z). */
export type PropShape = 'sphere' | 'box' | 'cylinder' | 'cone' | 'dome' | 'disc' | 'card' | 'post' | 'sparkle' | 'stick';

export interface PropPlaceholder {
  shape: PropShape;
  size: readonly [number, number, number];
  color: number;
  /** Emissive glow (dream and Pacha things). */
  glow?: number;
  /** See-through (0..1, 1 opaque). */
  opacity?: number;
  /**
   * Re-use an existing mesh, re-tinted, instead of a primitive: `chest` is the chest interactable
   * (ChestView); a path is a world prop GLB under public/assets. `flip` turns it upside down.
   */
  reuse?: { model: 'chest' | `models/props/${string}.glb`; tint: number; flip?: boolean };
}

/** Existing effects (render/fx) a placeholder effect re-tints. */
export type VfxBase =
  | 'spark' | 'flash' | 'ring' | 'motes' | 'glow' | 'beam' | 'fire' | 'smoke' | 'rain' | 'decal' | 'splash'
  | 'feathers' | 'bolt' | 'shield' | 'blink' | 'fall' | 'grade' | 'sky';

export interface VfxPlaceholder {
  base: VfxBase;
  color: number;
  /** Size of the effect (m): a ring's reach, a flash's size, a decal's radius. */
  size?: number;
}

/** The sound files the game already ships (audio/AudioManager.ts SoundId); checked by audio/expansionSounds.ts. */
export type ShippedSound =
  | 'uiClick' | 'uiHover' | 'dodge' | 'clash' | 'hurt' | 'shieldBlock' | 'shieldPerfect' | 'shieldUp' | 'boltCast'
  | 'noMana' | 'rugWhoosh' | 'carpetWhoosh' | 'lockBeep' | 'stunCharge' | 'bossSlam' | 'pillarHit' | 'roundLose'
  | 'boltHit' | 'blastExplode' | 'bossRoar' | 'bossRise' | 'victory' | 'defeat' | 'roundWin' | 'spellLearned'
  | 'ultReady' | 'ticketPickup' | 'lifePackPickup' | 'fireBurn' | 'stunHit' | 'fizzle' | 'pillarCrumble';

/** The ambience beds (audio/zones.ts ZoneId), drawn live by audio/Ambience.ts. */
export type AmbienceBed = 'village' | 'orchard' | 'hill' | 'millrun' | 'thornwood' | 'quarry' | 'meadow';

/** The closest existing sound: a one-shot, the one music loop (the boss track), or an ambience bed. */
export type SoundPlaceholder =
  | { via: 'sfx'; sound: ShippedSound; rate?: number; volume?: number }
  | { via: 'music'; track: 'musicBattle'; rate?: number }
  | { via: 'ambience'; bed: AmbienceBed };

export interface UiPlaceholder {
  glyph: Glyph;
  color: number;
}

interface Base<K extends ExpansionAssetKind> {
  id: string;
  kind: K;
  /** The plan's section the id comes from (§10.1–10.8). */
  section: string;
}
export type ItemAsset = Base<'I'> & { placeholder: IconPlaceholder };
export type PropAsset = Base<'P'> & { placeholder: PropPlaceholder };
export type VfxAsset = Base<'V'> & { placeholder: VfxPlaceholder };
export type SoundAsset = Base<'A'> & { placeholder: SoundPlaceholder };
export type UiAsset = Base<'U'> & { placeholder: UiPlaceholder };
export type ExpansionAsset = ItemAsset | PropAsset | VfxAsset | SoundAsset | UiAsset;

/**
 * §10 ids of these kinds that another workstream builds (its owner in the comment), so they have
 * no placeholder here.
 */
export const OWNED_ELSEWHERE: Readonly<Record<string, string>> = {
  ui_lucidity_meter: 'pacha-dream',
  ui_bark_bubble: 'pacha-npc-routes',
  ui_mastery_ranks: 'pacha-growth',
  ui_ley_compass: 'pacha-growth',
};

// ---------------------------------------------------------------------------------------------- builders

let section = '';
const out: ExpansionAsset[] = [];
const I = (id: string, glyph: Glyph, color: number, held?: IconPlaceholder['held']) =>
  out.push({ id, kind: 'I', section, placeholder: held ? { glyph, color, held } : { glyph, color } });
const P = (id: string, placeholder: PropPlaceholder) => out.push({ id, kind: 'P', section, placeholder });
const V = (id: string, base: VfxBase, color: number, size?: number) =>
  out.push({ id, kind: 'V', section, placeholder: size === undefined ? { base, color } : { base, color, size } });
const sfx = (id: string, sound: ShippedSound, rate?: number, volume?: number) =>
  out.push({ id, kind: 'A', section, placeholder: { via: 'sfx', sound, ...(rate !== undefined ? { rate } : {}), ...(volume !== undefined ? { volume } : {}) } });
const music = (id: string, rate?: number) =>
  out.push({ id, kind: 'A', section, placeholder: { via: 'music', track: 'musicBattle', ...(rate !== undefined ? { rate } : {}) } });
const bed = (id: string, b: AmbienceBed) => out.push({ id, kind: 'A', section, placeholder: { via: 'ambience', bed: b } });
const U = (id: string, glyph: Glyph, color: number) => out.push({ id, kind: 'U', section, placeholder: { glyph, color } });

const chest = (tint: number): PropPlaceholder => ({ shape: 'box', size: [1, 0.9, 0.7], color: tint, reuse: { model: 'chest', tint } });
const prim = (shape: PropShape, size: readonly [number, number, number], color: number, glow?: number): PropPlaceholder =>
  glow === undefined ? { shape, size, color } : { shape, size, color, glow };
const charm = { slot: 'charm' } as const;
const robe = (tint: number) => ({ slot: 'robe', tint }) as const;
const staff = (model: HeldBase, tint: number) => ({ slot: 'staff', model, tint }) as const;

/** Dream and Pacha violet. */
const VIOLET = 0xa070ff;

// ---------------------------------------------------------------------------------------------- §10.1

section = '10.1';
V('vfx_dream_grade', 'grade', 0x9a7bff);
V('vfx_dream_touched', 'glow', VIOLET);
V('vfx_boss_crown', 'ring', 0xffe9a0, 1.2);
V('vfx_warded_hit', 'spark', 0x9a9a9a);
U('ui_warded_rune', 'rune', 0x9fb4c8);
sfx('sfx_sleep', 'shieldUp', 0.6, 0.6);
sfx('sfx_wake', 'shieldUp', 1.5, 0.7);
sfx('sfx_warded_thud', 'shieldBlock', 0.8);
bed('mus_dream', 'meadow');

// ---------------------------------------------------------------------------------------------- §10.2

section = '10.2';
P('prop_dream_anchor', prim('sphere', [0.5, 0.5, 0.5], 0xd8d0ff, VIOLET));
P('prop_signpost_dream', prim('post', [0.9, 1.8, 0.12], 0x8a6a4a, VIOLET));
P('prop_upside_tree', { shape: 'cone', size: [3, 5, 3], color: 0x9a8acc, reuse: { model: 'models/props/grove_tree.glb', tint: 0xb0a0ff, flip: true } });
P('prop_uphill_river', prim('disc', [3, 0.02, 12], 0x6aa0ff, 0x4060c0));
P('prop_moon_low', prim('sphere', [6, 6, 6], 0xf0f0ff, 0xc8d0ff));
P('prop_dreamers_cache', chest(0xd8d0e8));
I('itm_dreamcatcher', 'ring', 0xb8a8ff);
I('itm_willow_hoop', 'ring', 0x8a9a5a);
I('itm_sky_feather', 'feather', 0x9fd0ff);
I('itm_moon_thread', 'thread', 0xe8e8ff);
I('itm_dream_journal_page', 'page', 0xe8dcc0);
I('itm_lucid_shard', 'crystal', 0xd0f0ff);
I('itm_star_seed', 'seed', 0xffe08a);
I('itm_dream_incense', 'incense', VIOLET);
V('vfx_dreamgate_open', 'flash', 0xdfe8ff, 3);
sfx('sfx_dreamgate', 'shieldPerfect', 0.55, 0.8);

// ---------------------------------------------------------------------------------------------- §10.3

section = '10.3';
P('prop_great_bell_old', prim('cylinder', [1.6, 1.8, 1.6], 0x7a5a3a));
P('prop_great_bell_new', prim('cylinder', [1.6, 1.8, 1.6], 0xc89040));
P('prop_sunken_crate', chest(0x5a7a6a));
P('prop_rubble_pile', prim('dome', [2.4, 0.9, 2], 0x8a8a80));
P('prop_bellows', prim('box', [1.2, 0.8, 0.6], 0x6b4a2b));
P('prop_casting_mould', prim('cylinder', [1.8, 1.2, 1.8], 0xa0603a));
I('itm_bell_clapper', 'bell', 0xb08040);
I('itm_bell_bronze', 'ingot', 0xc88a40);
I('itm_cobble_heart', 'heart', 0xd04a3a);
I('itm_silver_wing', 'wing', 0xd8d8e8);
I('itm_stolen_purse', 'purse', 0x8a5a3a);
I('itm_mortars_keystone', 'stone', 0xa0a090);
I('itm_verse_of_bells', 'scroll', 0xc89040);
I('itm_tollys_tuning_fork', 'fork', 0xd0b070, charm);
I('itm_keep_guard_robe', 'robe', 0x5a6a7a, robe(0x5a6a7a));
I('itm_pips_rooftop_map', 'map', 0xe0c890);
V('vfx_bell_ring', 'ring', 0xffd890, 18);
sfx('sfx_bell_true', 'shieldPerfect', 1.2);

// ---------------------------------------------------------------------------------------------- §10.4

section = '10.4';
P('prop_seed_chest', chest(0x8a6a3a));
P('prop_rope_crate', chest(0x7a8a9a));
P('prop_beetle_nest', prim('dome', [1.8, 0.9, 1.8], 0x5a4a2a));
P('prop_scarecrow_post', prim('post', [1.2, 2, 0.15], 0x8a6a3a));
P('prop_lost_lamb', prim('box', [0.35, 0.45, 0.7], 0xf0ece0));
V('prop_blight_patch', 'decal', 0x4a5a2a, 2);
I('itm_blight_shell', 'shell', 0x6a4a2a);
I('itm_husk_straw', 'straw', 0xd8b860);
I('itm_weir_key', 'key', 0x7a7a80);
I('itm_storm_spark_jar', 'jar', 0xfff27a);
I('itm_caged_lightning', 'bolt', 0xfff27a);
I('itm_verse_of_storms', 'scroll', 0x9fd0ff);
I('itm_ferns_rain_shawl', 'robe', 0x5a7a4a, robe(0x5a7a4a));
I('itm_wool_charm', 'charm', 0xe8dcc8, charm);
V('vfx_storm', 'rain', 0x9fb0c8, 30);
sfx('sfx_thunder', 'bossSlam', 0.55, 0.9);
bed('sfx_rain', 'millrun');

// ---------------------------------------------------------------------------------------------- §10.5

section = '10.5';
P('prop_koi_chest', chest(0xc0402e));
P('prop_bamboo_shoot', prim('cone', [0.3, 0.6, 0.3], 0x7aa040));
I('itm_koi_oil', 'jar', 0xffb040);
I('itm_temple_key', 'key', 0xa0302a);
I('itm_ember_wick', 'flame', 0xff8a2a);
I('itm_lions_pearl', 'pearl', 0xf0f0f8);
I('itm_verse_of_embers', 'scroll', 0xff8a2a);
I('itm_lamplighters_hood', 'hood', 0xc0402e, robe(0xc0402e));
I('itm_still_mind_charm', 'charm', 0x9a9a9a, charm);
I('itm_bamboo_pie', 'pie', 0xc89a50);
V('vfx_lantern_flame', 'fire', 0xffb040, 0.4);
V('vfx_snuff_smoke', 'smoke', 0x8a8a8a, 0.6);

// ---------------------------------------------------------------------------------------------- §10.6

section = '10.6';
P('prop_abandoned_pack', prim('box', [0.6, 0.7, 0.4], 0xc0602a));
P('prop_firewood_cache', prim('box', [1.2, 0.5, 0.8], 0x6b4a2b));
P('prop_woodpile', prim('box', [2, 1, 1], 0x7a5a3a));
P('prop_cairn_cache', chest(0x9a9a9a));
I('itm_junos_journal', 'book', 0xc0602a);
I('itm_frozen_locket', 'locket', 0x9fd0ff);
I('itm_heart_of_hoarfrost', 'heart', 0x4fb8ff);
I('itm_verse_of_frost', 'crystal', 0xbfe8ff);
I('itm_junos_crampons', 'boot', 0x8a8a90);
I('itm_tarnhollow_stew', 'stew', 0xa0603a);
V('vfx_burrow_burst', 'spark', 0xf0f4ff, 2);
V('vfx_frost_patch', 'decal', 0xbfe8ff, 2.5);
V('vfx_wraith_fade', 'motes', 0xd8e8f0);
sfx('sfx_singing_ice', 'shieldPerfect', 1.6, 0.7);

// ---------------------------------------------------------------------------------------------- §10.7

section = '10.7';
V('sky_pacha', 'sky', 0x5a3a8a);
P('prop_pacha_flora', { shape: 'cone', size: [1, 1.2, 1], color: 0xc080ff, glow: VIOLET, reuse: { model: 'models/props/thornwood_stump_bloom.glb', tint: 0xc080ff } });
P('prop_pacha_caches', chest(0x6a5aa8));
P('prop_elemental_flowers', prim('cone', [0.6, 0.8, 0.6], 0xd0d0d0, 0xffffff));
// The four kinds of trial object (§6.10), each in its land's colour, at the HD brief's heights
// (docs/art/2026-12-08-pacha-hd-assets.csv): 1.2 m, 1 m, 1.8 m, and a tome on a 1.1 m lectern.
P('prop_ember_flower', prim('cone', [0.7, 1.2, 0.7], 0xff5a2a, 0xff8a2a));
P('prop_frost_lily', prim('cone', [0.6, 1, 0.6], 0xbfe8ff, 0x7fc8ff));
P('prop_storm_thistle', prim('cone', [0.7, 1.8, 0.7], 0x8a70c8, 0xfff27a));
P('prop_chained_tome', prim('box', [0.6, 1.1, 0.5], 0x3a3a6a, VIOLET));
P('prop_heart_sockets', prim('cylinder', [0.8, 1, 0.8], 0x6a4a2a, 0xffd890));
// "The Wizard's Gifts" (§6.6): a Ley Stone (a standing stone with a blue vein) and the rune an
// illusion wall shows when the Seer's Eye finds it.
P('prop_ley_stone', prim('box', [0.8, 2.2, 0.6], 0x6a6a7a, 0x9fe0ff));
P('prop_illusion_rune', prim('box', [1.6, 2, 0.2], 0xb0a0ff, 0xc0d0ff));

/** Pacha's eight spells (§6.5), each with its element's colour and the sound it borrows. */
const SPELLS: readonly [id: string, color: number, vfx: VfxBase, sound: ShippedSound, rate: number][] = [
  ['ice_lance', 0x7fc8ff, 'bolt', 'boltCast', 1.2],
  ['emberfall', 0xff7a2a, 'fall', 'fireBurn', 0.9],
  ['thunderclap', 0xfff27a, 'ring', 'blastExplode', 1.3],
  ['moonstep', 0xd8d8f0, 'blink', 'dodge', 1.4],
  ['petal_ward', 0xff9ad0, 'shield', 'shieldUp', 1.1],
  ['arcane_orb', VIOLET, 'glow', 'boltCast', 0.7],
  ['mote_familiar', 0xc8f0ff, 'motes', 'uiHover', 1.6],
  ['starfall', 0xffe08a, 'fall', 'blastExplode', 0.8],
];
export const PACHA_SPELL_IDS = SPELLS.map(([id]) => id);
for (const [id, color] of SPELLS) I(`itm_tome_${id}`, 'tome', color);

/** The five lessons of "The Ropes of Magic" (§6.10) and the Mastery Trials' ranks 3–10 (§6.4). */
const LESSONS: readonly [string, number][] = [['light', 0x7ff4ff], ['embers', 0xff8a2a], ['frost', 0xbfe8ff], ['storms', 0xfff27a], ['weaving', 0xc070ff]];
for (const [id, color] of LESSONS) I(`itm_sigil_${id}`, 'disc', color);
for (let n = 3; n <= 10; n++) I(`itm_rank_sigil_${n}`, 'disc', 0xffe08a);

/** §6.9's staffs, each an existing staff mesh re-tinted. Fennel's two are named by the Mastery rank they sell at (the HD brief's ids). */
const STAFFS: readonly [id: string, model: HeldBase, tint: number][] = [
  ['glowcap', 'staff_moonward', 0x9fe0c8],
  ['emberbloom', 'staff_sproto', 0xff5a2a],
  ['rimepetal', 'staff_moonward', 0xbfe8ff],
  ['stormthistle', 'staff_momentum', 0xb090ff],
  ['bellwood', 'staff_nobu', 0xc89040],
  ['dreamers_crook', 'staff_moonward', 0xd8d0ff],
  ['heartwood', 'staff_nobu', 0x7a5a2a],
  ['fennel_7', 'staff_momentum', 0x8a6a3a],
  ['fennel_9', 'staff_nobu', 0x5a3a2a],
];
for (const [id, model, tint] of STAFFS) I(`itm_staff_${id}`, 'staff', tint, staff(model, tint));

I('itm_seers_eye', 'eye', 0x9fe0ff, charm);
I('itm_ley_compass', 'compass', 0xc89a50);
I('itm_starlit_map', 'map', 0x9fb0ff);
I('itm_waystone', 'stone', 0xd8e0f0);
const HEARTS: readonly [string, number][] = [['ember', 0xff5a2a], ['frost', 0x7fc8ff], ['storm', 0xfff27a], ['ink', 0x6a6ab0]];
for (const [id, color] of HEARTS) I(`itm_heart_${id}`, 'heart', color);
I('itm_last_verse', 'page', 0xfff8d8);
I('itm_library_page', 'page', 0xd8d0b0);
I('itm_nightcap_spore', 'trophy', 0xd0a0ff);
I('itm_tyrants_quill', 'trophy', 0x6a6ab0);
I('itm_calfs_spark', 'trophy', 0xfff27a);
I('itm_starweave_robe', 'robe', 0x5a5aa8, robe(0x1a1a40));
for (let n = 1; n <= 3; n++) I(`itm_starweave_charm_${n}`, 'charm', 0x9fb0ff, charm);
// Not in §10: the Echo of Pip's charm, §6.10's "Pip's Echo" reward (+mana for each woven spell).
I('itm_echo_charm', 'charm', 0xd8a050, charm);

for (const [id, color, base] of SPELLS) V(`vfx_spell_${id}`, base, color);
V('vfx_illusion_reveal', 'motes', 0xc0d0ff);
V('vfx_ley_beam', 'beam', 0x9fe0ff, 20);
V('vfx_unsung_phases', 'glow', 0xff8a2a);
bed('mus_pacha', 'orchard');
music('mus_pacha_combat', 0.92);
music('mus_unsung', 0.85);
sfx('mus_old_song', 'spellLearned', 0.7);
bed('amb_pacha', 'hill');
for (const [id, , , sound, rate] of SPELLS) sfx(`sfx_spell_${id}`, sound, rate);
sfx('vo_grand_wizard', 'uiHover', 0.7);

// ---------------------------------------------------------------------------------------------- §10.8

section = '10.8';
const HELD: readonly [string, PropShape, readonly [number, number, number], number][] = [
  ['prop_broom', 'stick', [0.3, 1.4, 0.3], 0xb08a4a],
  ['prop_hoe', 'stick', [0.25, 1.5, 0.1], 0x8a6a3a],
  ['prop_rake', 'stick', [0.45, 1.6, 0.1], 0x8a6a3a],
  ['prop_basket', 'cylinder', [0.45, 0.3, 0.45], 0xc8a060],
  ['prop_sack', 'dome', [0.5, 0.6, 0.4], 0xc8b080],
  ['prop_pack', 'box', [0.55, 0.8, 0.35], 0x7a5a3a],
  ['prop_fishing_rod', 'stick', [0.05, 2.2, 0.05], 0x8a6a3a],
  ['prop_fiddle', 'box', [0.22, 0.6, 0.08], 0xa0502a],
  ['prop_lute', 'box', [0.35, 0.9, 0.12], 0xb07040],
  ['prop_satchel', 'box', [0.4, 0.3, 0.15], 0x8a4a2a],
  ['prop_washboard', 'box', [0.4, 0.6, 0.05], 0xa08a6a],
  ['prop_bee_smoker', 'cylinder', [0.15, 0.3, 0.15], 0x9a9aa0],
];
for (const [id, shape, size, color] of HELD) P(id, prim(shape, size, color));
P('prop_bread_oven', prim('dome', [2, 1.6, 2], 0xb0603a));
P('prop_easel', prim('post', [0.8, 1.6, 0.5], 0x8a6a3a));
P('prop_canvas', prim('card', [0.7, 0.9, 0.03], 0xf0ece0));
P('prop_punt', prim('box', [1.4, 0.3, 5], 0x6b4a2b));
P('prop_pedlar_cart', { shape: 'box', size: [1.6, 1.4, 2.6], color: 0x8a5a3a, reuse: { model: 'models/props/cart.glb', tint: 0x9a6a40 } });
P('prop_laundry_line', { shape: 'card', size: [6, 1, 0.05], color: 0xf0f0e8, reuse: { model: 'models/props/bellmere_laundry_airer.glb', tint: 0xf8f0e0 } });
P('prop_amber_fan', { shape: 'card', size: [1.2, 1.2, 0.1], color: 0xffa030, glow: 0xffa030, reuse: { model: 'models/props/wild_amber_mineral_fans.glb', tint: 0xffb040 } });
P('prop_ring_glint', prim('sparkle', [0.3, 0.3, 0.3], 0xe8f4ff, 0xffffff));
I('itm_amber_pigment', 'powder', 0xffa030);
I('itm_veilfalls_painting', 'painting', 0x7fb8d8);
I('itm_divers_ring', 'ring', 0xc0c8d0);
I('itm_pedlar_tonic', 'tonic', 0xd04a6a);
I('itm_pedlar_charm', 'charm', 0xc8a060, charm);
// Not in §10: the Diver's charm, named by the life dialogue draft (docs/dialogue-drafts/ids.md).
I('itm_splash_charm', 'charm', 0x7fc8e8, charm);
V('vfx_pigeon_scatter', 'feathers', 0xb0b0b8);
V('vfx_salmon_splash', 'splash', 0xbfe8ff);
V('vfx_apprentice_fizzle', 'smoke', 0x9a9aa0);
for (let n = 1; n <= 6; n++) sfx(`sfx_song_fragment_${n}`, 'spellLearned', 0.75 + n * 0.08, 0.7);
sfx('sfx_fiddle_busk', 'ultReady', 0.9, 0.6);
bed('amb_crowd_market', 'village');
bed('amb_crowd_temple', 'orchard');
bed('amb_crowd_camp', 'quarry');
// `sfx_animals` (about 15 sounds): one id per sound the plan names.
const ANIMALS: readonly [string, ShippedSound, number][] = [
  ['cluck', 'uiHover', 1.8],
  ['moo', 'bossRoar', 1.9],
  ['bleat', 'uiHover', 1.3],
  ['quack', 'lockBeep', 0.6],
  ['caw', 'stunHit', 1.8],
  ['croak', 'lockBeep', 0.4],
  ['marmot_whistle', 'lockBeep', 1.6],
  ['eagle_cry', 'stunCharge', 1.8],
  ['gull', 'stunCharge', 1.6],
  ['bats', 'rugWhoosh', 1.6],
  ['splash', 'carpetWhoosh', 0.7],
];
for (const [id, sound, rate] of ANIMALS) sfx(`sfx_animal_${id}`, sound, rate, 0.5);

// ---------------------------------------------------------------------------------------------- lookups

/** Every placeholder asset, in the plan's order. */
export const EXPANSION_ASSETS: readonly ExpansionAsset[] = out;

const BY_ID = new Map<string, ExpansionAsset>(out.map((a) => [a.id, a]));

/** An expansion asset by id, or undefined. */
export const expansionAsset = (id: string): ExpansionAsset | undefined => BY_ID.get(id);
export const isExpansionAsset = (id: string): boolean => BY_ID.has(id);

/** Narrowed lookups: undefined when the id is not of that kind. */
export const expansionItem = (id: string): ItemAsset | undefined => kindOf(id, 'I') as ItemAsset | undefined;
export const expansionProp = (id: string): PropAsset | undefined => kindOf(id, 'P') as PropAsset | undefined;
export const expansionVfx = (id: string): VfxAsset | undefined => kindOf(id, 'V') as VfxAsset | undefined;
export const expansionSound = (id: string): SoundAsset | undefined => kindOf(id, 'A') as SoundAsset | undefined;
export const expansionUi = (id: string): UiAsset | undefined => kindOf(id, 'U') as UiAsset | undefined;
function kindOf(id: string, kind: ExpansionAssetKind): ExpansionAsset | undefined {
  const a = BY_ID.get(id);
  return a?.kind === kind ? a : undefined;
}

/** What an id resolves to: its real file (path under public/assets) when it has one, else its placeholder. */
export type ResolvedAsset =
  | { id: string; kind: ExpansionAssetKind; source: 'file'; file: string }
  | { id: string; kind: ExpansionAssetKind; source: 'placeholder'; asset: ExpansionAsset };

/**
 * Resolve an id against the real files (`EXPANSION_FILES` in src/assets/expansionFiles.ts, passed in so
 * this module stays pure). A file wins; without one the placeholder is used. Undefined for an id
 * this registry does not know.
 */
export function resolveExpansionAsset(id: string, files: Readonly<Record<string, string>>): ResolvedAsset | undefined {
  const a = BY_ID.get(id);
  if (!a) return undefined;
  const file = Object.prototype.hasOwnProperty.call(files, id) ? files[id] : undefined;
  return file ? { id, kind: a.kind, source: 'file', file } : { id, kind: a.kind, source: 'placeholder', asset: a };
}

/** The world prop path of a placeholder prop with no file (world/PropInstancer.ts builds it). */
export const PLACEHOLDER_PROP_PREFIX = 'placeholder:';
export const placeholderPropPath = (id: string): string => `${PLACEHOLDER_PROP_PREFIX}${id}`;
/** The prop id of a placeholder world prop path, or null for a real file. */
export const placeholderPropId = (path: string): string | null =>
  path.startsWith(PLACEHOLDER_PROP_PREFIX) && expansionProp(path.slice(PLACEHOLDER_PROP_PREFIX.length)) ? path.slice(PLACEHOLDER_PROP_PREFIX.length) : null;

/**
 * The model and tint a held or worn expansion item is drawn with: a staff's ItemDef gives the
 * `staff.model`, and PlayerView tints it by the item's id (world/placeholderProps.ts tintStaff); a
 * robe's ItemDef copies the `robe.tint`. Undefined for anything else.
 */
export const expansionHeld = (id: string): IconPlaceholder['held'] => expansionItem(id)?.placeholder.held;

/** How many placeholders of each kind there are. */
export function expansionCounts(): Record<ExpansionAssetKind, number> {
  const n: Record<ExpansionAssetKind, number> = { I: 0, P: 0, V: 0, A: 0, U: 0 };
  for (const a of out) n[a.kind]++;
  return n;
}
