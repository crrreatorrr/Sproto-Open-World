import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DIALOGUE } from '../../src/content/dialogue';
import { getDungeon } from '../../src/content/dungeons/catalog';
import { SANDBOX } from '../../src/content/sandbox';
import { ANCHOR_LUCIDITY, DREAMCATCHER, LUCIDITY_DRAIN_PER_S, LUCIDITY_START } from '../../src/content/dream';
import { BARK_RADIUS } from '../../src/content/life';
import { NPCS, type NpcDef } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import { portalOpenFlag, ROOTDEEP_PORTALS } from '../../src/content/packs/rootdeep';
import { CELL_RES, CELL_SIZE, type CellColliders } from '../../src/content/world/format';
import { BELL_REGION } from '../../src/content/packs/bellmere';
import { FROST_REGION } from '../../src/content/packs/frostspine';
import { MAPLE_REGION } from '../../src/content/packs/maple';
import { WILLOW_REGION } from '../../src/content/packs/willowrun';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';
import { zoneAt } from '../../src/content/world/zones';
import { DUNGEON_OF_SHRINE } from '../../src/content/dungeons/catalog';
import type { RegionContent } from '../../src/content/world/sproutvaleContent';
import { migrate } from '../../src/save/migrations';
import type { SaveFile } from '../../src/save/schema';
import { resolveHit, type HitInfo } from '../../src/sim/combat/hits';
import { idleInput, type InputCommand } from '../../src/sim/commands';
import type { SimEvent } from '../../src/sim/events';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';
import { SIM_HZ } from '../../src/sim/combat/ballistics';
import { evs, interact, stand, standBy, tick1, ui, village, yawTo, VILLAGE_Y, type Village } from './m3Helpers';

/**
 * The dream layer (expansion plan §4.1; implementation plan D1, Review Focus 2 and 4): Sleep at an
 * overworld shrine with the Dreamcatcher, lucidity drains, layered placements swap, dreams never kill.
 */

const META = { savedAt: '2026-12-08T12:00:00.000Z', build: 'test', region: 'sproutvale' };

/** Test fixtures: a reality-check sign and a dream anchor (real ones are C1's content). */
const SIGN = 'test_dream_sign';
const ANCHOR = 'test_dream_anchor';
const BRIDGE = 'test_dream_bridge';
const BRIDGE_AT = { x: 250, z: 30 };

const CONTENT: RegionContent = {
  npcs: [{ id: 'elder_pepe', npc: 'elder_pepe', pos: [262, VILLAGE_Y, 68], yaw: Math.PI, layer: 'waking' }],
  shrines: [{ id: 'shrine_first_light', pos: [240, VILLAGE_Y, 62], yaw: 0 }],
  chests: [],
  objects: [
    { id: SIGN, pos: [230, VILLAGE_Y, 80], yaw: 0 },
    { id: ANCHOR, pos: [220, VILLAGE_Y, 80], yaw: 0, layer: 'dream' },
  ],
  obstacles: [{ id: BRIDGE, model: 'dream_stairs', pos: [BRIDGE_AT.x, VILLAGE_Y, BRIDGE_AT.z], yaw: 0, shape: { kind: 'box', half: [2, 1.5, 2], yaw: 0 }, layer: 'dream' }],
  enemies: [],
  triggers: [],
};

beforeAll(() => {
  OBJECTS[SIGN] = { id: SIGN, name: 'Signpost', verb: 'Read', model: 'signpost', dreamNode: 'dream', effects: [{ setFlag: 'test.sign.read' }] };
  OBJECTS[ANCHOR] = { id: ANCHOR, name: 'Dream Anchor', verb: 'Hold', model: 'dream_anchor', dreamAnchor: true };
  DIALOGUE[SIGN] = { id: SIGN, entry: [], nodes: { dream: { speaker: 'Signpost', text: 'THE WORDS WILL NOT HOLD STILL.' } } };
});

afterAll(() => {
  delete OBJECTS[SIGN];
  delete OBJECTS[ANCHOR];
  delete DIALOGUE[SIGN];
});

const sleep = (): InputCommand => ui([{ kind: 'sleep' }]);
const wake = (): InputCommand => ui([{ kind: 'wake' }]);
const refusals = (ev: ReturnType<typeof tick1>, action: string) => evs(ev, 'refused').filter((r) => r.action === action);

