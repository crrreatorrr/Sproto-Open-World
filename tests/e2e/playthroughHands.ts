/**
 * The gamepad-only playthrough's hands and story, run inside the page (tests/e2e/playthrough.mjs
 * imports this module through Vite once the game is playing). It plays the same arc as the sim
 * playthrough (tests/sim/playthroughStory.ts), but every talk, menu, shop, shrine, spell and fast
 * travel goes through the simulated pad (`window.__pad`, installed by playthrough.mjs before the
 * page loads), and the game's own frame loop runs the sim.
 *
 * What stands in for the player's thumbs, and why each is allowed (none of them opens a gate):
 * - **Walking is teleporting** (`__qa.teleport`, as every e2e script does). Where the thing stands
 *   on a floor the terrain's height does not know (a tower's top, a dream's stairs, a cave), the
 *   player is set down on that floor with the same placement `__qa.teleport` uses, and turned to
 *   face what they walked up to.
 * - **The player is kept healthy** every frame (the existing scripts use god mode for this; god mode
 *   would also open every shrine to the Brick Phone and stop the saves this run reloads from).
 * - **A foe's health is cut to 1 and the mana topped up** before the real pad blow that fells it
 *   (as tests/e2e/pacha.mjs does). Mastery comes from those spell kills, as a player earns it.
 * - **A Sigil or Rank Construct** (each is immune to all but one answer, and the sigil and rank
 *   tests fight them) is finished with a Burn in the player's name, as the sim playthrough does: the
 *   quest still counts a real kill. A drop that needs a stagger gets its foe staggered first.
 * - **Feats** (a parry, a perfect dodge) are written into the quest's progress, as
 *   tests/e2e/maple.mjs and bellmere.mjs do: frame-timed blocks are not what a pad run proves, and
 *   the sim playthrough does them for real.
 * - **A dream's lucidity is held up** while the run is busy in it (a walk there is a teleport).
 */
import { STAFF_TO_GUN, classOf } from '../../src/content/classes';
import { DIALOGUE, type DialogueChoice, type DialogueGraph } from '../../src/content/dialogue';
import { ENEMIES } from '../../src/content/enemies';
import { INVENTORY_CAP, TRAVEL_DEVICE } from '../../src/content/items';
import { DROPS, merchantPrice } from '../../src/content/loot';
import { NPCS } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import { LENS_PREVIEW_FLAG } from '../../src/content/packs/encounterTune';
import { EXPANSION_PACKS } from '../../src/content/packs/expansion';
import { DREAMGATE_GLADE } from '../../src/content/packs/rootdeep';
import { PACHA_CREATURE_CAMPS } from '../../src/content/packs/pacha/creatures';
import { FENNEL_MERCHANTS } from '../../src/content/packs/pacha/fennel';
import { HEARTWOOD_RANK, TRIAL_RANK } from '../../src/content/packs/pacha/quests';
import { RANKS, masteryTrial } from '../../src/content/packs/pacha/ranks';
import { PACHA_GLADE_SHRINE, type PachaVerse } from '../../src/content/packs/pacha/region';
import { DREAM_SECRETS, LEY_SITES, dreamCacheId, type SecretRegion } from '../../src/content/packs/pacha/secrets';
import { GRAND_WIZARD, PACHA_TOMES } from '../../src/content/packs/pacha/shop';
import { HUNTS, trialOf } from '../../src/content/packs/pacha/trials';
import { WIZARD } from '../../src/content/packs/pacha/wizard';
import { LEVEL_CAP } from '../../src/content/progression';
import { QUESTS, type Objective } from '../../src/content/quests';
import { isKeepsake } from '../../src/content/relics';
import { regionAt } from '../../src/content/world/regions';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';
import { zoneAt } from '../../src/content/world/zones';
import type { Entity, Progress } from '../../src/sim/entity';
import { masteryOf } from '../../src/sim/systems/mastery';
import { questOffers } from '../../src/sim/systems/rpg';
import type { SimWorld } from '../../src/sim/SimWorld';

// ---------------------------------------------------------------------------------------------
// The page, the app and the pad
// ---------------------------------------------------------------------------------------------

/** The parts of App this run reads (some are private in TypeScript; they are there at run time). */
interface AppLike {
  sim: SimWorld;
  state: string;
  groundWait: boolean;
  pendingDrop: unknown;
  nav: { top: { el: HTMLElement } | null; focused(): HTMLElement | undefined; items(): HTMLElement[] };
  rig: { yaw: number };
  rpgMenus: { typing: boolean };
  gameMenu: { tab: string };
  saves: number;
  placePlayer(x: number, y: number, z: number): void;
}
interface PageHooks {
  __qa: { app: AppLike; teleport(x: number, z: number): boolean };
  __pad: { set(name: string, down: boolean): void; axis(i: number, v: number): void };
  __playWell?: boolean;
  __playDebug?: boolean;
}
const W = window as unknown as PageHooks;
const app = () => W.__qa.app;
const sim = () => app().sim;
const player = (): Entity => sim().playerEntity(0)!;
const prog = (): Progress => player().progress!;
const statusOf = (q: string) => prog().quests[q]?.status;
const has = (item: string) => (prog().inventory[item] ?? 0) > 0;
const alive = (e: Entity) => e.combat?.action?.kind !== 'dead' && sim().entities.includes(e);
const bagKinds = () => Object.values(prog().inventory).filter((n) => n > 0).length;
const top = () => app().nav.top?.el.id ?? null;
const dreaming = () => sim().view().dreaming;

export const frames = (n: number) =>
  new Promise<void>((resolve) => {
    let i = 0;
    const f = () => (++i >= n ? resolve() : requestAnimationFrame(f));
    requestAnimationFrame(f);
  });

/** Wait up to `n` frames for `ok`; returns whether it came. */
async function until(ok: () => boolean, n: number): Promise<boolean> {
  for (let i = 0; i < n; i++) {
    if (ok()) return true;
    await frames(1);
  }
  return ok();
}

const pad = (name: string, down: boolean) => W.__pad.set(name, down);

/** One press: down for three frames, up for three (the game reads a press once a frame). */
async function press(name: string): Promise<void> {
  pad(name, true);
  await frames(3);
  pad(name, false);
  await frames(3);
}

/** Push the right stick (the camera) sideways for a few frames. */
async function look(x: number): Promise<void> {
  W.__pad.axis(2, x);
  await frames(6);
  W.__pad.axis(2, 0);
  await frames(2);
}

/** Hold `mod` and press `face` (a spell: the spell modifier and a face button). */
async function chord(mod: string, face: string): Promise<void> {
  pad(mod, true);
  await frames(3);
  await press(face);
  pad(mod, false);
  await frames(2);
}

