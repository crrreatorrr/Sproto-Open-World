import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ClassId } from '../../src/content/classes';
import { DIALOGUE, type DialogueChoice, type DialogueGraph } from '../../src/content/dialogue';
import { NPCS } from '../../src/content/npcs';
import { GIFTS } from '../../src/content/packs/pacha/gifts';
import { HEARTWOOD_RANK, TRIAL_RANK } from '../../src/content/packs/pacha/quests';
import { PACHA_GLADE_SHRINE, type PachaVerse } from '../../src/content/packs/pacha/region';
import { HEART_SOCKETS, HUNTS, bridgeKnot, trialObjects, trialOf } from '../../src/content/packs/pacha/trials';
import { WIZARD } from '../../src/content/packs/pacha/wizard';
import { cellColliders, decodeCellBin } from '../../src/content/world/codec';
import type { CellColliders, CellData, RegionManifest } from '../../src/content/world/format';
import { worldLevel } from '../../src/content/world/level';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';
import { BTN, idleInput, type UiAction } from '../../src/sim/commands';
import type { Entity, WorldState } from '../../src/sim/entity';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';
import { grantMasteryRank, masteryOf } from '../../src/sim/systems/mastery';
import { newProgress, questOffers, recompute } from '../../src/sim/systems/rpg';
import { prog, reach, rest, slay, standAt, standBy, statusOf, tick, use } from './quests-helpers';

/**
 * Act Two played on the baked Sproutvale and Pacha cells, by commands (implementation plan P5):
 * a Wizard takes the lessons, the Wizard's Gifts, the Lucid Hunts and a Mastery Trial; a Soldier,
 * whose gunfire is Arcane Bolt in Pacha, takes every trial, the Unsung and the epilogue. The trials
 * open at Mastery 2, 3, 4 and 5 and the Heartwood at 6. Walking is teleporting; the lesson and hunt
 * fights are finished with a Burn (their own tests cover them); the Soldier shoots the Wardens and
 * the Unsung down.
 */
const PUBLIC = path.resolve(__dirname, '../../public');

function loadBaked(region: string): { manifest: RegionManifest; cells: CellColliders[] } {
  const manifest = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'world', region, 'region.json'), 'utf8')) as RegionManifest;
  const cells = manifest.cells.map((c) => {
    const { heights } = decodeCellBin(fs.readFileSync(path.join(PUBLIC, c.bin)), manifest.heightRange);
    return cellColliders(JSON.parse(fs.readFileSync(path.join(PUBLIC, c.json), 'utf8')) as CellData, heights, manifest);
  });
  return { manifest, cells };
}

const sproutvale = loadBaked('sproutvale');
const pacha = loadBaked('pacha');

/** A world on the baked Sproutvale and Pacha with Act One done. */
async function world(cls: ClassId): Promise<SimWorld> {
  await initPhysics();
  const w = new SimWorld(worldLevel(sproutvale.manifest), 1);
  w.spawnPlayer(0, undefined, undefined, cls);
  const all = [...sproutvale.cells, ...pacha.cells];
  for (const c of all) w.loadCell(c);
  const pending = () => all.some((c) => !w.cellReady(c.cx, c.cz));
  for (let i = 0; i < 12000 && pending(); i++) w.tick(new Map([[0, idleInput(0)]]));
  if (pending()) throw new Error('baked cells never finished building');
  w.populateWorld(WORLD_CONTENT);
  for (let i = 0; i < 3; i++) w.tick(new Map([[0, idleInput(0)]]));
  prog(w).quests.q_deep_door = { status: 'complete', step: 1, progress: [] };
  return w;
}

const player = (w: SimWorld) => w.playerEntity(0)!;
const alive = (e: Entity) => e.combat?.action?.kind !== 'dead';
const has = (w: SimWorld, item: string) => (prog(w).inventory[item] ?? 0) > 0;
const offered = (w: SimWorld, quest: string) => questOffers(prog(w), w.world).some((o) => o.quest === quest);