async function dreamWorld(seed = 1): Promise<Village> {
  return village({ content: structuredClone(CONTENT), seed });
}

/** Give the Dreamcatcher (test setup, as the debug hook does). */
function giveDreamcatcher(v: Village): void {
  v.prog().inventory[DREAMCATCHER] = 1;
}

/** Stand at the shrine with its menu open. */
function atShrine(w: SimWorld): void {
  standBy(w, 'shrine_first_light');
  tick1(w, interact());
}

/** Fall asleep at the Shrine of First Light. */
function fallAsleep(v: Village): ReturnType<typeof tick1> {
  giveDreamcatcher(v);
  atShrine(v.w);
  return tick1(v.w, sleep());
}

/** The highest point under (x, z), from above. */
function topAt(w: SimWorld, x: number, z: number): number {
  const hit = w.view().raycast({ x, y: VILLAGE_Y + 30, z }, { x: 0, y: -1, z: 0 }, 60);
  return hit ? hit.point.y : -Infinity;
}

const elder = (w: SimWorld) => w.entities.find((e) => e.npc?.id === 'elder_pepe')!;

describe('Sleep at a shrine', () => {
  it('sleep is refused without the Dreamcatcher', async () => {
    const v = await dreamWorld();
    atShrine(v.w);
    const ev = tick1(v.w, sleep());
    expect(refusals(ev, 'sleep')).toHaveLength(1);
    expect(v.w.view().dreaming).toBe(false);
    v.w.dispose();
  });

  it('refused away from a shrine', async () => {
    const v = await dreamWorld();
    giveDreamcatcher(v);
    stand(v.w, 280, 100);
    const ev = tick1(v.w, sleep());
    expect(refusals(ev, 'sleep')).toHaveLength(1);
    expect(v.w.view().dreaming).toBe(false);
    v.w.dispose();
  });

  it('sleeping starts a dream at that shrine', async () => {
    const v = await dreamWorld();
    const ev = fallAsleep(v);
    expect(evs(ev, 'dreamStart')).toEqual([{ type: 'dreamStart', entity: v.p.id, shrine: 'shrine_first_light' }]);
    expect(v.w.view().dreaming).toBe(true);
    // It starts full; the tick you fell asleep on is already a tick of dreaming.
    expect(v.w.view().lucidity).toBeCloseTo(LUCIDITY_START - LUCIDITY_DRAIN_PER_S / SIM_HZ, 9);
    expect(v.p.dream?.shrine).toBe('shrine_first_light');
    // Sleeping is resting there: it is the respawn point, and the shrine's menu is closed.
    expect(v.prog().lastShrine).toBe('shrine_first_light');
    expect(v.prog().atShrine).toBeNull();
    v.w.dispose();
  });
});

describe('lucidity', () => {
  it('lucidity drains 1 a second and wakes you at the shrine at 0', async () => {
    const v = await dreamWorld();
    fallAsleep(v);
    expect(LUCIDITY_START).toBe(100);
    expect(LUCIDITY_DRAIN_PER_S).toBe(1);
    stand(v.w, 280, 100);
    // A second of dreaming, counting the tick you fell asleep on.
    for (let i = 1; i < SIM_HZ; i++) tick1(v.w);
    expect(v.w.view().lucidity).toBeCloseTo(LUCIDITY_START - 1, 6);
    let ended: ReturnType<typeof evs<'dreamEnd'>> = [];
    let ticks = SIM_HZ;
    while (!ended.length && ticks < SIM_HZ * 101) {
      ended = evs(tick1(v.w), 'dreamEnd');
      ticks++;
    }
    expect(ended).toEqual([{ type: 'dreamEnd', entity: v.p.id, reason: 'lucidity', shrine: 'shrine_first_light' }]);
    expect(ticks).toBeGreaterThanOrEqual(SIM_HZ * 100 - 1);
    expect(ticks).toBeLessThanOrEqual(SIM_HZ * 100);
    expect(v.w.view().dreaming).toBe(false);
    expect(v.w.view().lucidity).toBe(0);
    const shrine = v.w.locate('shrine_first_light')!;
    expect(Math.hypot(v.p.tf.pos.x - shrine.x, v.p.tf.pos.z - shrine.z)).toBeLessThan(3);
    v.w.dispose();
  });

  it('a dream anchor gives 30, never above 100', async () => {
    expect(ANCHOR_LUCIDITY).toBe(30);
    const v = await dreamWorld();
    fallAsleep(v);
    for (let i = 1; i < 40 * SIM_HZ; i++) tick1(v.w);
    const before = v.w.view().lucidity;
    expect(before).toBeCloseTo(60, 3);
    standBy(v.w, ANCHOR);
    const ev = tick1(v.w, interact());
    expect(evs(ev, 'interact').map((e) => e.object)).toContain(ANCHOR);
    expect(v.w.view().lucidity).toBeCloseTo(before + ANCHOR_LUCIDITY - LUCIDITY_DRAIN_PER_S / SIM_HZ, 6);
    // Spent for this dream: a second press does nothing.
    tick1(v.w);
    const after = v.w.view().lucidity;
    tick1(v.w, interact());
    expect(v.w.view().lucidity).toBeLessThan(after);
    v.w.dispose();

    // At 90 an anchor fills to 100 and no more.
    const v2 = await dreamWorld();
    fallAsleep(v2);
    v2.p.dream!.lucidity = 90;
    standBy(v2.w, ANCHOR);
    tick1(v2.w, interact());
    expect(v2.w.view().lucidity).toBeLessThanOrEqual(LUCIDITY_START);
    expect(v2.w.view().lucidity).toBeCloseTo(LUCIDITY_START - LUCIDITY_DRAIN_PER_S / SIM_HZ, 6);
    v2.w.dispose();
  });
});

