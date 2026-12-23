import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DIALOGUE } from '../../src/content/dialogue';
import { ENEMIES } from '../../src/content/enemies';
import { BARK_COOLDOWN_S, BARK_RADIUS, BARK_SHOW_S, WALK_SPEED, routeProblems, travelFlag, type RouteGround } from '../../src/content/life';
import { NPCS, type NpcDef } from '../../src/content/npcs';
import { TICK_HZ } from '../../src/content/tuning';
import { CELL_RES, cellOf } from '../../src/content/world/format';
import { SPROUTVALE_CONTENT, type RegionContent } from '../../src/content/world/sproutvaleContent';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';
import type { Entity } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import type { SimWorld } from '../../src/sim/SimWorld';
import { VILLAGE_Y, evs, interact, stand, standBy, tick1, ui, village } from './m3Helpers';

/**
 * Pacha L1 (expansion plan §5.6, Review Focus 3): residents walk a loop and pause at its points,
 * stop and face you while you talk, bark a line when you pass, and travellers move to their next
 * stop when you rest. Test-only residents: no real NPC has a route, a bark or a journey yet.
 */

const V = VILLAGE_Y;
const BODY = { radius: 0.4, height: 1.8 };
const ROUTE: [number, number][] = [[210, 20], [220, 20], [220, 30]];
const PAUSE_S = 1;

const TEST_NPCS: Record<string, NpcDef> = {
  test_walker: { id: 'test_walker', name: 'Walker', model: 'npc_test_walker', dialogue: 'test_walker', body: BODY, route: { points: ROUTE, pause: PAUSE_S, task: 'sweep' } },
  test_barker_a: { id: 'test_barker_a', name: 'Barker A', model: 'npc_test_barker_a', dialogue: 'test_barker', body: BODY, bark: 'bark_a' },
  test_barker_b: { id: 'test_barker_b', name: 'Barker B', model: 'npc_test_barker_b', dialogue: 'test_barker', body: BODY, bark: 'bark_b' },
  test_traveller: { id: 'test_traveller', name: 'Traveller', model: 'npc_test_traveller', dialogue: 'test_barker', body: BODY, travel: { stops: ['stop_a', 'stop_b'] } },
};

const line = (text: string) => ({ speaker: 'Test', text });

beforeAll(() => {
  Object.assign(NPCS, TEST_NPCS);
  DIALOGUE.test_walker = { id: 'test_walker', entry: [{ node: 'hi' }], nodes: { hi: line('Mind the broom.') } };
  DIALOGUE.test_barker = { id: 'test_barker', entry: [{ node: 'hi' }], nodes: { hi: line('Hello.'), bark_a: line('Lovely day.'), bark_b: line('Watch the hens.') } };
});

afterAll(() => {
  for (const id of Object.keys(TEST_NPCS)) delete NPCS[id];
  delete DIALOGUE.test_walker;
  delete DIALOGUE.test_barker;
});

type Who = keyof typeof TEST_NPCS;
const PLACES: Record<Who, [number, number]> = {
  test_walker: [210, 20],
  test_barker_a: [240, 40],
  test_barker_b: [244, 40],
  test_traveller: [200, 50],
};

/** A small region over the test village's flat cells: the residents asked for, a shrine and two stops. */
function region(who: Who[]): RegionContent {
  return {
    npcs: who.map((id) => ({ id, npc: id, pos: [PLACES[id][0], V, PLACES[id][1]] as [number, number, number], yaw: 0 })),
    shrines: [{ id: 'test_shrine', pos: [280, V, 10], yaw: 0 }],
    chests: [],
    enemies: [],
    triggers: [
      { id: 'stop_a', pos: [300, V, 100], radius: 4 },
      { id: 'stop_b', pos: [230, V, 110], radius: 4 },
    ],
  };
}

const npc = (w: SimWorld, id: string): Entity => w.entities.find((e) => e.npc?.id === id)!;
const flatDist = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);
const angleDiff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** Park the player far from everyone (no bark, no talk). */
const park = (w: SimWorld) => stand(w, 300, 60);

function placeNobu(w: SimWorld, id: string) {
  const home = SPROUTVALE_CONTENT.npcs.find(n => n.id === id)!;
  const [x, , z] = home.pos;
  const [cx, cz] = cellOf(x, z);
  w.loadCell({ cx, cz, heights: new Float32Array(CELL_RES * CELL_RES).fill(V), shapes: [] });
  w.populateWorld({ ...region([]), npcs: [{ ...home, pos: [x, V, z] }] });
  const dog = npc(w, id);
  return { dog, x, z };
}

