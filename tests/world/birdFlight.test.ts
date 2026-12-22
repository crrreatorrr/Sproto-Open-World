import { describe, expect, it } from 'vitest';
import { BIRD_HABITATS, BIRD_SPECIES, BIRD_STYLES, sampleBirdFlight, type BirdPose } from '../../src/world/BirdFlight';
import { regionAt } from '../../src/content/world/regions';

const blank = (): BirdPose => ({ x: 0, z: 0, dy: 0, heading: 0, pitch: 0, roll: 0, flapSpeed: 0 });
const sample = (i: number, t: number, phase = 1, index = 0) => sampleBirdFlight(BIRD_HABITATS[i], t, phase, index, blank());

describe('habitat bird flight', () => {
  it('uses bounded in-biome routes and repeatable finite frames for every flock slot', () => {
    const homes = ['mountains', 'river', 'waterfalls', 'sproutvale', 'town'];
    for (const [i, species] of BIRD_SPECIES.entries()) {
      expect(BIRD_HABITATS.some((h) => h.species === species && regionAt(h.x, h.z).id === homes[i])).toBe(true);
    }
    for (const h of BIRD_HABITATS) {
      expect(h.count).toBeGreaterThan(0);
      expect(h.count).toBeLessThanOrEqual(3);
      for (let i = 0; i < h.count; i++) {
        const out = blank();
        for (let f = 0; f < 140; f++) {
          const result = sampleBirdFlight(h, f * .12, i * 1.3, i, out);
          expect(result).toBe(out);
          expect(Object.values(result).every(Number.isFinite)).toBe(true);
          expect(Math.hypot(out.x - h.x, out.z - h.z)).toBeLessThanOrEqual(h.radius * 1.08);
          expect(out.flapSpeed).toBeGreaterThan(0);
          expect(out.flapSpeed).toBeLessThanOrEqual(BIRD_STYLES[h.species].flap);
        }
      }
      expect(sampleBirdFlight(h, 4, 1, 0, blank())).toEqual(sampleBirdFlight(h, 4, 1, 0, blank()));
    }
  });

  it('turns the bird toward travel instead of sliding sideways', () => {
    for (let i = 0; i < BIRD_HABITATS.length; i++) {
      for (const time of [.1, .3, 1, 2.1, 7]) {
        const before = sample(i, time), after = sample(i, time + .001);
        const dx = after.x - before.x, dz = after.z - before.z;
        const slope = Math.atan2(after.dy - before.dy, Math.hypot(dx, dz));
        const limit = BIRD_STYLES[BIRD_HABITATS[i].species].pitch;
        expect(before.pitch).toBeCloseTo(Math.max(-limit, Math.min(limit, -slope)), 2);
        const dir = [dx, dz].map((v) => v / Math.hypot(dx, dz));
        expect(dir[0] * Math.sin(before.heading) + dir[1] * Math.cos(before.heading)).toBeGreaterThan(.999);
      }
    }
  });

  it('varies style: heron drifts, swift banks sharply, kingfisher dips low', () => {
    const slow = BIRD_STYLES['veilfalls-heron'], swift = BIRD_STYLES['bellmere-swift'];
    const fisher = BIRD_STYLES['willowrun-kingfisher'];
    expect(slow.pace * 2).toBeLessThan(swift.pace);
    expect(slow.bank * 2).toBeLessThan(swift.bank);
    expect(fisher.dive).toBeGreaterThan(slow.dive * 5);
    const at = BIRD_HABITATS.findIndex((h) => h.species === 'willowrun-kingfisher');
    const poses = Array.from({ length: 60 }, (_, i) => sample(at, i * .15));
    expect(Math.min(...poses.map((p) => p.dy))).toBeLessThan(-.7);
    expect(Math.min(...poses.map((p) => p.flapSpeed))).toBeLessThan(fisher.flap * .4);
  });
});
