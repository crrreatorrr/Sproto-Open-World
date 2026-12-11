import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DROPS } from '../../src/content/loot';
import type { Entity } from '../../src/sim/entity';
import { onKill } from '../../src/sim/systems/rpg';
import type { SimWorld } from '../../src/sim/SimWorld';
import { migrate, SAVE_LIMITS } from '../../src/save/migrations';
import { BTN } from './combatHelpers';
import { rpgCtx, stand, tick1, ui, village, VILLAGE_Y, type Village } from './m3Helpers';

/**
 * Collected once per place (expansion plan §3, Task A1): an item a camp's monster always drops, marked
 * `dropOnce`, comes from that camp once. Its key, `"<campId>:<itemId>"`, goes in `Progress.dropsTaken`
 * when the player picks it up, so a drop left on the ground is never lost to the camp.
 */

const PUMPKIN = 'giant_pumpkin';
const fixture = (name: string): Record<string, unknown> =>
  JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'save', 'fixtures', name), 'utf8'));

/** A Bramble Colossus of `camp`, staggered and one light from death, 2.5 m in front of the player (its drops land out of reach). */
function colossusAhead(w: SimWorld, camp: string | undefined): Entity {
  // Each one a step east of the last, clear of the bodies before it.
  const x = 200 + 8 * w.entities.filter((e) => e.brain?.def === 'bramble_colossus').length;
  stand(w, x, 40, { x, z: 50 });
  const c = w.spawnEnemy('bramble_colossus', { x, y: VILLAGE_Y, z: 42.5 }, Math.PI);
  if (camp) c.brain!.camp = camp;
  c.brain!.wasStaggered = true;
  c.vitals!.hp = 1;
  return c;
}

function kill(w: SimWorld, target: Entity): void {
  for (let i = 0; i < 40 && target.combat!.action?.kind !== 'dead'; i++) tick1(w, ui([], i === 0 ? BTN.light : 0));
  expect(target.combat!.action?.kind).toBe('dead');
}

const pumpkinsOnGround = (w: SimWorld) => w.entities.filter((e) => e.pickup?.item === PUMPKIN);

/** Walk over every pumpkin lying on the ground. */
function collect(w: SimWorld): void {
  for (const e of pumpkinsOnGround(w)) {
    stand(w, e.tf.pos.x, e.tf.pos.z);
    tick1(w);
  }
  expect(pumpkinsOnGround(w)).toEqual([]);
}

/** Kill a Colossus of `camp` and pick up what it dropped; the pumpkins it dropped. */
function killAndCollect(v: Village, camp: string | undefined): number {
  kill(v.w, colossusAhead(v.w, camp));
  const dropped = pumpkinsOnGround(v.w).length;
  collect(v.w);
  return dropped;
}

describe('dropOnce (Task A1)', () => {
  it('the Bramble Colossus and the seed-bearing Wisps drop their quest items once per camp', () => {
    expect(DROPS.bramble_colossus.items!.find((i) => i.item === PUMPKIN)!.dropOnce).toBe(true);
    expect(DROPS.wisp_seeded.items!.find((i) => i.item === 'thorn_seed')!.dropOnce).toBe(true);
    // The Iron Root charm a Wisp may drop is gear: found once already, never marked.
    expect(DROPS.wisp_seeded.items!.find((i) => i.item === 'charm_iron_root')!.dropOnce).toBeUndefined();
  });

  it('a dropOnce item drops once per camp', async () => {
    const v = await village({ populate: false });
    expect(killAndCollect(v, 'camp_a')).toBe(1);
    expect(v.prog().inventory[PUMPKIN]).toBe(1);
    expect(v.prog().dropsTaken).toEqual([`camp_a:${PUMPKIN}`]);
    // The camp is back after a rest: its Colossus drops Sprouts again, but no pumpkin.
    expect(killAndCollect(v, 'camp_a')).toBe(0);
    expect(v.prog().inventory[PUMPKIN]).toBe(1);
    v.w.dispose();
  });

  it('another camp still drops it', async () => {
    const v = await village({ populate: false });
    killAndCollect(v, 'camp_a');
    expect(killAndCollect(v, 'camp_b')).toBe(1);
    expect(v.prog().inventory[PUMPKIN]).toBe(2);
    expect(v.prog().dropsTaken).toEqual([`camp_a:${PUMPKIN}`, `camp_b:${PUMPKIN}`]);
    v.w.dispose();
  });

  it('a drop left on the ground is not lost to the camp, and never doubles', async () => {
    const v = await village({ populate: false });
    kill(v.w, colossusAhead(v.w, 'camp_a'));
    expect(pumpkinsOnGround(v.w)).toHaveLength(1);
    // Killed again while the first still lies there: no second pumpkin.
    kill(v.w, colossusAhead(v.w, 'camp_a'));
    expect(pumpkinsOnGround(v.w)).toHaveLength(1);
    // It fades untaken: the camp still owes it.
    pumpkinsOnGround(v.w)[0].pickup!.life = 1;
    tick1(v.w);
    expect(pumpkinsOnGround(v.w)).toEqual([]);
    expect(v.prog().dropsTaken ?? []).toEqual([]);
    expect(killAndCollect(v, 'camp_a')).toBe(1);
    expect(v.prog().inventory[PUMPKIN]).toBe(1);
    v.w.dispose();
  });

  it('a monster outside any camp drops it every time', async () => {
    const v = await village({ populate: false });
    expect(killAndCollect(v, undefined)).toBe(1);
    expect(killAndCollect(v, undefined)).toBe(1);
    expect(v.prog().inventory[PUMPKIN]).toBe(2);
    expect(v.prog().dropsTaken ?? []).toEqual([]);
    v.w.dispose();
  });

  it('rolls the loot stream the same either way', async () => {
    const roll = async (taken: string[] | undefined) => {
      const v = await village({ seed: 7, populate: false });
      if (taken) v.prog().dropsTaken = taken;
      const c = colossusAhead(v.w, 'camp_a');
      const ctx = rpgCtx(v.w);
      onKill(ctx, v.p, c);
      onKill(ctx, v.p, c);
      const out = { rng: structuredClone(ctx.rng), sprouts: ctx.spawned.filter((s) => s.pickup.kind === 'sprouts').map((s) => s.pickup.amount), pumpkins: ctx.spawned.filter((s) => s.pickup.item === PUMPKIN).length };
      v.w.dispose();
      return out;
    };
    const free = await roll(undefined);
    const taken = await roll([`camp_a:${PUMPKIN}`]);
    expect(free.pumpkins).toBe(2);
    expect(taken.pumpkins).toBe(0);
    expect(taken.rng).toEqual(free.rng);
    expect(taken.sprouts).toEqual(free.sprouts);
  });
});