describe('layers', () => {
  it('a dream-only bridge is solid only in a dream', async () => {
    const v = await dreamWorld();
    for (let i = 0; i < 3; i++) tick1(v.w);
    expect(topAt(v.w, BRIDGE_AT.x, BRIDGE_AT.z)).toBeCloseTo(VILLAGE_Y, 1);
    fallAsleep(v);
    tick1(v.w);
    expect(topAt(v.w, BRIDGE_AT.x, BRIDGE_AT.z)).toBeGreaterThan(VILLAGE_Y + 1);
    tick1(v.w, ui([{ kind: 'closeMenu' }]));
    atShrine(v.w);
    tick1(v.w, wake());
    tick1(v.w);
    expect(topAt(v.w, BRIDGE_AT.x, BRIDGE_AT.z)).toBeCloseTo(VILLAGE_Y, 1);
    v.w.dispose();
  });

  it('a waking-only villager is gone in a dream', async () => {
    const v = await dreamWorld();
    for (let i = 0; i < 3; i++) tick1(v.w);
    const e = elder(v.w);
    expect(e.offLayer).toBeFalsy();
    expect(v.w.physics.hasCharacter(e.id)).toBe(true);
    standBy(v.w, 'elder_pepe');
    expect(v.w.view().interactTarget(0)?.id).toBe('elder_pepe');
    fallAsleep(v);
    tick1(v.w);
    expect(e.offLayer).toBe(true);
    expect(v.w.physics.hasCharacter(e.id)).toBe(false);
    standBy(v.w, 'elder_pepe');
    expect(v.w.view().interactTarget(0)).toBeNull();
    v.w.dispose();
  });

  it('waking releases only the holds the layer made: an enemy held for another reason stays held', async () => {
    const enemies = [
      { id: 'test_waking_free', def: 'dummy_straw', pos: [300, VILLAGE_Y, 120] as [number, number, number], yaw: 0, layer: 'waking' as const },
      { id: 'test_waking_held', def: 'dummy_straw', pos: [304, VILLAGE_Y, 120] as [number, number, number], yaw: 0, layer: 'waking' as const },
    ];
    const v = await village({ content: { ...structuredClone(CONTENT), enemies } });
    const foe = (x: number) => v.w.entities.find((e) => e.brain?.def === 'dummy_straw' && Math.abs(e.tf.pos.x - x) < 0.5)!;
    const free = foe(300);
    const held = foe(304);
    expect(free.brain!.held).toBeUndefined();
    held.brain!.held = true; // held offstage by some other system
    fallAsleep(v);
    tick1(v.w);
    expect(free.brain!.held, 'held offstage in a dream').toBe(true);
    expect(held.brain!.held).toBe(true);
    atShrine(v.w);
    tick1(v.w, wake());
    tick1(v.w);
    expect(v.w.view().dreaming).toBe(false);
    expect(free.brain!.held, 'the layer released its own hold').toBeUndefined();
    expect(held.brain!.held, 'a hold the layer did not make stays').toBe(true);
    v.w.dispose();
  });

  it('a waking-only villager does not bark at a dreamer; awake it barks, and routes walk on after waking', async () => {
    const BODY = { radius: 0.4, height: 1.8 };
    const extra: Record<string, NpcDef> = {
      test_dream_barker: { id: 'test_dream_barker', name: 'Barker', model: 'npc_test_dream_barker', dialogue: 'test_dream_npc', body: BODY, bark: 'bark' },
      test_dream_walker: { id: 'test_dream_walker', name: 'Walker', model: 'npc_test_dream_walker', dialogue: 'test_dream_npc', body: BODY, route: { points: [[210, 20], [220, 20], [220, 30]], pause: 1, task: 'sweep' } },
    };
    Object.assign(NPCS, extra);
    DIALOGUE.test_dream_npc = { id: 'test_dream_npc', entry: [{ node: 'hi' }], nodes: { hi: { speaker: 'Test', text: 'Hello.' }, bark: { speaker: 'Test', text: 'Lovely day.' } } };
    try {
      const npcs = [
        ...structuredClone(CONTENT).npcs,
        { id: 'test_dream_barker', npc: 'test_dream_barker', pos: [290, VILLAGE_Y, 30] as [number, number, number], yaw: 0, layer: 'waking' as const },
        { id: 'test_dream_walker', npc: 'test_dream_walker', pos: [210, VILLAGE_Y, 20] as [number, number, number], yaw: 0 },
      ];
      const near = (v: Village, ticks: number) => {
        let n = 0;
        for (let i = 0; i < ticks; i++) {
          stand(v.w, 290, 30 - (BARK_RADIUS - 2));
          n += evs(tick1(v.w), 'npcBark').length;
        }
        return n;
      };
      const v = await village({ content: { ...structuredClone(CONTENT), npcs } });
      fallAsleep(v);
      expect(near(v, 60), 'no bark from a villager who is not in the dream').toBe(0);
      // Wake at the shrine: the walker walks its route.
      atShrine(v.w);
      tick1(v.w, wake());
      expect(v.w.view().dreaming).toBe(false);
      const walker = v.w.entities.find((e) => e.npc?.id === 'test_dream_walker')!;
      const from = { ...walker.tf.pos };
      for (let i = 0; i < 120; i++) tick1(v.w);
      expect(Math.hypot(walker.tf.pos.x - from.x, walker.tf.pos.z - from.z), 'the route runs awake').toBeGreaterThan(0.5);
      v.w.dispose();
      // Awake from the start, the same villager barks: the silence above is the dream's.
      const awake = await village({ content: { ...structuredClone(CONTENT), npcs } });
      expect(near(awake, 60)).toBe(1);
      awake.w.dispose();
    } finally {
      for (const id of Object.keys(extra)) delete NPCS[id];
      delete DIALOGUE.test_dream_npc;
    }
  });

  it('a pack that joins mid-dream (addContent) starts in the layer showing', async () => {
    const v = await dreamWorld();
    fallAsleep(v);
    v.w.addContent({ npcs: [{ id: 'test_late_villager', npc: 'elder_pepe', pos: [270, VILLAGE_Y, 90], yaw: 0, layer: 'waking' }] });
    const late = v.w.entities.find((e) => e.npc?.id === 'test_late_villager')!;
    expect(late.offLayer, 'a waking-only villager that joins in a dream is out of it').toBe(true);
    atShrine(v.w);
    tick1(v.w, wake());
    tick1(v.w);
    expect(late.offLayer).toBeUndefined();
    v.w.dispose();
  });

  it('a reality-check object answers with dreamNode only while dreaming', async () => {
    const v = await dreamWorld();
    // In a dream: it answers with its dream line, and is never used up.
    fallAsleep(v);
    standBy(v.w, SIGN);
    const ev = tick1(v.w, interact());
    expect(evs(ev, 'talk')).toEqual([{ type: 'talk', entity: v.p.id, npc: SIGN, node: 'dream' }]);
    expect(evs(ev, 'interact').map((e) => e.object)).toEqual([SIGN]);
    expect(v.prog().dialogue).toEqual({ npc: SIGN, node: 'dream' });
    expect(v.w.world.flags['test.sign.read']).toBeUndefined();
    tick1(v.w, ui([{ kind: 'closeMenu' }]));
    expect(v.w.view().interactTarget(0)?.id).toBe(SIGN);
    // Awake: an ordinary object, with its effects and no dream line.
    atShrine(v.w);
    tick1(v.w, wake());
    tick1(v.w, ui([{ kind: 'closeMenu' }]));
    standBy(v.w, SIGN);
    const awake = tick1(v.w, interact());
    expect(evs(awake, 'talk')).toEqual([]);
    expect(v.w.world.flags['test.sign.read']).toBe(1);
    v.w.dispose();
  });
});

