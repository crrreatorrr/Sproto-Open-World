import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ViewQuality } from './rings';
import { BIRD_HABITATS, BIRD_SPECIES, BIRD_STYLES, sampleBirdFlight, type BirdHabitat, type BirdPose } from './BirdFlight';
import { GroveAtmosphere, type GroveCells } from './GroveAtmosphere';

const INSECTS = ['orchard-butterfly', 'veilfall-dragonfly', 'rootdeep-firefly', 'frostspine-moth'] as const;
export const LIFE_SPECIES = [...INSECTS, ...BIRD_SPECIES] as const;
export type LifeSpecies = typeof LIFE_SPECIES[number];
type Ground = (x: number, z: number) => number | null;
type Loader = (path: string) => Promise<GLTF>;
type Warm = (object: THREE.Object3D) => Promise<void>;

interface InsectHabitat {
  species: typeof INSECTS[number];
  x: number;
  z: number;
  radius: number;
  height: number;
  cave?: boolean;
}
type Habitat = InsectHabitat | BirdHabitat;
const habitats: readonly InsectHabitat[] = [
  { species: 'orchard-butterfly', x: 243, z: 66, radius: 3.2, height: 1.1 },
  { species: 'orchard-butterfly', x: 274, z: 89, radius: 4.1, height: 1.1 },
  { species: 'orchard-butterfly', x: 121, z: 147, radius: 3.7, height: 0.95 },
  { species: 'orchard-butterfly', x: 77, z: 172, radius: 3.8, height: 1.2 },
  { species: 'orchard-butterfly', x: 793, z: 248, radius: 2.8, height: 0.95 },
  { species: 'orchard-butterfly', x: 226, z: 962, radius: 2.8, height: 0.95 },
  { species: 'rootdeep-firefly', x: 244, z: 331, radius: 3.5, height: 1.13 },
  { species: 'rootdeep-firefly', x: 204.8, z: 395, radius: 3.8, height: 1.13 },
  { species: 'rootdeep-firefly', x: 157.8, z: 408.9, radius: 4.1, height: 1.13 },
  { species: 'rootdeep-firefly', x: 4273.4, z: 175.6, radius: 2.2, height: 0.78, cave: true },
  { species: 'rootdeep-firefly', x: 4252.4, z: 170, radius: 2.4, height: 0.85, cave: true },
  { species: 'rootdeep-firefly', x: 4360.4, z: 369.6, radius: 2.4, height: 0.9, cave: true },
  { species: 'veilfall-dragonfly', x: 958, z: 1009, radius: 4.5, height: 1.05 },
  { species: 'veilfall-dragonfly', x: 1134, z: 987, radius: 4, height: 1.05 },
  { species: 'veilfall-dragonfly', x: 1095, z: 1675, radius: 3.8, height: 1 },
  { species: 'veilfall-dragonfly', x: 1244, z: 1906, radius: 5.5, height: 1.1 },
  { species: 'veilfall-dragonfly', x: 795, z: 324, radius: 3.5, height: 0.9 },
  { species: 'frostspine-moth', x: 373, z: 1933, radius: 3.4, height: 0.95 },
  { species: 'frostspine-moth', x: 362, z: 2248, radius: 3.5, height: 0.92 },
  { species: 'frostspine-moth', x: 433, z: 2252, radius: 2.4, height: 0.9 },
  { species: 'frostspine-moth', x: 384, z: 2312, radius: 2.8, height: 1.05 },
];

export const LIFE_MAX = 8;
const DISTANCE = { low: 22, medium: 28, high: 34 };
const COUNTS = { low: 3, medium: 5, high: LIFE_MAX };
const BIRD_REACH = { low: 34, medium: 44, high: 56 };
const FLIGHT_PACE = { 'orchard-butterfly': 0.65, 'veilfall-dragonfly': 1.25, 'rootdeep-firefly': 0.37, 'frostspine-moth': 0.48 };
const GOLDEN_ANGLE = 2.3999632297286535;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const isBird = (site: Habitat): site is BirdHabitat => 'turn' in site;
const reach = (site: Habitat, quality: ViewQuality) => isBird(site) ? BIRD_REACH[quality] : DISTANCE[quality];

interface Actor {
  model: THREE.Group;
  meshes: readonly THREE.Mesh[];
  mixer: THREE.AnimationMixer;
}
interface Population {
  batch: THREE.Group;
  meshes: THREE.InstancedMesh[];
  actors: Actor[];
  originals: THREE.Group;
  count: number;
}
interface Slot {
  habitat: Habitat;
  index: number;
  seed: number;
  distance2: number;
}
const meshNodes = (root: THREE.Object3D): THREE.Mesh[] => {
  const result: THREE.Mesh[] = [];
  root.traverse((child) => { if ((child as THREE.Mesh).isMesh) result.push(child as THREE.Mesh); });
  return result;
};

