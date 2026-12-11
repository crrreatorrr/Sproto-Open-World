import fs from 'node:fs';
import path from 'node:path';
import type { ClassId } from '../../src/content/classes';
import { DIALOGUE, type DialogueChoice, type DialogueGraph } from '../../src/content/dialogue';
import { ENEMIES } from '../../src/content/enemies';
import { INVENTORY_CAP } from '../../src/content/items';
import { DROPS } from '../../src/content/loot';
import { NPCS } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import { QUESTS, type Objective } from '../../src/content/quests';
import { cellColliders, decodeCellBin } from '../../src/content/world/codec';
import { cellOf, type CellColliders, type CellData, type RegionManifest } from '../../src/content/world/format';
import { worldLevel } from '../../src/content/world/level';
import { REGIONS, regionAt } from '../../src/content/world/regions';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';
import { zoneAt } from '../../src/content/world/zones';
import type { SaveFile } from '../../src/save/schema';
import { BTN, idleInput, type InputCommand, type UiAction } from '../../src/sim/commands';
import type { Entity, Progress } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';

/**
 * The whole-game playthrough's hands (tests/sim/playthrough.test.ts): one world played by commands,
 * from a new game to the end of the Pacha story, on the real baked terrain of every region.
 *
 * Unlike `quests-helpers.ts`, which builds Sproutvale and the Rootdeep up front, this world loads a
 * region's cells as the player arrives in them (the 3 × 3 round each place stood on, as the game
 * streams them), so the run can go everywhere without building all 1,168 cells.
 *
 * What stands in for the player's thumbs:
 * - **Walking** is teleporting (and the Waystone and shrine fast travel, which are the game's own).
 * - **Talking** goes through the dialogue menus by choice index, steering towards a goal (a quest to
 *   start, a fight to call up, a node to reach) and otherwise out of the talk.
 * - **Fights** are not what this proves (each has its own tests): a foe's health is cut to 1 and the
 *   blow that fells it is a real one. In Pacha that is a spell (Arcane Bolt, or the Soldier's trigger,
 *   which is Arcane Bolt there), so Mastery is earned the way a player earns it. Outside Pacha, and for
 *   the foes only one answer hurts (the Sigil and Rank Constructs), a Burn in the player's name.
 *   The player is healed every tick.
 * - **Feats** (a parry, a perfect dodge) are done for real, timed off the foe's wind-up.
 */
const PUBLIC = path.resolve(__dirname, '../../public');

// ---------------------------------------------------------------------------------------------
// The world, loaded as it is walked
// ---------------------------------------------------------------------------------------------

interface CellRef {
  manifest: RegionManifest;
  entry: RegionManifest['cells'][number];
}
const manifests = new Map<string, RegionManifest>();
const cellIndex = new Map<string, CellRef>();
for (const r of REGIONS) {
  const m = JSON.parse(fs.readFileSync(path.join(PUBLIC, r.manifest), 'utf8')) as RegionManifest;
  manifests.set(r.id, m);
  for (const c of m.cells) cellIndex.set(`${c.cx},${c.cz}`, { manifest: m, entry: c });
}
const built = new Map<string, CellColliders>();
function colliders(key: string): CellColliders | null {
  const ref = cellIndex.get(key);
  if (!ref) return null;
  let c = built.get(key);
  if (!c) {
    const { heights } = decodeCellBin(fs.readFileSync(path.join(PUBLIC, ref.entry.bin)), ref.manifest.heightRange);
    c = cellColliders(JSON.parse(fs.readFileSync(path.join(PUBLIC, ref.entry.json), 'utf8')) as CellData, heights, ref.manifest);
    built.set(key, c);
  }
  return c;
}

/** The cells each world has asked for, so a reload can ask for them again. */
const asked = new WeakMap<SimWorld, Set<string>>();

/** Make sure the cells within `r` of (x, z) are built, ticking the world until they are. */
export function ensure(w: SimWorld, x: number, z: number, r = 1): void {
  const [cx, cz] = cellOf(x, z);
  const want: string[] = [];
  const set = asked.get(w)!;
  for (let dz = -r; dz <= r; dz++) {
    for (let dx = -r; dx <= r; dx++) {
      const key = `${cx + dx},${cz + dz}`;
      const c = colliders(key);
      if (!c) continue;
      want.push(key);
      if (!set.has(key)) {
        set.add(key);
        w.loadCell(c);
      }
    }
  }
  const pending = () => want.some((k) => {
    const [a, b] = k.split(',').map(Number);
    return !w.cellReady(a, b);
  });
  for (let i = 0; i < 6000 && pending(); i++) tick(w);
  if (pending()) throw new Error(`cells round ${x}, ${z} never finished building`);
}

