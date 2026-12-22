import { beforeAll, describe, expect, it } from 'vitest';
import { DUNGEON_LIST } from '../../src/content/dungeons/catalog';
import type { DungeonBoxPrimitive, DungeonDef } from '../../src/content/dungeons/types';
import { DUNGEON_SITE } from '../../src/content/sandbox';
import { kill } from '../../src/sim/combat/hits';
import { BTN, idleInput } from '../../src/sim/commands';
import { defaultAbilities, type Entity } from '../../src/sim/entity';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';
import { tick1 } from './m3Helpers';

/**
 * Where two dungeon rooms meet: every room is wider than the one before it, and the strip beside the
 * narrower one is walled off. Nobody gets out there, and the way through is as wide as it was.
 */

beforeAll(async () => {
  await initPhysics();
});

const WALL = 0.8;
interface Join {
  id: string;
  d: DungeonDef;
  /** Where the narrower room's floor ends, and where the wider one's starts (L04 has a pit between). */
  from: number;
  to: number;
  /** Half the width of each room. */
  narrow: number;
  wide: number;
}
const joins: Join[] = DUNGEON_LIST.flatMap((d) => {
  const floors = d.solids.filter((s): s is DungeonBoxPrimitive => s.kind === 'box' && s.id.endsWith('-floor'));
  return floors.slice(1).map((f, i) => {
    const prev = floors[i];
    return { id: f.id.replace('-floor', ''), d, from: prev.at[0] + prev.size[0] / 2, to: f.at[0] - f.size[0] / 2, narrow: prev.size[2] / 2, wide: f.size[2] / 2 };
  });
});
const each = joins.map((j) => [j.id, j] as const);

function enter(d: DungeonDef): { w: SimWorld; p: Entity } {
  const w = new SimWorld(DUNGEON_SITE, 1);
  w.spawnPlayer(0);
  w.startDungeon(d.id);
  for (let i = 0; i < 20; i++) tick1(w);
  const p = w.playerEntity(0)!;
  p.progress!.abilities = { ...defaultAbilities(), slide: true, dash: true, doubleJump: true };
  return { w, p };
}
const allClear = (w: SimWorld) => {
  for (const k of Object.keys(w.dungeon!.encounterStates)) w.dungeon!.encounterStates[k] = 'cleared';
};
/** The yaw that walks toward (dx, dz). */
const toward = (dx: number, dz: number) => Math.atan2(dx, dz);

type Way = 'walk' | 'sprint' | 'dash' | 'jump' | 'thrown';
const WAYS: readonly Way[] = ['walk', 'sprint', 'dash', 'jump', 'thrown'];

/** Head from (x, z) along each yaw in turn, 45 ticks each, and say where the player got out, if they did. */
function push(w: SimWorld, p: Entity, j: Join, x: number, z: number, yaws: readonly number[], way: Way): string | null {
  // Whatever a try before left behind: a pit's fall ends at a checkpoint.
  w.teleportPlayer(0, { x, y: 0.05, z });
  tick1(w);
  if (way === 'thrown') {
    p.tf.vel.y = 22;
    p.loco!.grounded = false;
  }
  for (let i = 0; i < yaws.length * 45; i++) {
    const c = idleInput(0);
    c.camYaw = yaws[Math.floor(i / 45)];
    c.move = { x: 0, y: 1 };
    if (way !== 'walk') c.held = BTN.sprint;
    if ((way === 'dash' || way === 'thrown') && i % 45 === 12) c.pressed |= BTN.dash;
    if (way === 'jump' && i % 22 === 4) c.pressed |= BTN.jump;
    if (way === 'thrown' && i === 30) c.pressed |= BTN.jump;
    c.held |= c.pressed;
    w.tick(new Map([[0, c]]));
    const { x: px, y: py, z: pz } = p.tf.pos;
    const inPit = px > j.from - 0.5 && px < j.to + 0.5 && Math.abs(pz) < j.narrow;
    const beside = px < j.to - WALL && Math.abs(pz) > j.narrow + WALL;
    if (beside || (py < -0.5 && !inPit)) return `${way} from (${x}, ${z}): out at ${px.toFixed(1)}, ${py.toFixed(1)}, ${pz.toFixed(1)}`;
    if (py < -0.5) return null;
  }
  return null;
}

