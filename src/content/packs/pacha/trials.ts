/**
 * What Act Two and the trials put in Pacha (expansion plan §6.10): the lesson and Rank Constructs at
 * the Spellcourt, each land's three trial objects, its Warden in the ring at its centre, the root
 * wall at the outer end of its root bridge to the Heartwood, the heart-tree's four sockets, the
 * Nightmare Sprouts and the Unsung, and the three Lucid Hunts.
 *
 * Every fight is called up, never standing about: an `enemies` placement with `when` is there only
 * while its quest step wants it (sim `syncSummons`), and comes back after a while if its prize is
 * left lying. Each also asks for `unique:<id>`, set by the `spawnUnique` that calls it (a dialogue
 * choice of the Grand Wizard's, or the step before). So a Warden wakes only when its three trial
 * objects are done, and the Unsung only when the four Hearts are set.
 *
 * Positions are world metres on Pacha's baked ground (the sim settles each one, so y is a guess),
 * clear of the land's props and P4's camps; the trial objects stand among those camps, as §6.10's
 * "inside Cinderling and Kiln Toad ground" asks. Pure data; only `import type` from the registries.
 */
import type { ObjectDef } from '../../objects';
import type { Condition } from '../../quests';
import type { ObstaclePlacement, Placement, RegionContent } from '../../world/sproutvaleContent';
import { RANKS, masteryTrial, rankConstruct, rankSigil } from './ranks';
import type { PachaVerse } from './region';
import { sigilConstruct, sigilItem } from './lessons';

/** Each land's trial: its quest, the Heart its Warden drops, the Warden, the trial objects, and where. */
export interface PachaTrial {
  verse: PachaVerse;
  quest: string;
  heart: string;
  warden: string;
  /** The Warden's ring (its trigger is `pacha_ring_<verse>`). */
  ring: [number, number, number];
  object: { prefix: string; name: string; verb: string; model: string; refusal: string };
  objects: [number, number, number][];
  /** The root bridge to the Heartwood on this land's side: its direction from the heart-tree. */
  bridgeDir: [number, number];
}

export const PACHA_TRIALS: readonly PachaTrial[] = [
  {
    verse: 'embers', quest: 'q_trial_embers', heart: 'itm_heart_ember', warden: 'thrice_burnt', ring: [5754, 42, 420],
    object: { prefix: 'pacha_ember_flower', name: 'Ember-flower', verb: 'Light', model: 'prop_ember_flower', refusal: 'A red flower, curled shut. It is waiting for the Trial of Embers.' },
    objects: [[5752, 42, 374], [5739, 42, 461], [5781, 42, 443]],
    bridgeDir: [1, 0],
  },
  {
    verse: 'frost', quest: 'q_trial_frost', heart: 'itm_heart_frost', warden: 'old_winterbloom', ring: [5254, 30, 420],
    object: { prefix: 'pacha_frost_lily', name: 'Frost-lily', verb: 'Pick', model: 'prop_frost_lily', refusal: 'A lily of ice petals, frozen to its stem. It is waiting for the Trial of Frost.' },
    objects: [[5266, 30, 379], [5222, 30, 441], [5262, 30, 467]],
    bridgeDir: [-1, 0],
  },
  {
    verse: 'storms', quest: 'q_trial_storms', heart: 'itm_heart_storm', warden: 'stormherd', ring: [5644.43, 80, 644.73],
    object: { prefix: 'pacha_storm_thistle', name: 'Storm-thistle', verb: 'Touch', model: 'prop_storm_thistle', refusal: 'A thistle as tall as you, humming. It is waiting for the Trial of Storms.' },
    objects: [[5623, 80, 607], [5686, 80, 611], [5657, 80, 698]],
    bridgeDir: [Math.SQRT1_2, Math.SQRT1_2],
  },
  {
    verse: 'bells', quest: 'q_trial_bells', heart: 'itm_heart_ink', warden: 'unwritten', ring: [5320.15, 46, 603.85],
    object: { prefix: 'pacha_chained_tome', name: 'Chained Tome', verb: 'Unchain', model: 'prop_chained_tome', refusal: 'A tome in chains on its lectern. It is waiting for the Trial of Bells.' },
    objects: [[5309, 46, 619], [5331, 46, 616], [5303, 46, 599]],
    bridgeDir: [-Math.SQRT1_2, Math.SQRT1_2],
  },
];