describe('wander routes', () => {
  it.each([['nobu', 'sniff'], ['nobu_pass', 'look']])('%s leaves a %s to greet a visitor', async (id, rest) => {
    const { w } = await village({ populate: false });
    try {
      const { dog } = placeNobu(w, id);
      for (let i = 0; i < 10 * TICK_HZ && !dog.npc!.walk?.rest; i++) tick1(w);
      const walk = dog.npc!.walk!;
      expect(walk.rest).toBe(rest);
      const leg = walk.leg;
      const pos = { ...dog.tf.pos };
      for (let i = 0; i < TICK_HZ; i++) tick1(w);
      standBy(w, id, 1.5);
      tick1(w);
      expect(walk.greeting).toBe(true);
      expect(walk.rest).toBeUndefined();
      expect(walk.leg).toBe(leg);
      expect(dog.tf.pos).toEqual(pos);
      park(w);
      for (let i = 0; i < TICK_HZ; i++) tick1(w);
      expect(walk.leg).toBe(leg + 1);
      expect(walk.rest).toBeUndefined();
      expect(flatDist(dog.tf.pos, pos.x, pos.z)).toBeGreaterThan(0);
    } finally {
      w.dispose();
    }
  });

  it.each(['nobu', 'nobu_pass'])('%s walks every stop, stays close to home and repeats', async id => {
    const { w } = await village({ populate: false });
    try {
      const { dog, x, z } = placeNobu(w, id);
      const points = NPCS[id].route!.points;
      const stops: number[] = [];
      const rests = new Set<string>();
      let radius = 0;
      let maxStep = 0;
      for (let i = 0; i < 55 * TICK_HZ && stops.length <= points.length; i++) {
        tick1(w);
        const { pos, prevPos } = dog.tf;
        radius = Math.max(radius, flatDist(pos, x, z));
        maxStep = Math.max(maxStep, flatDist(pos, prevPos.x, prevPos.z));
        const walk = dog.npc!.walk!;
        if (walk.wait && stops.at(-1) !== walk.leg) {
          stops.push(walk.leg);
          rests.add(walk.rest ?? 'idle');
          expect(flatDist(pos, ...points[walk.leg])).toBeLessThan(0.03);
          expect(w.locate(id)).toMatchObject({ x: pos.x, z: pos.z });
        }
      }
      expect(stops).toEqual([...points.keys(), 0]);
      expect(rests).toEqual(new Set(['idle', 'sniff', 'look']));
      expect(radius).toBeGreaterThan(3);
      expect(radius).toBeLessThanOrEqual(4);
      expect(maxStep * TICK_HZ).toBeCloseTo(0.72, 3);
    } finally {
      w.dispose();
    }
  });


  it('an NPC walks its loop and pauses at each point', async () => {
    const { w } = await village({ content: region(['test_walker']) });
    park(w);
    const e = npc(w, 'test_walker');
    // At each tick: which route point it stands on (or -1 while walking), and its heading.
    const at: number[] = [];
    const yaw: number[] = [];
    let maxStep = 0;
    for (let i = 0; i < 45 * TICK_HZ; i++) {
      const before = { ...e.tf.pos };
      tick1(w);
      maxStep = Math.max(maxStep, flatDist(e.tf.pos, before.x, before.z));
      at.push(ROUTE.findIndex(([x, z]) => flatDist(e.tf.pos, x, z) < 0.05));
      yaw.push(e.tf.yaw);
    }
    // Never faster than a walk.
    expect(maxStep).toBeLessThanOrEqual(WALK_SPEED / TICK_HZ + 1e-6);
    expect(maxStep).toBeGreaterThan(WALK_SPEED / TICK_HZ - 1e-3);
    // Runs of standing on a point, in order: 0, 1, 2, 0, … each held for its pause.
    const visits: { point: number; from: number; ticks: number }[] = [];
    at.forEach((pt, i) => {
      if (pt < 0) return;
      const last = visits[visits.length - 1];
      if (last && last.point === pt && at[i - 1] === pt) last.ticks++;
      else visits.push({ point: pt, from: i, ticks: 1 });
    });
    expect(visits.slice(0, 5).map((s) => s.point)).toEqual([0, 1, 2, 0, 1]);
    // The first visit is cut short by when the test started counting; the later ones are whole.
    for (const s of visits.slice(1, 4)) expect(s.ticks).toBeGreaterThanOrEqual(PAUSE_S * TICK_HZ - 1);
    // Paused at a point, it faces its task: the way it walked in (point 1 is reached going +X).
    const mid = visits[1].from + Math.floor(visits[1].ticks / 2);
    expect(angleDiff(yaw[mid], Math.PI / 2)).toBeLessThan(0.05);
    w.dispose();
  });

  it('talking stops it and turns it to face you; it resumes after', async () => {
    const { w, p } = await village({ content: region(['test_walker']) });
    park(w);
    const e = npc(w, 'test_walker');
    // Wait until it is walking the first leg (+X), a few metres along.
    for (let i = 0; i < 20 * TICK_HZ && !(e.tf.pos.x > 213 && e.tf.pos.x < 217); i++) tick1(w);
    expect(e.tf.pos.x).toBeGreaterThan(213);
    standBy(w, 'test_walker', 1.5);
    tick1(w, interact());
    expect(p.progress!.dialogue?.npc).toBe('test_walker');
    const held = { ...e.tf.pos };
    for (let i = 0; i < 2 * TICK_HZ; i++) tick1(w);
    // Stopped where it was, and facing the player.
    expect(flatDist(e.tf.pos, held.x, held.z)).toBeLessThan(1e-6);
    const face = Math.atan2(p.tf.pos.x - e.tf.pos.x, p.tf.pos.z - e.tf.pos.z);
    expect(angleDiff(e.tf.yaw, face)).toBeLessThan(0.05);
    // Leave the talk: it walks on and reaches the next point.
    tick1(w, ui([{ kind: 'closeMenu' }]));
    park(w);
    for (let i = 0; i < 10 * TICK_HZ && flatDist(e.tf.pos, 220, 20) > 0.05; i++) tick1(w);
    expect(flatDist(e.tf.pos, 220, 20)).toBeLessThan(0.05);
    w.dispose();
  });

  it('a walking merchant waits while you shop', async () => {
    const { w, p } = await village({ content: region(['test_walker']) });
    park(w);
    NPCS.test_walker.merchant = 'test_walker_shop';
    try {
      const e = npc(w, 'test_walker');
      for (let i = 0; i < 20 * TICK_HZ && !(e.tf.pos.x > 213 && e.tf.pos.x < 217); i++) tick1(w);
      p.progress!.shop = 'test_walker_shop';
      const held = { ...e.tf.pos };
      for (let i = 0; i < TICK_HZ; i++) tick1(w);
      expect(flatDist(e.tf.pos, held.x, held.z)).toBeLessThan(1e-6);
    } finally {
      delete NPCS.test_walker.merchant;
    }
    w.dispose();
  });

  it('its quest marker follows it', async () => {
    const { w } = await village({ content: region(['test_walker']) });
    park(w);
    const e = npc(w, 'test_walker');
    for (let i = 0; i < 6 * TICK_HZ; i++) tick1(w);
    const at = w.view().locate('test_walker')!;
    expect(flatDist(at, 210, 20)).toBeGreaterThan(1);
    expect(flatDist(at, e.tf.pos.x, e.tf.pos.z)).toBeLessThan(1e-6);
    w.dispose();
  });

  it("a route can't leave the cell its NPC streams with", () => {
    // Every NPC in the game that has a route or a journey, over the whole world's content.
    const real = Object.fromEntries(Object.entries(NPCS).filter(([id]) => !(id in TEST_NPCS)));
    expect(routeProblems(real, WORLD_CONTENT)).toEqual([]);
    // The test walker is fine where it stands, and the check catches one that would walk out.
    expect(routeProblems(TEST_NPCS, region(['test_walker', 'test_traveller']))).toEqual([]);
    const strays: Record<string, NpcDef> = {
      stray: { ...TEST_NPCS.test_walker, id: 'stray', route: { points: [[210, 20], [250, 70]] } },
      lost: { ...TEST_NPCS.test_walker, id: 'lost' },
      roamer: { ...TEST_NPCS.test_traveller, id: 'roamer', route: { points: [[0, 0], [40, 0]] }, travel: { stops: ['stop_a', 'nowhere'] } },
    };
    const content: RegionContent = {
      ...region([]),
      npcs: [
        { id: 'stray', npc: 'stray', pos: [210, V, 20], yaw: 0 },
        { id: 'roamer', npc: 'roamer', pos: [200, V, 50], yaw: 0 },
      ],
    };
    const problems = routeProblems(strays, content);
    // A point in another cell, a routed NPC placed nowhere, a stop that isn't a trigger, and a
    // traveller's loop (offsets from where it stands) that runs out of its stop's cell.
    expect(problems.some((s) => s.includes('stray') && s.includes('250'))).toBe(true);
    expect(problems.some((s) => s.includes('lost'))).toBe(true);
    expect(problems.some((s) => s.includes('roamer') && s.includes('nowhere'))).toBe(true);
    expect(problems.some((s) => s.includes('roamer') && s.includes('stop_a'))).toBe(true);
    expect(problems).toHaveLength(4);
  });

  it('a route keeps to dry, clear, level ground, away from camps', () => {
    // A test ground over cell (3, 0): flat at V, a 1 m ledge for x > 240, a pool at (220, 50), a
    // prop at (200, 40), and a grunt camp at (250, 15).
    const ground: RouteGround = {
      heightAt: (x, z) => (x < 192 || x >= 256 || z < 0 || z >= 64 ? null : x > 240 ? V + 1 : V),
      waterEdge: (x, z) => Math.hypot(x - 220, z - 50) - 3,
      propEdge: (x, z) => Math.hypot(x - 200, z - 40) - 1,
    };
    const content: RegionContent = {
      ...region([]),
      camps: [{ id: 'test_camp', pos: [250, V, 15], members: [{ def: 'grunt', at: [0, 0] }] }],
    };
    const walker = (id: string, points: [number, number][]): NpcDef => ({ ...TEST_NPCS.test_walker, id, route: { points } });
    const defs: Record<string, NpcDef> = {
      fine: walker('fine', [[210, 20], [220, 20]]),
      wet: walker('wet', [[210, 50], [230, 50]]),
      blocked: walker('blocked', [[195, 40], [205, 40]]),
      ledge: walker('ledge', [[235, 55], [245, 55]]),
      campside: walker('campside', [[236, 15], [238, 15]]),
    };
    content.npcs = Object.keys(defs).map((id) => ({ id, npc: id, pos: [defs[id].route!.points[0][0], V, defs[id].route!.points[0][1]] as [number, number, number], yaw: 0 }));
    const problems = routeProblems(defs, content, ground);
    const about = (id: string) => problems.filter((s) => s.startsWith(`${id}:`));
    expect(about('fine')).toEqual([]);
    expect(about('wet').some((s) => s.includes('water'))).toBe(true);
    expect(about('blocked').some((s) => s.includes('prop'))).toBe(true);
    expect(about('ledge').some((s) => s.includes('height'))).toBe(true);
    // A grunt sees 14 m; a route must keep 4 m more than that from any camp member.
    expect(250 - 238).toBeLessThan(ENEMIES.grunt.aggroRange + 4);
    expect(about('campside').some((s) => s.includes('test_camp'))).toBe(true);
    // Without a ground the camp rule still holds; the others need the baked cells.
    expect(routeProblems(defs, content).filter((s) => !s.startsWith('campside:'))).toEqual([]);
  });
});