/** What happened, for the run's report. */
const out: string[] = [];
export function log(line: string): void {
  out.push(line);
  console.log(`[play] ${line}`);
}

/** With `--debug`, every objective and every blow is told as it happens. */
function dbg(line: string): void {
  if (W.__playDebug) console.log(`[play]   · ${(performance.now() / 1000).toFixed(1).padStart(7)} ${line}`);
}

class Check extends Error {}
function expect(ok: unknown, what: string): void {
  if (!ok) throw new Check(what);
}

/** Keep the player healthy (see the header): every frame, from now until the page goes. */
function keepWell(): void {
  if (W.__playWell) return;
  W.__playWell = true;
  const f = () => {
    const p = sim()?.playerEntity(0);
    if (p?.vitals && p.combat?.action?.kind !== 'dead') {
      p.vitals.hp = p.vitals.hpMax;
      p.vitals.stamina = p.vitals.staminaMax;
    }
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}

// ---------------------------------------------------------------------------------------------
// Menus by pad
// ---------------------------------------------------------------------------------------------

/** Move the pad's focus to `target` in the open menu (down or up, the shorter way round). */
async function focusOn(target: HTMLElement, what: string): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const items = app().nav.items();
    const to = items.indexOf(target);
    if (to < 0) break;
    const at = items.indexOf(app().nav.focused()!);
    if (at === to) return;
    const n = items.length;
    const down = (to - at + n) % n;
    const steps = down <= n - down ? down : n - down;
    for (let i = 0; i < steps; i++) await press(down <= n - down ? 'down' : 'up');
    if (app().nav.focused() === target) return;
  }
  throw new Check(`the pad's focus never reached ${what} (on ${app().nav.focused()?.textContent ?? 'nothing'})`);
}

/** In the open menu, the item that matches. */
function item(pred: (el: HTMLElement) => boolean): HTMLElement | undefined {
  return app().nav.items().find(pred);
}
const byText = (text: string) => (el: HTMLElement) => (el.textContent ?? '').trim().startsWith(text);

/** Focus the menu item that matches and press A. */
async function pick(pred: (el: HTMLElement) => boolean, what: string): Promise<void> {
  const el = item(pred);
  if (!el) throw new Check(`no ${what} in ${top()} (${app().nav.items().map((e) => e.textContent?.trim().slice(0, 24)).join(' | ')})`);
  await focusOn(el, what);
  await press('a');
  await frames(4);
}

/** Close menus with B until play resumes. */
async function backOut(): Promise<void> {
  for (let i = 0; i < 6 && top(); i++) {
    await press('b');
    await frames(6);
  }
}

// ---------------------------------------------------------------------------------------------
// Getting about
// ---------------------------------------------------------------------------------------------

/** Wait until play runs and the ground under the player is there (after a teleport or a travel). */
async function settle(): Promise<void> {
  const t0 = performance.now();
  const ok = await until(() => app().state === 'playing' && !app().groundWait && !app().pendingDrop && !sim().view().waitingForGround, 3600);
  if (!ok) throw new Check(`the ground never came (${app().state}, groundWait ${app().groundWait})`);
  if (performance.now() - t0 > 1500) dbg(`waited ${((performance.now() - t0) / 1000).toFixed(1)} s for the ground`);
  await frames(2);
}

function floorAt(x: number, z: number, from = 1000): number | null {
  return sim().physics.raycast({ x, y: from, z }, { x: 0, y: -1, z: 0 }, from + 200)?.point.y ?? null;
}

/**
 * Stand at (x, z): `__qa.teleport` there (walking), then onto the floor nearest `y` if the terrain's
 * height is not that floor (a tower, the stairs of a dream, a cave). Returns false if there is no floor.
 */
async function standAt(x: number, z: number, y?: number): Promise<boolean> {
  const p = player();
  if (Math.hypot(p.tf.pos.x - x, p.tf.pos.z - z) > 8 || y === undefined) {
    W.__qa.teleport(x, z);
    await frames(2);
    await settle();
  }
  if (y === undefined) return true;
  const floor = floorAt(x, z, y + 3);
  const best = floor !== null && Math.abs(floor - y) <= 3 ? floor : floorAt(x, z);
  if (best === null) return false;
  if (Math.abs(player().tf.pos.y - best) > 0.6 || Math.hypot(player().tf.pos.x - x, player().tf.pos.z - z) > 0.5) app().placePlayer(x, best, z);
  await frames(2);
  return true;
}

/** Turn to face (x, z), as a player walking up to it would. */
function face(at: { x: number; z: number }): void {
  const p = player();
  p.tf.yaw = p.tf.prevYaw = Math.atan2(at.x - p.tf.pos.x, at.z - p.tf.pos.z);
}

/** Where a thing is now (a resident walks its route). */
function where(id: string): { x: number; y: number; z: number } {
  const npc = sim().entities.find((e) => e.npc?.id === id);
  if (npc) return { ...npc.tf.pos };
  const at = sim().locate(id);
  if (at) return at;
  throw new Check(`nothing called ${id}`);
}

/** Walk up to a thing, somewhere it offers itself (the interact prompt is on it). */
async function standBy(id: string): Promise<void> {
  const at = where(id);
  await standAt(at.x, at.z);
  for (const r of [1.6, 2, 2.4, 1.2, 2.8]) {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r;
      if (!(await standAt(x, z, at.y))) continue;
      const now = where(id);
      face(now);
      await frames(2);
      face(now);
      if (sim().view().interactTarget(0)?.id === id) {
        dbg(`by ${id} (r ${r}, k ${k})`);
        return;
      }
    }
  }
  throw new Check(`${id} never offers itself (at ${at.x.toFixed(1)}, ${at.y.toFixed(1)}, ${at.z.toFixed(1)})`);
}

/** Walk up to a thing and press Y. */
async function use(id: string): Promise<void> {
  await standBy(id);
  await press('y');
  await frames(6);
}

/** Step into a trigger volume, from 40 m outside it on the player's side (it counts on the way in). */
async function reach(trigger: string): Promise<void> {
  const at = where(trigger);
  const p = player().tf.pos;
  const d = Math.hypot(p.x - at.x, p.z - at.z);
  if (d < 40) {
    const a = d > 1 ? Math.atan2(p.x - at.x, p.z - at.z) : 0;
    await standAt(at.x + Math.sin(a) * 40, at.z + Math.cos(a) * 40);
  }
  await standAt(at.x, at.z, at.y);
  await frames(6);
}

// ---------------------------------------------------------------------------------------------
// Shrines, dreams and travel
// ---------------------------------------------------------------------------------------------

const isShrine = (id: string) => sim().entities.find((e) => e.interactable?.id === id)?.interactable?.kind === 'shrine';