describe('dreams never kill you', () => {
  it('lethal damage in a dream wakes you with full HP instead of killing you', async () => {
    const v = await dreamWorld();
    fallAsleep(v);
    stand(v.w, 290, 110);
    const g = v.w.spawnEnemy('grunt', { x: 290, y: VILLAGE_Y, z: 112 }, Math.PI);
    v.p.vitals!.hp = 5;
    const events: ReturnType<typeof tick1> = [];
    resolveHit({ now: v.w.now, entities: v.w.entities, get: (id) => v.w.get(id), events, motion: new Map(), frozen: new Set() }, g, v.p, {
      move: 'swipe', base: 500, kind: 'physical', poise: 5, from: { ...g.tf.pos },
    } as HitInfo);
    expect(evs(events, 'death')).toEqual([]);
    expect(v.p.combat!.action?.kind).not.toBe('dead');
    const ev = tick1(v.w);
    expect(evs(ev, 'dreamEnd')).toEqual([{ type: 'dreamEnd', entity: v.p.id, reason: 'hurt', shrine: 'shrine_first_light' }]);
    expect(evs(ev, 'death')).toEqual([]);
    expect(v.p.vitals!.hp).toBe(v.p.vitals!.hpMax);
    expect(v.w.view().dreaming).toBe(false);
    const shrine = v.w.locate('shrine_first_light')!;
    expect(Math.hypot(v.p.tf.pos.x - shrine.x, v.p.tf.pos.z - shrine.z)).toBeLessThan(3);
    v.w.dispose();
  });
});