describe('travellers', () => {
  it('a traveller moves to its next stop on a rest', async () => {
    const { w } = await village({ content: region(['test_traveller']) });
    const e = npc(w, 'test_traveller');
    const restOnce = () => {
      standBy(w, 'test_shrine', 1.5);
      tick1(w, interact());
      tick1(w, ui([{ kind: 'rest' }]));
      tick1(w, ui([{ kind: 'closeMenu' }]));
      for (let i = 0; i < 5; i++) tick1(w);
    };
    expect(flatDist(e.tf.pos, 200, 50)).toBeLessThan(1e-6);
    restOnce();
    expect(flatDist(e.tf.pos, 300, 100)).toBeLessThan(1e-6);
    expect(e.tf.pos.y).toBeCloseTo(V, 1);
    expect(flatDist(w.view().locate('test_traveller')!, 300, 100)).toBeLessThan(1e-6);
    restOnce();
    expect(flatDist(e.tf.pos, 230, 110)).toBeLessThan(1e-6);
    restOnce();
    expect(flatDist(e.tf.pos, 300, 100)).toBeLessThan(1e-6);
    // Where it is going is saved: a new session starts it at the same stop.
    const save = w.toSave({ savedAt: 'now', build: 'test', region: 'sproutvale' });
    expect(save.world.flags[travelFlag('test_traveller')]).toBe(1);
    w.dispose();
    const next = await village({ content: region(['test_traveller']) });
    next.w.applySave(save);
    for (let i = 0; i < 3; i++) tick1(next.w);
    expect(flatDist(npc(next.w, 'test_traveller').tf.pos, 300, 100)).toBeLessThan(1e-6);
    next.w.dispose();
  });
});