function ui(w: SimWorld, actions: UiAction[]): void {
  const c = idleInput(player(w).tf.yaw);
  c.ui = actions;
  tick(w, c);
}

/** Put on a charm, once out of combat (a fight's tail keeps the gear locked for a while). */
function wear(w: SimWorld, item: string): void {
  for (let i = 0; i < 1200 && prog(w).equipment.charm !== item; i++) {
    if (i % 20 === 0) ui(w, [{ kind: 'equip', item }]);
    else tick(w);
  }
  expect(prog(w).equipment.charm).toBe(item);
}

/** Raise Mastery to `rank`, as spell kills and quests do. */
function masterTo(w: SimWorld, rank: number): void {
  if (masteryOf(prog(w)).rank < rank) grantMasteryRank({ events: [], world: w.world, recompute }, player(w), rank);
  expect(masteryOf(prog(w)).rank).toBeGreaterThanOrEqual(rank);
}

/** What a talk aims at: a quest to start, a fight to call up, or a node to reach. */
interface Goal {
  start?: string;
  spawn?: string;
  node?: string;
}
const fires = (c: DialogueChoice, g: Goal) =>
  !!c.do?.some((fx) => ('startQuest' in fx && fx.startQuest === g.start) || ('spawnUnique' in fx && fx.spawnUnique === g.spawn)) || (!!g.node && c.next === g.node);

/** How many steps from node `from` the goal is (ignoring conditions further on), or Infinity. */
function distance(graph: DialogueGraph, from: string, g: Goal): number {
  const seen = new Set<string>([from]);
  let ring = [from];
  for (let d = 0; ring.length; d++) {
    const next: string[] = [];
    for (const id of ring) {
      if (id === g.node) return d;
      const n = graph.nodes[id];
      for (const c of n.choices ?? []) if (fires(c, g)) return d + 1;
      for (const to of [n.next, ...(n.choices ?? []).map((c) => c.next)]) {
        if (to && !seen.has(to)) {
          seen.add(to);
          next.push(to);
        }
      }
    }
    ring = next;
  }
  return Infinity;
}

/** Talk to `npc`, steering through the menus towards `goal`, then out of the talk. */
function converse(w: SimWorld, npc: string, goal: Goal = {}): void {
  standBy(w, npc);
  const c = idleInput(player(w).tf.yaw);
  c.pressed = c.held = BTN.interact;
  tick(w, c);
  const graph = DIALOGUE[NPCS[npc].dialogue];
  let met = !goal.start && !goal.spawn && !goal.node;
  const seen = new Set<string>();
  for (let i = 0; i < 40 && prog(w).dialogue; i++) {
    const id = prog(w).dialogue!.node;
    seen.add(id);
    if (id === goal.node) met = true;
    const node = graph.nodes[id];
    const open = w.view().dialogueChoices(0).map((o) => ({ index: o.index, c: node.choices![o.index] }));
    let pick = 0;
    if (open.length) {
      const near = open.map((o) => ({ o, d: fires(o.c, goal) ? 0 : o.c.next ? distance(graph, o.c.next, goal) + 1 : Infinity }));
      const best = near.reduce((a, b) => (b.d < a.d ? b : a));
      const toward = met || best.d === Infinity ? undefined : best.o;
      // Away from the goal: a choice that ends the talk, else one that does nothing and goes somewhere new.
      const away =
        open.find((o) => !o.c.next && !o.c.do) ??
        open.find((o) => !o.c.do && !!o.c.next && !seen.has(o.c.next)) ??
        open.find((o) => !!o.c.next && !seen.has(o.c.next)) ??
        open[0];
      if (toward && fires(toward.c, goal)) met = true;
      pick = (toward ?? away).index;
    }
    ui(w, [{ kind: 'dialogueChoose', choice: pick }]);
  }
  if (prog(w).dialogue) throw new Error(`the talk with ${npc} never ends (at ${prog(w).dialogue!.node})`);
  if (prog(w).shop) ui(w, [{ kind: 'closeMenu' }]);
  if (!met) throw new Error(`talking to ${npc} never got to ${JSON.stringify(goal)}`);
}