/** A new game of `cls` on the baked world (Sproutvale's cells built, the rest as they are walked). */
export async function newGame(cls: ClassId, seed = 1, save?: SaveFile, cells?: Iterable<string>): Promise<SimWorld> {
  await initPhysics();
  const w = new SimWorld(worldLevel(manifests.get('sproutvale')!), seed);
  asked.set(w, new Set());
  w.spawnPlayer(0, undefined, undefined, cls);
  const start = [...(cells ?? [])];
  for (const c of manifests.get('sproutvale')!.cells) start.push(`${c.cx},${c.cz}`);
  for (const key of start) {
    const c = colliders(key);
    if (!c || asked.get(w)!.has(key)) continue;
    asked.get(w)!.add(key);
    w.loadCell(c);
  }
  const pending = () => [...asked.get(w)!].some((k) => {
    const [a, b] = k.split(',').map(Number);
    return !w.cellReady(a, b);
  });
  for (let i = 0; i < 40_000 && pending(); i++) w.tick(new Map([[0, idleInput(0)]]));
  if (pending()) throw new Error('baked cells never finished building');
  w.populateWorld(WORLD_CONTENT);
  if (save) w.applySave(save);
  for (let i = 0; i < 3; i++) tick(w);
  const p = player(w).tf.pos;
  ensure(w, p.x, p.z);
  return w;
}

/** The save the game would write now. */
export const saveOf = (w: SimWorld): SaveFile =>
  JSON.parse(JSON.stringify(w.toSave({ savedAt: 'playthrough', build: 'test', region: regionAt(player(w).tf.pos.x, player(w).tf.pos.z).id }))) as SaveFile;

/**
 * Close the tab and come back: save, throw the world away, and load the save into a new one (with the
 * same cells built). Returns the new world and the save it was loaded from.
 */
export async function reload(w: SimWorld, cls: ClassId, seed: number): Promise<{ w: SimWorld; save: SaveFile }> {
  const save = saveOf(w);
  const cells = [...asked.get(w)!];
  w.dispose();
  return { w: await newGame(cls, seed, save, cells), save };
}

// ---------------------------------------------------------------------------------------------
// Ticking and reading
// ---------------------------------------------------------------------------------------------

export const player = (w: SimWorld): Entity => w.playerEntity(0)!;
export const prog = (w: SimWorld): Progress => player(w).progress!;
export const statusOf = (w: SimWorld, q: string) => prog(w).quests[q]?.status;
export const has = (w: SimWorld, item: string) => (prog(w).inventory[item] ?? 0) > 0;
export const alive = (e: Entity) => e.combat?.action?.kind !== 'dead';
/** Kinds of thing in the bags. */
export const bagKinds = (w: SimWorld) => Object.values(prog(w).inventory).filter((n) => n > 0).length;
export { INVENTORY_CAP };

/** Everything the run saw happen, for the assertions that look back. */
export const log: SimEvent[] = [];

/** One tick, with the player kept healthy: the run is about the story, not the fights. */
export function tick(w: SimWorld, c: InputCommand = idleInput(player(w)?.tf.yaw ?? 0)): SimEvent[] {
  w.tick(new Map([[0, c]]));
  const p = player(w);
  p.vitals!.hp = p.vitals!.hpMax;
  p.vitals!.stamina = p.vitals!.staminaMax;
  for (const e of w.events) if (e.type === 'questComplete' || e.type === 'questStep' || e.type === 'refused' || e.type === 'masteryRank' || e.type === 'levelUp') log.push(e);
  return w.events;
}

export function ui(w: SimWorld, actions: UiAction[]): SimEvent[] {
  const c = idleInput(player(w).tf.yaw);
  c.ui = actions;
  return tick(w, c);
}

function press(w: SimWorld, buttons: number, held = buttons): SimEvent[] {
  const c = idleInput(player(w).tf.yaw);
  c.pressed = buttons;
  c.held = held;
  return tick(w, c);
}

/** Give the event loop a turn: a long run otherwise holds the worker past the runner's own timeouts. */
export const breathe = () => new Promise<void>((resolve) => setImmediate(resolve));

// ---------------------------------------------------------------------------------------------
// Getting about
// ---------------------------------------------------------------------------------------------

function groundAt(w: SimWorld, x: number, z: number, from = 1000): number | null {
  return w.physics.raycast({ x, y: from, z }, { x: 0, y: -1, z: 0 }, from + 200)?.point.y ?? null;
}

