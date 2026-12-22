import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cellColliders, decodeCellBin } from '../../src/content/world/codec';
import type { CellData, RegionManifest } from '../../src/content/world/format';
import { worldLevel } from '../../src/content/world/level';
import { BTN, idleInput } from '../../src/sim/commands';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';

/**
 * Behind the Lowveil cliff (Veilfalls), the upper river ran over a slot between the cliff and the
 * escarpment that nobody on foot could leave (QA EDGE-01). The baked ground must hold no such place:
 * from wherever a drop onto it ends, some heading walks or jumps away.
 */
const PUBLIC = resolve(__dirname, '../../public');
const manifest = JSON.parse(readFileSync(resolve(PUBLIC, 'world/waterfalls/region.json'), 'utf8')) as RegionManifest;
const CX = 1420, CZ = 1623;

describe('the Lowveil cliff', () => {
  it('can be left on foot from anywhere on and behind it', async () => {
    await initPhysics();
    const w = new SimWorld(worldLevel({ id: 'waterfalls', playerStart: { pos: [CX, 70, CZ], yaw: 0 } }), 1);
    const p = w.spawnPlayer(0);
    const near = manifest.cells.filter((c) => Math.abs(c.cx - 22) <= 1 && Math.abs(c.cz - 25) <= 1);
    for (const c of near) {
      const { heights } = decodeCellBin(new Uint8Array(readFileSync(resolve(PUBLIC, c.bin))), manifest.heightRange);
      w.loadCell(cellColliders(JSON.parse(readFileSync(resolve(PUBLIC, c.json), 'utf8')) as CellData, heights, manifest));
    }
    for (let i = 0; i < 900 && near.some((c) => !w.cellReady(c.cx, c.cz)); i++) w.tick(new Map([[0, idleInput(0)]]));
    const step = (yaw: number, go: boolean, jump: boolean): void => {
      const c = idleInput(yaw);
      if (go) c.move = { x: 0, y: 1 };
      c.pressed = jump ? BTN.jump : 0;
      c.held = c.pressed | (go ? BTN.sprint : 0);
      p.vitals!.hp = p.vitals!.hpMax;
      p.vitals!.stamina = p.vitals!.staminaMax;
      w.tick(new Map([[0, c]]));
    };
    const away = (): boolean => Math.hypot(p.tf.pos.x - CX, p.tf.pos.z - CZ) > 24;
    const stuck: string[] = [];
    for (let x = 1412.5; x <= 1427.5; x += 1.5) {
      for (let z = 1619.6; z <= 1638; z += z < 1624 ? 0.6 : 3) {
        w.teleportPlayer(0, { x, y: 63, z });
        for (let t = 0; t < 200 && !(t > 5 && p.loco!.grounded); t++) step(0, false, false);
        const at = { ...p.tf.pos };
        let out = false;
        for (let a = 0; a < 16 && !out; a++) {
          w.teleportPlayer(0, { ...at, y: at.y + 0.05 });
          for (let t = 0; t < 360 && !(out = away()); t++) step((a * Math.PI) / 8, true, t % 30 === 0);
        }
        if (!out) stuck.push(`${x},${z.toFixed(1)} -> ${at.x.toFixed(1)},${at.y.toFixed(1)},${at.z.toFixed(1)}`);
      }
    }
    w.dispose();
    expect(stuck).toEqual([]);
  });
});