describe('the strip beside the narrower room', () => {
  it('is there at all 20 joins', () => {
    expect(joins).toHaveLength(20);
    for (const j of joins) expect(j.wide, j.id).toBeGreaterThan(j.narrow + WALL);
  });

  it.each(each)('%s: nobody gets out there, from either room, however they move', (_, j) => {
    const { w, p } = enter(j.d);
    allClear(w);
    const out: string[] = [];
    const west = toward(-1, 0);
    const east = toward(1, 0);
    for (const s of [-1, 1]) for (const way of WAYS) {
      const outward = toward(0, s);
      // From the wider room: at the middle of the strip, along its outer wall, and into each corner of it.
      for (const z of [j.narrow + 0.5, (j.narrow + j.wide) / 2 + 0.4, j.wide - 0.5]) out.push(push(w, p, j, j.to + 3, s * z, [west, west], way) ?? '');
      out.push(push(w, p, j, j.to + 4, s * (j.wide - 1.5), [toward(-1, s), west], way) ?? '');
      out.push(push(w, p, j, j.to + 4, s * (j.wide - 0.5), [toward(-1, -s), toward(-1, s)], way) ?? '');
      // From the narrower room: along its wall and round the end of it.
      out.push(push(w, p, j, j.from - 2, s * (j.narrow - 0.6), [toward(1, s), outward, west], way) ?? '');
      out.push(push(w, p, j, j.from - 1, s * (j.narrow - 0.6), [east, toward(-1, s), west], way) ?? '');
    }
    w.dispose();
    expect(out.filter(Boolean)).toEqual([]);
  });
});

describe('the way through a join', () => {
  it.each(each)('%s: no wall reaches into it or into either room', (_, j) => {
    for (const s of j.d.solids) {
      if (s.kind !== 'box' || !s.outer) continue;
      const [x, , z] = s.at;
      const [hx, , hz] = s.size.map((v) => v / 2);
      // The doorway, from the narrower room's end to the wider one's start and 3 m into each.
      const across = x + hx > j.from - 3 && x - hx < j.to + 3 && z + hz > -j.narrow + 1e-6 && z - hz < j.narrow - 1e-6;
      expect(across, s.id).toBe(false);
      const inWide = x + hx > j.to + 1e-6 && x - hx < j.to + 3 && z + hz > -j.wide + 1e-6 && z - hz < j.wide - 1e-6;
      expect(inWide, s.id).toBe(false);
    }
  });

  it.each(each)('%s: the player walks through both ways, in the middle and along each wall', (_, j) => {
    const { w, p } = enter(j.d);
    allClear(w);
    // The pit's bridge is 10 m wide.
    const edge = j.to > j.from ? 4.4 : j.narrow - 0.6;
    for (const z of [-edge, 0, edge]) for (const dir of [1, -1]) {
      w.teleportPlayer(0, { x: dir > 0 ? j.from - 3 : j.to + 3, y: 0.05, z });
      for (let i = 0; i < 180; i++) {
        const c = idleInput(0);
        c.camYaw = toward(dir, 0);
        c.move = { x: 0, y: 1 };
        w.tick(new Map([[0, c]]));
      }
      const label = `${dir > 0 ? 'in' : 'back'} at z ${z}`;
      if (dir > 0) expect(p.tf.pos.x, label).toBeGreaterThan(j.to + 2);
      else expect(p.tf.pos.x, label).toBeLessThan(j.from - 2);
      expect(p.tf.pos.y, label).toBeGreaterThan(-0.5);
    }
    w.dispose();
  });
});

