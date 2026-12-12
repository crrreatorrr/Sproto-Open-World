import { expect } from 'vitest';
import { STAFF_TO_GUN, classOf, type ClassId } from '../../src/content/classes';
import { FENNEL_MERCHANTS } from '../../src/content/packs/pacha/fennel';
import { PACHA_CREATURE_CAMPS } from '../../src/content/packs/pacha/creatures';
import { HEARTWOOD_RANK, TRIAL_RANK } from '../../src/content/packs/pacha/quests';
import { RANKS, masteryTrial } from '../../src/content/packs/pacha/ranks';
import { PACHA_GLADE_SHRINE, type PachaVerse } from '../../src/content/packs/pacha/region';
import { DREAM_SECRETS, LEY_SITES, dreamCacheId, type SecretRegion } from '../../src/content/packs/pacha/secrets';
import { GRAND_WIZARD, PACHA_TOMES } from '../../src/content/packs/pacha/shop';
import { HUNTS, trialOf } from '../../src/content/packs/pacha/trials';
import { WIZARD } from '../../src/content/packs/pacha/wizard';
import { EXPANSION_PACKS } from '../../src/content/packs/expansion';
import { DREAMGATE_GLADE } from '../../src/content/packs/rootdeep';
import { merchantPrice } from '../../src/content/loot';
import { LEVEL_CAP } from '../../src/content/progression';
import { QUESTS } from '../../src/content/quests';
import { isKeepsake } from '../../src/content/relics';
import type { Entity } from '../../src/sim/entity';
import type { SimWorld } from '../../src/sim/SimWorld';
import { masteryOf } from '../../src/sim/systems/mastery';
import { questOffers } from '../../src/sim/systems/rpg';
import { ROUTE, walkRoute } from '../balance/schedule';
import {
  INVENTORY_CAP, alive, castKills, atShrine, bagKinds, breathe, converse, ensure, fell, has, newGame, player, playQuest, prog, reload, shop, sleepAt,
  statusOf, tick, use, wake, wear, type Goal, type Hooks,
} from './playthroughHelpers';

/**
 * The whole game, as one save, by commands (the owner's "extensive gameplay test", final QA): a new
 * game through the base game, Act One (The Dreamer's Path), into Pacha, the four regions'
 * questlines, every Pacha trial, the Unsung and the Last Verse, and every side quest on the way:
 * Lost Pages, Pip's Echo, the Lucid Hunts, Ley Lines, Dream Secrets and the Mastery Trials. Played
 * once as a Wizard and once as the Soldier. playthroughHelpers.ts says what stands in for the
 * player's thumbs (teleports for walks, a foe's health cut to 1 before the real blow that fells it).
 *
 * At every quest it asserts:
 * - the quest was on offer (or had started by itself) when the story reached it;
 * - it played to its end without sticking (a softlock throws, naming the step that never counts);
 * - its rewards are in the bag (or the keepsakes), and the bag stays under `INVENTORY_CAP`.
 * In Pacha every kill on the route is a spell kill, so Mastery is earned as Q1's route ledger
 * (tests/balance/schedule.ts) earns it; at each of the ledger's steps the rank must be within one of
 * the ledger's, and each trial's gate must open with at most a little grinding.
 * At each act boundary it saves, loads the save into a new world, checks nothing changed, and plays on
 * in the loaded world. Getting about uses the game's own travel where the story allows it: the
 * Dreamgate, the Waystone between a shrine and the Glade, and shrine fast travel.
 */