describe('barks', () => {
  const barks = (ev: readonly SimEvent[]) => evs(ev, 'npcBark');

  it('a bark fires once on approach, then not again for 120 s', async () => {
    const { w } = await village({ content: region(['test_barker_a']) });
    park(w);
    for (let i = 0; i < 5; i++) expect(barks(tick1(w))).toEqual([]);
    const fired: { tick: number; npc: string; node: string }[] = [];
    const run = (ticks: number, at: [number, number]) => {
      for (let i = 0; i < ticks; i++) {
        stand(w, at[0], at[1]);
        const t = w.now;
        for (const b of barks(tick1(w))) fired.push({ tick: t, npc: b.npc, node: b.node });
      }
    };
    const near: [number, number] = [240, 40 - (BARK_RADIUS - 2)];
    const far: [number, number] = [240, 40 - (BARK_RADIUS + 6)];
    const start = w.now;
    run(10 * TICK_HZ, near);
    expect(fired).toEqual([{ tick: start, npc: 'test_barker_a', node: 'bark_a' }]);
    // Away and back within the cooldown: nothing.
    run(5 * TICK_HZ, far);
    run(40 * TICK_HZ, near);
    expect(fired).toHaveLength(1);
    // Away, and back once the cooldown has run out: one more.
    run((BARK_COOLDOWN_S - 50) * TICK_HZ, far);
    expect(w.now - start).toBeGreaterThanOrEqual(BARK_COOLDOWN_S * TICK_HZ);
    run(10 * TICK_HZ, near);
    expect(fired).toHaveLength(2);
    expect(fired[1].tick - fired[0].tick).toBeGreaterThanOrEqual(BARK_COOLDOWN_S * TICK_HZ);
    w.dispose();
  });

  it('two barks never show at once', async () => {
    const { w } = await village({ content: region(['test_barker_a', 'test_barker_b']) });
    // Between the two, within reach of both.
    const fired: { tick: number; npc: string }[] = [];
    for (let i = 0; i < 20 * TICK_HZ; i++) {
      stand(w, 242, 38);
      const t = w.now;
      for (const b of barks(tick1(w))) fired.push({ tick: t, npc: b.npc });
    }
    // Both speak (the second waits for the first's bubble to go), one at a time.
    expect(fired.map((f) => f.npc).sort()).toEqual(['test_barker_a', 'test_barker_b']);
    expect(Math.abs(fired[1].tick - fired[0].tick)).toBeGreaterThanOrEqual(BARK_SHOW_S * TICK_HZ);
    w.dispose();
  });

  it('a resident in a talk does not bark at you', async () => {
    const { w, p } = await village({ content: region(['test_barker_a']) });
    standBy(w, 'test_barker_a', 1.5);
    const first = tick1(w, interact());
    expect(p.progress!.dialogue?.npc).toBe('test_barker_a');
    expect(barks(first)).toEqual([]);
    for (let i = 0; i < 2 * TICK_HZ; i++) expect(barks(tick1(w))).toEqual([]);
    w.dispose();
  });
});