/** The called-up enemy of this def, once it has come onstage. */
function summoned(w: SimWorld, def: string): Entity {
  for (let i = 0; i < 3; i++) tick(w);
  const e = w.entities.find((x) => x.brain?.def === def && !x.brain.held && alive(x));
  if (!e) throw new Error(`${def} never came`);
  return e;
}

/** Walk over everything lying on the ground. */
function pickUp(w: SimWorld): void {
  for (const pk of w.entities.filter((x) => x.pickup)) {
    w.teleportPlayer(0, { ...pk.tf.pos });
    tick(w);
  }
}

/**
 * Shoot `e` down with the Soldier's gun (in Pacha, Arcane Bolt), from 6 m. Its health is cut first so
 * the run stays short: what it proves is that the trigger hurts a warded boss, not how long it takes.
 */
function shoot(w: SimWorld, e: Entity): number {
  const p = player(w);
  e.vitals!.hp = Math.min(e.vitals!.hp, 240);
  let hits = 0;
  for (let i = 0; i < 4000 && alive(e); i++) {
    if (i % 30 === 0 || Math.hypot(e.tf.pos.x - p.tf.pos.x, e.tf.pos.z - p.tf.pos.z) > 12) {
      const a = (i / 30) * 0.7;
      standAt(w, e.tf.pos.x + Math.sin(a) * 6, e.tf.pos.z + Math.cos(a) * 6);
    }
    p.vitals!.mana = p.vitals!.manaMax;
    p.tf.yaw = p.tf.prevYaw = Math.atan2(e.tf.pos.x - p.tf.pos.x, e.tf.pos.z - p.tf.pos.z);
    const c = idleInput(p.tf.yaw);
    c.held = BTN.light;
    if (i % 2 === 0) c.pressed = BTN.light;
    hits += tick(w, c).filter((ev) => ev.type === 'hit' && ev.target === e.id).length;
  }
  if (alive(e)) throw new Error(`could not shoot down ${e.brain?.def} (${e.vitals?.hp} hp left after ${hits} hits)`);
  for (let i = 0; i < 3; i++) tick(w);
  pickUp(w);
  return hits;
}

/** One trial, start to finish, with the Soldier's gun. */
function trial(w: SimWorld, verse: PachaVerse): void {
  const t = trialOf(verse);
  masterTo(w, TRIAL_RANK[verse]);
  expect(offered(w, t.quest), `${t.quest} at Mastery ${TRIAL_RANK[verse]}`).toBe(true);
  converse(w, WIZARD, { start: t.quest });
  expect(statusOf(w, t.quest)).toBe('active');
  expect(w.world.flags[`gate:pacha_wall_${verse}`], 'its land opens').toBe(1);
  reach(w, ({ embers: 'pacha_emberbloom_fields', frost: 'pacha_rimepetal_mire', storms: 'pacha_stormthistle_heights', bells: 'pacha_moonlit_library' } as const)[verse]);
  // The Warden waits offstage until the three objects are done.
  expect(w.entities.some((e) => e.brain?.def === t.warden && !e.brain.held), `${t.warden} offstage`).toBe(false);
  for (const id of trialObjects(t)) use(w, id);
  expect(prog(w).quests[t.quest].step).toBe(2);
  const hits = shoot(w, summoned(w, t.warden));
  expect(hits, `${t.warden} hit`).toBeGreaterThan(0);
  expect(has(w, t.heart), t.heart).toBe(true);
  use(w, bridgeKnot(verse));
  expect(statusOf(w, t.quest), t.quest).toBe('complete');
  expect(w.world.flags[`gate:pacha_bridge_${verse}`], 'its root bridge opens').toBe(1);
}