describe('dropsTaken in the save (Task A1)', () => {
  it('dropsTaken survives a save round trip', async () => {
    const v = await village({ populate: false });
    killAndCollect(v, 'camp_a');
    const save = JSON.parse(JSON.stringify(v.w.toSave({ savedAt: '2026-12-10T00:00:00.000Z', build: 'test', region: 'sproutvale' })));
    expect(save.player.dropsTaken).toEqual([`camp_a:${PUMPKIN}`]);
    v.w.dispose();
    const loaded = migrate(save);
    expect(loaded.player.dropsTaken).toEqual([`camp_a:${PUMPKIN}`]);
    const again = await village({ populate: false });
    again.w.applySave(loaded);
    expect(again.prog().dropsTaken).toEqual([`camp_a:${PUMPKIN}`]);
    expect(killAndCollect(again, 'camp_a')).toBe(0);
    expect(killAndCollect(again, 'camp_b')).toBe(1);
    again.w.dispose();
  });

  it('an older save without dropsTaken loads, and every camp still drops', async () => {
    const old = fixture('save-v7.json');
    expect((old.player as Record<string, unknown>).dropsTaken).toBeUndefined();
    const loaded = migrate(old);
    expect(loaded.player.dropsTaken).toBeUndefined();
    const v = await village({ populate: false });
    v.w.applySave(loaded);
    const before = v.prog().inventory[PUMPKIN] ?? 0;
    expect(killAndCollect(v, 'camp_a')).toBe(1);
    expect(v.prog().inventory[PUMPKIN]).toBe(before + 1);
    expect(v.prog().dropsTaken).toEqual([`camp_a:${PUMPKIN}`]);
    v.w.dispose();
  });

  it('a damaged dropsTaken is held to the save limits', async () => {
    const v = await village({ populate: false });
    const save = JSON.parse(JSON.stringify(v.w.toSave({ savedAt: '2026-12-10T00:00:00.000Z', build: 'test', region: 'sproutvale' })));
    v.w.dispose();
    const load = (dropsTaken: unknown) => migrate({ ...save, player: { ...save.player, dropsTaken } }).player.dropsTaken;
    // Not a list: let go, and the save loads as one from before.
    expect(load('camp_a:giant_pumpkin')).toBeUndefined();
    expect(load({ camp_a: 1 })).toBeUndefined();
    // Names only, each once, none too long, at most SAVE_LIMITS.ids of them.
    expect(load(['a:x', 42, null, '', 'a:x', 'x'.repeat(SAVE_LIMITS.idLength + 1), 'b:y'])).toEqual(['a:x', 'b:y']);
    const many = Array.from({ length: SAVE_LIMITS.ids + 50 }, (_, i) => `camp_${i}:${PUMPKIN}`);
    expect(load(many)).toEqual(many.slice(0, SAVE_LIMITS.ids));
  });
});