const BASE = [
  'q_wake_up', 'q_pest_control', 'q_pumpkins', 'q_watchtower', 'q_mill', 'q_relics', 'q_collectors_map', 'q_rootdeep', 'q_rivet_volley', 'q_lens_flare', 'q_iron_gallery',
  'q_pumpkin_strength', 'q_thornwood', 'q_hollow_giant', 'q_scrapjaw', 'q_elders_garden', 'q_weavers_thorns', 'q_tremors', 'q_deep_seam',
  'q_smoke_hills', 'q_bait', 'q_skyfire',
];
const ACT_ONE = ['q_restless_nights', 'q_first_dream', 'q_holding_on', 'q_beyond_the_plane', 'q_deep_door'];
const pack = (id: string) => Object.keys(EXPANSION_PACKS.find((p) => p.id === id)!.quests);
/** Each region's questline and side quests (pack order: the main chain, then the sides), with the verse it gives. */
const REGIONS: { id: string; secret: SecretRegion; quests: string[]; verse: PachaVerse; band: [number, number] }[] = [
  { id: 'bellmere', secret: 'bellmere', quests: pack('bellmere'), verse: 'bells', band: [4, 9] },
  { id: 'maple', secret: 'maple', quests: pack('maple'), verse: 'embers', band: [6, 11] },
  { id: 'willowrun', secret: 'willowrun', quests: pack('willowrun'), verse: 'storms', band: [8, 13] },
  { id: 'frostspine', secret: 'frostspine', quests: pack('frostspine'), verse: 'frost', band: [10, 15] },
];
/** The trials in the route ledger's order, and the land each one's camps are in. */
const TRIALS: { verse: PachaVerse; land: string }[] = [
  { verse: 'embers', land: 'embers' }, { verse: 'frost', land: 'frost' }, { verse: 'storms', land: 'storms' }, { verse: 'bells', land: 'library' },
];

export interface Run {
  w: SimWorld;
  cls: ClassId;
  seed: number;
  /** What the run saw at each checkpoint, printed at the end. */
  marks: string[];
}

/** The foes a talk calls up: the lessons' Constructs, the hunts, the Rank Constructs. */
const hooks: Hooks = {
  callUp: (def) => {
    if (def.startsWith('sigil_construct_')) return { npc: WIZARD, goal: { spawn: `sigil_${def.slice('sigil_construct_'.length)}` } };
    if (def.startsWith('rank_construct_')) return { npc: WIZARD, goal: { spawn: def } };
    const hunt = HUNTS.find((h) => h.def === def);
    return hunt ? { npc: WIZARD, goal: { spawn: hunt.call } } : undefined;
  },
};

function bagOk(w: SimWorld): void {
  expect(bagKinds(w), 'kinds of thing in the bag').toBeLessThanOrEqual(INVENTORY_CAP);
}

/** The quest is on offer now (or under way already: a quest can follow on from another). */
function offered(w: SimWorld, id: string): boolean {
  return !!statusOf(w, id) || questOffers(prog(w), w.world).some((o) => o.quest === id);
}

/**
 * A reward landed: in the bag (a gun class gets the gun beside an epic staff instead of the staff,
 * content/classes.ts), or among the keepsakes (the Relics tab).
 */
function holds(w: SimWorld, item: string, before: Record<string, number>): boolean {
  if (isKeepsake(item)) return !!prog(w).relics?.owned.includes(item);
  const got = classOf(prog(w).class).weapon === 'gun' ? (STAFF_TO_GUN[item] ?? item) : item;
  return (prog(w).inventory[got] ?? 0) > 0 || (before[got] ?? 0) > 0;
}

interface QuestOpts {
  goal?: Goal;
  /** Runs once the quest has started, before it is played (clearing a land's camps on the way). */
  started?: (r: Run) => Promise<void> | void;
  /** Stop when this holds (a quest played in parts, as the Lucid Hunts are). */
  until?: (w: SimWorld) => boolean;
}