export const trialOf = (verse: PachaVerse): PachaTrial => PACHA_TRIALS.find((t) => t.verse === verse)!;
/** A trial object's id: `pacha_ember_flower_1` to `_3`. */
export const trialObjects = (t: PachaTrial): string[] => t.objects.map((_, i) => `${t.object.prefix}_${i + 1}`);
/** The `spawnUnique` id that wakes a land's Warden. */
export const wardenCall = (verse: PachaVerse): string => `warden_${verse}`;
/** The root wall at the outer end of a land's root bridge, and the knot in it a Heart opens. */
export const bridgeGate = (verse: PachaVerse): string => `pacha_bridge_${verse}`;
export const bridgeKnot = (verse: PachaVerse): string => `pacha_bridge_knot_${verse}`;

/** The world flag `spawnUnique` sets. */
export const called = (id: string): Condition => ({ flag: `unique:${id}` });
const active = (quest: string, step?: number): Condition => (step === undefined ? { quest, status: 'active' } : { quest, status: 'active', step });
const lacks = (item: string): Condition => ({ not: { hasItem: item } });

// ---------------------------------------------------------------- the Heartwood

/** The heart-tree (bld_heartwood_tree) stands here, 12 m round. */
export const HEART_TREE: readonly [number, number] = [5504, 420];
const HEART_Y = 65;
/** The four Hearts the sockets take, in the trials' order; each socket faces its land's root bridge. */
export const HEART_SOCKETS: readonly { id: string; heart: string; verse: PachaVerse }[] = PACHA_TRIALS.map((t) => ({
  id: `heart_socket_${t.heart.slice('itm_heart_'.length)}`, heart: t.heart, verse: t.verse,
}));
/** The Unsung rises south of the heart-tree, on the hill's open side. */
const UNSUNG_AT: [number, number, number] = [5504, HEART_Y, 386];
export const UNSUNG_CALL = 'unsung';
export const SPROUTS_CALL = 'nightmare_sprouts';

// ---------------------------------------------------------------- the Spellcourt and the hunts

/** The Spellcourt's rune circle (bld_spellcourt), ringed by target posts 12 m out. */
const COURT: readonly [number, number, number] = [5310, 40, 110];
/** The five lessons' Constructs; Storms puts three side by side, for Chain Zap to jump between. */
const LESSON_SPOTS: readonly { call: string; def: string; item: string; step: number; at: [number, number][] }[] = (
  [['light', 0], ['embers', 1], ['frost', 2], ['storms', 3], ['weaving', 4]] as const
).map(([lesson, step]) => ({
  call: `sigil_${lesson}`, def: sigilConstruct(lesson), item: sigilItem(lesson), step,
  at: lesson === 'storms' ? [[-5, -3], [0, 3], [5, -3]] : [[0, 0]],
}));

/** The three Lucid Hunts (step order), where each beast waits, and what it drops. */
export const HUNTS: readonly { call: string; def: string; trophy: string; step: number; at: [number, number, number] }[] = [
  { call: 'hunt_nightcap', def: 'nightcap', trophy: 'itm_nightcap_spore', step: 0, at: [5480, 40, 170] },
  { call: 'hunt_ink_tyrant', def: 'ink_tyrant', trophy: 'itm_tyrants_quill', step: 1, at: [5302, 46, 558] },
  { call: 'hunt_spark', def: 'spark_of_the_herd', trophy: 'itm_calfs_spark', step: 2, at: [5612, 80, 690] },
];

// ---------------------------------------------------------------- objects

const onStep = (quest: string, step: number) => [active(quest, step)];

export const PACHA_TRIAL_OBJECTS: Record<string, ObjectDef> = {
  ...Object.fromEntries(PACHA_TRIALS.flatMap((t) => trialObjects(t).map((id): [string, ObjectDef] => [id, {
    id, name: t.object.name, verb: t.object.verb, model: t.object.model, requires: onStep(t.quest, 1), refusal: t.object.refusal,
  }]))),
  // The root wall on each root bridge opens to its land's Heart.
  ...Object.fromEntries(PACHA_TRIALS.map((t): [string, ObjectDef] => [bridgeKnot(t.verse), {
    id: bridgeKnot(t.verse), name: 'Root Wall', verb: 'Open', model: 'prop_heart_sockets',
    requires: [active(t.quest, 3), { hasItem: t.heart }], refusal: 'Roots, woven tight across the bridge. A knot in them is shaped like a heart.',
    effects: [{ openGate: bridgeGate(t.verse) }],
  }])),
  ...Object.fromEntries(HEART_SOCKETS.map((s): [string, ObjectDef] => [s.id, {
    id: s.id, name: 'Heart Socket', verb: 'Set the Heart', model: 'prop_heart_sockets',
    requires: [active('q_the_unsung', 1), { hasItem: s.heart }], refusal: "A hollow in the heart-tree's roots, shaped to hold a Heart.",
  }])),
};

// ---------------------------------------------------------------- placements

