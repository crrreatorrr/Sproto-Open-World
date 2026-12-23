import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { describe, expect, it, vi } from 'vitest';
import { LIFE_ANIMALS } from '../../src/content/packs/life';
import { regionAt } from '../../src/content/world/regions';
import { BIRD_HABITATS } from '../../src/world/BirdFlight';
import type { WaterBody } from '../../src/content/world/format';
import { waterPieces } from '../../src/world/Water';
import { ANIMAL_SHAPES, ANIMAL_SPECIES, animalGeometry } from '../../src/world/animalShapes';
import { ANIMAL_COUNTS, ANIMAL_HABITATS, INSECT_HABITATS, INSECTS_PER_HABITAT, FLEE_RADIUS, AmbientLife, type AnimalHabitat } from '../../src/world/AmbientLife';

const ground = () => 13.5;
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

function fixture(): GLTF {
  const scene = new THREE.Group();
  for (const name of ['Body', 'Wing_L', 'Wing_R']) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, .1), new THREE.MeshBasicMaterial());
    m.name = name;
    scene.add(m);
  }
  const axes = [0, 0.08, 0, 0, -0.08, 0, 0, 0.08, 0];
  const clip = new THREE.AnimationClip('Flutter', .4, [
    new THREE.VectorKeyframeTrack('Wing_L.position', [0, .2, .4], axes),
    new THREE.VectorKeyframeTrack('Wing_R.position', [0, .2, .4], axes.map((x) => -x)),
  ]);
  return { scene, animations: [clip] } as GLTF;
}
const life = (animals?: readonly AnimalHabitat[]) => new AmbientLife(vi.fn(async () => fixture()), vi.fn(async () => {}), undefined, animals);
const mesh = (l: AmbientLife, species: string) => {
  let found: THREE.InstancedMesh | undefined;
  l.root.traverse((o) => { if (o.name === `animal:${species}`) found = o as THREE.InstancedMesh; });
  return found;
};