describe('leaving a dream', () => {
  it('travel while dreaming is refused with reason dreaming', async () => {
    const v = await dreamWorld();
    fallAsleep(v);
    v.prog().discoveredShrines.push('shrine_first_light');
    stand(v.w, 280, 100);
    const ev = tick1(v.w, ui([{ kind: 'fastTravel', shrine: 'shrine_first_light' }]));
    const r = refusals(ev, 'fastTravel');
    expect(r).toHaveLength(1);
    expect(r[0].code).toBe('dreaming');
    expect(evs(ev, 'travel')).toEqual([]);
    expect(v.w.view().dreaming).toBe(true);
    v.w.dispose();
  });

  it('every portal is refused while dreaming (a dungeon portal and a Rootdeep mouth), and works awake', async () => {
    const mouth = Object.keys(ROOTDEEP_PORTALS)[0];
    const open = portalOpenFlag(ROOTDEEP_PORTALS[mouth].key); // a surface mouth is sealed until opened
    const portals = [
      { id: 'portal_l01_sproto_landing', pos: [280, VILLAGE_Y, 90] as [number, number, number], yaw: 0 },
      { id: mouth, pos: [290, VILLAGE_Y, 90] as [number, number, number], yaw: 0 },
    ];
    const v = await village({ content: { ...structuredClone(CONTENT), portals } });
    v.w.world.flags[open] = 1;
    fallAsleep(v);
    for (const portal of portals) {
      standBy(v.w, portal.id);
      const ev = tick1(v.w, interact());
      const r = refusals(ev, 'portal');
      expect(r, portal.id).toHaveLength(1);
      expect(r[0].code).toBe('dreaming');
      expect(evs(ev, 'portalTravel'), portal.id).toEqual([]);
      expect(v.w.view().dreaming).toBe(true);
    }
    // Awake, the same portals travel: the refusal above is the dream's, not the setup's.
    const awake = await village({ content: { ...structuredClone(CONTENT), portals } });
    awake.w.world.flags[open] = 1;
    tick1(awake.w);
    for (const portal of portals) {
      standBy(awake.w, portal.id);
      expect(evs(tick1(awake.w, interact()), 'portalTravel'), portal.id).toHaveLength(1);
    }
    v.w.dispose();
    awake.w.dispose();
  });

  it('a save made in a dream loads awake at the shrine', async () => {
    const v = await dreamWorld();
    fallAsleep(v);
    stand(v.w, 290, 110);
    for (let i = 0; i < 30; i++) tick1(v.w);
    const save: SaveFile = JSON.parse(JSON.stringify(v.w.toSave(META)));
    expect(JSON.stringify(save)).not.toContain('lucidity');
    // Into a new world, and into the same one still dreaming.
    const fresh = await dreamWorld();
    fresh.w.applySave(migrate(save));
    v.w.applySave(migrate(save));
    for (const w of [fresh.w, v.w]) {
      tick1(w);
      expect(w.view().dreaming).toBe(false);
      const me = w.playerEntity(0)!;
      expect(me.dream).toBeUndefined();
      const shrine = w.locate('shrine_first_light')!;
      expect(Math.hypot(me.tf.pos.x - shrine.x, me.tf.pos.z - shrine.z)).toBeLessThan(3);
      expect(elder(w).offLayer).toBeFalsy();
      w.dispose();
    }
  });

  it('two replays of the same commands give the same hash', async () => {
    const play = async () => {
      const v = await dreamWorld(7);
      giveDreamcatcher(v);
      standBy(v.w, 'shrine_first_light');
      const script: InputCommand[] = [interact(), sleep(), ...Array.from({ length: 200 }, (_, i) => {
        const c = idleInput(0);
        c.move = { x: Math.sin(i / 20) * 0.5, y: 1 };
        return c;
      })];
      const hashes: number[] = [];
      let dreamt = false;
      for (const c of script) {
        tick1(v.w, c);
        dreamt ||= v.w.view().dreaming;
        hashes.push(v.w.hash());
      }
      expect(dreamt).toBe(true);
      v.w.dispose();
      return hashes;
    };
    const a = await play();
    const b = await play();
    expect(a).toEqual(b);
  });
});

