/**
 * Every id of kinds I, P, V, A and U in the Pacha expansion plan's §10 (docs/plans/
 * 2026-12-08-pacha-expansion-plan.md, on claude/pacha-expansion-plan), HAND-COPIED from its tables,
 * §10.1–10.8. The plan is not in this branch, so the list is copied rather than parsed.
 *
 * The plan writes some ids as a pattern; they are spelled out here with the plan's own names:
 * `itm_tome_<spell>`, `vfx_spell_<spell>` and `sfx_spell_<spell>` with §6.5's eight spells;
 * `itm_sigil_<lesson>` with §6.10's five lessons; `itm_rank_sigil_<n>` with Mastery ranks 3–10
 * (§6.10 "Mastery Trials"); `itm_staff_<name>` with §6.9's staffs (Fennel's two named by their
 * Mastery rank); `itm_heart_<element>` with §6.8's four Hearts; `itm_hunt_trophy` ×3 with §6.10's
 * three hunts; `itm_starweave_charm` ×3 numbered; `sfx_song_fragment_1`–`_6`; and `sfx_animals`
 * with one id per sound its row names. `itm_library_page` ×6 is one stacking id.
 *
 * Kinds M, B and C are out of scope (creatures, buildings and characters have their own
 * placeholders), as are the interface ids another workstream owns (OWNED_ELSEWHERE).
 */