/** Open a shrine's menu by pad, press these rows in turn, and leave. */
async function atShrine(shrine: string, rows: string[] = ['Rest']): Promise<void> {
  for (let i = 0; i < 3 && top() !== 'screen-shrine'; i++) {
    await use(shrine);
    await until(() => top() === 'screen-shrine', 30);
  }
  expect(top() === 'screen-shrine', `the shrine ${shrine} opens its menu`);
  for (const row of rows) {
    dbg(`shrine ${shrine}: ${app().nav.items().map((e) => e.textContent?.trim()).join(' | ')} → ${row}`);
    await pick(byText(row), `the shrine's ${row} row`);
    await frames(10);
    await settle();
  }
  if (top() === 'screen-shrine') await pick(byText('Leave'), "the shrine's Leave row");
  await frames(6);
}

/** The overworld shrine nearest (x, z). */
function nearestShrine(x: number, z: number): string {
  const shrines = sim().entities.filter((e) => e.interactable?.kind === 'shrine' && regionAt(e.tf.pos.x, e.tf.pos.z).overworld);
  shrines.sort((a, b) => Math.hypot(a.tf.pos.x - x, a.tf.pos.z - z) - Math.hypot(b.tf.pos.x - x, b.tf.pos.z - z));
  if (!shrines.length) throw new Check('no shrine to sleep at');
  return shrines[0].interactable!.id;
}

async function sleepAt(shrine: string): Promise<void> {
  if (dreaming()) await wake();
  await atShrine(shrine, ['Sleep']);
  await until(dreaming, 120);
  expect(dreaming(), `fell asleep at ${shrine}`);
  await settle();
}

async function wake(): Promise<void> {
  if (!dreaming()) return;
  steadyDream();
  const shrine = player().dream?.shrine ?? nearestShrine(player().tf.pos.x, player().tf.pos.z);
  await atShrine(shrine, ['Wake']);
  await until(() => !dreaming(), 120);
  expect(!dreaming(), `woke at ${shrine}`);
  await settle();
}

function steadyDream(): void {
  const d = player().dream;
  if (d) d.lucidity = Math.max(d.lucidity, 100);
}

/** The thing is on the other layer: sleep at the nearest shrine, or wake. */
async function onLayer(id: string): Promise<void> {
  const e = sim().entities.find((x) => x.interactable?.id === id || x.npc?.id === id);
  if (!e?.layer) return;
  if (e.layer === 'dream' && !dreaming()) await sleepAt(nearestShrine(e.tf.pos.x, e.tf.pos.z));
  else if (e.layer === 'waking' && dreaming()) await wake();
  steadyDream();
}

/** The Waystone row of a shrine's menu: to Pacha's Glade, or back to the shrine left. */
async function waystone(from: string): Promise<void> {
  if (dreaming()) await wake();
  const was = { ...player().tf.pos };
  await atShrine(from, ['Waystone']);
  await settle();
  dbg(`waystone from ${from}: ${was.x.toFixed(0)},${was.z.toFixed(0)} → ${player().tf.pos.x.toFixed(0)},${player().tf.pos.z.toFixed(0)} (last overworld shrine ${prog().lastOverworldShrine}, toast ${JSON.stringify((app() as unknown as { hud: { toastText: string } }).hud.toastText)})`);
}

// ---------------------------------------------------------------------------------------------
// The tabbed menu: gear and the map
// ---------------------------------------------------------------------------------------------

/** In the open tabbed menu, go to `tab` with the bumpers. */
async function menuTab(tab: string): Promise<void> {
  await until(() => !!top(), 30);
  for (let i = 0; i < 8 && app().gameMenu.tab !== tab; i++) await press('rb');
  expect(app().gameMenu.tab === tab, `the menu's ${tab} tab`);
  await frames(4);
}

/** Put on a charm, a robe, or a weapon from the Gear tab (at a shrine while the gear is locked). */
async function wear(id: string): Promise<void> {
  const on = () => Object.values(prog().equipment).includes(id);
  if (on()) return;
  if (!(await until(() => !sim().view().gearLocked(0), 400))) {
    // A fight's tail keeps the gear locked: gear changes at a shrine (its Skills row opens the menu).
    const p = player().tf.pos;
    const shrine = nearestShrine(p.x, p.z);
    await use(shrine);
    await until(() => top() === 'screen-shrine', 30);
    await pick(byText('Skills'), "the shrine's Skills row");
  } else await press('back');
  await until(() => !!top(), 30);
  await menuTab('gear');
  await pick((el) => el.dataset.item === id, `${id} on the Gear tab`);
  await until(on, 30);
  expect(on(), `${id} is put on by pad`);
  await backOut();
}

/** Look at the Map tab: it opens on the pad, says how to travel, and closes. */
async function lookAtMap(): Promise<void> {
  await press('back');
  await until(() => !!top(), 30);
  await menuTab('map');
  const body = app().nav.top!.el.textContent ?? '';
  expect(/Fast travel/.test(body), 'the Map tab shows its fast travel');
  await backOut();
  log('ok   the Map tab opens and closes by pad');
}

/** Call a shrine on the Brick Phone: wield it, Light attack, pick the shrine, and take the weapon back up. */
async function phoneTo(shrine: string, weapon: string): Promise<void> {
  await wear(TRAVEL_DEVICE);
  await until(() => !sim().view().gearLocked(0), 400);
  await press('rb');
  await until(() => top() === 'screen-phone', 60);
  expect(top() === 'screen-phone', 'Light attack with the Brick Phone opens it');
  await pick((el) => el.dataset.shrine === shrine, `${shrine} on the Brick Phone`);
  await frames(10);
  await settle();
  const at = where(shrine);
  expect(Math.hypot(player().tf.pos.x - at.x, player().tf.pos.z - at.z) < 30, `the Brick Phone goes to ${shrine}`);
  await wear(weapon);
}

// ---------------------------------------------------------------------------------------------
// Talking by pad
// ---------------------------------------------------------------------------------------------

interface Goal {
  start?: string;
  spawn?: string;
  node?: string;
}
const nodeFires = (n: { do?: readonly unknown[] } | undefined, g: Goal) =>
  !!(n?.do as { startQuest?: string; spawnUnique?: string }[] | undefined)?.some((fx) => (!!g.start && fx.startQuest === g.start) || (!!g.spawn && fx.spawnUnique === g.spawn));
const fires = (c: DialogueChoice, g: Goal) => nodeFires(c, g) || (!!g.node && c.next === g.node);