/** A flat cell for a test world far east, in the Rootdeep. */
function flatCell(cx: number, cz: number, h: number): CellColliders {
  return { cx, cz, heights: new Float32Array(CELL_RES * CELL_RES).fill(h), shapes: [] };
}

describe('only in the overworld', () => {
  it('sleep is refused at a shrine in the Rootdeep', async () => {
    const v = await village({ content: { ...structuredClone(CONTENT), shrines: [{ id: 'shrine_rootdeep_lantern', pos: [4200, 0, 40], yaw: 0 }] } });
    for (let cx = 65; cx <= 66; cx++) for (let cz = 0; cz <= 1; cz++) v.w.loadCell(flatCell(cx, cz, 0));
    giveDreamcatcher(v);
    v.w.teleportPlayer(0, { x: 4200, y: 0.05, z: 38.5 });
    v.p.tf.yaw = v.p.tf.prevYaw = 0;
    for (let i = 0; i < 4; i++) tick1(v.w);
    tick1(v.w, interact());
    expect(v.prog().atShrine).toBe('shrine_rootdeep_lantern');
    const ev = tick1(v.w, sleep());
    expect(refusals(ev, 'sleep')).toHaveLength(1);
    expect(v.w.view().dreaming).toBe(false);
    v.w.dispose();
  });

  it('sleep is refused at a shrine in Pacha', async () => {
    const v = await village({ content: { ...structuredClone(CONTENT), shrines: [{ id: 'shrine_pacha_test', pos: [5200, 0, 40], yaw: 0 }] } });
    for (let cx = 81; cx <= 82; cx++) for (let cz = 0; cz <= 1; cz++) v.w.loadCell(flatCell(cx, cz, 0));
    giveDreamcatcher(v);
    v.w.teleportPlayer(0, { x: 5200, y: 0.05, z: 38.5 });
    v.p.tf.yaw = v.p.tf.prevYaw = 0;
    for (let i = 0; i < 4; i++) tick1(v.w);
    tick1(v.w, interact());
    expect(v.prog().atShrine).toBe('shrine_pacha_test');
    const ev = tick1(v.w, sleep());
    expect(refusals(ev, 'sleep')).toHaveLength(1);
    expect(v.w.view().dreaming).toBe(false);
    v.w.dispose();
  });

  it('sleep is refused at a shrine inside a Campaign Dungeon', async () => {
    await initPhysics();
    const w = new SimWorld(SANDBOX, 1);
    w.spawnPlayer(0);
    w.startDungeon('L01');
    for (let i = 0; i < 3; i++) tick1(w);
    w.playerEntity(0)!.progress!.inventory[DREAMCATCHER] = 1;
    const shrine = getDungeon('L01').shrines[0].id;
    const at = w.locate(shrine)!;
    w.teleportPlayer(0, { x: at.x, y: at.y + 0.1, z: at.z - 1.5 });
    const e = w.playerEntity(0)!;
    e.tf.yaw = e.tf.prevYaw = yawTo(at.x, at.z - 1.5, at.x, at.z);
    for (let i = 0; i < 3; i++) tick1(w);
    tick1(w, interact());
    expect(w.playerEntity(0)!.progress!.atShrine).toBe(shrine);
    const ev = tick1(w, sleep());
    expect(refusals(ev, 'sleep')).toHaveLength(1);
    expect(w.view().dreaming).toBe(false);
    w.dispose();
  });
});