/** Start `id` from its giver (unless it started by itself), play it to its end, and check its rewards. */
async function quest(r: Run, id: string, o: QuestOpts = {}): Promise<void> {
  const def = QUESTS[id];
  // A one-time line (a verse's pitch, a quest's thanks) can stand in front of the offer: a player
  // hears it and talks again.
  const heard: string[] = [];
  for (let talks = 0; talks < 3 && !offered(r.w, id); talks++) heard.push(converse(r.w, def.giver).join(' → '));
  expect(offered(r.w, id), `${id} is on offer when the story reaches it (${def.giver} says ${heard.join(' / ')})`).toBe(true);
  const before = { ...prog(r.w).inventory };
  const sprouts = prog(r.w).sprouts;
  if (!statusOf(r.w, id)) converse(r.w, def.giver, o.goal ?? { start: id });
  expect(statusOf(r.w, id), `${id} started`).toBeDefined();
  await o.started?.(r);
  await playQuest(r.w, id, hooks, bagOk, o.until);
  if (o.until) return;
  expect(statusOf(r.w, id), id).toBe('complete');
  for (const fx of def.rewards ?? []) {
    if ('give' in fx) expect(holds(r.w, fx.give, before), `${id} gives ${fx.give}`).toBe(true);
    if ('learnSpell' in fx) expect(prog(r.w).spells, `${id} teaches ${fx.learnSpell}`).toContain(fx.learnSpell);
    if ('setFlag' in fx) expect(r.w.world.flags[fx.setFlag], `${id} sets ${fx.setFlag}`).toBe(fx.value ?? 1);
    if ('currency' in fx) expect(prog(r.w).sprouts, `${id} pays ${fx.currency} Sprouts`).toBeGreaterThanOrEqual(sprouts + fx.currency);
    if ('masteryRank' in fx) expect(masteryOf(prog(r.w)).rank, `${id} raises Mastery to ${fx.masteryRank}`).toBeGreaterThanOrEqual(fx.masteryRank);
  }
  bagOk(r.w);
  await breathe();
}

/** Save, load the save into a new world, check nothing changed, and play on in the new world. */
async function saveAndLoad(r: Run, boundary: string): Promise<void> {
  const { w, save } = await reload(r.w, r.cls, ++r.seed);
  r.w = w;
  const again = JSON.parse(JSON.stringify(w.toSave({ savedAt: save.savedAt, build: save.build, region: save.region })));
  expect(again.player, `the player after loading at ${boundary}`).toEqual(save.player);
  expect(again.world, `the world after loading at ${boundary}`).toEqual(save.world);
  r.marks.push(`  (saved and loaded: ${boundary})`);
}

function mark(r: Run, what: string, ledger?: string): void {
  const p = prog(r.w);
  const step = ledger ? LEDGER.find((s) => s.id === ledger) : undefined;
  r.marks.push(
    `${what.padEnd(46)} L${String(p.level).padEnd(3)} rank ${masteryOf(p).rank} (${masteryOf(p).xp} MXP)  ${p.sprouts} Sprouts  bag ${bagKinds(r.w)}` +
      (step ? `   [ledger: L${step.level} rank ${step.rank}]` : ''),
  );
  if (step) {
    expect(Math.abs(masteryOf(p).rank - step.rank), `Mastery after "${ledger}": ${masteryOf(p).rank}, the ledger's ${step.rank}`).toBeLessThanOrEqual(1);
    // Not far under the level the ledger plays each step at (it arrives at 20; Act Two's band is 20–30).
    expect(p.level, `level after "${ledger}": ${p.level}, the ledger's ${step.level}`).toBeGreaterThanOrEqual(step.level - 3);
  }
  expect(p.level, 'the level cap').toBeLessThanOrEqual(LEVEL_CAP);
}

/** Q1's route ledger, read off the content as it is now. */
const LEDGER = walkRoute().steps;
const ledgerId = (i: number) => ROUTE[i].id;

/** Pacha's camps in these lands (by camp id), cleared once with spell kills, splits and all. */
async function clearCamps(r: Run, lands: string[]): Promise<number> {
  const camps = PACHA_CREATURE_CAMPS.filter((c) => lands.some((l) => c.id.startsWith(`pacha_camp_${l}_`)));
  let kills = 0;
  for (const c of camps) {
    ensure(r.w, c.pos[0], c.pos[2]);
    const near = (e: Entity) => Math.hypot(e.tf.pos.x - c.pos[0], e.tf.pos.z - c.pos[2]) < 18;
    for (let guard = 0; guard < 40; guard++) {
      const e = r.w.entities.find((x) => x.brain && alive(x) && !x.brain.held && !x.offLayer && !x.brain.unique && (x.brain.camp === c.id || near(x)));
      if (!e) break;
      fell(r.w, e);
      kills++;
    }
    await breathe();
  }
  return kills;
}