export const SECTION_10_IDS: Readonly<Record<'I' | 'P' | 'V' | 'A' | 'U', readonly string[]>> = {
  I: [
    // §10.2
    'itm_dreamcatcher', 'itm_willow_hoop', 'itm_sky_feather', 'itm_moon_thread',
    'itm_dream_journal_page', 'itm_lucid_shard', 'itm_star_seed', 'itm_dream_incense',
    // §10.3
    'itm_bell_clapper', 'itm_bell_bronze', 'itm_cobble_heart', 'itm_silver_wing', 'itm_stolen_purse', 'itm_mortars_keystone',
    'itm_verse_of_bells', 'itm_tollys_tuning_fork', 'itm_keep_guard_robe', 'itm_pips_rooftop_map',
    // §10.4
    'itm_blight_shell', 'itm_husk_straw', 'itm_weir_key', 'itm_storm_spark_jar', 'itm_caged_lightning',
    'itm_verse_of_storms', 'itm_ferns_rain_shawl', 'itm_wool_charm',
    // §10.5
    'itm_koi_oil', 'itm_temple_key', 'itm_ember_wick', 'itm_lions_pearl', 'itm_verse_of_embers',
    'itm_lamplighters_hood', 'itm_still_mind_charm', 'itm_bamboo_pie',
    // §10.6
    'itm_junos_journal', 'itm_frozen_locket', 'itm_heart_of_hoarfrost', 'itm_verse_of_frost', 'itm_junos_crampons', 'itm_tarnhollow_stew',
    // §10.7
    ...['ice_lance', 'emberfall', 'thunderclap', 'moonstep', 'petal_ward', 'arcane_orb', 'mote_familiar', 'starfall'].map((s) => `itm_tome_${s}`),
    ...['light', 'embers', 'frost', 'storms', 'weaving'].map((s) => `itm_sigil_${s}`),
    ...[3, 4, 5, 6, 7, 8, 9, 10].map((n) => `itm_rank_sigil_${n}`),
    ...['glowcap', 'emberbloom', 'rimepetal', 'stormthistle', 'bellwood', 'dreamers_crook', 'heartwood', 'fennel_m7', 'fennel_m9'].map((s) => `itm_staff_${s}`),
    'itm_seers_eye', 'itm_ley_compass', 'itm_starlit_map', 'itm_waystone',
    ...['ember', 'frost', 'storm', 'ink'].map((s) => `itm_heart_${s}`), 'itm_last_verse',
    'itm_library_page', 'itm_hunt_trophy_nightcap', 'itm_hunt_trophy_ink_tyrant', 'itm_hunt_trophy_spark',
    'itm_starweave_robe', 'itm_starweave_charm_1', 'itm_starweave_charm_2', 'itm_starweave_charm_3',
    // §10.8
    'itm_amber_pigment', 'itm_veilfalls_painting', 'itm_divers_ring', 'itm_pedlar_tonic', 'itm_pedlar_charm',
  ],
  P: [
    // §10.2
    'prop_dream_anchor', 'prop_signpost_dream', 'prop_upside_tree', 'prop_uphill_river', 'prop_moon_low', 'prop_dreamers_cache',
    // §10.3
    'prop_great_bell_old', 'prop_great_bell_new', 'prop_sunken_crate', 'prop_rubble_pile', 'prop_bellows', 'prop_casting_mould',
    // §10.4
    'prop_seed_chest', 'prop_rope_crate', 'prop_beetle_nest', 'prop_scarecrow_post', 'prop_lost_lamb',
    // §10.5
    'prop_koi_chest', 'prop_bamboo_shoot',
    // §10.6
    'prop_abandoned_pack', 'prop_firewood_cache', 'prop_woodpile', 'prop_cairn_cache',
    // §10.7
    'prop_pacha_flora', 'prop_pacha_caches', 'prop_elemental_flowers', 'prop_heart_sockets',
    // §10.8
    'prop_broom', 'prop_hoe', 'prop_rake', 'prop_basket', 'prop_sack', 'prop_pack',
    'prop_fishing_rod', 'prop_fiddle', 'prop_lute', 'prop_satchel', 'prop_washboard', 'prop_bee_smoker',
    'prop_bread_oven', 'prop_easel', 'prop_canvas', 'prop_punt', 'prop_pedlar_cart', 'prop_laundry_line', 'prop_amber_fan', 'prop_ring_glint',
  ],
  V: [
    // §10.1
    'vfx_dream_grade', 'vfx_dream_touched', 'vfx_boss_crown', 'vfx_warded_hit',
    // §10.2–10.6 (`prop_blight_patch` is a V in the plan: a decal)
    'vfx_dreamgate_open', 'vfx_bell_ring', 'prop_blight_patch', 'vfx_storm', 'vfx_lantern_flame', 'vfx_snuff_smoke',
    'vfx_burrow_burst', 'vfx_frost_patch', 'vfx_wraith_fade',
    // §10.7
    'sky_pacha',
    ...['ice_lance', 'emberfall', 'thunderclap', 'moonstep', 'petal_ward', 'arcane_orb', 'mote_familiar', 'starfall'].map((s) => `vfx_spell_${s}`),
    'vfx_illusion_reveal', 'vfx_ley_beam', 'vfx_unsung_phases',
    // §10.8
    'vfx_pigeon_scatter', 'vfx_salmon_splash', 'vfx_apprentice_fizzle',
  ],
  A: [
    // §10.1
    'sfx_sleep', 'sfx_wake', 'sfx_warded_thud', 'mus_dream',
    // §10.2–10.6
    'sfx_dreamgate', 'sfx_bell_true', 'sfx_thunder', 'sfx_rain', 'sfx_singing_ice',
    // §10.7
    'mus_pacha', 'mus_pacha_combat', 'mus_unsung', 'mus_old_song', 'amb_pacha',
    ...['ice_lance', 'emberfall', 'thunderclap', 'moonstep', 'petal_ward', 'arcane_orb', 'mote_familiar', 'starfall'].map((s) => `sfx_spell_${s}`),
    'vo_grand_wizard',
    // §10.8
    ...[1, 2, 3, 4, 5, 6].map((n) => `sfx_song_fragment_${n}`), 'sfx_fiddle_busk',
    'amb_crowd_market', 'amb_crowd_temple', 'amb_crowd_camp',
    ...['cluck', 'moo', 'bleat', 'quack', 'caw', 'croak', 'marmot_whistle', 'eagle_cry', 'gull', 'bats', 'splash'].map((s) => `sfx_animal_${s}`),
  ],
  U: [
    // §10.1 (ui_lucidity_meter, ui_mastery_ranks and ui_ley_compass are owned elsewhere; §10.8's ui_bark_bubble too)
    'ui_warded_rune',
  ],
};

/** §10's interface ids that other workstreams own. */
export const SECTION_10_OWNED_ELSEWHERE = ['ui_lucidity_meter', 'ui_mastery_ranks', 'ui_ley_compass', 'ui_bark_bubble'];