describe('dreams in the expansion regions', () => {
  const PACKS = { willowrun: WILLOW_REGION, frostspine: FROST_REGION, maple: MAPLE_REGION, bellmere: BELL_REGION };

  it.each(Object.entries(PACKS))('a dream at the shrine in %s runs and wakes you there, the pack untouched', async (_name, pack) => {
    // The packs place no shrines: you sleep at the overworld shrine nearest the pack's villagers.
    const people = pack.npcs ?? [];
    const cx = people.reduce((a, n) => a + n.pos[0], 0) / people.length;
    const cz = people.reduce((a, n) => a + n.pos[2], 0) / people.length;
    const shrine = WORLD_CONTENT.shrines
      .filter((s) => zoneAt(s.pos[0], s.pos[2]) === 'overworld' && !DUNGEON_OF_SHRINE[s.id])
      .reduce((best, s) => (Math.hypot(s.pos[0] - cx, s.pos[2] - cz) < Math.hypot(best.pos[0] - cx, best.pos[2] - cz) ? s : best));
    const [x, y, z] = shrine.pos;
    const v = await village({ content: { ...structuredClone(CONTENT), shrines: [{ id: shrine.id, pos: [x, y, z], yaw: 0 }] } });
    v.w.addContent(structuredClone(pack));
    const gx = Math.floor(x / CELL_SIZE);
    const gz = Math.floor(z / CELL_SIZE);
    for (let i = gx - 1; i <= gx + 1; i++) for (let j = gz - 1; j <= gz + 1; j++) v.w.loadCell(flatCell(i, j, y));
    giveDreamcatcher(v);
    v.w.teleportPlayer(0, { x, y: y + 0.05, z: z - 1.5 });
    v.p.tf.yaw = v.p.tf.prevYaw = 0;
    for (let i = 0; i < 4; i++) tick1(v.w);
    tick1(v.w, interact());
    expect(v.prog().atShrine).toBe(shrine.id);
    const ev = tick1(v.w, sleep());
    expect(refusals(ev, 'sleep')).toEqual([]);
    expect(v.w.view().dreaming).toBe(true);
    const packIds = new Set(people.map((n) => n.id));
    const packNpcs = v.w.entities.filter((e) => e.npc && packIds.has(e.npc.id));
    expect(packNpcs).toHaveLength(people.length);
    expect(packNpcs.filter((e) => e.offLayer), 'no pack villager is layered, so all stay in the dream').toEqual([]);
    // Run out of lucidity: you wake by that shrine.
    v.p.dream!.lucidity = 0.5;
    let woke: SimEvent[] = [];
    for (let i = 0; i < SIM_HZ && !woke.length; i++) woke = evs(tick1(v.w), 'dreamEnd');
    expect(woke).toHaveLength(1);
    expect(v.w.view().dreaming).toBe(false);
    expect(Math.hypot(v.p.tf.pos.x - x, v.p.tf.pos.z - z)).toBeLessThan(3);
    expect(v.w.entities.filter((e) => e.npc && packIds.has(e.npc.id))).toHaveLength(people.length);
    v.w.dispose();
  });
});
