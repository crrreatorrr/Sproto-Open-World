import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PACHA_GLADE_SHRINE, rootWallFlag } from '../../src/content/packs/pacha/region';
import { DREAMGATE_ECHO_PIT, DREAMGATE_GLADE, DREAMGATE_OPEN_FLAG, isRootdeep } from '../../src/content/packs/rootdeep';
import { cellColliders, decodeCellBin } from '../../src/content/world/codec';
import type { CellColliders, CellData, RegionManifest } from '../../src/content/world/format';
import { worldLevel } from '../../src/content/world/level';
import { regionAt } from '../../src/content/world/regions';
import { WORLD_CONTENT } from '../../src/content/world/worldContent';
import { BTN, idleInput } from '../../src/sim/commands';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';
import { rest, standAt, tick } from './quests-helpers';

/**
 * The Dreamgate (P1): the Echo Pit's end is sealed until Act One opens it, then it takes you to the
 * Waking Glade and the Glade's end takes you back; the Glade's shrine is a rest and a respawn point;
 * a root wall stands until its verse opens it. On the baked Rootdeep and Pacha cells.
 */
const PUBLIC = path.resolve(__dirname, '../../public');

function loadBaked(region: string): { manifest: RegionManifest; cells: CellColliders[] } {
  const manifest = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'world', region, 'region.json'), 'utf8')) as RegionManifest;
  const cells = manifest.cells.map((c) => {
    const { heights } = decodeCellBin(fs.readFileSync(path.join(PUBLIC, c.bin)), manifest.heightRange);
    return cellColliders(JSON.parse(fs.readFileSync(path.join(PUBLIC, c.json), 'utf8')) as CellData, heights, manifest);
  });
  return { manifest, cells };
}

const rootdeep = loadBaked('rootdeep');
const pacha = loadBaked('pacha');

async function world(): Promise<SimWorld> {
  await initPhysics();
  const w = new SimWorld(worldLevel(rootdeep.manifest), 1);
  w.spawnPlayer(0);
  const all = [...rootdeep.cells, ...pacha.cells];
  for (const c of all) w.loadCell(c);
  const pending = () => all.some((c) => !w.cellReady(c.cx, c.cz));
  for (let i = 0; i < 8000 && pending(); i++) w.tick(new Map([[0, idleInput(0)]]));
  if (pending()) throw new Error('baked cells never finished building');
  w.populateWorld(WORLD_CONTENT);
  for (let i = 0; i < 3; i++) w.tick(new Map([[0, idleInput(0)]]));
  return w;
}

const player = (w: SimWorld) => w.playerEntity(0)!;

function stand(w: SimWorld, id: string): void {
  const at = w.locate(id);
  if (!at) throw new Error(`nothing called ${id}`);
  standAt(w, at.x, at.z);
  const p = player(w);
  p.tf.yaw = p.tf.prevYaw = 0;
  tick(w);
}

function press(w: SimWorld, buttons: number): void {
  const c = idleInput(player(w).tf.yaw);
  c.pressed = c.held = buttons;
  tick(w, c);
}

/** Let a travel's drop onto the floor finish. */
function settle(w: SimWorld): void {
  for (let i = 0; i < 30 && player(w).settle; i++) tick(w);
}

describe('the Dreamgate between the Echo Pit and Pacha', () => {
  it("offers nothing at the Echo Pit's end until Act One opens it", async () => {
    const w = await world();
    stand(w, DREAMGATE_ECHO_PIT);
    expect(w.view().interactTarget(0)).toBeNull();
    w.dispose();
  });

  it('takes you to the Waking Glade, and the Glade\'s end takes you back', async () => {
    const w = await world();
    w.world.flags[DREAMGATE_OPEN_FLAG] = 1;
    tick(w);
    stand(w, DREAMGATE_ECHO_PIT);
    expect(w.view().interactTarget(0)?.kind).toBe('portal');
    expect(w.view().interactTarget(0)?.name).toBe('Step through the Dreamgate');
    press(w, BTN.interact);
    settle(w);
    const there = player(w).tf.pos;
    expect(regionAt(there.x, there.z).id).toBe('pacha');
    expect(isRootdeep(there.x)).toBe(false);
    expect(Math.hypot(there.x - 5504, there.z - 68)).toBeLessThan(1);
    // On the Glade's floor, not left at the drop height.
    expect(there.y).toBeGreaterThan(38);
    expect(there.y).toBeLessThan(42);

    stand(w, DREAMGATE_GLADE);
    expect(w.view().interactTarget(0)?.name).toBe('Step back into the Rootdeep');
    press(w, BTN.interact);
    settle(w);
    const back = player(w).tf.pos;
    expect(regionAt(back.x, back.z).id).toBe('rootdeep');
    expect(isRootdeep(back.x)).toBe(true);
    expect(back.y).toBeLessThan(1);
    w.dispose();
  });

  it("is open from Pacha's side without the flag, and stays open both ways after", async () => {
    const w = await world();
    const glade = w.locate(DREAMGATE_GLADE)!;
    standAt(w, glade.x, glade.z + 4);
    tick(w);
    stand(w, DREAMGATE_GLADE);
    press(w, BTN.interact);
    settle(w);
    expect(isRootdeep(player(w).tf.pos.x)).toBe(true);
    stand(w, DREAMGATE_ECHO_PIT);
    expect(w.view().interactTarget(0)?.kind).toBe('portal');
    w.dispose();
  });

  it("rests at the Waking Glade's shrine and wakes there", async () => {
    const w = await world();
    const at = w.locate(PACHA_GLADE_SHRINE)!;
    expect(regionAt(at.x, at.z).id).toBe('pacha');
    expect(at.y).toBeGreaterThan(38);
    rest(w, PACHA_GLADE_SHRINE);
    expect(player(w).progress!.lastShrine).toBe(PACHA_GLADE_SHRINE);
    w.dispose();
  });

  it('stands a root wall until its verse opens it', async () => {
    const w = await world();
    const wall = w.entities.find((e) => e.obstacle?.id === 'pacha_wall_embers')!;
    expect(wall).toBeDefined();
    expect(wall.settle).toBeUndefined();
    expect(w.physics.hasObstacle(wall.id)).toBe(true);
    w.world.flags[rootWallFlag('embers')] = 1;
    tick(w);
    expect(wall.obstacle!.broken).toBe(true);
    expect(w.physics.hasObstacle(wall.id)).toBe(false);
    w.dispose();
  });
});