describe('the foes of the rooms at a join', () => {
  it.each(each)('%s: the biggest of them fits through both ways, in the middle and along each wall', (_, j) => {
    const { w } = enter(j.d);
    // Both rooms' squads, brought in one after the other.
    const seen = new Map<number, Entity>();
    for (const enc of j.d.encounters) {
      for (const o of j.d.encounters) w.dungeon!.encounterStates[o.id] = o === enc ? 'pending' : 'cleared';
      w.dungeon!.activeEncounterId = null;
      w.teleportPlayer(0, { x: enc.triggerPos[0], y: 0.1, z: enc.triggerPos[2] });
      tick1(w);
      for (const e of w.entities) if (e.brain && e.body && w.physics.hasCharacter(e.id)) seen.set(e.id, e);
    }
    const foe = [...seen.values()].sort((a, b) => b.body!.radius - a.body!.radius)[0];
    // Alone in the way.
    for (const e of w.entities) if (e.id !== foe.id && w.physics.hasCharacter(e.id)) w.physics.removeCharacter(e.id);
    const r = foe.body!.radius;
    const edge = (j.to > j.from ? 5 : j.narrow) - r - 0.1;
    for (const d of j.d.mechanisms) if (d.kind === 'door') w.physics.setDungeonDoorSealed(d.id, false);
    for (const z of [-edge, 0, edge]) for (const dir of [1, -1]) {
      const at = { x: dir > 0 ? j.from - r - 1 : j.to + r + 1, y: 0.05, z };
      const goal = dir > 0 ? j.to + r + 1 : j.from - r - 1;
      w.physics.teleport(foe.id, at);
      for (let i = 0; i < 400 && (goal - at.x) * dir > 0; i++) at.x += w.physics.moveCharacter(foe.id, at, { x: dir * 0.05, y: 0, z: 0 }).moved.x;
      expect((goal - at.x) * dir, `${foe.brain!.def}, radius ${r}, ${dir > 0 ? 'in' : 'back'} at z ${z}`).toBeLessThanOrEqual(0);
    }
    w.dispose();
  });
});

describe('every encounter can still be cleared', () => {
  const foes = (w: SimWorld) => w.entities.filter((e) => (e.kind === 'enemy' || e.kind === 'boss') && e.combat?.action?.kind !== 'dead');
  const cleared: string[] = [];

  it.each(DUNGEON_LIST.map((d) => [d.id, d] as const))('%s: each room fights, clears and opens, with its foes inside, up to the exit', (_, d) => {
    const { w, p } = enter(d);
    const mine = joins.filter((j) => j.d === d);
    const events: string[] = [];
    const tick = (c = idleInput(0)) => {
      p.vitals!.hp = p.vitals!.hpMax;
      w.tick(new Map([[0, c]]));
      for (const ev of w.dungeonEvents) events.push(ev.type === 'encounterCleared' ? `cleared ${ev.encounterId}` : ev.type);
    };
    d.encounters.forEach((enc, n) => {
      w.teleportPlayer(0, { x: enc.triggerPos[0], y: 0.1, z: enc.triggerPos[2] });
      for (let i = 0; i < 5; i++) tick();
      expect(w.dungeon!.activeEncounterId, enc.id).toBe(enc.id);
      const squad = foes(w).length;
      expect(squad, enc.id).toBeGreaterThan(0);
      // The fight, pulled toward both corners of the room's own join as far as it goes (a boss's arena is
      // sealed): the foes come after the player.
      const j = mine[n - 1];
      const corner = { x: j ? j.to : 0, z: j ? j.wide : mine[0].narrow };
      for (const s of [-1, 1]) for (let i = 0; i < 420; i++) {
        const c = idleInput(0);
        c.camYaw = toward(corner.x - p.tf.pos.x, s * corner.z - p.tf.pos.z);
        c.move = { x: 0, y: 1 };
        c.held = BTN.sprint;
        tick(c);
        expect(p.tf.pos.y, enc.id).toBeGreaterThan(-1);
        for (const e of foes(w)) expect(e.tf.pos.y, `${enc.id} ${e.brain?.def}`).toBeGreaterThan(-1);
      }
      expect(foes(w).length, enc.id).toBeGreaterThanOrEqual(squad);
      const ctx = { now: w.now, entities: w.entities, get: (id: number) => w.get(id), events: [], motion: new Map(), frozen: new Set() } as unknown as Parameters<typeof kill>[0];
      for (let i = 0; i < 400 && w.dungeon!.activeEncounterId; i++) {
        for (const e of foes(w)) kill(ctx, e, p);
        tick();
      }
      expect(events, enc.id).toContain(`cleared ${enc.id}`);
      expect(w.dungeon!.sealedDoorIds, enc.id).not.toContain(enc.lockdownDoorId);
      cleared.push(enc.id);
    });
    w.teleportPlayer(0, { x: d.exit[0], y: 0.1, z: d.exit[2] });
    for (let i = 0; i < 5; i++) tick();
    expect(events).toContain('dungeonCleared');
    w.dispose();
  });

  it('that is all 30', () => {
    expect(new Set(cleared).size).toBe(30);
  });
});
