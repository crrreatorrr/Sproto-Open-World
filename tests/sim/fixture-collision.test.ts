import { expect, it } from 'vitest';
import { chestLidAngle } from '../../src/content/chest';
import { CELL_RES, cellOf } from '../../src/content/world/format';
import { SPROUTVALE_CONTENT } from '../../src/content/world/sproutvaleContent';
import { idleInput } from '../../src/sim/commands';
import { interact, runIdle, stand, standBy, tick1, village, VILLAGE_Y } from './m3Helpers';

it('keeps a chest solid before and after opening, and restores its closed lid on rewind', async () => {
  const { w, p } = await village();
  try {
    tick1(w, idleInput(0)); tick1(w, idleInput(0));
    const chest = w.view().entities.find((e) => e.interactable?.id === 'chest_training')!;
    const { x, y, z } = chest.tf.pos;
    const top = () => w.physics.raycast({ x, y: y + 3, z }, { x: 0, y: -1, z: 0 }, 4)?.point.y;
    expect(top()).toBeCloseTo(y + 0.9, 1);
    const feet = { x, y: y + 0.01, z: z - 3 };
    const moved = w.physics.moveCharacter(p.id, feet, { x: 0, y: 0, z: 6 }).moved;
    expect(feet.z + moved.z).toBeLessThan(z - 0.6);
    standBy(w, 'chest_training');
    const closed = w.snapshot();
    expect(w.view().interactTarget(0)?.id).toBe('chest_training');
    tick1(w, interact()); tick1(w, idleInput(0));
    expect(w.world.openedChests).toContain('chest_training');
    runIdle(w, 60);
    expect(top()).toBeCloseTo(y + 0.52, 1);
    w.restore(closed);
    tick1(w, idleInput(0));
    expect(top()).toBeCloseTo(y + 0.9, 1);
  } finally { w.dispose(); }
});

it('blocks the shrine shaft while preserving the rest prompt and clear arrival space', async () => {
  const { w, p } = await village();
  try {
    tick1(w, idleInput(0)); tick1(w, idleInput(0));
    const shrine = w.locate('shrine_first_light')!;
    const { x, z } = shrine;
    const feet = { x, y: VILLAGE_Y + 0.5, z: z - 2.5 };
    const move = w.physics.moveCharacter(p.id, feet, { x: 0, y: 0, z: 5 }).moved;
    expect(feet.z + move.z).toBeLessThan(z - 0.4);
    standBy(w, 'shrine_first_light');
    expect(w.view().interactTarget(0)?.id).toBe('shrine_first_light');
    tick1(w, interact());
    expect(p.progress?.atShrine).toBe('shrine_first_light');
    const ground = w.physics.raycast({ x: x + 1.5, y: VILLAGE_Y + 3, z: z + 1.5 }, { x: 0, y: -1, z: 0 }, 4);
    expect(ground?.point.y).toBeCloseTo(VILLAGE_Y, 1);
  } finally { w.dispose(); }
});

it('follows the visible hinge on a rotated, partly opened chest across restore and cell unload', async () => {
  const yaw = Math.PI / 2;
  const sample = { ...SPROUTVALE_CONTENT.chests[0], yaw };
  const content = { ...SPROUTVALE_CONTENT, shrines: [], chests: [sample], enemies: [], camps: [] };
  const { w } = await village({ content });
  try {
    runIdle(w, 2);
    const id = sample.id;
    const chest = w.view().entities.find((e) => e.interactable?.id === id)!;
    const { x, y, z } = chest.tf.pos;
    standBy(w, id);
    tick1(w, interact());
    runIdle(w, 5);
    const mid = w.snapshot();
    const angle = chestLidAngle(true, chest.interactable!.openedAt, w.now);
    expect(angle).toBeGreaterThan(-1.2);
    expect(angle).toBeLessThan(-0.5);
    // Project the top-face centre through the hinge and the entity yaw; the ray must touch there.
    const localZ = -0.4 + Math.sin(angle) * 0.38 + Math.cos(angle) * 0.436;
    const origin = { x: x + Math.sin(yaw) * localZ, y: y + 3, z: z + Math.cos(yaw) * localZ };
    const expectedY = y + 0.52 + Math.cos(angle) * 0.38 - Math.sin(angle) * 0.436;
    const top = () => w.physics.raycast(origin, { x: 0, y: -1, z: 0 }, 4)?.point.y;
    expect(top()).toBeCloseTo(expectedY, 4);
    runIdle(w, 60);
    expect(top()).toBeLessThan(y + 0.54);
    expect(top()).toBeGreaterThanOrEqual(y + 0.51);
    w.restore(mid);
    expect(top()).toBeCloseTo(expectedY, 4);
    const [cx, cz] = cellOf(x, z);
    stand(w, 500, 500);
    expect(w.unloadCell(cx, cz)).toBe(true);
    expect(w.physics.hasFixture(chest.id)).toBe(false);
    tick1(w);
    expect(top()).toBeUndefined();
    w.loadCell({ cx, cz, heights: new Float32Array(CELL_RES * CELL_RES).fill(y), shapes: [] });
    runIdle(w, 65);
    expect(w.physics.hasFixture(chest.id)).toBe(true);
    expect(top()).toBeLessThan(y + 0.54);
    expect(top()).toBeGreaterThanOrEqual(y + 0.51);
  } finally { w.dispose(); }
});