describe('Act Two in Pacha (P5a)', () => {
  it('the trials open at Mastery 2, 3, 4 and 5, each once its verse is home; the Heartwood at 6 with the four Hearts', () => {
    const p = newProgress([], 'soldier');
    p.quests.q_ropes_of_magic = { status: 'complete', step: 6, progress: [] };
    const world: WorldState = { flags: {}, openedChests: [], killedUniques: [] };
    const trials = (): string[] => questOffers(p, world).map((o) => o.quest).filter((q) => q.startsWith('q_trial_')).sort();
    const rankTo = (n: number) => {
      for (let k = 2; k <= n; k++) world.flags[`mastery.${k}`] = 1;
    };
    // Mastery 5, but no verse home yet: nothing.
    rankTo(5);
    expect(trials()).toEqual([]);
    for (const v of ['embers', 'frost', 'storms', 'bells']) world.flags[`verse.${v}`] = 1;
    for (const k of [2, 3, 4, 5]) delete world.flags[`mastery.${k}`];
    expect(trials()).toEqual([]);
    const opened: string[] = [];
    for (const [verse, n] of Object.entries(TRIAL_RANK).sort((a, b) => a[1] - b[1])) {
      rankTo(n);
      opened.push(`q_trial_${verse}`);
      expect(trials(), `at Mastery ${n}`).toEqual([...opened].sort());
    }
    // The Heartwood: the four Hearts and Mastery 6.
    const unsung = () => questOffers(p, world).some((o) => o.quest === 'q_the_unsung');
    expect(unsung()).toBe(false);
    for (const s of HEART_SOCKETS) p.inventory[s.heart] = 1;
    expect(unsung(), 'Mastery 5').toBe(false);
    rankTo(HEARTWOOD_RANK);
    expect(unsung(), 'Mastery 6').toBe(true);
    delete p.inventory[HEART_SOCKETS[0].heart];
    expect(unsung(), 'three Hearts').toBe(false);
  });

  it('a Wizard: Waking in Pacha, the lessons, the Wizard\'s Gifts, the Lucid Hunts and a Mastery Trial', async () => {
    const w = await world('wizard');

    // 1. Waking in Pacha.
    expect(offered(w, 'q_waking_in_pacha')).toBe(true);
    converse(w, WIZARD, { node: 'w1_welcome' });
    expect(prog(w).quests.q_waking_in_pacha.step).toBe(1);
    rest(w, PACHA_GLADE_SHRINE);
    expect(statusOf(w, 'q_waking_in_pacha')).toBe('complete');

    // 2. The Ropes of Magic: five Constructs called up one at a time, each for its sigil.
    converse(w, WIZARD, { start: 'q_ropes_of_magic' });
    for (const lesson of ['light', 'embers', 'frost', 'storms', 'weaving']) {
      converse(w, WIZARD, { spawn: `sigil_${lesson}` });
      slay(w, summoned(w, `sigil_construct_${lesson}`));
      expect(has(w, `itm_sigil_${lesson}`), lesson).toBe(true);
    }
    converse(w, WIZARD, { node: 'ropes_done' });
    expect(statusOf(w, 'q_ropes_of_magic')).toBe('complete');
    expect(has(w, 'itm_staff_glowcap')).toBe(true);
    expect(masteryOf(prog(w)).rank).toBe(2);
    expect(w.world.flags['mastery.2']).toBe(1);

    // 3. The Wizard's Gifts: the Eye, the wall it shows, the Grove's cache, a Ley Stone in Sproutvale.
    converse(w, WIZARD, { start: 'q_wizards_gifts' });
    expect(has(w, 'charm_seers_eye')).toBe(true);
    expect(prog(w).quests.q_wizards_gifts.step).toBe(1);
    wear(w, 'charm_seers_eye');
    use(w, GIFTS.wall);
    use(w, GIFTS.groveCache);
    expect(has(w, 'ley_compass') && has(w, 'waystone')).toBe(true);
    use(w, GIFTS.ley);
    use(w, GIFTS.leyCache);
    converse(w, WIZARD, { node: 'g_done' });
    expect(statusOf(w, 'q_wizards_gifts')).toBe('complete');
    expect(has(w, 'starlit_map')).toBe(true);

    // Lucid Hunts: the Library and the Heights hunts wait for their land's wall.
    converse(w, WIZARD, { start: 'q_lucid_hunts' });
    w.world.flags['gate:pacha_wall_bells'] = 1;
    w.world.flags['gate:pacha_wall_storms'] = 1;
    for (const [i, h] of HUNTS.entries()) {
      converse(w, WIZARD, { spawn: h.call });
      slay(w, summoned(w, h.def));
      expect(has(w, h.trophy), h.trophy).toBe(true);
      converse(w, WIZARD, { node: `h${i + 1}_done` });
      expect(has(w, h.trophy), `${h.trophy} handed over`).toBe(false);
    }
    expect(statusOf(w, 'q_lucid_hunts')).toBe('complete');

    // Mastery Trial: Rank 3, once Mastery 3 is reached (the hunts may have got there already).
    if (masteryOf(prog(w)).rank < 3) expect(offered(w, 'q_mastery_trial_3')).toBe(false);
    masterTo(w, 3);
    expect(offered(w, 'q_mastery_trial_3')).toBe(true);
    const before = masteryOf(prog(w)).xp;
    converse(w, WIZARD, { start: 'q_mastery_trial_3' });
    slay(w, summoned(w, 'rank_construct_3'));
    expect(statusOf(w, 'q_mastery_trial_3')).toBe('complete');
    expect(masteryOf(prog(w)).xp).toBeGreaterThan(before);
    w.dispose();
  }, 600_000);

  it('the Soldier can finish every trial: the four lands at Mastery 2 to 5, the Heartwood at 6, and the epilogue', async () => {
    const w = await world('soldier');
    for (const q of ['q_waking_in_pacha', 'q_ropes_of_magic']) prog(w).quests[q] = { status: 'complete', step: 9, progress: [] };
    for (const v of ['embers', 'frost', 'storms', 'bells']) w.world.flags[`verse.${v}`] = 1;
    // The Soldier's gun, not a staff, with no spells of its own: every hit is gunfire.
    expect(prog(w).equipment.staff?.startsWith('gun_')).toBe(true);
    prog(w).loadout = [null, null, null, null];

    for (const verse of ['embers', 'frost', 'storms', 'bells'] as const) {
      trial(w, verse);
      await new Promise<void>((resolve) => setImmediate(resolve));
    }

    // The Heartwood, at Mastery 6 (the trials' spell kills may have got there already).
    masterTo(w, HEARTWOOD_RANK);
    expect(offered(w, 'q_the_unsung')).toBe(true);
    converse(w, WIZARD, { start: 'q_the_unsung' });
    reach(w, 'pacha_heartwood');
    for (const s of HEART_SOCKETS) use(w, s.id);
    expect(prog(w).quests.q_the_unsung.step).toBe(2);
    expect(summoned(w, 'nightmare_sprout')).toBeDefined();
    shoot(w, summoned(w, 'unsung'));
    expect(has(w, 'itm_last_verse')).toBe(true);
    converse(w, WIZARD, { node: 'unsung_done' });
    expect(statusOf(w, 'q_the_unsung')).toBe('complete');
    expect(w.world.flags['story.wizard_is_first_sproto']).toBe(1);
    expect(has(w, 'itm_staff_heartwood')).toBe(true);

    // The Last Verse: home to Elder Pepe, then Granny Nod.
    expect(offered(w, 'q_last_verse')).toBe(true);
    converse(w, 'elder_pepe', { node: 'lv_sing' });
    expect(prog(w).quests.q_last_verse.step).toBe(1);
    converse(w, 'granny_nod', { node: 'lv_page' });
    expect(statusOf(w, 'q_last_verse')).toBe('complete');
    w.dispose();
  }, 600_000);
});