/** Stand on the ground at (x, z) (the highest floor there, a dream's stairs included). */
export function standAt(w: SimWorld, x: number, z: number, from?: number): void {
  ensure(w, x, z);
  // Below a given height first (under a dream's stairs or a cave's roof), else the highest floor.
  const y = groundAt(w, x, z, from) ?? groundAt(w, x, z);
  if (y === null) throw new Error(`no ground at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  w.teleportPlayer(0, { x, y: y + 0.05, z });
}

const face = (w: SimWorld, at: { x: number; z: number }) => {
  const p = player(w);
  p.tf.yaw = p.tf.prevYaw = Math.atan2(at.x - p.tf.pos.x, at.z - p.tf.pos.z);
};

/** Where a thing is, NPCs and foes included. */
export function where(w: SimWorld, id: string): { x: number; y: number; z: number } {
  // A resident walks its route: where it is now, not where it was placed.
  const npc = w.entities.find((e) => e.npc?.id === id);
  if (npc) return { ...npc.tf.pos };
  const at = w.locate(id);
  if (at) return at;
  throw new Error(`nothing called ${id}`);
}

/** Walk up to a thing and face it, somewhere it can be used from. */
export function standBy(w: SimWorld, id: string): void {
  const at = where(w, id);
  ensure(w, at.x, at.z);
  // A thing's own y is the floor it stands on: the stairs and the cave count.
  // First the floor at the thing's own height, then the highest floor round it (a tower's top).
  for (const [r, top] of [1.6, 2, 2.4, 1.2, 2.8].flatMap((r) => [[r, false], [r, true]] as const)) {
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r;
      const y = groundAt(w, x, z, top ? undefined : at.y + 3);
      if (y === null || (!top && Math.abs(y - at.y) > 3)) continue;
      w.teleportPlayer(0, { x, y: y + 0.05, z });
      face(w, at);
      tick(w);
      face(w, at);
      if (w.view().interactTarget(0)?.id === id) return;
    }
  }
  throw new Error(`${id} can't be used from anywhere around it (at ${at.x.toFixed(1)}, ${at.y.toFixed(1)}, ${at.z.toFixed(1)})`);
}

/** Press interact at a thing. */
export function use(w: SimWorld, id: string): SimEvent[] {
  standBy(w, id);
  return press(w, BTN.interact);
}

/** Step into a trigger volume (from outside it: a volume counts on the way in). */
export function reach(w: SimWorld, trigger: string): SimEvent[] {
  const at = where(w, trigger);
  // Out first, somewhere with ground under it, 40 m off.
  const out = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [at.x + Math.sin(k * 0.785) * 40, at.z + Math.cos(k * 0.785) * 40]).find(([x, z]) => {
    ensure(w, x, z);
    return groundAt(w, x, z) !== null;
  });
  if (out) {
    standAt(w, out[0], out[1]);
    tick(w);
  }
  standAt(w, at.x, at.z, at.y + 40);
  return [...tick(w), ...tick(w)];
}

const isShrine = (w: SimWorld, id: string) => w.entities.find((e) => e.interactable?.id === id)?.interactable?.kind === 'shrine';

/** Open a shrine's menu, do these things there, and close it. */
export function atShrine(w: SimWorld, shrine: string, actions: UiAction[] = [{ kind: 'rest' }]): SimEvent[] {
  const out = use(w, shrine);
  if (prog(w).atShrine !== shrine) throw new Error(`the shrine ${shrine} did not open its menu`);
  for (const a of actions) out.push(...ui(w, [a]));
  if (prog(w).atShrine) out.push(...ui(w, [{ kind: 'closeMenu' }]));
  for (let i = 0; i < 3; i++) out.push(...tick(w));
  return out;
}

export const dreaming = (w: SimWorld) => w.view().dreaming;

/** The overworld shrine nearest (x, z) that a dreamer can sleep at. */
function nearestShrine(w: SimWorld, x: number, z: number): string {
  const shrines = w.entities.filter((e) => e.interactable?.kind === 'shrine' && regionAt(e.tf.pos.x, e.tf.pos.z).overworld);
  shrines.sort((a, b) => Math.hypot(a.tf.pos.x - x, a.tf.pos.z - z) - Math.hypot(b.tf.pos.x - x, b.tf.pos.z - z));
  if (!shrines.length) throw new Error('no shrine to sleep at');
  return shrines[0].interactable!.id;
}

/** Fall asleep at a shrine. */
export function sleepAt(w: SimWorld, shrine: string): SimEvent[] {
  if (dreaming(w)) wake(w);
  const out = atShrine(w, shrine, [{ kind: 'sleep' }]);
  if (!dreaming(w)) throw new Error(`could not fall asleep at ${shrine}: ${JSON.stringify(out.filter((e) => e.type === 'refused'))}`);
  return out;
}

/** Wake at the shrine slept at (its dream twin's menu). */
export function wake(w: SimWorld): SimEvent[] {
  if (!dreaming(w)) return [];
  const shrine = player(w).dream?.shrine ?? nearestShrine(w, player(w).tf.pos.x, player(w).tf.pos.z);
  const out = atShrine(w, shrine, [{ kind: 'wake' }]);
  if (dreaming(w)) throw new Error(`could not wake at ${shrine}`);
  return out;
}