const at = (id: string, pos: readonly [number, number, number], yaw = 0): Placement => ({ id, pos: [pos[0], pos[1], pos[2]], yaw });
const fromTree = (dir: readonly [number, number], r: number, y = 40): [number, number, number] => [
  Math.round((HEART_TREE[0] + dir[0] * r) * 100) / 100, y, Math.round((HEART_TREE[1] + dir[1] * r) * 100) / 100,
];
const yawOf = (dir: readonly [number, number]) => Math.atan2(dir[0], dir[1]);

/**
 * Each root bridge's wall stands on its deck, 3 m in from the Mistwalk end (the deck runs 81–109 m
 * from the heart-tree), so it blocks only the bridge. Its knot is on the ledge beyond.
 */
const BRIDGE_WALLS: ObstaclePlacement[] = PACHA_TRIALS.map((t) => ({
  id: bridgeGate(t.verse), model: 'pacha_root_wall', pos: fromTree(t.bridgeDir, 106), yaw: yawOf(t.bridgeDir),
  shape: { kind: 'box', half: [4, 5, 1.5], yaw: yawOf(t.bridgeDir) }, openFlag: `gate:${bridgeGate(t.verse)}`,
}));

const summon = (id: string, def: string, pos: readonly [number, number, number], when: Condition[], yaw = 0): RegionContent['enemies'][number] =>
  ({ ...at(id, pos, yaw), def, when });

const ENEMIES: RegionContent['enemies'] = [
  // The lessons: each Construct while its lesson is the step and its sigil isn't held yet.
  ...LESSON_SPOTS.flatMap((l) => l.at.map(([dx, dz], i) =>
    summon(`pacha_${l.call}_${i + 1}`, l.def, [COURT[0] + dx, COURT[1], COURT[2] + dz], [active('q_ropes_of_magic', l.step), lacks(l.item), called(l.call)], Math.PI))),
  // The Mastery Trials, one rank at a time.
  ...RANKS.map((n) => summon(`pacha_${rankConstruct(n)}`, rankConstruct(n), COURT, [active(masteryTrial(n)), lacks(rankSigil(n)), called(rankConstruct(n))], Math.PI)),
  // Each Warden, in its ring, once its trial objects are done and until its Heart is taken.
  ...PACHA_TRIALS.map((t) => summon(`pacha_warden_${t.verse}`, t.warden, t.ring, [active(t.quest, 2), lacks(t.heart), called(wardenCall(t.verse))])),
  // Conductor Totems guard the two storm-thistles the Totem camp doesn't (§6.10).
  ...trialOf('storms').objects.slice(0, 2).map(([x, y, z], i) => ({ ...at(`pacha_thistle_totem_${i + 1}`, [x + 3, y, z + 3]), def: 'conductor_totem' })),
  // The Heartwood: the Unsung, and its Nightmare Sprouts round it while the fight is on (they go when it does).
  summon('pacha_unsung', 'unsung', UNSUNG_AT, [active('q_the_unsung', 2), lacks('itm_last_verse'), called(UNSUNG_CALL)], 0),
  // Four (balance Q1: six with a 5 s respawn swamped every kit the bot tried).
  ...[0, 1, 2, 3].map((i) => {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    const pos: [number, number, number] = [Math.round((UNSUNG_AT[0] + Math.sin(a) * 9) * 10) / 10, HEART_Y, Math.round((UNSUNG_AT[2] + Math.cos(a) * 9) * 10) / 10];
    return summon(`pacha_nightmare_sprout_${i + 1}`, 'nightmare_sprout', pos, [active('q_the_unsung', 2), called(SPROUTS_CALL)], a);
  }),
  // The Lucid Hunts, one at a time.
  ...HUNTS.map((h) => summon(`pacha_${h.call}`, h.def, h.at, [active('q_lucid_hunts', h.step), lacks(h.trophy), called(h.call)])),
];

/** The sockets ring the heart-tree 15 m out (it is 12 m round), each facing its land's bridge. */
const SOCKETS = HEART_SOCKETS.map((s) => at(s.id, fromTree(trialOf(s.verse).bridgeDir, 15, HEART_Y), yawOf(trialOf(s.verse).bridgeDir)));

export const PACHA_TRIAL_REGION: Partial<RegionContent> = {
  objects: [
    ...PACHA_TRIALS.flatMap((t) => trialObjects(t).map((id, i) => at(id, t.objects[i], i))),
    ...PACHA_TRIALS.map((t) => at(bridgeKnot(t.verse), fromTree(t.bridgeDir, 113), yawOf(t.bridgeDir) + Math.PI)),
    ...SOCKETS,
  ],
  obstacles: BRIDGE_WALLS,
  enemies: ENEMIES,
};
