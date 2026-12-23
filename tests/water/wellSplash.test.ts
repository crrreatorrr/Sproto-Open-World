import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TICK_HZ } from '../../src/content/tuning';
import { waterHit } from '../../src/world/water/look';
import { HIT, splashBucket } from '../../src/world/water/wellSplash';
import { END, ROPE_Z, wellPose } from '../../src/world/WellRig';
import { WishingWell } from '../../src/world/WishingWell';

/** Where the foot of the bucket hangs, and the water under it, in the model. */
const FOOT = 1.071, WATER = 0.897;
const LAST = END * TICK_HZ;

afterEach(() => { waterHit.splash = null; });
const listen = () => (waterHit.splash = vi.fn());

const well = new THREE.Object3D();
well.position.set(241.8, 13.5, 90.7);
well.rotation.y = 0.2793;
well.scale.setScalar(1.3);
well.updateMatrixWorld();

describe("the well's splash", () => {
  it('comes on the tick the foot of the bucket reaches the water', () => {
    expect(FOOT - wellPose((HIT - 1) / TICK_HZ).drop).toBeGreaterThan(WATER);
    expect(FOOT - wellPose(HIT / TICK_HZ).drop).toBeLessThanOrEqual(WATER);
  });

  it('comes once a use: not on the way up, and not while the bucket hangs still', () => {
    const splash = listen();
    for (let t = 1; t <= LAST; t++) splashBucket(t - 1, t, well);
    splashBucket(LAST, LAST, well);
    expect(splash).toHaveBeenCalledTimes(1);
  });

  it('lands under the bucket, wherever the well stands and however it is turned', () => {
    const splash = listen();
    splashBucket(HIT - 1, HIT, well);
    const [x, y, z, size] = splash.mock.calls[0] as number[];
    const at = well.localToWorld(new THREE.Vector3(0, WATER, ROPE_Z));
    expect([x, y, z]).toEqual([expect.closeTo(at.x, 6), expect.closeTo(at.y, 6), expect.closeTo(at.z, 6)]);
    expect(size).toBeGreaterThan(0.3);
    expect(size).toBeLessThanOrEqual(1);
  });

  it('is skipped when the player comes back to a well already at work, but not for a dropped frame', () => {
    const splash = listen();
    splashBucket(LAST, HIT + 40, well);
    splashBucket(0, HIT + 40, well);
    expect(splash).not.toHaveBeenCalled();
    splashBucket(HIT - 2, HIT + 1, well);
    expect(splash).toHaveBeenCalledTimes(1);
  });

  it('needs nobody to listen', () => {
    expect(() => splashBucket(HIT - 1, HIT, well)).not.toThrow();
  });

  it("follows the well's own clock, and changes nothing about how the bucket moves", () => {
    const run = () => {
      const w = new WishingWell(new THREE.BoxGeometry(), new THREE.Group()), poses: unknown[] = [];
      vi.spyOn(w, 'pose').mockImplementation((t) => { poses.push(t); });
      w.place(new THREE.Matrix4());
      for (let now = 1000; now <= 1000 + LAST; now++) w.tick({ now, playerEntity: () => ({ wellStart: 1000 }) } as never);
      w.dispose();
      return poses;
    };
    const quiet = run(), splash = listen();
    expect(run()).toEqual(quiet);
    expect(splash).toHaveBeenCalledTimes(1);
  });
});