/** A thing is on the other layer: sleep (at the nearest shrine) or wake to reach it. */
function onLayer(w: SimWorld, id: string): void {
  const e = w.entities.find((x) => x.interactable?.id === id || x.npc?.id === id);
  if (!e?.layer) return;
  if (e.layer === 'dream' && !dreaming(w)) sleepAt(w, nearestShrine(w, e.tf.pos.x, e.tf.pos.z));
  else if (e.layer === 'waking' && dreaming(w)) wake(w);
  for (const x of w.entities) {
    if (x.layer && dreaming(w) && x.kind === 'player' && x.dream) x.dream.lucidity = Math.max(x.dream.lucidity, 100);
  }
}

/** Keep a dream from running out while the run is busy in it (a short walk stands in for a teleport). */
export function steadyDream(w: SimWorld): void {
  const d = player(w).dream;
  if (d) d.lucidity = Math.max(d.lucidity, 100);
}

// ---------------------------------------------------------------------------------------------
// Talking
// ---------------------------------------------------------------------------------------------

/** What a talk aims at: a quest to start, a fight to call up, or a node to reach. */
export interface Goal {
  start?: string;
  spawn?: string;
  node?: string;
  /** A choice with this text (the first that starts with it). */
  text?: string;
}
const fires = (c: DialogueChoice, g: Goal) =>
  !!c.do?.some((fx) => ('startQuest' in fx && fx.startQuest === g.start) || ('spawnUnique' in fx && fx.spawnUnique === g.spawn)) ||
  (!!g.node && c.next === g.node) || (!!g.text && c.text.startsWith(g.text));

