import { beforeAll, describe, expect, it } from 'vitest';
import { getDungeon } from '../../src/content/dungeons/catalog';
import { SANDBOX } from '../../src/content/sandbox';
import { idleInput } from '../../src/sim/commands';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';
import { SHRINE_ARRIVE_OFFSET } from '../../src/sim/systems/travel';
import { kill } from '../../src/sim/combat/hits';
import { evs, interact, tick1, ui, yawTo } from './m3Helpers';
import { ctxOf } from './m1bHelpers';

/** Shrines inside a Campaign Dungeon: there to use, and a rest moves the respawn point to them. */

beforeAll(async () => {
  await initPhysics();
});

function dungeon(id: 'L01' | 'L07'): SimWorld {
  const w = new SimWorld(SANDBOX, 1);
  w.spawnPlayer(0);
  w.startDungeon(id);
  for (let i = 0; i < 3; i++) tick1(w);
  return w;
}

/** Stand 1.5 m south of a shrine, facing it. */
function standBy(w: SimWorld, id: string): void {
  const at = w.locate(id)!;
  w.teleportPlayer(0, { x: at.x, y: at.y + 0.1, z: at.z - 1.5 });
  const e = w.playerEntity(0)!;
  e.tf.yaw = e.tf.prevYaw = yawTo(at.x, at.z - 1.5, at.x, at.z);
  for (let i = 0; i < 3; i++) tick1(w);
}

describe('dungeon shrines in the sim', () => {
  it('a dungeon spawns its shrines, and only those', () => {
    const w = dungeon('L01');
    const found = w.entities.filter((e) => e.interactable?.kind === 'shrine').map((e) => e.interactable!.id);
    expect(found).toEqual(getDungeon('L01').shrines.map((s) => s.id));
    w.dispose();
  });

  it('says when a switch is close enough to work, and Interact works it', () => {
    const w = dungeon('L01');
    const sw = getDungeon('L01').mechanisms.find((m) => m.kind === 'switch')!;
    expect(w.view().switchInReach).toBeNull();
    w.teleportPlayer(0, { x: sw.pos[0] - 1.6, y: sw.pos[1] - 1.1, z: sw.pos[2] });
    for (let i = 0; i < 3; i++) tick1(w);
    expect(w.view().switchInReach).toBe(sw.id);
    // It is no entity, so the ordinary target knows nothing of it.
    expect(w.view().interactTarget(0)).toBeNull();
    tick1(w, interact());
    expect(w.dungeon!.activatedSwitches).toEqual([sw.id]);
    expect(w.view().switchInReach).toBeNull();
    w.dispose();
  });

  it('the session moves on from tick to tick', () => {
    const w = dungeon('L01');
    const t = w.dungeon!.tick;
    tick1(w);
    expect(w.dungeon!.tick).toBe(t + 1);
    w.dispose();
  });

  it('you can rest at one: health and tonics back, and it becomes the checkpoint you wake at', () => {
    const w = dungeon('L07');
    const def = getDungeon('L07');
    const shrine = def.shrines[1];
    const p = () => w.playerEntity(0)!;
    expect(w.dungeon!.activeCheckpointId).toBe(def.checkpoints[0].id);
    standBy(w, shrine.id);
    expect(w.dungeon!.activeCheckpointId, 'the shrine is off the checkpoint ring').toBe(def.checkpoints[0].id);
    p().vitals!.hp = 5;
    p().progress!.tonics.charges = 0;
    expect(evs(tick1(w, interact()), 'interact').map((e) => e.object)).toEqual([shrine.id]);
    expect(p().progress!.atShrine).toBe(shrine.id);
    expect(evs(tick1(w, ui([{ kind: 'rest' }])), 'shrineRest').map((e) => e.shrine)).toEqual([shrine.id]);
    expect(p().vitals!.hp).toBe(p().vitals!.hpMax);
    expect(p().progress!.tonics.charges).toBe(p().progress!.tonics.max);
    expect(w.dungeon!.activeCheckpointId).toBe(shrine.checkpointId);
    expect(w.dungeon!.activatedCheckpoints).toContain(shrine.checkpointId);
    expect(w.dungeonEvents.some((e) => e.type === 'checkpointActivated' && e.checkpointId === shrine.checkpointId)).toBe(true);
    tick1(w, ui([{ kind: 'closeMenu' }]));

    // Die somewhere else: you wake beside the shrine.
    w.teleportPlayer(0, { x: def.spawn[0], y: def.spawn[1] + 0.2, z: def.spawn[2] });
    tick1(w);
    p().vitals!.hp = 0;
    p().combat!.action = { kind: 'dead', t: 0 } as never;
    w.tick(new Map([[0, idleInput(0)]]));
    expect(w.dungeonEvents.some((e) => e.type === 'playerRespawn')).toBe(true);
    expect(Math.hypot(p().tf.pos.x - (shrine.pos[0] + SHRINE_ARRIVE_OFFSET), p().tf.pos.z - (shrine.pos[2] + SHRINE_ARRIVE_OFFSET))).toBeLessThan(0.5);
    expect(p().combat?.action?.kind).not.toBe('dead');
    w.dispose();
  });
});

