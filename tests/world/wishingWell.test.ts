import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BTN } from '../../src/sim/commands';
import { WishingWell } from '../../src/world/WishingWell';
import { END, FLOOR, ROPE_Z, wellPose } from '../../src/world/WellRig';
import { TICK_HZ } from '../../src/content/tuning';
import { EMERALD } from '../../src/content/world/starwell';
import { stand, tick1, ui, village } from '../sim/m3Helpers';

describe('Sproutvale well', () => {
  it('submerges the lip, pays out rope with the drum, and unwinds the twist', () => {
    const bottom = wellPose(3.61);
    expect((0.897 - (1.71 - bottom.drop)) * 1.3).toBeGreaterThan(7.7);
    expect(bottom.crank * 0.154).toBeCloseTo(bottom.drop);
    expect(bottom.spin).toBeCloseTo(Math.PI * 8);
    expect(bottom.reveal).toBe(0);
    expect(wellPose(END)).toMatchObject({ drop: 0, spin: 0, reveal: 1 });
  });

  it.each([BTN.light, BTN.melee, BTN.interact])('raises with %i, collects silently and only once', async button => {
    const { w, p, prog } = await village({ populate: false, cls: button === BTN.melee ? 'soldier' : 'wizard' });
    stand(w, 243.6, 88.15);
    for (let i=0; i<30; i++) tick1(w);
    const gem = new THREE.Group();
    const well = new WishingWell(new THREE.BoxGeometry(), gem);
    well.place(new THREE.Matrix4());
    const prior = prog().equipment.staff;
    for (let i=1; i<=END*TICK_HZ; i++) {
      const pressed = i === 1 ? button : i === 95 ? BTN.light : 0;
      tick1(w, ui([], pressed));
      well.tick(w.view());
      expect(p.combat!.action).toBeNull();
      expect(prog().inventory[EMERALD]).toBeUndefined();
      if (i < 216) expect(well.root.visible && gem.visible).toBe(false);
      if (i > 249) {
        expect(well.root.visible && gem.visible).toBe(true);
        expect(gem.position.z).toBe(ROPE_Z);
        expect(gem.position.y - gem.scale.y / 2).toBeCloseTo(FLOOR - wellPose(i/TICK_HZ).drop, 5);
      }
    }
    const events = tick1(w, ui([], BTN.light));
    well.tick(w.view());
    expect(events.map(ev=>ev.type)).toEqual(['emeraldTaken']);
    expect(well.root.visible).toBe(false);
    expect(prog().inventory[EMERALD]).toBe(1);
    expect(prog().equipment.staff).toBe(EMERALD);
    expect(prog().weapons).toContain(prior);
    tick1(w, { ...ui([]), held: BTN.light });
    expect(p.combat!.action).toBeNull();
    const save = w.toSave({ region:'sproutvale', build:'test', savedAt:'2026-12-23T00:00:00Z' });
    w.applySave(save);
    expect(prog().equipment.staff).toBe(EMERALD);
    tick1(w, ui([], BTN.light));
    expect(p.combat!.action?.kind).toBe('cast');
    expect(prog().inventory[EMERALD]).toBe(1);
    expect(p.wellStart).toBeUndefined();
    well.dispose();
    w.dispose();
  });
});
