import { beforeAll, describe, expect, it } from 'vitest';
import { DUNGEON_LIST, getDungeon } from '../../src/content/dungeons/catalog';
import { DUNGEON_FOES, dungeonFoe, encounterLevel, standInFor } from '../../src/content/dungeons/foes';
import type { DungeonId } from '../../src/content/dungeons/types';
import { ENEMIES } from '../../src/content/enemies';
import { DUNGEON_PORTAL_BY_ID } from '../../src/content/packs/overworldMix';
import { DUNGEON_SITE } from '../../src/content/sandbox';
import { idleInput } from '../../src/sim/commands';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';
import { interact, tick1, ui } from './m3Helpers';

/** What a dungeon's rooms do to the player (QA SIM-02, DNG-01, DNG-03, PLAY-01). */

beforeAll(async () => {
  await initPhysics();
});

function enter(id: DungeonId): SimWorld {
  const w = new SimWorld(DUNGEON_SITE, 1);
  w.spawnPlayer(0);
  w.startDungeon(id);
  for (let i = 0; i < 20; i++) tick1(w);
  return w;
}
/** Every encounter already won, so only the room itself acts on the player. */
function empty(w: SimWorld): void {
  for (const k of Object.keys(w.dungeon!.encounterStates)) w.dungeon!.encounterStates[k] = 'cleared';
}
const all = (kind: string) => DUNGEON_LIST.flatMap((d) => d.mechanisms.filter((m) => m.kind === kind).map((m) => [d.id, m] as const));

describe('hazards and geysers (SIM-02)', () => {
  it.each(all('hazard'))('%s: a hazard burns whoever stands in it, at its rate', (id, m) => {
    const w = enter(id);
    empty(w);
    const p = w.playerEntity(0)!;
    // Off the middle: a cover box stands in L10's pool.
    w.teleportPlayer(0, { x: m.pos[0] - m.size[0] / 2 + 0.6, y: 0.05, z: m.pos[2] });
    const hp = p.vitals!.hp;
    for (let i = 0; i < 60; i++) tick1(w);
    expect(hp - p.vitals!.hp).toBeGreaterThan(m.dps! * 0.9);
    expect(hp - p.vitals!.hp).toBeLessThanOrEqual(m.dps! * 1.05);
    w.dispose();
  });

  it.each(all('geyser'))('%s: a geyser throws the player up', (id, m) => {
    const w = enter(id);
    empty(w);
    const p = w.playerEntity(0)!;
    w.teleportPlayer(0, { x: m.pos[0], y: 0.05, z: m.pos[2] });
    let top = 0;
    for (let i = 0; i < 60; i++) {
      tick1(w);
      top = Math.max(top, p.tf.pos.y);
    }
    expect(top).toBeGreaterThan(2);
    w.dispose();
  });

  it('dying in one wakes you at the checkpoint', () => {
    const w = enter('L07');
    empty(w);
    const m = getDungeon('L07').mechanisms.find((x) => x.kind === 'hazard')!;
    const p = w.playerEntity(0)!;
    w.teleportPlayer(0, { x: m.pos[0], y: 0.05, z: m.pos[2] });
    p.vitals!.hp = 1;
    for (let i = 0; i < 30; i++) tick1(w);
    expect(p.vitals!.hp).toBe(p.vitals!.hpMax);
    expect(w.dungeon!.respawnCount).toBe(1);
    w.dispose();
  });
});