describe("god mode's phone and the dungeon shrines", () => {
  const call = (shrine: string) => ui([{ kind: 'fastTravel', shrine }]);

  it('calls a shrine in another dungeon by loading that dungeon, and only in god mode', () => {
    const w = dungeon('L01');
    const target = getDungeon('L07').shrines[1]!;
    expect(evs(tick1(w, call(target.id)), 'portalTravel')).toHaveLength(0);
    tick1(w, ui([{ kind: 'godMode', on: true }]));
    const [ev] = evs(tick1(w, call(target.id)), 'portalTravel');
    expect(ev).toMatchObject({ to: 'dungeon:L07', shrine: target.id });
    w.dispose();
  });

  it('calls a shrine of this dungeon by moving there', () => {
    const w = dungeon('L07');
    const target = getDungeon('L07').shrines[2]!;
    tick1(w, ui([{ kind: 'godMode', on: true }]));
    const events = tick1(w, call(target.id));
    expect(evs(events, 'travel')).toHaveLength(1);
    expect(evs(events, 'portalTravel')).toHaveLength(0);
    w.dispose();
  });

  it('a dungeon started at a shrine puts you beside it, and that is where you wake', () => {
    const def = getDungeon('L07');
    const sh = def.shrines[1]!;
    const w = new SimWorld(SANDBOX, 1);
    w.spawnPlayer(0);
    w.startDungeon('L07', sh.id);
    for (let i = 0; i < 3; i++) tick1(w);
    const p = w.playerEntity(0)!;
    expect(Math.hypot(p.tf.pos.x - sh.pos[0], p.tf.pos.z - sh.pos[2])).toBeLessThan(3);
    expect(w.dungeon!.activeCheckpointId).toBe(sh.checkpointId);
    // An id from some other dungeon is ignored: the ordinary spawn.
    const w2 = new SimWorld(SANDBOX, 1);
    w2.spawnPlayer(0);
    w2.startDungeon('L01', sh.id);
    const p2 = w2.playerEntity(0)!;
    expect(Math.hypot(p2.tf.pos.x - getDungeon('L01').spawn[0], p2.tf.pos.z - getDungeon('L01').spawn[2])).toBeLessThan(0.5);
    w.dispose();
    w2.dispose();
  });
});

describe('dungeon encounters in the sim', () => {
  /** Walk into L01's first encounter and return its squad. */
  function startFirstEncounter(w: SimWorld) {
    const enc = getDungeon('L01').encounters[0];
    const before = new Set(w.entities.map((e) => e.id));
    w.teleportPlayer(0, { x: enc.triggerPos[0], y: enc.triggerPos[1] + 0.1, z: enc.triggerPos[2] });
    for (let i = 0; i < 3; i++) tick1(w);
    expect(w.dungeon!.activeEncounterId).toBe(enc.id);
    const squad = w.entities.filter((e) => !before.has(e.id) && (e.kind === 'enemy' || e.kind === 'boss'));
    expect(squad.length).toBe(enc.enemies.reduce((n, g) => n + g.count, 0));
    return { enc, squad };
  }
  const ctx = (w: SimWorld) => ctxOf(w);

  it('a squad killed over more than an enemy respawn delay still clears the room (its dead stay down)', () => {
    const w = dungeon('L01');
    const p = w.playerEntity(0)!;
    p.vitals!.hp = 1e9;
    const { enc, squad } = startFirstEncounter(w);
    // One every 3 s: the first is down far longer than any enemy's respawn delay before the last.
    for (const e of squad) {
      if (e.combat!.action?.kind !== 'dead') kill(ctx(w), e, p);
      for (let i = 0; i < 180; i++) {
        p.vitals!.hp = 1e9;
        tick1(w);
      }
    }
    expect(w.dungeon!.encounterStates[enc.id]).toBe('cleared');
    expect(w.dungeon!.activeEncounterId).toBeNull();
    // And the cleared squad never gets up again.
    for (let i = 0; i < 900; i++) tick1(w);
    const up = w.entities.filter((e) => (e.kind === 'enemy' || e.kind === 'boss') && e.combat?.action?.kind !== 'dead');
    expect(up.length).toBe(0);
    w.dispose();
  });

  it('dying mid-encounter clears its squad, so walking back in faces one squad, not two', () => {
    const w = dungeon('L01');
    const p = w.playerEntity(0)!;
    const { squad } = startFirstEncounter(w);
    kill(ctx(w), p, squad[0]);
    for (let i = 0; i < 3; i++) tick1(w);
    expect(p.combat!.action?.kind).not.toBe('dead');
    const { squad: again } = startFirstEncounter(w);
    const up = w.entities.filter((e) => (e.kind === 'enemy' || e.kind === 'boss') && e.combat?.action?.kind !== 'dead');
    expect(up.length).toBe(again.length);
    w.dispose();
  });
});