function distance(graph: DialogueGraph, from: string, g: Goal): number {
  const seen = new Set<string>([from]);
  let ring = [from];
  for (let d = 0; ring.length; d++) {
    const next: string[] = [];
    for (const id of ring) {
      if (id === g.node) return d;
      const n = graph.nodes[id];
      if (!n) continue;
      if (n.do?.some((fx) => ('startQuest' in fx && fx.startQuest === g.start) || ('spawnUnique' in fx && fx.spawnUnique === g.spawn))) return d;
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

const graphOf = (npc: string): DialogueGraph => DIALOGUE[NPCS[npc]?.dialogue ?? npc];

/**
 * Talk to `npc` (a character, or a reality check in a dream), steering through the menus towards
 * `goal`, then out of the talk. Returns the nodes heard. Throws if the goal was never met.
 */
export function converse(w: SimWorld, npc: string, goal: Goal = {}): string[] {
  onLayer(w, npc);
  standBy(w, npc);
  press(w, BTN.interact);
  const graph = graphOf(npc);
  const empty = !goal.start && !goal.spawn && !goal.node && !goal.text;
  let met = empty;
  const seen = new Set<string>();
  const heard: string[] = [];
  for (let i = 0; i < 60 && prog(w).dialogue; i++) {
    const id = prog(w).dialogue!.node;
    if (heard[heard.length - 1] !== id) heard.push(id);
    seen.add(id);
    if (id === goal.node) met = true;
    const node = graph.nodes[id];
    if (node.do?.some((fx) => ('startQuest' in fx && fx.startQuest === goal.start) || ('spawnUnique' in fx && fx.spawnUnique === goal.spawn))) met = true;
    const open = w.view().dialogueChoices(0).map((o) => ({ index: o.index, c: node.choices![o.index] }));
    let pick = 0;
    if (open.length) {
      const near = open.map((o) => ({ o, d: fires(o.c, goal) ? 0 : o.c.next ? distance(graph, o.c.next, goal) + 1 : Infinity }));
      const best = near.reduce((a, b) => (b.d < a.d ? b : a));
      const toward = met || best.d === Infinity ? undefined : best.o;
      // Away from the goal: never take on a quest or call up a fight that was not asked for.
      const harmless = open.filter((o) => !o.c.do?.some((fx) => 'startQuest' in fx || 'spawnUnique' in fx));
      const away =
        harmless.find((o) => !o.c.next && !o.c.do) ??
        harmless.find((o) => !o.c.do && !!o.c.next && !seen.has(o.c.next)) ??
        harmless.find((o) => !!o.c.next && !seen.has(o.c.next)) ??
        harmless.find((o) => !o.c.next) ??
        harmless[0] ??
        open[0];
      if (toward && fires(toward.c, goal)) met = true;
      pick = (toward ?? away).index;
    }
    ui(w, [{ kind: 'dialogueChoose', choice: pick }]);
  }
  if (prog(w).dialogue) throw new Error(`the talk with ${npc} never ends (at ${prog(w).dialogue!.node})`);
  if (prog(w).shop) ui(w, [{ kind: 'closeMenu' }]);
  if (!met) throw new Error(`talking to ${npc} never got to ${JSON.stringify(goal)} (heard ${heard.join(' → ')})`);
  return heard;
}

/** Open `npc`'s shop through their talk, buy these, and close it. */
export function shop(w: SimWorld, npc: string, merchant: string, items: string[]): SimEvent[] {
  onLayer(w, npc);
  const graph = graphOf(npc);
  const out: SimEvent[] = [];
  // A one-time line (a verse heard, a quest's news) can come first and end the talk: talk again.
  for (let talks = 0; talks < 4 && prog(w).shop !== merchant; talks++) {
  if (prog(w).dialogue) converse(w, npc);
  standBy(w, npc);
  press(w, BTN.interact);
  for (let i = 0; i < 30 && prog(w).dialogue && !prog(w).shop; i++) {
    const node = graph.nodes[prog(w).dialogue!.node];
    const open = w.view().dialogueChoices(0).map((o) => ({ index: o.index, c: node.choices![o.index] }));
    const opens = (c: DialogueChoice) => !!c.do?.some((fx) => 'openShop' in fx && fx.openShop === merchant);
    const toShop = (c: DialogueChoice) => {
      if (opens(c)) return 0;
      if (!c.next) return Infinity;
      // How far, by node, a node that opens this shop is.
      const seen = new Set([c.next]);
      let ring = [c.next];
      for (let d = 1; ring.length && d < 8; d++) {
        const nx: string[] = [];
        for (const id of ring) {
          const n = graph.nodes[id];
          if (n?.do?.some((fx) => 'openShop' in fx && fx.openShop === merchant) || n?.choices?.some(opens)) return d;
          for (const to of [n?.next, ...(n?.choices ?? []).map((x) => x.next)]) {
            if (to && !seen.has(to)) {
              seen.add(to);
              nx.push(to);
            }
          }
        }
        ring = nx;
      }
      return Infinity;
    };
    // Never a choice that takes on a quest or calls up a fight on the way.
    const harmless = open.filter((o) => !o.c.do?.some((fx) => 'startQuest' in fx || 'spawnUnique' in fx));
    const pick = harmless.length ? harmless.reduce((a, b) => (toShop(b.c) < toShop(a.c) ? b : a)) : undefined;
    out.push(...ui(w, [{ kind: 'dialogueChoose', choice: pick?.index ?? 0 }]));
  }
  }
  if (prog(w).shop !== merchant) throw new Error(`${npc}'s talk never opened the ${merchant} shop`);
  for (const item of items) out.push(...ui(w, [{ kind: 'buy', merchant, item }]));
  ui(w, [{ kind: 'closeMenu' }]);
  if (prog(w).dialogue) converse(w, npc);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Fights
// ---------------------------------------------------------------------------------------------

/** Walk over everything lying on the ground near (x, z). */
export function pickUp(w: SimWorld, near?: { x: number; z: number }): void {
  for (const pk of w.entities.filter((x) => x.pickup)) {
    if (near && Math.hypot(pk.tf.pos.x - near.x, pk.tf.pos.z - near.z) > 25) continue;
    w.teleportPlayer(0, { ...pk.tf.pos });
    tick(w);
  }
}

/** Finish `e` with a Burn in the player's name. */
export function burnKill(w: SimWorld, e: Entity): SimEvent[] {
  const p = player(w);
  standAt(w, e.tf.pos.x + 4, e.tf.pos.z + 4);
  const out: SimEvent[] = [];
  // A boss's entrance (its intro) can't be cut short: wait it out.
  for (let i = 0; i < 1200 && alive(e); i++) {
    if (e.boss?.state === 'intro') {
      out.push(...tick(w));
      continue;
    }
    e.vitals!.hp = Math.min(e.vitals!.hp, 0.001);
    e.statuses = { ...e.statuses, burn: { ticks: 10, perTick: 1, source: p.id } };
    out.push(...tick(w));
  }
  if (alive(e)) throw new Error(`could not finish ${e.brain?.def}: ${JSON.stringify({ hp: e.vitals?.hp, boss: e.boss, action: e.combat?.action, st: e.statuses, held: e.brain?.held, off: e.offLayer, pos: e.tf.pos })}`);
  return out;
}

const inPachaAt = (e: Entity) => zoneAt(e.tf.pos.x, e.tf.pos.z) === 'pacha';
const gunInHand = (w: SimWorld) => !!prog(w).equipment.staff?.startsWith('gun_') || !!prog(w).guns?.some((g) => g.uid === prog(w).equipment.staff);

/**
 * Fell `e` with a spell, as a player does: its health cut to 1, the player 3 m off and facing it.
 * In Pacha a gun's trigger is Arcane Bolt; elsewhere the cast is Spell 1. If the first answer does not
 * land (a Glass Moth turns a Bolt back), the next slots are tried.
 */
/** What felled things, by the button that cast the killing blow: `light` is a gun's trigger in Pacha. */
export const castKills: Record<string, number> = {};
const BUTTON: Record<number, string> = { [BTN.light]: 'trigger', [BTN.spell1]: 'spell1', [BTN.spell2]: 'spell2', [BTN.spell3]: 'spell3', [BTN.spell4]: 'spell4' };

export function spellKill(w: SimWorld, e: Entity): SimEvent[] {
  const p = player(w);
  const out: SimEvent[] = [];
  const buttons = inPachaAt(e) && gunInHand(w) ? [BTN.light, BTN.spell1, BTN.spell2, BTN.spell3, BTN.spell4] : [BTN.spell1, BTN.spell2, BTN.spell3, BTN.spell4];
  for (const b of buttons) {
    for (let i = 0; i < 240 && alive(e); i++) {
      if (i % 40 === 0 || Math.hypot(e.tf.pos.x - p.tf.pos.x, e.tf.pos.z - p.tf.pos.z) > 8) {
        const a = (i / 40) * 1.1;
        standAt(w, e.tf.pos.x + Math.sin(a) * 3, e.tf.pos.z + Math.cos(a) * 3);
      }
      e.vitals!.hp = Math.min(e.vitals!.hp, 1);
      p.vitals!.mana = p.vitals!.manaMax;
      face(w, e.tf.pos);
      const c = idleInput(p.tf.yaw);
      if (i % 2 === 0) c.pressed = b;
      c.held = b;
      out.push(...tick(w, c));
    }
    if (!alive(e)) {
      castKills[BUTTON[b]] = (castKills[BUTTON[b]] ?? 0) + 1;
      break;
    }
  }
  if (alive(e)) throw new Error(`no spell felled ${e.brain?.def}`);
  for (let i = 0; i < 3; i++) out.push(...tick(w));
  return out;
}

/** A foe only one rune's answer hurts: the lessons' and the Rank Constructs (their own tests fight them). */
const runeFoe = (def: string) => !!ENEMIES[def]?.runes || !!ENEMIES[def]?.sigil || def.startsWith('sigil_construct') || def.startsWith('rank_construct');

/** Fell `e` the way the run fells things (see the header), then take what it dropped. */
export function fell(w: SimWorld, e: Entity, opts: { leaveLoot?: boolean } = {}): SimEvent[] {
  const def = e.brain!.def;
  const where0 = { x: e.tf.pos.x, z: e.tf.pos.z };
  ensure(w, where0.x, where0.z);
  const spell = (inPachaAt(e) && !runeFoe(def)) || DROPS[def]?.items?.some((i) => i.when === 'spell');
  if (DROPS[def]?.items?.some((i) => i.when === 'stagger')) {
    e.combat!.action = { kind: 'stagger', t: 0, dur: 80, reason: 'broken' };
    e.brain!.wasStaggered = true;
  }
  const out = spell ? spellKill(w, e) : burnKill(w, e);
  for (let i = 0; i < 2; i++) out.push(...tick(w));
  if (!opts.leaveLoot) pickUp(w, where0);
  return out;
}

const matches = (e: Entity, tag: string) => {
  const def = ENEMIES[e.brain!.def];
  return !!def && (def.id === tag || !!def.tags?.includes(tag));
};

/** A living, present foe matching `tag` (nearest to `near`, if given), or undefined. */
export function foe(w: SimWorld, tag: string, near?: { x: number; z: number }, skip?: (e: Entity) => boolean): Entity | undefined {
  const found = w.entities.filter((e) => e.brain && alive(e) && matches(e, tag) && !e.brain.summoned && !e.brain.held && !e.offLayer && !skip?.(e));
  const at = near ?? player(w).tf.pos;
  found.sort((a, b) => Math.hypot(a.brain!.home.x - at.x, a.brain!.home.z - at.z) - Math.hypot(b.brain!.home.x - at.x, b.brain!.home.z - at.z));
  return found[0];
}

/** Wait a few ticks for a called-up foe to come onstage, and return it. */
export function summoned(w: SimWorld, def: string): Entity {
  for (let i = 0; i < 6; i++) tick(w);
  const e = foe(w, def);
  if (!e) throw new Error(`${def} never came`);
  ensure(w, e.tf.pos.x, e.tf.pos.z);
  return e;
}

/**
 * Do a feat against `against` (or the nearest foe that swings) until the quest's count is met: stand
 * in front of it and, as its swing winds up, dodge into it or raise the guard at the last moment.
 */
export function feat(w: SimWorld, kind: 'parry' | 'perfectDodge', against: string | undefined, quest: string, index: number, count: number): void {
  const p = player(w);
  const done = () => (prog(w).quests[quest]?.progress[index] ?? 0) >= count || prog(w).quests[quest]?.step !== stepAt;
  const stepAt = prog(w).quests[quest]?.step;
  let e = against ? foe(w, against) : foe(w, 'dummy_swing');
  if (!e) throw new Error(`no ${against ?? 'swinging dummy'} to practise on`);
  ensure(w, e.tf.pos.x, e.tf.pos.z);
  // A gun can't block (content/classes.ts): a gun class takes up its Sprout Staff for the drill.
  const weapon = prog(w).equipment.staff;
  if (gunInHand(w) && kind === 'parry') wield(w, 'staff_sproto');
  // Offsets from the hit frame to try: the window is a few ticks wide.
  const leads = kind === 'perfectDodge' ? [6, 5, 7, 4, 8] : [3, 2, 4, 1, 5];
  let tries = 0;
  for (let i = 0; i < 60_000 && !done(); i++) {
    if (!alive(e)) {
      e = against ? foe(w, against) : foe(w, 'dummy_swing');
      if (!e) {
        atShrine(w, nearestShrine(w, p.tf.pos.x, p.tf.pos.z));
        e = against ? foe(w, against) : foe(w, 'dummy_swing');
      }
      if (!e) throw new Error(`no ${against} left to practise on`);
    }
    // Keep it in front, a step and a half away, and never let the lesson's foe fall.
    const d = Math.hypot(e.tf.pos.x - p.tf.pos.x, e.tf.pos.z - p.tf.pos.z);
    if (d > 3.5 && !p.combat?.action) {
      const ex = e.tf.pos.x + Math.sin(e.tf.yaw) * 1.8, ez = e.tf.pos.z + Math.cos(e.tf.yaw) * 1.8;
      standAt(w, ex, ez);
    }
    e.vitals!.hp = e.vitals!.hpMax;
    face(w, e.tf.pos);
    const a = e.combat?.action;
    const c = idleInput(p.tf.yaw);
    if (a?.kind === 'attack') {
      const move = ENEMIES[e.brain!.def].moves.find((m) => m.id === a.move) ?? ENEMIES[e.brain!.def].moves[0];
      const lead = leads[Math.floor(tries / 3) % leads.length];
      const at = (move.windup ?? 0) - lead;
      if (kind === 'parry') {
        if (a.t >= at) c.held = BTN.block;
        if (a.t === at) c.pressed = BTN.block;
      } else if (a.t === at) {
        c.pressed = c.held = BTN.dodge;
        tries++;
      }
      if (kind === 'parry' && a.t === at) tries++;
    }
    tick(w, c);
  }
  if (!done()) throw new Error(`could not ${kind} ${against ?? 'the dummy'} ${count} times (${prog(w).quests[quest]?.progress[index]})`);
  if (prog(w).equipment.staff !== weapon) wield(w, weapon);
}

// ---------------------------------------------------------------------------------------------
// Gear
// ---------------------------------------------------------------------------------------------

/** Put on a charm or take up a weapon, once out of combat (a fight's tail keeps the gear locked a while). */
export function wear(w: SimWorld, item: string): void {
  const on = () => prog(w).equipment.charm === item || prog(w).equipment.staff === item || prog(w).equipment.robe === item;
  for (let i = 0; i < 300 && !on(); i++) {
    if (i % 20 === 0) ui(w, [{ kind: 'equip', item }]);
    else tick(w);
  }
  // Still in a fight: gear can always be changed at a shrine (expansion plan §1.1).
  if (!on()) {
    const p = player(w).tf.pos;
    atShrine(w, nearestShrine(w, p.x, p.z), [{ kind: 'equip', item }]);
  }
  if (!on()) throw new Error(`could not put on ${item}: ${JSON.stringify({ eq: prog(w).equipment, inv: prog(w).inventory[item], weapons: prog(w).weapons, refused: log.filter((e) => e.type === 'refused').slice(-3) })}`);
}

/** Take a weapon in hand (a staff for the parry drill, the gun again after). */
export function wield(w: SimWorld, item: string): void {
  wear(w, item);
}

// ---------------------------------------------------------------------------------------------
// Quests, played generically
// ---------------------------------------------------------------------------------------------

/** Where a quest's item comes from, read off the content: a chest, an object, or a foe's drop. */
export function sourceOf(item: string): { chests: string[]; objects: string[]; foes: string[] } {
  const chests = WORLD_CONTENT.chests.filter((c) => c.chest.items.some((i) => i.item === item)).map((c) => c.id);
  const objects = Object.values(OBJECTS).filter((o) => o.effects?.some((fx) => 'give' in fx && fx.give === item)).map((o) => o.id);
  const foes = Object.entries(DROPS).filter(([, t]) => t.items?.some((i) => i.item === item && (i.chance >= 1 || (i.otherwise ?? 0) >= 1 || i.when))).map(([d]) => d);
  // Not a roll: the Orchard Grunts carry the pumpkins on their heads (sim/systems/encounters.ts).
  if (CARRIED[item]) foes.push(CARRIED[item]);
  return { chests, objects, foes };
}

const CARRIED: Record<string, string> = { stolen_pumpkin: 'grunt_orchard' };

const target = (o: Objective) => (o.kind === 'kill' || o.kind === 'collect' || o.kind === 'feat' ? o.count : 1);

/** Hooks a story step can give the generic player: how to fight a quest's foes, where to find them. */
export interface Hooks {
  /** Called up by a talk (a lesson's Construct, a hunt): the goal to steer to before hunting `def`. */
  callUp?: (def: string) => { npc: string; goal: Goal } | undefined;
}

const used = (w: SimWorld, id: string) => !!w.entities.find((e) => e.interactable?.id === id)?.interactable?.used;

/** Do one objective of the quest's active step. */
export function doObjective(w: SimWorld, quest: string, i: number, o: Objective, hooks: Hooks = {}): void {
  switch (o.kind) {
    case 'talk':
      converse(w, o.npc, o.node ? { node: o.node } : {});
      return;
    case 'reach':
      onLayer(w, o.trigger);
      steadyDream(w);
      reach(w, o.trigger);
      return;
    case 'sleep':
      sleepAt(w, o.shrine);
      return;
    case 'interact':
      onLayer(w, o.object);
      steadyDream(w);
      if (isShrine(w, o.object)) atShrine(w, o.object);
      else use(w, o.object);
      return;
    case 'kill': {
      const e = foe(w, o.tag);
      if (!e) {
        atShrine(w, nearestShrine(w, player(w).tf.pos.x, player(w).tf.pos.z));
        const again = foe(w, o.tag);
        if (!again) throw new Error(`no ${o.tag} left to fell`);
        fell(w, again);
      } else fell(w, e);
      return;
    }
    case 'feat':
      if (o.feat !== 'parry' && o.feat !== 'perfectDodge') throw new Error(`no hands for the ${o.feat} feat`);
      feat(w, o.feat, o.against, quest, i, o.count);
      return;
    case 'collect': {
      if ((prog(w).inventory[o.item] ?? 0) >= o.count) {
        tick(w);
        return;
      }
      const src = sourceOf(o.item);
      const chest = src.chests.find((c) => !used(w, c));
      if (chest) {
        onLayer(w, chest);
        steadyDream(w);
        use(w, chest);
        return;
      }
      const obj = src.objects.find((c) => !used(w, c)) ?? src.objects[0];
      if (obj) {
        onLayer(w, obj);
        use(w, obj);
        return;
      }
      for (const def of src.foes) {
        const call = hooks.callUp?.(def);
        // A carried thing comes only from a carrier; a camp's once-only drop only from a camp that has not given it.
        const skip = (x: Entity) => (CARRIED[o.item] ? x.brain!.carry !== o.item : !!x.brain!.camp && (prog(w).dropsTaken ?? []).includes(`${x.brain!.camp}:${o.item}`));
        let e = foe(w, def, undefined, skip);
        if (!e && !call) {
          atShrine(w, nearestShrine(w, player(w).tf.pos.x, player(w).tf.pos.z));
          e = foe(w, def, undefined, skip);
        }
        if (!e && call) {
          converse(w, call.npc, call.goal);
          e = summoned(w, def);
        }
        if (!e) continue;
        onLayer(w, e.brain!.camp ?? '');
        if (e.layer === 'dream' && !dreaming(w)) sleepAt(w, nearestShrine(w, e.tf.pos.x, e.tf.pos.z));
        steadyDream(w);
        fell(w, e);
        return;
      }
      throw new Error(`nowhere to get ${o.item} (${JSON.stringify(src)})`);
    }
  }
}

/**
 * Play a started quest to its end, an objective at a time. `check` runs after each thing done (the
 * bag's cap, mostly). Throws, naming the step, if the quest stops moving: a softlock.
 */
export async function playQuest(w: SimWorld, id: string, hooks: Hooks = {}, check?: (w: SimWorld) => void, until?: (w: SimWorld) => boolean): Promise<void> {
  const def = QUESTS[id];
  let last = '';
  let still = 0;
  for (let guard = 0; guard < 300 && statusOf(w, id) === 'active' && !until?.(w); guard++) {
    const q = prog(w).quests[id];
    const objectives = def.steps[q.step].objectives;
    const i = objectives.findIndex((o, k) => q.progress[k] < target(o));
    const now = `${q.step}:${q.progress.join(',')}`;
    still = now === last ? still + 1 : 0;
    last = now;
    if (still > 6) throw new Error(`${id} is stuck at step ${q.step} (${def.steps[q.step].id}): ${JSON.stringify(objectives[i])} never counts`);
    if (i < 0) tick(w);
    else doObjective(w, id, i, objectives[i], hooks);
    steadyDream(w);
    check?.(w);
    await breathe();
  }
  if (until?.(w)) return;
  if (statusOf(w, id) !== 'complete') throw new Error(`${id} stuck at step ${prog(w).quests[id]?.step} (${def.steps[prog(w).quests[id]?.step ?? 0]?.id})`);
}