/**
 * Bounded, render-only wildlife. Habitats are fixed authoring points so creatures don't follow the
 * camera or affect combat. Optional local GLTFs load through the shared low-priority queue
 * only when needed. Each animated source mesh uses one matrix buffer, not one draw per creature.
 */
export class AmbientLife {
  readonly root = new THREE.Group();
  private readonly populations = new Map<LifeSpecies, Population>();
  private readonly requested = new Set<LifeSpecies>();
  private readonly failedUntil = new Map<LifeSpecies, number>();
  private readonly all: Slot[];
  private readonly choices: Slot[] = [];
  private readonly birdPose: BirdPose = { x: 0, z: 0, dy: 0, heading: 0, pitch: 0, roll: 0, flapSpeed: 1 };
  private readonly atmosphere: GroveAtmosphere | null;
  private active = true;
  private lastTime = 0;
  private scanAt = 0;
  private scanQuality: ViewQuality | null = null;
  private shown = 0;
  private meshDraws = 0;

  constructor(private readonly load: Loader, private readonly warm: Warm, cells?: GroveCells) {
    this.root.name = 'Ambient wildlife';
    this.atmosphere = cells ? new GroveAtmosphere(cells) : null;
    if (this.atmosphere) this.root.add(this.atmosphere.root);
    this.all = [...habitats, ...BIRD_HABITATS].flatMap((habitat, i) => Array.from({ length: isBird(habitat) ? habitat.count : 3 }, (_, index) => ({
      habitat, index, seed: (i * GOLDEN_ANGLE * 3 + index * GOLDEN_ANGLE) % (Math.PI * 2), distance2: Infinity,
    })));
  }

  update(x: number, z: number, cave: boolean, quality: ViewQuality, hidden: boolean, now: number, ground: Ground): void {
    this.atmosphere?.update(x, z, cave, quality, hidden, now);
    this.root.visible = !hidden;
    if (hidden) {
      this.shown = this.meshDraws = 0;
      this.lastTime = this.scanAt = 0;
      return;
    }
    const dt = this.lastTime > 0 ? clamp(now - this.lastTime, 0, 0.075) : 0;
    this.lastTime = now;
    // Refresh candidates periodically, but never carry visible fauna across a portal/teleport.
    if (this.scanQuality !== quality || now >= this.scanAt || this.choices.some((s) => !!s.habitat.cave !== cave ||
      (s.habitat.x - x) ** 2 + (s.habitat.z - z) ** 2 > (reach(s.habitat, quality) + 12) ** 2)) {
      this.scanQuality = quality;
      this.scanAt = now + 0.24;
      this.choices.length = 0;
      for (const s of this.all) {
        if (!!s.habitat.cave !== cave || (quality === 'low' && s.index === 2)) continue;
        const h = s.habitat;
        const d2 = (h.x - x) ** 2 + (h.z - z) ** 2;
        const r = reach(h, quality);
        s.distance2 = (d2 + s.index * 8) / (r * r);
        if (s.distance2 < 1) this.choices.push(s);
      }
      this.choices.sort((a, b) => a.distance2 - b.distance2);
      // Preserve one bird and one insect at shared watering holes even in Low.
      const limit = COUNTS[quality];
      if (this.choices.length > limit) {
        const first = isBird(this.choices[0].habitat);
        const other = this.choices.findIndex((s) => isBird(s.habitat) !== first);
        if (other >= limit) this.choices[limit - 1] = this.choices[other];
      }
      this.choices.length = Math.min(this.choices.length, COUNTS[quality]);
    }

    this.shown = this.meshDraws = 0;
    for (const p of this.populations.values()) p.count = 0;
    for (const s of this.choices) {
      const h = s.habitat;
      const p = this.populations.get(h.species);
      if (!p) {
        // Do not consume queue slots while ground streaming is still resolving the site.
        if (ground(h.x, h.z) !== null) this.ensure(h.species, now);
        continue;
      }
      if (p.count >= LIFE_MAX) continue;
      const r = reach(h, quality);
      if (isBird(h)) {
        const pose = sampleBirdFlight(h, now, s.seed, s.index, this.birdPose);
        if ((x - pose.x) ** 2 + (z - pose.z) ** 2 > r * r) continue;
        const y = ground(pose.x, pose.z);
        const home = h.altitude ?? ground(h.x, h.z);
        if (y === null || home === null) continue;
        const style = BIRD_STYLES[h.species], n = p.count++;
        const o = p.actors[n];
        o.model.position.set(pose.x, Math.max(y + style.clear, home + (h.altitude === undefined ? h.height : 0) + pose.dy), pose.z);
        o.model.rotation.set(pose.pitch, pose.heading, pose.roll, 'YXZ');
        o.model.scale.setScalar(0.87 + s.index * 0.08);
        this.pose(p, o, n, dt * pose.flapSpeed);
        continue;
      }
      const pace = FLIGHT_PACE[h.species] * (0.84 + s.index * 0.11);
      const a = now * pace + s.seed;
      const drift = 0.86 + 0.12 * Math.sin(a * 2.16 + s.seed);
      const wx = h.x + h.radius * Math.cos(a) * drift;
      const wz = h.z + h.radius * Math.sin(a) * 0.64;
      if ((x - wx) ** 2 + (z - wz) ** 2 > r * r) continue;
      const y = ground(wx, wz);
      if (y === null) continue;
      const n = p.count++;
      const o = p.actors[n];
      o.model.position.set(wx, y + h.height + Math.sin(a * 2.8 + s.index) * 0.25, wz);
      o.model.rotation.set(0.14 * Math.sin(a * 2), Math.atan2(-Math.sin(a), 0.64 * Math.cos(a)), 0.2 * Math.sin(a * 1.44));
      o.model.scale.setScalar(0.84 + s.index * 0.12);
      this.pose(p, o, n, dt * (0.88 + s.index * 0.12));
    }
    for (const p of this.populations.values()) {
      p.batch.visible = p.count > 0;
      for (const m of p.meshes) {
        m.count = p.count;
        if (p.count > 0) m.instanceMatrix.needsUpdate = true;
      }
      if (p.count > 0) this.meshDraws += p.meshes.length;
    }
  }

