import { beforeAll, describe, expect, it } from 'vitest';
import { DUNGEON_LIST } from '../../src/content/dungeons/catalog';
import type { DungeonId } from '../../src/content/dungeons/types';
import { DUNGEON_SITE } from '../../src/content/sandbox';
import { BTN, idleInput } from '../../src/sim/commands';
import { defaultAbilities } from '../../src/sim/entity';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';
import { tick1 } from './m3Helpers';

/** Nothing throws the player out of a dungeon over its side walls. */

beforeAll(async () => {
  await initPhysics();
});

const geysers = DUNGEON_LIST.flatMap((d) => d.mechanisms.filter((m) => m.kind === 'geyser').map((m) => [m.id, d.id, m] as const));

function enter(id: DungeonId): SimWorld {
  const w = new SimWorld(DUNGEON_SITE, 1);
  w.spawnPlayer(0);
  w.startDungeon(id);
  for (let i = 0; i < 20; i++) tick1(w);
  for (const k of Object.keys(w.dungeon!.encounterStates)) w.dungeon!.encounterStates[k] = 'cleared';
  return w;
}

/** Sprint over a geyser at a side wall (`side`: -1 north, 1 south), with these moves on these ticks of the flight. */
function fly(id: DungeonId, at: readonly number[], side: number, dash: number | null, jump: number | null, dx: number): { lowest: number; thrown: boolean } {
  const w = enter(id);
  const p = w.playerEntity(0)!;
  p.progress!.abilities = { ...defaultAbilities(), dash: true, doubleJump: true };
  w.teleportPlayer(0, { x: at[0] + dx, y: 0.05, z: at[2] - side * 5 });
  let air = -1;
  let lowest = Infinity;
  for (let i = 0; i < 260; i++) {
    const c = idleInput(0);
    c.camYaw = side > 0 ? 0 : Math.PI;
    c.move = { x: 0, y: 1 };
    c.held = BTN.sprint;
    if (air < 0 && p.tf.vel.y > 10) air = i;
    if (air >= 0 && dash !== null && i === air + dash) c.pressed |= BTN.dash;
    if (air >= 0 && jump !== null && i === air + jump) c.pressed |= BTN.jump;
    c.held |= c.pressed;
    w.tick(new Map([[0, c]]));
    lowest = Math.min(lowest, p.tf.pos.y);
  }
  w.dispose();
  return { lowest, thrown: air >= 0 };
}

describe('a geyser and the side walls', () => {
  it.each(geysers)('%s: sprinting at either wall, with a dash, a double jump or both, stays inside', (_, id, m) => {
    const out: string[] = [];
    let thrown = 0;
    // Over the middle and past one side: a cover box stands on L10's first.
    for (const dx of [0, -1.8]) for (const side of [-1, 1]) for (const dash of [null, 10, 25, 40]) for (const jump of [null, 20, 35, 50]) {
      const r = fly(id, m.pos, side, dash, jump, dx);
      if (r.thrown) thrown++;
      if (r.lowest < -1) out.push(`side ${side}, dash ${dash}, double jump ${jump}`);
    }
    expect(thrown).toBeGreaterThanOrEqual(32);
    expect(out).toEqual([]);
  });
});
