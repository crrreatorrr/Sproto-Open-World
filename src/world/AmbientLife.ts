import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Obstacles } from './animalSpace';
import type { AnimalPose } from './animalRig';
import { dressBatch } from './populationMesh';
import type { ViewQuality } from './rings';
import { BIRD_HABITATS, BIRD_SPECIES, BIRD_STYLES, sampleBirdFlight, type BirdHabitat, type BirdPose } from './BirdFlight';
import { GroveAtmosphere, type GroveCells } from './GroveAtmosphere';
import { ANIMAL_SPECIES, animalGeometry, type AnimalKind } from './animalShapes';
import { isRootdeep } from '../content/packs/rootdeep';
import { EXPANSION_ANIMALS } from '../content/world/ambient';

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
export const INSECTS_PER_HABITAT = 3;
export const INSECT_HABITATS: readonly InsectHabitat[] = [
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

/**
 * A ground, water or cave animal habitat: a fixed authoring point, like the insect and bird ones.
 * `radius` is how far the group ranges from the point (a fish pool's swimming radius).
 */
export interface AnimalHabitat {
  /** An `AnimalKind`, or a species the expansion registers (content/world/ambient.ts). */
  species: AnimalKind | (string & {});
  x: number;
  z: number;
  radius: number;
  count: number;
  /** Shown only in the Rootdeep. (Pacha's habitats come with its region.) */
  cave?: boolean;
  /** A fish's water surface height: it swims under it. */
  surface?: number;
  /** A flyer's height above the ground at the point. */
  height?: number;
}
export const ANIMAL_HABITATS: readonly AnimalHabitat[] = [
  // Hens on the Sproutvale village green (Elder Pepe stands at 262, 68).
  { species: 'hen', x: 238, z: 78, radius: 4, count: 4 },
  // Pigeons in the Bellmere plaza (the town start, 760, 224).
  { species: 'pigeon', x: 766, z: 229, radius: 5, count: 2 },
  // Koi in the south Maple Terraces pond (centre 212, 952, surface 30.5).
  { species: 'koi', x: 212, z: 952, radius: 4.5, count: 4, surface: 30.5 },
  // Bats over the Rootdeep hall by the cave fireflies at 4360, 370.
  { species: 'bat', x: 4356, z: 374, radius: 6, count: 3, cave: true, height: 3 },
];

/** Most ground, water and cave animals drawn at once. Insects and birds keep `COUNTS`. */
export const ANIMAL_COUNTS = { low: 8, medium: 14, high: 20 };
const ANIMAL_MAX = ANIMAL_COUNTS.high;
const ANIMAL_REACH = { low: 30, medium: 40, high: 50 };
/** A ground animal bolts when the player closer than this runs (m, and the speed in m/s counted as running). */
export const FLEE_RADIUS = 6;
const RUN_SPEED = 3.5;
const FLEE_SPEED = { grazer: 4, smallRunner: 5.5, groundBird: 3.6, crawler: 1.2, fish: 0, flyer: 0 };
/** A bolting animal calms again past this distance from the player. */
const CALM_RADIUS = 10;
const byAnimalDistance = (a: { dist2: number }, b: { dist2: number }): number => a.dist2 - b.dist2;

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
  action: THREE.AnimationAction;
}
interface Population {
  batch: THREE.Group;
  meshes: THREE.InstancedMesh[];
  actors: Actor[];
  originals: THREE.Group;
  count: number;
}
export type AnimalState = 'graze' | 'flee';
interface AnimalSlot {
  habitat: AnimalHabitat;
  index: number;
  seed: number;
  x: number;
  z: number;
  heading: number;
  pitch?: number;
  roll?: number;
  state: AnimalState;
  dist2: number;
  /** A flyer's orbit, built once. */
  flight?: BirdHabitat;
}
interface AnimalBatch {
  pose?: AnimalPose;
  mesh: THREE.InstancedMesh;
  count: number;
}
interface Slot {
  habitat: Habitat;
  index: number;
  seed: number;
  distance2: number;
}
/** A species' shape and colours: the game's own, or one the expansion registered. */
const speciesOf = (id: string) => ANIMAL_SPECIES[id as AnimalKind] ?? EXPANSION_ANIMALS.species[id];
/** One habitat's animals, spread about its point. `i` is the habitat's place in the list (its seed). */
function animalSlots(habitat: AnimalHabitat, i: number): AnimalSlot[] {
  return Array.from({ length: habitat.count }, (_, index): AnimalSlot => {
    const seed = (i * GOLDEN_ANGLE * 5 + index * GOLDEN_ANGLE) % (Math.PI * 2);
    const a = seed * 1.7 + index, r = habitat.radius * Math.sqrt((index + 0.5) / habitat.count);
    return { habitat, index, seed, x: habitat.x + r * Math.cos(a), z: habitat.z + r * Math.sin(a), heading: seed, state: 'graze', dist2: Infinity };
  });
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
  private readonly animals: AnimalSlot[];
  private readonly animalChoices: AnimalSlot[] = [];
  private readonly animalBatches = new Map<string, AnimalBatch>();
  /** The expansion's habitats already joined (when built with the game's own habitats). */
  private extraAnimals = 0;
  private readonly animalRoot = new THREE.Group();
  private readonly animalMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  private readonly dummy = new THREE.Object3D();
  private animalAt = 0;
  private playerX = 0;
  private playerZ = 0;
  private animalsShown = 0;
  private animalDraws = 0;

  /** Built with no habitats of its own, it shows the game's and, once registered, the expansion's. */
  constructor(private readonly load: Loader, private readonly warm: Warm, cells?: GroveCells, habitatsOfAnimals?: readonly AnimalHabitat[], private readonly obstacles?: Obstacles) {
    this.root.name = 'Ambient wildlife';
    this.animalRoot.name = 'Ambient animals';
    if (habitatsOfAnimals) this.extraAnimals = -1;
    this.animals = (habitatsOfAnimals ?? ANIMAL_HABITATS).flatMap((habitat, i) => animalSlots(habitat, i));
    this.atmosphere = cells ? new GroveAtmosphere(cells) : null;
    if (this.atmosphere) this.root.add(this.atmosphere.root);
    this.all = [...INSECT_HABITATS, ...BIRD_HABITATS].flatMap((habitat, i) => Array.from({ length: isBird(habitat) ? habitat.count : INSECTS_PER_HABITAT }, (_, index) => ({
      habitat, index, seed: (i * GOLDEN_ANGLE * 3 + index * GOLDEN_ANGLE) % (Math.PI * 2), distance2: Infinity,
    })));
  }

  update(x: number, z: number, cave: boolean, quality: ViewQuality, hidden: boolean, now: number, ground: Ground): void {
    this.atmosphere?.update(x, z, cave, quality, hidden, now);
    this.root.visible = !hidden;
    if (hidden) {
      this.shown = this.meshDraws = 0;
      this.lastTime = this.scanAt = 0;
      this.animalsShown = this.animalDraws = 0;
      this.animalAt = 0;
      for (const b of this.animalBatches.values()) { b.count = b.mesh.count = 0; b.mesh.visible = false; }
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
        // Glide on spread wings. Slow motion alone leaves the bird
        // suspended halfway through a downstroke.
        const effort = pose.flapSpeed / style.flap;
        o.action.setEffectiveWeight(.12 + .88 * THREE.MathUtils.smoothstep(effort, .28, 1));
        this.pose(p, o, n, dt * style.flap * (.79 + .21 * effort));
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
      const dx = -Math.sin(a) * drift + .2592 * Math.cos(a) * Math.cos(2.16 * a + s.seed);
      o.model.rotation.set(-.13 * Math.cos(a * 2.8 + s.index), Math.atan2(dx, .64 * Math.cos(a)), .17 * Math.sin(a * 1.44), 'YXZ');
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
    this.updateAnimals(x, z, cave, quality, now, ground);
  }

  /**
   * Ground, water and cave animals: one painted mesh per visible species, their own cap, never in the
   * insect and bird populations. A ground animal grazes, and bolts from a player who runs within
   * `FLEE_RADIUS`; fish swim under their water surface; cave habitats show only in the Rootdeep.
   */
  private updateAnimals(x: number, z: number, cave: boolean, quality: ViewQuality, now: number, ground: Ground): void {
    const dt = this.animalAt > 0 ? clamp(now - this.animalAt, 0, 0.5) : 0;
    const speed = dt > 0 ? Math.hypot(x - this.playerX, z - this.playerZ) / dt : 0;
    const running = speed >= RUN_SPEED && speed < 40;
    this.animalAt = now;
    this.playerX = x;
    this.playerZ = z;

    // The expansion's habitats join as the packs register (after Play).
    const extra = EXPANSION_ANIMALS.habitats;
    for (; this.extraAnimals >= 0 && this.extraAnimals < extra.length; this.extraAnimals++) {
      this.animals.push(...animalSlots(extra[this.extraAnimals], ANIMAL_HABITATS.length + this.extraAnimals));
    }
    const reach = ANIMAL_REACH[quality], reach2 = reach * reach;
    const choices = this.animalChoices;
    choices.length = 0;
    // A cave habitat only ever shows in the Rootdeep, and nothing else shows there.
    if (cave === isRootdeep(x)) {
      for (const s of this.animals) {
        if (!!s.habitat.cave !== cave) continue;
        s.dist2 = (s.habitat.x - x) ** 2 + (s.habitat.z - z) ** 2;
        if (s.dist2 <= reach2) choices.push(s);
      }
    }
    choices.sort(byAnimalDistance);

    for (const b of this.animalBatches.values()) b.count = 0;
    this.lastAnimals.length = this.animalsShown = 0;
    const o = this.dummy;
    for (const s of choices) {
      if (this.animalsShown >= ANIMAL_COUNTS[quality]) break;
      const h = s.habitat, sp = speciesOf(h.species);
      if (!sp) continue;
      const homeY = ground(h.x, h.z);
      if (homeY === null) continue;
      const batch = this.animalBatch(h.species);
      if (batch.count >= ANIMAL_MAX) continue;
      let y: number, pitch = 0, roll: number, cruise = 0, scale = sp.size * (0.9 + 0.2 * ((s.index * 0.37) % 1));
      if (sp.shape === 'fish') {
        // Swim a slow ring under the surface, never above it.
        const t = now * .31 + s.seed;
        const a = t + .115 * Math.sin(2 * t + s.seed), r = h.radius * (.55 + .4 * ((s.index * .31) % 1));
        const nx = h.x + r * Math.cos(a), nz = h.z + r * Math.sin(a);
        s.heading = Math.atan2(-Math.sin(a), Math.cos(a));
        s.x = nx; s.z = nz;
        y = (h.surface ?? homeY) - 0.3 - 0.12 * (1 + Math.sin(a * 2 + s.index));
        roll = 0.1 * Math.sin(a * 5);
        cruise = 1.03 + .15 * Math.cos(2 * t + s.seed) + .035 * s.index;
      } else if (sp.shape === 'flyer') {
        s.flight ??= { species: 'bellmere-swift', x: h.x, z: h.z, radius: h.radius, height: h.height ?? 3, turn: s.seed, count: h.count };
        const pose = sampleBirdFlight(s.flight, now, s.seed, s.index, this.birdPose);
        const gy = ground(pose.x, pose.z);
        if (gy === null) continue;
        s.x = pose.x; s.z = pose.z; s.heading = pose.heading;
        y = gy + (h.height ?? 3) + pose.dy;
        pitch = pose.pitch; roll = pose.roll;
        cruise = pose.flapSpeed;
        if (!batch.pose) scale *= 0.75 + 0.5 * Math.abs(Math.sin(now * 14 * pose.flapSpeed + s.index));
      } else {
        this.stepGround(s, sp.shape, x, z, running, dt, now, scale, batch.pose);
        const gy = batch.pose ? batch.pose.settle(s, scale, x, z, this.lastAnimals, ground, this.obstacles) : ground(s.x, s.z);
        pitch = s.pitch ?? 0;
        roll = s.roll ?? 0;
        if (gy === null) continue;
        y = gy;
        // Graze: dip the head and rise. A bolting animal holds itself level and stretches out.
        if (!batch.pose) pitch = s.state === 'graze' ? 0.35 * Math.max(0, Math.sin(now * 0.9 + s.seed * 3)) : -0.08;
      }
      batch.pose?.(batch.count, s, now, dt, scale, cruise);
      o.position.set(s.x, y, s.z);
      o.rotation.set(pitch, s.heading, roll, 'YXZ');
      o.scale.setScalar(scale);
      o.updateMatrix();
      batch.mesh.setMatrixAt(batch.count++, o.matrix);
      this.animalsShown++;
      this.lastAnimals[this.animalsShown - 1] = s;
    }
    this.animalDraws = 0;
    for (const b of this.animalBatches.values()) {
      b.mesh.count = b.count;
      b.mesh.visible = b.count > 0;
      if (b.count > 0) { b.mesh.instanceMatrix.needsUpdate = true; this.animalDraws++; }
    }
  }

  /** One step of a ground animal: bolt from a running player within `FLEE_RADIUS`, else graze near home. */
  private stepGround(s: AnimalSlot, shape: keyof typeof FLEE_SPEED, px: number, pz: number, running: boolean, dt: number, now: number, size: number, pose?: AnimalPose): void {
    const h = s.habitat;
    const dx = s.x - px, dz = s.z - pz, d = Math.hypot(dx, dz);
    if (s.state === 'graze' && running && d < FLEE_RADIUS) s.state = 'flee';
    else if (s.state === 'flee' && d > CALM_RADIUS) s.state = 'graze';
    const fleeing = s.state === 'flee';
    const a = now * (size < .2 ? .014 : .07) + s.seed * 2 + s.index;
    const r = h.radius * .6;
    const gx = fleeing ? dx : h.x + r * Math.cos(a) - s.x;
    const gz = fleeing ? dz : h.z + r * Math.sin(a) - s.z;
    const gd = Math.hypot(gx, gz);
    const heading = gd > .0001 ? Math.atan2(gx, gz) : s.seed;
    const walk = fleeing || (gd > .05 && Math.sin(now * .74 + s.seed) < (gd > 1 ? .84 : .32));
    if (pose) {
      pose.step(s, heading, walk ? (fleeing ? 1 : gd) : 0, dt, size, now);
    } else if (walk) {
      const step = fleeing ? FLEE_SPEED[shape] * dt : Math.min(gd, .45 * dt);
      s.heading = heading;
      s.x += Math.sin(heading) * step;
      s.z += Math.cos(heading) * step;
    }
    // Never range far from home, even bolting: slide back onto the circle.
    const hx = s.x - h.x, hz = s.z - h.z, hd = Math.hypot(hx, hz), max = h.radius * 3 + 4;
    if (hd > max) { s.x = h.x + (hx / hd) * max; s.z = h.z + (hz / hd) * max; }
  }

  private readonly lastAnimals: AnimalSlot[] = [];

  /** The animals drawn by the last update: which, where, and whether bolting. For tests and debugging. */
  animalStates(): { species: string; x: number; z: number; state: AnimalState }[] {
    return this.lastAnimals.map((s) => ({ species: s.habitat.species, x: s.x, z: s.z, state: s.state }));
  }

  /** Animals drawn, and the instanced draws they use (one per species in view). */
  animalStats(): { visible: number; draws: number } {
    return { visible: this.animalsShown, draws: this.animalDraws };
  }

  private animalBatch(species: string): AnimalBatch {
    const b = this.animalBatches.get(species);
    if (!b) {
      const sp = speciesOf(species)!;
      const mesh = new THREE.InstancedMesh(animalGeometry(sp.shape, sp.body, sp.accent), this.animalMaterial, ANIMAL_MAX);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.name = `animal:${species}`;
      mesh.count = 0;
      this.animalRoot.add(mesh);
      const batch: AnimalBatch = { mesh, count: 0 };
      void dressBatch(mesh, species, this.load).then(pose => { batch.pose = pose; });
      // Keep the animals last in the root, after the insect and bird batches.
      this.root.add(this.animalRoot);
      this.animalBatches.set(species, batch);
      return batch;
    }
    return b;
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
        return { model, meshes: meshNodes(model), mixer, action };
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
      if (this.animalRoot.parent) this.root.add(this.animalRoot);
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
    for (const b of this.animalBatches.values()) { b.mesh.geometry.dispose(); b.mesh.dispose(); }
    this.animalBatches.clear();
    this.animalRoot.clear();
    this.animalMaterial.dispose();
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