  private pose(p: Population, o: Actor, n: number, dt: number): void {
    o.mixer.update(dt);
    o.model.updateMatrixWorld(true);
    for (let i = 0; i < p.meshes.length; i++) p.meshes[i].setMatrixAt(n, o.meshes[i].matrixWorld);
    this.shown++;
  }

  private ensure(species: LifeSpecies, time: number): void {
    if (this.requested.has(species) || time < (this.failedUntil.get(species) ?? 0)) return;
    this.requested.add(species);
    this.load(`assets/models/life/${species}.glb`).then(async (gltf) => {
      const originals = gltf.scene;
      const sources = meshNodes(originals);
      const clip = gltf.animations.find((c) => c.name === 'Flutter');
      if (!clip || !sources.length || sources.length > 6) {
        disposeOriginals(originals);
        throw new Error('expected a Flutter clip and 1–6 rigid mesh primitives');
      }
      const batch = new THREE.Group();
      batch.name = `Wildlife: ${species}`;
      const meshes = sources.map((src) => {
        const m = new THREE.InstancedMesh(src.geometry, src.material, LIFE_MAX);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false;
        m.name = `wildlife:${species}:${src.name}`;
        batch.add(m);
        return m;
      });
      const actors = Array.from({ length: LIFE_MAX }, (_, i): Actor => {
        const model = originals.clone(true);
        const mixer = new THREE.AnimationMixer(model);
        const action = mixer.clipAction(clip);
        action.play();
        action.time = clip.duration * i / LIFE_MAX;
        return { model, meshes: meshNodes(model), mixer };
      });
      try { if (this.active) await this.warm(batch); } catch { /* first draw can compile */ }
      if (!this.active) {
        for (const m of meshes) m.dispose();
        disposeOriginals(originals);
        return;
      }
      for (const m of meshes) m.count = 0;
      batch.visible = false;
      this.root.add(batch);
      this.populations.set(species, { batch, meshes, actors, originals, count: 0 });
    }).catch((err: unknown) => {
      if (!this.active) return;
      this.requested.delete(species);
      this.failedUntil.set(species, time + 30);
      console.warn(`[world] ambient ${species} unavailable`, err);
    });
  }

  stats(): { visible: number; draws: number; loaded: number } {
    return { visible: this.shown, draws: this.meshDraws, loaded: this.populations.size };
  }

  groveStats(): { spores: number; glow: number } {
    return this.atmosphere?.stats() ?? { spores: 0, glow: 0 };
  }

  dispose(): void {
    this.active = false;
    this.atmosphere?.dispose();
    this.root.removeFromParent();
    for (const p of this.populations.values()) {
      for (const a of p.actors) { a.mixer.stopAllAction(); a.mixer.uncacheRoot(a.model); }
      for (const m of p.meshes) m.dispose();
      disposeOriginals(p.originals);
    }
    this.populations.clear();
    this.root.clear();
  }
}

function disposeOriginals(root: THREE.Group): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  for (const mesh of meshNodes(root)) {
    geometries.add(mesh.geometry);
    for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) materials.add(mat);
  }
  for (const mat of materials) mat.dispose();
  for (const geo of geometries) geo.dispose();
}