describe('determinism', () => {
  /** Walk, talk, bark and rest, on a fixed script. */
  async function run(snapAt?: number): Promise<number[]> {
    const { w } = await village({ content: region(['test_walker', 'test_barker_a', 'test_barker_b', 'test_traveller']) });
    const hashes: number[] = [];
    const script = (i: number) => {
      if (i === 100) standBy(w, 'test_shrine', 1.5);
      if (i === 101) return interact();
      if (i === 102) return ui([{ kind: 'rest' }]);
      if (i === 103) return ui([{ kind: 'closeMenu' }]);
      if (i === 200) stand(w, 242, 38);
      if (i === 600) standBy(w, 'test_walker', 1.5);
      if (i === 601) return interact();
      if (i === 700) return ui([{ kind: 'closeMenu' }]);
      return undefined;
    };
    let snap: ReturnType<SimWorld['snapshot']> | null = null;
    for (let i = 0; i < 1200; i++) {
      if (i === snapAt) snap = w.snapshot();
      tick1(w, script(i));
      if (i % 50 === 49) hashes.push(w.hash());
    }
    if (snap) {
      // A rewind to the snapshot replays the same ticks to the same state.
      w.restore(snap);
      for (let i = snapAt!; i < 1200; i++) {
        tick1(w, script(i));
        if (i % 50 === 49) hashes.push(w.hash());
      }
    }
    w.dispose();
    return hashes;
  }

  it('replays give the same hash', async () => {
    const a = await run();
    const b = await run();
    expect(b).toEqual(a);
    // Walking and travelling changed the state: the hashes aren't all one value.
    expect(new Set(a).size).toBeGreaterThan(10);
    const withRestore = await run(400);
    const replayed = withRestore.slice(a.length);
    expect(replayed).toEqual(a.slice(a.length - replayed.length));
  });
});