describe('who is in the rooms (DNG-01)', () => {
  it('every kind fights as a real definition, and every mapped one is not a stand-in', () => {
    for (const d of DUNGEON_LIST) for (const enc of d.encounters) {
      const placed = enc.enemies.map((g) => dungeonFoe(g.kind));
      expect(placed.some(Boolean), enc.id).toBe(true);
      for (const id of placed) if (id) expect(ENEMIES[id], id).toBeDefined();
    }
    for (const [kind, id] of Object.entries(DUNGEON_FOES)) if (id) expect(id, kind).not.toBe(standInFor(kind));
  });

  it.each([['L04', 'duel_obama'], ['L06', 'broccoli_head'], ['L08', 'glowie'], ['L09', 'mega_tinubu'], ['L10', 'mega_tinubu']] as const)('%s ends in %s, at the level its portal promises', (id, boss) => {
    const w = enter(id);
    const enc = getDungeon(id).encounters.at(-1)!;
    w.teleportPlayer(0, { x: enc.triggerPos[0], y: 0.1, z: enc.triggerPos[2] });
    for (let i = 0; i < 3; i++) tick1(w);
    const foes = w.entities.filter((e) => e.brain);
    expect(foes.map((e) => e.brain!.def)).toContain(boss);
    for (const e of foes) expect(e.combat!.level).toBe(DUNGEON_PORTAL_BY_ID[id].levelRange[1]);
    expect(dungeonFoe(enc.boss!)).toBe(boss);
    w.dispose();
  });

  it("a boss's adds come in on this side of the wall, wherever it stands", () => {
    for (const [id, dz] of [['L06', -1], ['L06', 1], ['L08', -1], ['L10', 1]] as const) {
      const w = enter(id);
      const enc = getDungeon(id).encounters.at(-1)!;
      w.teleportPlayer(0, { x: enc.triggerPos[0], y: 0.1, z: enc.triggerPos[2] });
      for (let i = 0; i < 3; i++) tick1(w);
      const boss = w.entities.find((e) => e.boss)!;
      const before = new Set(w.entities.map((e) => e.id));
      const [x, y, z] = enc.triggerPos;
      const wall = w.physics.raycast({ x, y: y + 3, z }, { x: 0, y: 0, z: dz }, 60)!;
      const at = { x, y: 0.1, z: z + dz * (wall.distance - 2) };
      boss.tf.pos = { ...at };
      w.physics.teleport(boss.id, at);
      boss.boss!.state = 'fight';
      boss.vitals!.hp = boss.vitals!.hpMax * 0.4;
      w.playerEntity(0)!.vitals!.hp = 1e6;
      for (let i = 0; i < 400 && w.entities.filter((e) => e.brain && !before.has(e.id)).length === 0; i++) tick1(w);
      const adds = w.entities.filter((e) => e.brain && !before.has(e.id)).map((e) => e.id);
      expect(adds.length, id).toBeGreaterThan(0);
      for (let i = 0; i < 60; i++) tick1(w);
      for (const e of w.entities) if (adds.includes(e.id)) expect(e.tf.pos.y, `${id} ${e.brain!.def}`).toBeGreaterThan(-1);
      w.dispose();
    }
  });

  it("a room's level runs over the portal's range", () => {
    const d = getDungeon('L01');
    expect(d.encounters.map((e) => encounterLevel(d, e.id))).toEqual([3, 4, 5]);
  });
});

describe('a sealed room gives no rest (DNG-03)', () => {
  it('refuses while the fight is on, and rests once it is won', () => {
    const w = enter('L01');
    const def = getDungeon('L01');
    const p = w.playerEntity(0)!;
    const enc = def.encounters[2], sh = def.shrines[2];
    w.teleportPlayer(0, { x: enc.triggerPos[0], y: 0.1, z: enc.triggerPos[2] });
    for (let i = 0; i < 3; i++) tick1(w);
    expect(w.dungeon!.activeEncounterId).toBe(enc.id);
    const rest = () => {
      w.teleportPlayer(0, { x: sh.pos[0], y: 0.1, z: sh.pos[2] - 1.5 });
      p.tf.yaw = p.tf.prevYaw = 0;
      for (let i = 0; i < 3; i++) tick1(w);
      p.vitals!.hp = 9;
      tick1(w, interact());
      tick1(w, ui([{ kind: 'rest' }]));
      return p.vitals!.hp;
    };
    expect(rest()).toBeLessThan(20);
    for (const e of [...w.entities]) if (e.brain) (w as unknown as { remove(id: number): void }).remove(e.id);
    p.progress!.atShrine = null;
    tick1(w);
    expect(w.dungeon!.activeEncounterId).toBeNull();
    expect(rest()).toBe(p.vitals!.hpMax);
    w.dispose();
  });
});

describe('the dungeon stands on its own floor (PLAY-01)', () => {
  it.each(DUNGEON_LIST.map((d) => d.id))('%s: solid from the entrance to the exit, with nothing of the yard', (id) => {
    const w = enter(id);
    empty(w);
    const d = getDungeon(id);
    const p = w.playerEntity(0)!;
    const spots = [...d.checkpoints.map((c) => c.pos), ...d.shrines.map((s) => s.pos), ...d.encounters.map((e) => e.triggerPos), d.exit];
    for (const [x, , z] of spots) {
      w.teleportPlayer(0, { x: x + 1.6, y: 0.3, z: z + 1.6 });
      for (let i = 0; i < 20; i++) w.tick(new Map([[0, idleInput(0)]]));
      expect(p.tf.pos.y, `${id} floor at ${x}, ${z}`).toBeGreaterThan(-0.5);
    }
    w.dispose();
  });

  it('a fall out of it comes back to the checkpoint, not the yard', () => {
    const w = enter('L03');
    w.teleportPlayer(0, { x: 60, y: -60, z: 0 });
    tick1(w);
    const [x, , z] = w.dungeon!.activeCheckpointPos;
    const at = w.playerEntity(0)!.tf.pos;
    expect(Math.hypot(at.x - x, at.z - z)).toBeLessThan(1);
    w.dispose();
  });
});