describe('ambient animals', () => {
  it('keeps all Bellmere wildlife within 30 animals, including flocks and insects', () => {
    const inTown = (site: { x: number; z: number }) => regionAt(site.x, site.z).id === 'town';
    const habitats = [...ANIMAL_HABITATS, ...LIFE_ANIMALS.habitats, ...BIRD_HABITATS];
    const animals = habitats.filter(inTown).reduce((sum, site) => sum + site.count, 0);
    const insects = INSECT_HABITATS.filter(inTown).length * INSECTS_PER_HABITAT;
    expect(animals + insects).toBeLessThanOrEqual(30);
  });

  it('animals never pass the cap per quality', () => {
    expect(ANIMAL_COUNTS).toEqual({ low: 8, medium: 14, high: 20 });
    const crowded: AnimalHabitat[] = [
      { species: 'hen', x: 100, z: 100, radius: 4, count: 30 },
      { species: 'pigeon', x: 104, z: 100, radius: 4, count: 30 },
    ];
    for (const q of ['low', 'medium', 'high'] as const) {
      const l = life(crowded);
      l.update(102, 100, false, q, false, 1, ground);
      expect(l.animalStats().visible).toBe(ANIMAL_COUNTS[q]);
      expect(l.animalStats().draws).toBeLessThanOrEqual(2);
      l.dispose();
    }
  });

  it('a ground animal flees when the player runs within 6 m, and grazes otherwise', () => {
    const hens: AnimalHabitat[] = [{ species: 'hen', x: 100, z: 100, radius: 3, count: 3 }];
    // Walking up to them at 1 m/s: they graze.
    const walker = life(hens);
    for (let i = 0; i <= 80; i++) walker.update(80 + i * 0.1, 100, false, 'high', false, i * 0.1, ground);
    expect(walker.animalStates().length).toBe(3);
    expect(walker.animalStates().every((a) => a.state === 'graze')).toBe(true);
    walker.dispose();

    // Running at 6 m/s: inside 6 m they bolt, and get farther from the player as they go.
    const runner = life(hens);
    let x = 60, t = 0;
    for (; x < 98; x += 0.6, t += 0.1) runner.update(x, 100, false, 'high', false, t, ground);
    const states = runner.animalStates();
    expect(states.every((a) => a.state === 'flee')).toBe(true);
    expect(states.every((a) => Math.hypot(a.x - x, a.z - 100) < FLEE_RADIUS + 3)).toBe(true);
    const before = states.map((a) => Math.hypot(a.x - x, a.z - 100));
    runner.update(x, 100, false, 'high', false, t + 0.5, ground);
    const after = runner.animalStates().map((a) => Math.hypot(a.x - x, a.z - 100));
    after.forEach((d, i) => expect(d).toBeGreaterThan(before[i]));
    runner.dispose();
  });

  it('fish stay under the water surface', () => {
    const koi = ANIMAL_HABITATS.find((h) => h.species === 'koi')!;
    // The surface is the baked pool's own height, not the habitat's copy of it.
    const baked = (JSON.parse(readFileSync('public/world/zen/region.json', 'utf8')) as { water: WaterBody[] }).water;
    const koiPond = baked.find((w) => w.id === 'koi_pond_s' && w.kind === 'pool')!;
    const pool = waterPieces([koiPond])[0].geometry;
    const surface = Math.max(...Array.from(pool.getAttribute('position').array).filter((_, i) => i % 3 === 1));
    const l = life();
    const sp = ANIMAL_SPECIES.koi, geo = animalGeometry(sp.shape, sp.body, sp.accent);
    geo.computeBoundingBox();
    for (let t = 1; t < 30; t += 0.7) {
      l.update(koi.x, koi.z + 12, false, 'high', false, t, ground);
      const m = mesh(l, 'koi')!, a = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
      expect(m.count).toBe(koi.count);
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, a);
        a.decompose(p, q, s);
        expect(p.y + geo.boundingBox!.max.y * s.y * 1.5).toBeLessThan(surface);
      }
    }
    l.dispose();
  });

  it('cave habitats show only in the Rootdeep', () => {
    const bat = ANIMAL_HABITATS.find((h) => h.cave)!;
    const inCave = life();
    inCave.update(bat.x, bat.z, true, 'high', false, 1, ground);
    expect(inCave.animalStates().some((a) => a.species === 'bat')).toBe(true);
    inCave.dispose();
    // Standing on the surface, even at the cave's own x and z, shows no bats; nor does a surface x.
    const surface = life();
    surface.update(bat.x, bat.z, false, 'high', false, 1, ground);
    surface.update(bat.x - 4100, bat.z, true, 'high', false, 2, ground);
    expect(surface.animalStates().filter((a) => a.species === 'bat')).toHaveLength(0);
    surface.update(238, 78, false, 'high', false, 3, ground);
    expect(surface.animalStates().map((a) => a.species)).toContain('hen');
    surface.dispose();
  });

  it("today's insects and birds are unchanged", async () => {
    const plain = life([]), withAnimals = life();
    const run = async (l: AmbientLife) => {
      l.update(243, 66, false, 'high', false, 1, ground);
      await settle();
      l.update(243, 66, false, 'high', false, 1.05, ground);
      l.update(243, 66, false, 'high', false, 1.2, ground);
    };
    await run(plain);
    await run(withAnimals);
    expect(withAnimals.stats()).toEqual(plain.stats());
    expect(plain.stats().visible).toBeGreaterThan(0);
    const insects = (l: AmbientLife) => (l.root.children[0].children as THREE.InstancedMesh[]).map((m) => Array.from(m.instanceMatrix.array.slice(0, m.count * 16)));
    expect(insects(withAnimals)).toEqual(insects(plain));
    plain.dispose();
    withAnimals.dispose();
  });

  it('every one of the six shapes builds from primitives', () => {
    expect(ANIMAL_SHAPES).toHaveLength(6);
    for (const shape of ANIMAL_SHAPES) {
      const g = animalGeometry(shape, 0x888888, 0x444444);
      expect(g.getAttribute('position').count).toBeGreaterThan(0);
      expect(g.getAttribute('color').count).toBe(g.getAttribute('position').count);
      g.dispose();
    }
  });
});