/** Rest at the Glade and clear `lands`' camps again until Mastery reaches `rank`. Returns the clears it took. */
async function grindTo(r: Run, rank: number, lands: string[]): Promise<number> {
  let n = 0;
  while (masteryOf(prog(r.w)).rank < rank && n < 30) {
    atShrine(r.w, PACHA_GLADE_SHRINE);
    await clearCamps(r, lands);
    n++;
  }
  expect(masteryOf(prog(r.w)).rank, `Mastery ${rank} by grinding`).toBeGreaterThanOrEqual(rank);
  return n;
}

/** Buy every tome the Spellbook has open that the purse covers, as the ledger does. */
function buyTomes(r: Run): string[] {
  const rank = masteryOf(prog(r.w)).rank;
  let purse = prog(r.w).sprouts;
  const want = PACHA_TOMES.filter((t) => t.rank <= rank && !prog(r.w).spells.includes(t.spell)).filter((t) => {
    if (t.price > purse) return false;
    purse -= t.price;
    return true;
  });
  if (!want.length) return [];
  shop(r.w, WIZARD, GRAND_WIZARD, want.map((t) => t.tome));
  for (const t of want) expect(prog(r.w).spells, `the ${t.tome} taught ${t.spell}`).toContain(t.spell);
  return want.map((t) => t.tome);
}

/** Every Mastery Trial open now, each played as soon as its rank opens. */
async function masteryTrials(r: Run): Promise<void> {
  for (let again = true; again; ) {
    again = false;
    for (const n of RANKS) {
      const id = masteryTrial(n);
      if (statusOf(r.w, id) === 'complete' || masteryOf(prog(r.w)).rank < n) continue;
      await quest(r, id);
      again = true;
    }
  }
}

/** Go to Pacha's Glade by the Waystone from the nearest shrine, or back from it to the shrine left. */
function waystone(r: Run, from: string): void {
  if (r.w.view().dreaming) wake(r.w);
  atShrine(r.w, from, [{ kind: 'waystone' }]);
  const p = player(r.w).tf.pos;
  // From an overworld shrine to Pacha's Glade, or from the Glade back to the overworld.
  expect(p.x > 5000, `the Waystone from ${from} goes across`).toBe(r.w.locate(from)!.x <= 5000);
  ensure(r.w, p.x, p.z);
  for (let i = 0; i < 10; i++) tick(r.w);
}

/** The Ley Stones and the dream secret in a region, found while there, and the stones' caches. */
function regionSecrets(r: Run, region: SecretRegion): void {
  for (const s of LEY_SITES.filter((x) => x.region === region)) {
    use(r.w, s.id);
    use(r.w, `cache_${s.id}`);
  }
  const secret = DREAM_SECRETS.find((d) => d.region === region)!;
  sleepAt(r.w, secret.shrine);
  use(r.w, dreamCacheId(region));
  wake(r.w);
}