function distance(graph: DialogueGraph, from: string, g: Goal): number {
  const seen = new Set<string>([from]);
  let ring = [from];
  for (let d = 0; ring.length; d++) {
    const next: string[] = [];
    for (const id of ring) {
      if (id === g.node) return d;
      const n = graph.nodes[id];
      if (!n) continue;
      if (nodeFires(n, g)) return d;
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
const harmlessChoice = (c: DialogueChoice) => !(c.do as { startQuest?: string; spawnUnique?: string }[] | undefined)?.some((fx) => fx.startQuest || fx.spawnUnique);

/** Press the dialogue's choice `index` (or its Continue / Farewell line) by pad, until the talk moves on. */
async function say(index: number): Promise<void> {
  const before = JSON.stringify(prog().dialogue);
  // The new line renders a frame after the sim moves on.
  await frames(2);
  for (let tries = 0; tries < 4; tries++) {
    // While the line types out, A only finishes it.
    if (app().rpgMenus.typing) {
      await press('a');
      continue;
    }
    const open = sim().view().dialogueChoices(0);
    const k = open.length ? open.findIndex((o) => o.index === index) : 0;
    const buttons = app().nav.items();
    if (!buttons[k]) throw new Check(`no dialogue button ${k} at ${prog().dialogue?.node}`);
    await focusOn(buttons[k], `the choice "${buttons[k].textContent?.trim()}"`);
    await press('a');
    if (await until(() => JSON.stringify(prog().dialogue) !== before, 20)) return;
  }
}

/** Press Y at `npc` until the talk (or a shop) opens. */
async function startTalk(npc: string): Promise<void> {
  await onLayer(npc);
  for (let i = 0; i < 4 && !prog().dialogue; i++) {
    await use(npc);
    await until(() => !!prog().dialogue || !!prog().shop, 30);
  }
  expect(prog().dialogue, `talking to ${npc} opens the talk`);
}

/**
 * Talk to `npc` by pad, steering through the menus towards `goal`, then out of the talk. Returns the nodes heard.
 * A one-time line (an offer that opens early, such as the Unsung's at Mastery rank 6) can take the first talk and
 * end it before the goal: then talk once more, as a player would.
 */
async function converse(npc: string, goal: Goal = {}): Promise<string[]> {
  const first = await talkOnce(npc, goal);
  if (first.met) return first.heard;
  dbg(`talk ${npc}: the goal was not reached (heard ${first.heard.join(' → ')}), talking again`);
  const second = await talkOnce(npc, goal);
  const heard = [...first.heard, ...second.heard];
  if (!second.met) throw new Check(`talking to ${npc} never got to ${JSON.stringify(goal)} (heard ${heard.join(' → ')})`);
  return heard;
}

/** One talk with `npc`, steered towards `goal`, then out of it. */
async function talkOnce(npc: string, goal: Goal): Promise<{ met: boolean; heard: string[] }> {
  await startTalk(npc);
  const graph = graphOf(npc);
  let met = !goal.start && !goal.spawn && !goal.node;
  const seen = new Set<string>();
  const heard: string[] = [];
  for (let i = 0; i < 60 && prog().dialogue; i++) {
    const id = prog().dialogue!.node;
    if (heard[heard.length - 1] !== id) heard.push(id);
    seen.add(id);
    if (id === goal.node || nodeFires(graph.nodes[id], goal)) met = true;
    const node = graph.nodes[id];
    const open = sim().view().dialogueChoices(0).map((o) => ({ index: o.index, c: node.choices![o.index] }));
    let choice = 0;
    if (open.length) {
      const near = open.map((o) => ({ o, d: fires(o.c, goal) ? 0 : o.c.next ? distance(graph, o.c.next, goal) + 1 : Infinity }));
      const best = near.reduce((a, b) => (b.d < a.d ? b : a));
      const toward = met || best.d === Infinity ? undefined : best.o;
      // Away from the goal: never take on a quest or call up a fight that was not asked for.
      const harmless = open.filter((o) => harmlessChoice(o.c));
      const away =
        harmless.find((o) => !o.c.next && !o.c.do) ??
        harmless.find((o) => !o.c.do && !!o.c.next && !seen.has(o.c.next)) ??
        harmless.find((o) => !!o.c.next && !seen.has(o.c.next)) ??
        harmless.find((o) => !o.c.next) ??
        harmless[0] ??
        open[0];
      if (toward && fires(toward.c, goal)) met = true;
      choice = (toward ?? away).index;
    }
    dbg(`talk ${npc}: ${id} → ${choice}`);
    await say(choice);
  }
  if (prog().dialogue) throw new Check(`the talk with ${npc} never ends (at ${prog().dialogue!.node})`);
  if (prog().shop) {
    await press('b');
    await until(() => !prog().shop, 30);
  }
  await backOut();
  return { met, heard };
}

/** Open `npc`'s shop through their talk by pad, buy these rows, and leave. */
async function shop(npc: string, merchant: string, items: string[]): Promise<void> {
  const graph = graphOf(npc);
  const opens = (c: { do?: readonly unknown[] } | undefined) => !!(c?.do as { openShop?: string }[] | undefined)?.some((fx) => fx.openShop === merchant);
  const toShop = (c: DialogueChoice) => {
    if (opens(c)) return 0;
    if (!c.next) return Infinity;
    const seen = new Set([c.next]);
    let ring = [c.next];
    for (let d = 1; ring.length && d < 8; d++) {
      const nx: string[] = [];
      for (const id of ring) {
        const n = graph.nodes[id];
        if (opens(n) || n?.choices?.some(opens)) return d;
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
  // A one-time line (a verse heard, a quest's news) can come first and end the talk: talk again.
  for (let talks = 0; talks < 4 && prog().shop !== merchant; talks++) {
    await startTalk(npc);
    for (let i = 0; i < 30 && prog().dialogue && !prog().shop; i++) {
      const node = graph.nodes[prog().dialogue!.node];
      const open = sim().view().dialogueChoices(0).map((o) => ({ index: o.index, c: node.choices![o.index] }));
      const harmless = open.filter((o) => harmlessChoice(o.c));
      const best = harmless.length ? harmless.reduce((a, b) => (toShop(b.c) < toShop(a.c) ? b : a)) : undefined;
      await say(best?.index ?? 0);
    }
    if (prog().shop !== merchant && prog().dialogue) await converse(npc);
  }
  await until(() => top() === 'screen-shop', 30);
  expect(prog().shop === merchant && top() === 'screen-shop', `${npc}'s talk opens the ${merchant} shop`);
  for (const id of items) {
    const before = prog().sprouts;
    await pick((el) => el.dataset.item === id, `${id} in the ${merchant} shop`);
    await until(() => prog().sprouts < before, 30);
    expect(prog().sprouts < before, `${id} is bought by pad`);
  }
  await pick(byText('Leave'), "the shop's Leave row");
  await until(() => !prog().shop, 30);
  if (prog().dialogue) await converse(npc);
  await backOut();
}

// ---------------------------------------------------------------------------------------------
// Fights by pad
// ---------------------------------------------------------------------------------------------

const gunInHand = () => !!prog().equipment.staff?.startsWith('gun_') || !!prog().guns?.some((g) => g.uid === prog().equipment.staff);
/** What felled things, by the pad's button: `trigger` is a gun's RT (Arcane Bolt in Pacha). */
export const kills: Record<string, number> = {};

/** A foe only one rune's answer hurts (see the header). */
const runeFoe = (def: string) => !!ENEMIES[def]?.runes || (!!ENEMIES[def]?.sigil && ENEMIES[def]?.sigil !== 'light');

async function burnKill(e: Entity): Promise<void> {
  await standAt(e.tf.pos.x + 4, e.tf.pos.z + 4);
  for (let i = 0; i < 900 && alive(e); i++) {
    if (e.boss?.state !== 'intro') {
      e.vitals!.hp = Math.min(e.vitals!.hp, 0.001);
      e.statuses = { ...e.statuses, burn: { ticks: 10, perTick: 1, source: player().id } };
    }
    await frames(1);
  }
  expect(!alive(e), `${e.brain?.def} falls to the Burn`);
  kills.burn = (kills.burn ?? 0) + 1;
}

/**
 * Fell `e` by pad: its health at 1, the player 3 m back from it along the camera (a cast and a shot
 * fly the way the camera looks), then the class's first answer (a staff's Spell 1, LT + X; a gun's
 * trigger, RT), then Spells 2 to 4 (a Glass Moth turns a Bolt back).
 */
async function padKill(e: Entity): Promise<void> {
  const gun = gunInHand();
  const mod = gun ? 'lb' : 'lt';
  // In Pacha a gun's trigger is Arcane Bolt; elsewhere it shoots bullets, which a drop that falls only
  // to a spell (a Seeded Wisp's seed) does not count.
  const needsSpell = !!DROPS[e.brain!.def]?.items?.some((d) => d.when === 'spell');
  const trigger = gun && (!needsSpell || zoneAt(e.tf.pos.x, e.tf.pos.z) === 'pacha');
  const tries: [string, () => Promise<void>][] = [
    ...(trigger ? [['trigger', () => press('rt')] as [string, () => Promise<void>]] : []),
    ['spell1', () => chord(mod, 'x')], ['spell2', () => chord(mod, 'y')], ['spell3', () => chord(mod, 'b')], ['spell4', () => chord(mod, 'a')],
  ];
  for (const [name, hit] of tries) {
    for (let i = 0; i < 10 && alive(e); i++) {
      for (let k = 0; k < 600 && e.boss?.state === 'intro'; k++) await frames(1);
      // A miss (a tree, a ledge in the way): turn the camera a little with the right stick, and step round.
      if (i > 0) await look(0.6);
      const yaw = app().rig.yaw;
      await standAt(e.tf.pos.x - Math.sin(yaw) * 3, e.tf.pos.z - Math.cos(yaw) * 3, e.tf.pos.y);
      player().tf.yaw = player().tf.prevYaw = app().rig.yaw;
      // Lock on (R3) to it: a cast goes for the lock.
      const c = player().combat!;
      if (c.lock !== null && c.lock !== e.id) await press('r3');
      if (c.lock === null) await press('r3');
      e.vitals!.hp = Math.min(e.vitals!.hp, 1);
      player().vitals!.mana = player().vitals!.manaMax;
      await hit();
      await until(() => !alive(e), 30);
      const me = player();
      dbg(`${name} #${i} at ${e.brain?.def}: ${alive(e) ? 'alive' : 'felled'} (hp ${e.vitals?.hp}, ${Math.hypot(e.tf.pos.x - me.tf.pos.x, e.tf.pos.z - me.tf.pos.z).toFixed(1)} m, lock ${me.combat?.lock === e.id ? 'on it' : me.combat?.lock ?? 'none'}, my action ${me.combat?.action?.kind ?? 'none'}, mana ${me.vitals?.mana.toFixed(0)}, cam ${app().rig.yaw.toFixed(2)}, loadout ${prog().loadout.join(',')})`);
    }
    if (!alive(e)) {
      kills[name] = (kills[name] ?? 0) + 1;
      return;
    }
  }
  throw new Check(`no pad blow felled ${e.brain?.def} (${JSON.stringify({ hp: e.vitals?.hp, at: e.tf.pos, me: player().tf.pos, action: e.combat?.action?.kind })})`);
}

/** Walk over what lies on the ground near (x, z). */
async function pickUp(near: { x: number; z: number }): Promise<void> {
  for (let n = 0; n < 3; n++) {
    const loot = sim().entities.filter((x) => x.pickup && Math.hypot(x.tf.pos.x - near.x, x.tf.pos.z - near.z) <= 25);
    if (!loot.length) return;
    for (const pk of loot) {
      if (!sim().entities.includes(pk)) continue;
      app().placePlayer(pk.tf.pos.x, pk.tf.pos.y, pk.tf.pos.z);
      await frames(4);
    }
  }
}

async function fell(e: Entity): Promise<void> {
  const def = e.brain!.def;
  const at = { x: e.tf.pos.x, z: e.tf.pos.z };
  if (DROPS[def]?.items?.some((i) => i.when === 'stagger')) {
    e.combat!.action = { kind: 'stagger', t: 0, dur: 80, reason: 'broken' };
    e.brain!.wasStaggered = true;
  }
  steadyDream();
  if (runeFoe(def)) await burnKill(e);
  else await padKill(e);
  await frames(4);
  await pickUp(at);
}

const matches = (e: Entity, tag: string) => {
  const def = ENEMIES[e.brain!.def];
  return !!def && (def.id === tag || !!def.tags?.includes(tag));
};

function foe(tag: string, skip?: (e: Entity) => boolean): Entity | undefined {
  const found = sim().entities.filter((e) => e.brain && alive(e) && matches(e, tag) && !e.brain.summoned && !e.brain.held && !e.offLayer && !skip?.(e));
  const at = player().tf.pos;
  found.sort((a, b) => Math.hypot(a.brain!.home.x - at.x, a.brain!.home.z - at.z) - Math.hypot(b.brain!.home.x - at.x, b.brain!.home.z - at.z));
  return found[0];
}

// ---------------------------------------------------------------------------------------------
// Quests, played generically
// ---------------------------------------------------------------------------------------------

const CARRIED: Record<string, string> = { stolen_pumpkin: 'grunt_orchard' };

function sourceOf(itemId: string): { chests: string[]; objects: string[]; foes: string[] } {
  const chests = WORLD_CONTENT.chests.filter((c) => c.chest.items.some((i) => i.item === itemId)).map((c) => c.id);
  const objects = Object.values(OBJECTS).filter((o) => o.effects?.some((fx) => 'give' in fx && fx.give === itemId)).map((o) => o.id);
  const foes = Object.entries(DROPS).filter(([, t]) => t.items?.some((i) => i.item === itemId && (i.chance >= 1 || (i.otherwise ?? 0) >= 1 || i.when))).map(([d]) => d);
  if (CARRIED[itemId]) foes.push(CARRIED[itemId]);
  return { chests, objects, foes };
}

/** The foes a talk calls up: the lessons' Constructs, the hunts, the Rank Constructs. */
function callUp(def: string): { npc: string; goal: Goal } | undefined {
  if (def.startsWith('sigil_construct_')) return { npc: WIZARD, goal: { spawn: `sigil_${def.slice('sigil_construct_'.length)}` } };
  if (def.startsWith('rank_construct_')) return { npc: WIZARD, goal: { spawn: def } };
  const hunt = HUNTS.find((h) => h.def === def);
  return hunt ? { npc: WIZARD, goal: { spawn: hunt.call } } : undefined;
}

const used = (id: string) => !!sim().entities.find((e) => e.interactable?.id === id)?.interactable?.used;
const target = (o: Objective) => (o.kind === 'kill' || o.kind === 'collect' || o.kind === 'feat' ? o.count : 1);

async function restNear(): Promise<void> {
  const p = player().tf.pos;
  await atShrine(nearestShrine(p.x, p.z));
}

async function doObjective(quest: string, i: number, o: Objective): Promise<void> {
  switch (o.kind) {
    case 'talk':
      await converse(o.npc, o.node ? { node: o.node } : {});
      return;
    case 'reach':
      await onLayer(o.trigger);
      steadyDream();
      await reach(o.trigger);
      return;
    case 'sleep':
      await sleepAt(o.shrine);
      return;
    case 'interact':
      await onLayer(o.object);
      steadyDream();
      if (isShrine(o.object)) await atShrine(o.object);
      else await use(o.object);
      return;
    case 'kill': {
      let e = foe(o.tag);
      if (!e) {
        await restNear();
        e = foe(o.tag);
      }
      if (!e) throw new Check(`no ${o.tag} left to fell`);
      await fell(e);
      return;
    }
    case 'feat':
      // Written into the quest's progress (see the header).
      prog().quests[quest].progress[i] = o.count;
      await frames(4);
      return;
    case 'collect': {
      if ((prog().inventory[o.item] ?? 0) >= o.count) {
        await frames(2);
        return;
      }
      const src = sourceOf(o.item);
      const chest = src.chests.find((c) => !used(c));
      if (chest) {
        await onLayer(chest);
        steadyDream();
        await use(chest);
        return;
      }
      const obj = src.objects.find((c) => !used(c)) ?? src.objects[0];
      if (obj) {
        await onLayer(obj);
        await use(obj);
        return;
      }
      for (const def of src.foes) {
        const call = callUp(def);
        const skip = (x: Entity) => (CARRIED[o.item] ? x.brain!.carry !== o.item : !!x.brain!.camp && (prog().dropsTaken ?? []).includes(`${x.brain!.camp}:${o.item}`));
        let e = foe(def, skip);
        if (!e && !call) {
          await restNear();
          e = foe(def, skip);
        }
        if (!e && call) {
          await converse(call.npc, call.goal);
          await frames(10);
          e = sim().entities.find((x) => x.brain?.def === def && alive(x) && !x.brain.held);
        }
        if (!e) continue;
        if (e.layer === 'dream' && !dreaming()) await sleepAt(nearestShrine(e.tf.pos.x, e.tf.pos.z));
        steadyDream();
        await fell(e);
        return;
      }
      throw new Check(`nowhere to get ${o.item} (${JSON.stringify(src)})`);
    }
  }
}

/** Play a started quest to its end, an objective at a time. A step that never counts is a softlock. */
async function playQuest(id: string, stop?: () => boolean): Promise<void> {
  const def = QUESTS[id];
  let last = '';
  let still = 0;
  for (let guard = 0; guard < 300 && statusOf(id) === 'active' && !stop?.(); guard++) {
    const q = prog().quests[id];
    const objectives = def.steps[q.step].objectives;
    const i = objectives.findIndex((o, k) => q.progress[k] < target(o));
    const now = `${q.step}:${q.progress.join(',')}`;
    still = now === last ? still + 1 : 0;
    last = now;
    if (still > 6) throw new Check(`${id} is stuck at step ${q.step} (${def.steps[q.step].id}): ${JSON.stringify(objectives[i])} never counts`);
    if (i < 0) await frames(4);
    else {
      dbg(`${id} step ${q.step} [${q.progress.join(',')}]: ${JSON.stringify(objectives[i])}`);
      await doObjective(id, i, objectives[i]);
    }
    steadyDream();
    expect(bagKinds() <= INVENTORY_CAP, `the bag under its cap (${bagKinds()} kinds)`);
  }
  if (stop?.()) return;
  expect(statusOf(id) === 'complete', `${id} played to its end (at step ${prog().quests[id]?.step})`);
}

function offered(id: string): boolean {
  return !!statusOf(id) || questOffers(prog(), sim().world).some((o) => o.quest === id);
}

function holds(itemId: string, before: Record<string, number>): boolean {
  if (isKeepsake(itemId)) return !!prog().relics?.owned.includes(itemId);
  const got = classOf(prog().class).weapon === 'gun' ? (STAFF_TO_GUN[itemId] ?? itemId) : itemId;
  return (prog().inventory[got] ?? 0) > 0 || (before[got] ?? 0) > 0;
}

interface QuestOpts {
  goal?: Goal;
  started?: () => Promise<void>;
  until?: () => boolean;
}

/** Take a quest from its giver by pad (unless it started by itself), play it to its end, and check its rewards. */
async function quest(id: string, o: QuestOpts = {}): Promise<void> {
  const t0 = performance.now();
  const def = QUESTS[id];
  // A one-time line (a verse heard, a quest's thanks) can stand in front of the offer: hear it first.
  const heard: string[] = [];
  for (let talks = 0; talks < 3 && !offered(id); talks++) heard.push((await converse(def.giver)).join(' → '));
  expect(offered(id), `${id} is on offer when the story reaches it (${def.giver} says ${heard.join(' / ')})`);
  const before = { ...prog().inventory };
  const sprouts = prog().sprouts;
  if (!statusOf(id)) await converse(def.giver, o.goal ?? { start: id });
  expect(statusOf(id), `${id} started`);
  await o.started?.();
  await playQuest(id, o.until);
  if (o.until) {
    log(`ok   ${id} (to where the story leaves it, ${((performance.now() - t0) / 1000).toFixed(0)} s)`);
    return;
  }
  for (const fx of def.rewards ?? []) {
    if ('give' in fx) expect(holds(fx.give, before), `${id} gives ${fx.give}`);
    if ('learnSpell' in fx) expect(prog().spells.includes(fx.learnSpell), `${id} teaches ${fx.learnSpell}`);
    if ('setFlag' in fx) expect(sim().world.flags[fx.setFlag] === (fx.value ?? 1), `${id} sets ${fx.setFlag}`);
    if ('currency' in fx) expect(prog().sprouts >= sprouts + fx.currency, `${id} pays ${fx.currency} Sprouts`);
    if ('masteryRank' in fx) expect(masteryOf(prog()).rank >= fx.masteryRank, `${id} raises Mastery to ${fx.masteryRank}`);
  }
  expect(bagKinds() <= INVENTORY_CAP, `the bag under its cap (${bagKinds()} kinds)`);
  log(`ok   ${id} (${((performance.now() - t0) / 1000).toFixed(0)} s)`);
}

function mark(what: string): void {
  const p = prog();
  log(`--   ${what.padEnd(44)} L${p.level} rank ${masteryOf(p).rank} (${masteryOf(p).xp} MXP)  ${p.sprouts} Sprouts  bag ${bagKinds()}`);
  expect(p.level <= LEVEL_CAP, 'the level cap');
}

// ---------------------------------------------------------------------------------------------
// Pacha's camps, the tomes and the Mastery Trials
// ---------------------------------------------------------------------------------------------

async function clearCamps(lands: string[]): Promise<void> {
  const camps = PACHA_CREATURE_CAMPS.filter((c) => lands.some((l) => c.id.startsWith(`pacha_camp_${l}_`)));
  for (const c of camps) {
    await standAt(c.pos[0] + 12, c.pos[2] + 12);
    const near = (e: Entity) => Math.hypot(e.tf.pos.x - c.pos[0], e.tf.pos.z - c.pos[2]) < 18;
    for (let guard = 0; guard < 40; guard++) {
      const e = sim().entities.find((x) => x.brain && alive(x) && !x.brain.held && !x.offLayer && !x.brain.unique && (x.brain.camp === c.id || near(x)));
      if (!e) break;
      await fell(e);
    }
  }
}

async function grindTo(rank: number, lands: string[]): Promise<number> {
  let n = 0;
  while (masteryOf(prog()).rank < rank && n < 30) {
    await atShrine(PACHA_GLADE_SHRINE);
    await clearCamps(lands);
    n++;
  }
  expect(masteryOf(prog()).rank >= rank, `Mastery ${rank} by clearing camps`);
  return n;
}

/** Buy every tome the Spellbook has open that the purse covers, by pad. */
async function buyTomes(): Promise<void> {
  const rank = masteryOf(prog()).rank;
  let purse = prog().sprouts;
  const want = PACHA_TOMES.filter((t) => t.rank <= rank && !prog().spells.includes(t.spell)).filter((t) => {
    if (t.price > purse) return false;
    purse -= t.price;
    return true;
  });
  if (!want.length) return;
  await shop(WIZARD, GRAND_WIZARD, want.map((t) => t.tome));
  for (const t of want) expect(prog().spells.includes(t.spell), `the ${t.tome} taught ${t.spell}`);
  log(`ok   the Spellbook: ${want.map((t) => t.tome).join(', ')}`);
}

async function masteryTrials(): Promise<void> {
  for (let again = true; again; ) {
    again = false;
    for (const n of RANKS) {
      const id = masteryTrial(n);
      if (statusOf(id) === 'complete' || masteryOf(prog()).rank < n) continue;
      await quest(id);
      again = true;
    }
  }
}

async function regionSecrets(region: SecretRegion): Promise<void> {
  for (const s of LEY_SITES.filter((x) => x.region === region)) {
    await use(s.id);
    await use(`cache_${s.id}`);
  }
  const secret = DREAM_SECRETS.find((d) => d.region === region)!;
  await sleepAt(secret.shrine);
  steadyDream();
  await use(dreamCacheId(region));
  await wake();
}

// ---------------------------------------------------------------------------------------------
// The story, in the phases the run reloads between
// ---------------------------------------------------------------------------------------------

const BASE = [
  'q_wake_up', 'q_pest_control', 'q_pumpkins', 'q_watchtower', 'q_mill', 'q_relics', 'q_collectors_map', 'q_rootdeep', 'q_rivet_volley', 'q_lens_flare', 'q_iron_gallery',
  'q_pumpkin_strength', 'q_thornwood', 'q_hollow_giant', 'q_scrapjaw', 'q_elders_garden', 'q_weavers_thorns', 'q_tremors', 'q_deep_seam',
  'q_smoke_hills', 'q_bait', 'q_skyfire',
];
const ACT_ONE = ['q_restless_nights', 'q_first_dream', 'q_holding_on', 'q_beyond_the_plane', 'q_deep_door'];
const pack = (id: string) => Object.keys(EXPANSION_PACKS.find((p) => p.id === id)!.quests);
const REGIONS: { id: string; secret: SecretRegion; verse: PachaVerse; band: number }[] = [
  { id: 'bellmere', secret: 'bellmere', verse: 'bells', band: 4 },
  { id: 'maple', secret: 'maple', verse: 'embers', band: 6 },
  { id: 'willowrun', secret: 'willowrun', verse: 'storms', band: 8 },
  { id: 'frostspine', secret: 'frostspine', verse: 'frost', band: 10 },
];
const TRIALS: { verse: PachaVerse; land: string }[] = [
  { verse: 'embers', land: 'embers' }, { verse: 'frost', land: 'frost' }, { verse: 'storms', land: 'storms' }, { verse: 'bells', land: 'library' },
];
const STEP = (id: string) => () => (prog().quests[id]?.step ?? 0);

export type Phase = 'base' | 'act1' | 'pacha' | 'regions' | 'trials' | 'end';
export const PHASES: readonly Phase[] = ['base', 'act1', 'pacha', 'regions', 'trials', 'end'];

/** The class's own weapon: what the run holds whenever it is not on the Brick Phone. */
const weaponOf = () => {
  const p = prog();
  return p.equipment.staff === TRAVEL_DEVICE ? (classOf(p.class).weapon === 'gun' ? p.guns?.[0]?.uid ?? p.equipment.staff : 'staff_sproto') : p.equipment.staff;
};

const STORY: Record<Phase, () => Promise<void>> = {
  async base() {
    for (const id of BASE) await quest(id);
    mark('the base game');
  },

  async act1() {
    for (const id of ACT_ONE) await quest(id);
    expect(sim().world.flags['act1.done'] === 1, 'Act One is done');
    expect(player().tf.pos.x > 5000, 'through the Dreamgate, in Pacha');
    mark("Act One (The Dreamer's Path)");
  },

  async pacha() {
    await quest('q_waking_in_pacha');
    await clearCamps(['glade', 'spellcourt']);
    await quest('q_ropes_of_magic');
    await quest('q_wizards_gifts', { started: () => wear('charm_seers_eye') });
    for (const it of ['charm_seers_eye', 'ley_compass', 'waystone', 'starlit_map']) expect(has(it), `the Gifts give ${it}`);
    await buyTomes();
    mark("The Wizard's Gifts");
    await quest('q_lucid_hunts', { until: () => STEP('q_lucid_hunts')() >= 1 });
    await masteryTrials();
    for (const id of ['q_ley_lines', 'q_lost_pages', 'q_pips_echo', 'q_dream_secrets']) await quest(id, { until: () => true });
    await lookAtMap();
    mark("Act Two's opening");
  },

  async regions() {
    // Home the way the run came: back through the Dreamgate (the Waystone learns its way back only once
    // it is used from an overworld shrine, and until then says it has nowhere to go back to).
    await use(DREAMGATE_GLADE);
    await frames(10);
    await settle();
    expect(player().tf.pos.x < 5000, 'the Dreamgate goes back to the Rootdeep');
    log('ok   back through the Dreamgate, by pad');
    await regionSecrets('sproutvale');
    // The Brick Phone, from Trader Pepe, is how a player crosses the world: buy it, and use it later.
    if (!has(TRAVEL_DEVICE)) await shop('merchant_village', 'merchant_village', [TRAVEL_DEVICE]);
    let phoned = false;
    for (const reg of REGIONS) {
      for (const id of pack(reg.id)) {
        if (id === 'q_bellmere_pips_purse') await playQuest('q_pips_echo', () => STEP('q_pips_echo')() >= 2);
        await quest(id);
      }
      expect(sim().world.flags[`verse.${reg.verse}`] === 1, `${reg.id} gives the Verse of ${reg.verse}`);
      expect(prog().level >= reg.band, `level ${prog().level} after ${reg.id}`);
      await regionSecrets(reg.secret);
      mark(`${reg.id}'s questline`);
      // Once, the way home is the Brick Phone: to the first shrine the run used.
      if (!phoned && prog().discoveredShrines.length > 1) {
        await phoneTo(prog().discoveredShrines[0], weaponOf());
        phoned = true;
        log('ok   the Brick Phone calls a shrine and goes there');
      }
    }
    for (const id of pack('life')) await quest(id);
    await regionSecrets('veilfalls');
    expect(statusOf('q_dream_secrets') === 'complete', 'Dream Secrets is done');
    expect(statusOf('q_ley_lines') === 'complete', 'Ley Lines is done');
    mark('the regions');
  },

  async trials() {
    await waystone(prog().lastShrine!);
    expect(player().tf.pos.x > 5000, 'the Waystone goes to the Glade');
    await quest('q_pips_echo');
    await quest('q_lucid_hunts', { until: () => STEP('q_lucid_hunts')() >= 1 });
    const lands = ['glade', 'spellcourt'];
    for (const t of TRIALS) {
      if (masteryOf(prog()).rank < TRIAL_RANK[t.verse]) log(`--   ${await grindTo(TRIAL_RANK[t.verse], lands)} camp clears before the Trial of ${t.verse}`);
      await quest(trialOf(t.verse).quest, { started: () => clearCamps([t.land]) });
      expect(sim().world.flags[`gate:pacha_bridge_${t.verse}`] === 1, `the ${t.verse} bridge opens`);
      lands.push(t.land);
      await buyTomes();
      mark(`Trial of ${t.verse}`);
      await masteryTrials();
    }
    await quest('q_lucid_hunts');
    await buyTomes();
    await masteryTrials();
    expect(masteryOf(prog()).rank >= HEARTWOOD_RANK, `Mastery ${HEARTWOOD_RANK} on reaching the Heartwood`);
    await quest('q_the_unsung');
    expect(sim().world.flags['story.wizard_is_first_sproto'] === 1, 'the Unsung tells who the Wizard is');
    mark('The Unsung');
  },

  async end() {
    await waystone(PACHA_GLADE_SHRINE);
    await quest('q_last_verse');
    await waystone(prog().lastShrine!);
    await quest('q_lost_pages');
    await buyTomes();
    await masteryTrials();
    await grindTo(10, ['library']);
    await masteryTrials();
    for (const n of RANKS) expect(statusOf(masteryTrial(n)) === 'complete', `${masteryTrial(n)} is done`);
    await buyTomes();
    const fennel = Object.keys(FENNEL_MERCHANTS.fennel.stock).filter((id) => (merchantPrice('fennel', id) ?? Infinity) <= prog().sprouts);
    // Fennel's staffs: the purse at the end runs to one.
    expect(fennel.length > 0, "the purse runs to one of Fennel's staffs");
    await shop('fennel', 'fennel', fennel.slice(0, 1));
    expect(has(fennel[0]), `${fennel[0]} bought from Fennel by pad`);
    log(`ok   Fennel's shop: ${fennel[0]}`);
    await lookAtMap();
    mark('Mastery 10, every Mastery Trial');
    for (const id of Object.keys(QUESTS)) expect(statusOf(id) === 'complete', `${id} is done`);
    log('ok   every quest in the game is done');
  },
};

/** What the run checks across a reload: the save's substance. */
export function digest(): string {
  const p = prog();
  return JSON.stringify({
    quests: Object.fromEntries(Object.entries(p.quests).map(([k, q]) => [k, `${q.status}@${q.step}`]).sort()),
    inventory: Object.fromEntries(Object.entries(p.inventory).filter(([, n]) => n > 0).sort()),
    level: p.level, xp: p.xp, sprouts: p.sprouts, mastery: masteryOf(p), spells: [...p.spells].sort(), equipment: p.equipment,
    // The Lens's preview holds a tick of this session: the game never saves it (SimWorld's SESSION_FLAGS).
    flags: Object.fromEntries(Object.entries(sim().world.flags).filter(([k]) => k !== LENS_PREVIEW_FLAG).sort()),
  });
}

/** Play one phase. Returns its report lines and the kills by button so far in this page. */
export async function play(phase: Phase): Promise<{ lines: string[]; kills: Record<string, number>; saves: number }> {
  out.length = 0;
  keepWell();
  await settle();
  await STORY[phase]();
  // Wait for the autosave a quest step asks for (written on the next quiet frame).
  await frames(30);
  return { lines: [...out], kills: { ...kills }, saves: app().saves };
}

/** The hands themselves, for poking at one step while working on this run (not used by the run). */
export const hands = { converse, quest, playQuest, shop, wear, atShrine, waystone, phoneTo, lookAtMap, use, fell, foe, standAt, prog, sim };
