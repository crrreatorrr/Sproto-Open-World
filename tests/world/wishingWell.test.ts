import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BTN, type InputCommand } from '../../src/sim/commands';
import type { ReadonlySimView } from '../../src/sim/view';
import { WishingWell } from '../../src/world/WishingWell';
import { END, FLOOR, ROPE_Z, wellPose } from '../../src/world/WellRig';
import { TICK_HZ } from '../../src/content/tuning';

function setup() {
  const gem = new THREE.Group();
  const well = new WishingWell(new THREE.BoxGeometry(), gem);
  well.place(new THREE.Matrix4());
  const pos = { x: 0, y: 0, z: 2.7 };
  const view = {
    playerEntity: () => ({ tf: { pos }, loco: { grounded: true } }),
    interactTarget: () => null,
  } as unknown as ReadonlySimView;
  const press = (pressed: number, held = pressed) => {
    const cmd = { pressed, held } as InputCommand;
    well.tick(view, cmd);
    return cmd;
  };
  return { well, gem, pos, view, press };
}

describe('Sproutvale well', () => {
  it('submerges the lip, pays out rope with the drum, and unwinds the twist', () => {
    const bottom = wellPose(3.61);
    expect((0.897 - (1.71 - bottom.drop)) * 1.3).toBeGreaterThan(7.7);
    expect(bottom.crank * 0.154).toBeCloseTo(bottom.drop);
    expect(bottom.spin).toBeCloseTo(Math.PI * 8);
    expect(bottom.reveal).toBe(0);
    expect(wellPose(END)).toMatchObject({ drop: 0, spin: 0, reveal: 1 });
  });

  it.each([BTN.light, BTN.melee, BTN.interact])('consumes %i and keeps the emerald on the insert', button => {
    const { well, gem, press } = setup();
    expect(press(button)).toMatchObject({ held: 0, pressed: 0 });
    for (let i = 2; i <= (END + 1) * TICK_HZ; i++) {
      press(i === 95 ? button : 0);
      if (i < 216) expect(gem.visible).toBe(false);
      if (i > 249) {
        expect(well.root.visible && gem.visible).toBe(true);
        expect(gem.position.z).toBe(ROPE_Z);
        expect(gem.position.y - gem.scale.y / 2).toBeCloseTo(FLOOR - wellPose(i / TICK_HZ).drop, 5);
      }
    }
    well.reset();
    expect(well.root.visible).toBe(false);
    well.dispose();
  });

  it('keeps held fire suppressed until release and leaves distant interactions alone', () => {
    const { well, pos, press } = setup();
    press(BTN.light);
    pos.x = 10;
    expect(press(0, BTN.light).held).toBe(0);
    press(0);
    expect(press(BTN.light).pressed).toBe(BTN.light);
    expect(press(BTN.interact).pressed).toBe(BTN.interact);
    well.dispose();
  });
});