/** Play the whole game as `cls`, asserting all the way. Returns the finished run (its world is the caller's to dispose of). */
export async function play(cls: ClassId): Promise<Run> {
  for (const k of Object.keys(castKills)) delete castKills[k];
  const r: Run = { w: await newGame(cls), cls, seed: 1, marks: [] };
  const weapon = prog(r.w).equipment.staff;
  const holdsWeapon = (when: string) => expect(prog(r.w).equipment.staff, `the ${cls}'s own weapon in hand ${when}`).toBe(weapon);

  // ---- The base game ----
  for (const id of BASE) await quest(r, id);
  mark(r, 'the base game');
  await saveAndLoad(r, 'the base game');

  // ---- Act One: The Dreamer's Path ----
  for (const id of ACT_ONE) await quest(r, id);
  expect(r.w.world.flags['act1.done']).toBe(1);
  expect(player(r.w).tf.pos.x, 'through the Dreamgate, in Pacha').toBeGreaterThan(5000);
  mark(r, "Act One (The Dreamer's Path)");
  await saveAndLoad(r, "Act One's end");

  // ---- Act Two: into Pacha ----
  holdsWeapon('on arriving in Pacha');
  await quest(r, 'q_waking_in_pacha');
  mark(r, 'Waking in Pacha', ledgerId(0));
  await clearCamps(r, ['glade', 'spellcourt']);
  await quest(r, 'q_ropes_of_magic');
  expect(has(r.w, 'itm_staff_glowcap') || has(r.w, STAFF_TO_GUN.itm_staff_glowcap ?? 'itm_staff_glowcap')).toBe(true);
  mark(r, 'Glade and Spellcourt camps, The Ropes of Magic', ledgerId(1));
  await quest(r, 'q_wizards_gifts', {
    // The Seer's Eye shows the illusion wall: it is worn as soon as it is given.
    started: () => wear(r.w, 'charm_seers_eye'),
  });
  for (const item of ['charm_seers_eye', 'ley_compass', 'waystone', 'starlit_map']) expect(has(r.w, item), item).toBe(true);
  buyTomes(r);
  mark(r, "The Wizard's Gifts", ledgerId(2));
  // The side quests Pacha hands out now: the hunts (Nightcap first), Ley Lines, Lost Pages, Pip's Echo.
  await quest(r, 'q_lucid_hunts', { until: (w) => (prog(w).quests.q_lucid_hunts?.step ?? 0) >= 1 });
  mark(r, 'Hunt: Nightcap', ledgerId(3));
  await masteryTrials(r);
  await quest(r, 'q_ley_lines', { until: () => true });
  await quest(r, 'q_lost_pages', { until: () => true });
  await quest(r, 'q_pips_echo', { until: () => true });
  await quest(r, 'q_dream_secrets', { until: () => true });
  await saveAndLoad(r, "Act Two's opening");

  // ---- Act Three: the regions' questlines, with their secrets on the way ----
  // Home the way the run came, back through the Dreamgate: the Waystone learns its way back to the
  // overworld only once it is used from an overworld shrine (it has nowhere to go back to before).
  use(r.w, DREAMGATE_GLADE);
  for (let i = 0; i < 10; i++) tick(r.w);
  expect(player(r.w).tf.pos.x, 'back through the Dreamgate, in the Rootdeep').toBeLessThan(5000);
  ensure(r.w, player(r.w).tf.pos.x, player(r.w).tf.pos.z);
  regionSecrets(r, 'sproutvale');
  for (const reg of REGIONS) {
    for (const id of reg.quests) {
      // The Echo of Pip's errand is in Bellmere: Pip and the bell. Pip talks of the echo ahead of
      // offering his purse (P5b's patch), so it comes first.
      if (id === 'q_bellmere_pips_purse') await playQuest(r.w, 'q_pips_echo', hooks, bagOk, (w) => (prog(w).quests.q_pips_echo?.step ?? 0) >= 2);
      await quest(r, id);
    }
    expect(r.w.world.flags[`verse.${reg.verse}`], `${reg.id} gives the Verse of ${reg.verse}`).toBe(1);
    // At or past the questline's band (expansion plan §5): a player is never sent in under-levelled.
    expect(prog(r.w).level, `level after ${reg.id}`).toBeGreaterThanOrEqual(reg.band[0]);
    regionSecrets(r, reg.secret);
    mark(r, `${reg.id}'s questline`);
  }
  // The travellers' errands, and the Veilfalls' secrets.
  for (const id of pack('life')) await quest(r, id);
  regionSecrets(r, 'veilfalls');
  expect(statusOf(r.w, 'q_dream_secrets'), 'Dream Secrets').toBe('complete');
  expect(statusOf(r.w, 'q_ley_lines'), 'Ley Lines').toBe('complete');
  mark(r, 'the regions');
  await saveAndLoad(r, "Act Three's regions");

  // ---- Back to Pacha by the Waystone: the four trials ----
  holdsWeapon('at the trials');
  waystone(r, prog(r.w).lastShrine!);
  expect(player(r.w).tf.pos.x, 'the Waystone goes to the Glade').toBeGreaterThan(5000);
  await quest(r, 'q_pips_echo');
  await quest(r, 'q_lucid_hunts', { until: (w) => (prog(w).quests.q_lucid_hunts?.step ?? 0) >= 1 });
  const lands: string[] = ['glade', 'spellcourt'];
  for (const [i, t] of TRIALS.entries()) {
    const step = LEDGER[4 + i];
    const asks = TRIAL_RANK[t.verse];
    const had = masteryOf(prog(r.w)).rank;
    // Short of the rank: grind the lands already open, as a player would.
    const grind = had < asks ? await grindTo(r, asks, lands) : 0;
    expect(grind, `the grind before the Trial of ${t.verse} (the ledger's ${step.gate?.grind})`).toBeLessThanOrEqual((step.gate?.grind ?? 0) + 2);
    const trial = trialOf(t.verse);
    await quest(r, trial.quest, { started: async (x) => void (await clearCamps(x, [t.land])) });
    expect(r.w.world.flags[`gate:pacha_bridge_${t.verse}`], `the ${t.verse} bridge opens`).toBe(1);
    lands.push(t.land);
    buyTomes(r);
    mark(r, `Trial of ${t.verse}`, ledgerId(4 + i));
    await masteryTrials(r);
  }
  // The other two hunts, now the Library and the Heights are open.
  await quest(r, 'q_lucid_hunts');
  buyTomes(r);
  mark(r, 'Hunts: the Ink Tyrant and Spark of the Herd', ledgerId(8));
  await masteryTrials(r);

  // ---- The Unsung, at Mastery 6 ----
  expect(masteryOf(prog(r.w)).rank, 'Mastery on reaching the Heartwood').toBeGreaterThanOrEqual(HEARTWOOD_RANK);
  await quest(r, 'q_the_unsung');
  expect(r.w.world.flags['story.wizard_is_first_sproto']).toBe(1);
  await saveAndLoad(r, "Act Two's end (the Unsung)");

  // ---- The Last Verse: home by the Waystone ----
  waystone(r, PACHA_GLADE_SHRINE);
  await quest(r, 'q_last_verse');
  mark(r, 'The Unsung and the Last Verse', ledgerId(9));

  // ---- The side quests' ends ----
  waystone(r, prog(r.w).lastShrine!);
  await quest(r, 'q_lost_pages');
  buyTomes(r);
  await masteryTrials(r);
  mark(r, 'Side quests: Lost Pages, Ley Lines, Dream Secrets, Pip', ledgerId(10));
  // The Mastery Trials to rank 10: the end-game, by clearing camps.
  await grindTo(r, 10, ['library']);
  await masteryTrials(r);
  for (const n of RANKS) expect(statusOf(r.w, masteryTrial(n)), masteryTrial(n)).toBe('complete');
  buyTomes(r);
  // Fennel's two staffs, if the purse runs to them.
  const fennel = Object.keys(FENNEL_MERCHANTS.fennel.stock).filter((id) => (merchantPrice('fennel', id) ?? Infinity) <= prog(r.w).sprouts);
  expect(fennel.length, "the purse runs to one of Fennel's staffs").toBeGreaterThan(0);
  shop(r.w, 'fennel', 'fennel', fennel.slice(0, 1));
  expect(has(r.w, fennel[0]), `${fennel[0]} bought from Fennel`).toBe(true);
  wear(r.w, weapon);
  mark(r, 'Mastery 10, every Mastery Trial');

  // A gun class fought Pacha with its gun: its trigger is Arcane Bolt there (plan §6.3).
  if (classOf(cls).weapon === 'gun') expect(castKills.trigger ?? 0, `Pacha kills by the ${cls}'s trigger`).toBeGreaterThan(50);
  else expect(castKills.trigger ?? 0, 'no trigger kills for a staff class').toBe(0);
  r.marks.push(`kills by spell or trigger: ${JSON.stringify(castKills)}`);

  // Every quest in the game is done.
  for (const id of Object.keys(QUESTS)) expect(statusOf(r.w, id), id).toBe('complete');
  return r;
}
