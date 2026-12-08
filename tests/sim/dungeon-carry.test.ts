import { beforeAll, describe, expect, it } from 'vitest';
import { getDungeon } from '../../src/content/dungeons/catalog';
import { SANDBOX } from '../../src/content/sandbox';
import { dungeonReturnSave, overworldUrl } from '../../src/save/dungeonReturn';
import type { SaveFile } from '../../src/save/schema';
import { kill } from '../../src/sim/combat/hits';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';
import { ctxOf } from './m1bHelpers';
import { tick1 } from './m3Helpers';

/**
 * QA OW-001: a dungeon portal reloads the page into `?dungeon=…`, which used to start a fresh
 * level-1 character and never save. The dungeon page now loads the save into the dungeon (the app
 * calls startDungeon, then applySave), and a clear writes the save back for the overworld.
 */

beforeAll(async () => {
  await initPhysics();
});

const meta = { savedAt: 'now', build: 'test', region: 'sproutvale' };

/** An overworld save: a level-6 Soldier with 900 Sprouts who last rested at the Shrine of First Light. */
function overworldSave(): SaveFile {
  const w = new SimWorld(SANDBOX, 1);
  w.spawnPlayer(0, undefined, undefined, 'soldier');
  const p = w.playerEntity(0)!.progress!;
  p.level = 6;
  p.sprouts = 900;
  p.lastShrine = 'shrine_first_light';
  w.world.flags.discovered_dungeon_L01 = 1;
  const save = w.toSave(meta);
  w.dispose();
  return save;
}

/** The dungeon page's session: the dungeon, then the save on top (App.play's order). */
function dungeonWith(save: SaveFile): SimWorld {
  const w = new SimWorld(SANDBOX, 1);
  w.spawnPlayer(0, undefined, undefined, save.player.class);
  w.startDungeon('L01');
  w.applySave(save);
  for (let i = 0; i < 3; i++) tick1(w);
  return w;
}

/** Clear every encounter, then stand on the exit (as the QA probe does). */
function clear(w: SimWorld): string[] {
  const def = getDungeon('L01');
  const p = w.playerEntity(0)!;
  const seen: string[] = [];
  for (const enc of def.encounters) {
    w.teleportPlayer(0, { x: enc.triggerPos[0], y: enc.triggerPos[1] + 0.1, z: enc.triggerPos[2] });
    for (let i = 0; i < 3; i++) tick1(w);
    for (const e of w.entities.filter((x) => (x.kind === 'enemy' || x.kind === 'boss') && x.combat?.action?.kind !== 'dead')) kill(ctxOf(w), e, p);
    for (let i = 0; i < 240; i++) {
      p.vitals!.hp = p.vitals!.hpMax;
      tick1(w);
    }
  }
  w.teleportPlayer(0, { x: def.exit[0], y: def.exit[1] + 0.1, z: def.exit[2] });
  for (let i = 0; i < 30; i++) {
    tick1(w);
    for (const e of w.dungeonEvents) seen.push(e.type);
  }
  return seen;
}

describe('a dungeon is played by your own character (OW-001)', () => {
  it('the dungeon starts with the saved character, at the dungeon entrance', () => {
    const w = dungeonWith(overworldSave());
    const e = w.playerEntity(0)!;
    expect(e.progress).toMatchObject({ level: 6, sprouts: 900, class: 'soldier' });
    const spawn = getDungeon('L01').spawn;
    expect(Math.hypot(e.tf.pos.x - spawn[0], e.tf.pos.z - spawn[2])).toBeLessThan(2);
    w.dispose();
  });

  it('a clear goes back into the save, and the overworld gets it', () => {
    const boot = overworldSave();
    const w = dungeonWith(boot);
    const def = getDungeon('L01');
    // A rest at the dungeon's shrine moves the respawn point in here; the overworld has no such place.
    w.playerEntity(0)!.progress!.lastShrine = def.shrines[0].id;
    expect(clear(w)).toContain('returnToOverworld');
    const back = dungeonReturnSave(w.toSave(meta), boot);
    w.dispose();

    expect(back.player.lastShrine).toBe('shrine_first_light');
    expect(back.player.abilities?.slide).toBe(true);
    expect(back.player.sprouts).toBeGreaterThanOrEqual(900 + def.rewardSprouts);
    expect(back.player.dungeonProgress?.L01?.cleared).toBe(true);
    expect(back.world.flags.discovered_dungeon_L01).toBe(1);
    if (def.rewardGun) expect(back.player.inventory[def.rewardGun]).toBe(1);

    const world = new SimWorld(SANDBOX, 1);
    world.spawnPlayer(0);
    world.applySave(back);
    expect(world.playerEntity(0)!.progress).toMatchObject({ class: 'soldier', abilities: { slide: true } });
    expect(world.playerEntity(0)!.progress!.level).toBeGreaterThanOrEqual(6);
    world.dispose();
  });

  it('keeps an overworld shrine, and the save region of the overworld', () => {
    const boot = overworldSave();
    const save = { ...boot, region: 'dungeon', player: { ...boot.player, lastShrine: 'shrine_orchard' } };
    expect(dungeonReturnSave(save, boot)).toMatchObject({ region: 'sproutvale', player: { lastShrine: 'shrine_orchard' } });
  });

  it('goes back to the overworld page, keeping the rest of the address', () => {
    expect(overworldUrl('http://localhost:5173/?dungeon=L01&shrine=l01_shrine_a&god=1#t=x')).toBe('http://localhost:5173/?god=1#t=x');
    expect(overworldUrl('http://localhost:5173/?dungeon=L01')).toBe('http://localhost:5173/');
  });
});
