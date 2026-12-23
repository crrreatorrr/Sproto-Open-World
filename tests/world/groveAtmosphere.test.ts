import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { CellData } from '../../src/content/world/format';
import { cellOf } from '../../src/content/world/format';
import { GroveAtmosphere } from '../../src/world/GroveAtmosphere';

function site(kind: string, x: number, z: number, n = 1): CellData {
  const [cx, cz] = cellOf(x, z);
  return { cx, cz, props: { [kind]: Array.from({ length: n }, (_, i) => [x + i * .01, 10, z, .31, 1]).flat() } };
}
const points = (g: GroveAtmosphere) => g.root.children.find((o) => o instanceof THREE.Points) as THREE.Points;
const lamp = (g: GroveAtmosphere) => g.root.children.find((o) => o instanceof THREE.PointLight) as THREE.PointLight;

describe('mushroom grove atmosphere', () => {
  it('uses actual packed positions, moves smoothly, and caps spores on each preset', () => {
    const s = site('thornwood_sunset_parasols', 198.5, 378.2, 10);
    const g = new GroveAtmosphere((x, z) => x === s.cx && z === s.cz ? s : null);
    g.update(198, 378, false, 'high', false, 2);
    expect(g.stats()).toEqual({ spores: 96, glow: 0 });
    const pos = points(g).geometry.getAttribute('position'), a = new THREE.Vector3().fromBufferAttribute(pos, 0);
    g.update(198, 378, false, 'low', false, 2.06);
    const b = new THREE.Vector3().fromBufferAttribute(pos, 0);
    expect(a.distanceTo(b)).toBeGreaterThan(.001);
    expect(b.distanceTo(new THREE.Vector3(198.5, 12.62, 378.2))).toBeLessThan(3.4);
    expect(points(g).geometry.drawRange.count).toBe(36);
    expect(g.stats().spores).toBe(36);
    expect(lamp(g).visible).toBe(false);
    g.dispose();
  });

  it('adds only one local non-shadow light in Rootdeep, with no leak across a portal', () => {
    const s = site('rootdeep_chandelier_fungus', 4268, 155);
    const g = new GroveAtmosphere((x, z) => x === s.cx && z === s.cz ? s : null);
    for (let i = 0; i < 15; i++) g.update(4268, 156, true, 'medium', false, 5 + i * .06);
    const l = lamp(g);
    expect(g.stats().spores).toBe(20);
    expect(l.visible).toBe(true);
    expect(l.castShadow).toBe(false);
    expect(l.intensity).toBeGreaterThan(11);
    expect(l.position.toArray()).toEqual([4268, 12.53, 155]);
    expect(l.color.getHex()).toBe(0xbca3ff);
    for (let i = 0; i < 24; i++) g.update(4285, 156, true, 'medium', false, 6.2 + i * .07);
    expect(l.intensity).toBeLessThan(.02);
    g.update(4268, 155, false, 'medium', false, 25);
    expect(g.stats()).toEqual({ spores: 0, glow: 0 });
    expect(l.visible).toBe(false);
    g.dispose();
  });

  it('pulses the existing cave lamp by the fountain and repeats every four seconds', () => {
    const s = site('rootdeep_fountain', 4259.15, 176.55);
    const g = new GroveAtmosphere((x, z) => x === s.cx && z === s.cz ? s : null);
    const intensity: number[] = [];
    for (let i = 0; i <= 160; i++) {
      g.update(4259, 181, true, 'high', false, 1 + i / 20);
      intensity.push(lamp(g).intensity);
    }
    expect(g.root.children.filter(o => o instanceof THREE.PointLight)).toHaveLength(1);
    expect(lamp(g).position.toArray()).toEqual([4259.15, 12.95, 176.55]);
    expect(intensity[100]).toBeGreaterThan(2 * intensity[140]);
    expect(intensity[100]).toBeCloseTo(intensity[20], 1);
    g.update(4259, 181, false, 'high', false, 10);
    expect(lamp(g).visible).toBe(false);
    g.dispose();
  });

  it('does not allocate visuals before a streamed cell, after its removal, or when hidden', () => {
    let s: CellData | null = null;
    const g = new GroveAtmosphere(() => s);
    g.update(146, 391, false, 'high', false, 1);
    expect(g.stats().spores).toBe(0);
    s = site('thornwood_split_trumpets', 146, 391);
    const location = s;
    const real = new GroveAtmosphere((x, z) => x === location.cx && z === location.cz ? s : null);
    real.update(146, 391, false, 'high', false, 1.4);
    expect(real.stats().spores).toBe(26);
    real.update(146, 391, false, 'high', true, 1.41);
    expect(real.root.visible).toBe(false);
    expect(real.stats().spores).toBe(0);
    s = null;
    real.update(146, 391, false, 'high', false, 2);
    expect(real.stats().spores).toBe(0);
    real.dispose();
    g.dispose();
  });
});
