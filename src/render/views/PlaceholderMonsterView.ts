import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { EnemyDef, EnemyMoveDef, PlaceholderShape, PlaceholderSpec } from '../../content/enemies';
import { TICK_HZ } from '../../content/tuning';
import type { Entity } from '../../sim/entity';
import { BodyGlow } from './BodyGlow';
import { glowStatusOf, sinkFor, type EntityView } from './EnemyViews';
import { placeEntity, spring } from './interp';

const DREAM_VIOLET = 0x6a2cc8;
const SINK_DEPTH = 1.2;
const MOTE_COUNT = 7;

type Part = [geo: THREE.BufferGeometry, x: number, y: number, z: number, sx?: number, sy?: number, sz?: number];

/**
 * A stand-in monster built from primitives (spec §9): feet at y = 0, top at `body.height × scale`
 * (the shape is fitted to that height after it is assembled), centred on the body. `boss` adds a
 * child `crown` (a ring of light); `dream` adds `motes` and a violet emissive.
 */
export function buildPlaceholderMonster(spec: PlaceholderSpec, body: { radius: number; height: number }): THREE.Group {
  const k = spec.scale ?? 1;
  const H = body.height * k;
  const R = body.radius * k;
  const mat = new THREE.MeshStandardMaterial({
    color: spec.color,
    roughness: 0.75,
    emissive: spec.dream ? DREAM_VIOLET : (spec.glow ?? 0x000000),
    emissiveIntensity: spec.dream ? 0.55 : 1,
  });
  const shape = new THREE.Group();
  shape.name = 'shape';
  // One mesh of all the parts (they share the material): one draw a pass, not one a part.
  const mesh = new THREE.Mesh(mergeParts(partsOf(spec.shape, H, R)), mat);
  mesh.name = 'body';
  mesh.castShadow = true;
  shape.add(mesh);
  // Fit the assembled shape to the body: feet on the ground, head at the body's height.
  const box = new THREE.Box3().setFromObject(shape);
  const fit = H / Math.max(1e-3, box.max.y - box.min.y);
  shape.scale.y = fit;
  shape.position.y = -box.min.y * fit;

  const g = new THREE.Group();
  g.name = 'placeholder';
  g.add(shape);

  if (spec.boss) {
    const crown = new THREE.Mesh(
      new THREE.TorusGeometry(Math.max(0.2, R * 0.55), Math.max(0.02, R * 0.07), 8, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd86b, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    crown.name = 'crown';
    crown.rotation.x = Math.PI / 2;
    crown.position.y = H * 0.97;
    g.add(crown);
  }
  if (spec.dream) {
    const motes = new THREE.Group();
    motes.name = 'motes';
    const geo = new THREE.SphereGeometry(Math.max(0.025, R * 0.07), 6, 5);
    const mm = new THREE.MeshBasicMaterial({ color: 0xc9a8ff, transparent: true, opacity: 0.8, depthWrite: false });
    const parts: Part[] = [];
    for (let i = 0; i < MOTE_COUNT; i++) {
      const a = (i / MOTE_COUNT) * Math.PI * 2;
      parts.push([geo, Math.cos(a) * R * 1.1, H * (0.15 + 0.7 * ((i * 0.37) % 1)), Math.sin(a) * R * 1.1]);
    }
    // The motes turn together: one mesh.
    motes.add(new THREE.Mesh(mergeParts(parts), mm));
    g.add(motes);
  }
  return g;
}

/** The parts baked where they sit into one geometry. The parts' own geometries are disposed. */
function mergeParts(parts: readonly Part[]): THREE.BufferGeometry {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), k = new THREE.Vector3();
  const merged = mergeGeometries(parts.map(([geo, x, y, z, sx = 1, sy = 1, sz = 1]) =>
    geo.clone().applyMatrix4(m.compose(p.set(x, y, z), q, k.set(sx, sy, sz)))));
  for (const geo of new Set(parts.map((part) => part[0]))) geo.dispose();
  if (!merged) throw new Error('placeholder parts do not merge');
  return merged;
}

/** The pieces of each silhouette, sized for a body `H` tall and `R` wide (fitted to H afterwards). */
function partsOf(shape: PlaceholderShape, H: number, R: number): Part[] {
  const sphere = new THREE.SphereGeometry(1, 16, 12);
  const cyl = (rt: number, rb: number, h: number) => new THREE.CylinderGeometry(rt, rb, h, 10);
  switch (shape) {
    case 'blob':
      return [[sphere, 0, H / 2, 0, R, H / 2, R], [sphere, R * 0.35, H * 0.62, R * 0.8, R * 0.18, R * 0.18, R * 0.18]];
    case 'biped':
      return [
        [cyl(R * 0.22, R * 0.2, H * 0.45), -R * 0.35, H * 0.225, 0],
        [cyl(R * 0.22, R * 0.2, H * 0.45), R * 0.35, H * 0.225, 0],
        [new THREE.BoxGeometry(R * 1.5, H * 0.36, R * 0.9), 0, H * 0.63, 0],
        [cyl(R * 0.14, R * 0.14, H * 0.34), -R * 0.95, H * 0.62, 0],
        [cyl(R * 0.14, R * 0.14, H * 0.34), R * 0.95, H * 0.62, 0],
        [sphere, 0, H * 0.88, 0, R * 0.42, H * 0.12, R * 0.42],
      ];
    case 'quadruped': {
      const leg = (x: number, z: number): Part => [cyl(R * 0.14, R * 0.12, H * 0.5), x, H * 0.25, z];
      return [
        [sphere, 0, H * 0.62, 0, R * 0.7, H * 0.28, R * 1.2],
        leg(-R * 0.45, -R * 0.7), leg(R * 0.45, -R * 0.7), leg(-R * 0.45, R * 0.7), leg(R * 0.45, R * 0.7),
        [sphere, 0, H * 0.76, R * 1.3, R * 0.38, H * 0.22, R * 0.45],
        [sphere, 0, H * 0.62, -R * 1.3, R * 0.1, R * 0.1, R * 0.5],
      ];
    }
    case 'floater':
      return [
        [sphere, 0, H * 0.72, 0, R * 0.9, H * 0.28, R * 0.9],
        [new THREE.ConeGeometry(R * 0.14, H * 0.42, 6), -R * 0.4, H * 0.21, 0, 1, 1, 1],
        [new THREE.ConeGeometry(R * 0.14, H * 0.42, 6), R * 0.4, H * 0.21, 0.1],
        [new THREE.ConeGeometry(R * 0.14, H * 0.42, 6), 0, H * 0.21, R * 0.4],
      ];
    case 'serpent': {
      const out: Part[] = [];
      for (let i = 0; i < 4; i++) out.push([sphere, Math.cos(i * 1.6) * R * 0.8, R * 0.3, Math.sin(i * 1.6) * R * 0.8, R * (0.5 - i * 0.04), R * 0.3, R * (0.5 - i * 0.04)]);
      for (let i = 0; i < 6; i++) out.push([sphere, 0, H * (0.2 + 0.11 * i), Math.sin(i * 0.9) * R * 0.25, R * (0.34 - i * 0.02), H * 0.07, R * (0.34 - i * 0.02)]);
      out.push([sphere, 0, H * 0.92, R * 0.15, R * 0.3, H * 0.08, R * 0.38]);
      return out;
    }
    case 'crystal':
      return [
        [new THREE.ConeGeometry(R * 0.55, H, 6), 0, H / 2, 0],
        [new THREE.ConeGeometry(R * 0.3, H * 0.55, 5), R * 0.65, H * 0.275, R * 0.15],
        [new THREE.ConeGeometry(R * 0.25, H * 0.45, 5), -R * 0.6, H * 0.225, -R * 0.2],
      ];
    case 'rootedPlant':
      return [
        [cyl(R * 0.12, R * 0.2, H * 0.6), 0, H * 0.3, 0],
        [sphere, 0, H * 0.78, 0, R * 0.7, H * 0.22, R * 0.7],
        [new THREE.ConeGeometry(R * 0.18, H * 0.4, 5), R * 0.7, H * 0.2, 0, 1, 1, 1],
        [new THREE.ConeGeometry(R * 0.18, H * 0.4, 5), -R * 0.7, H * 0.2, 0],
        [new THREE.ConeGeometry(R * 0.18, H * 0.4, 5), 0, H * 0.2, R * 0.7],
      ];
    case 'swarmMote': {
      const out: Part[] = [];
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const y = H * (0.07 + 0.86 * ((i * 0.381) % 1));
        out.push([sphere, Math.cos(a) * R * 0.8, y, Math.sin(a) * R * 0.8, R * 0.16, R * 0.16, R * 0.16]);
      }
      return out;
    }
  }
}

/** Ease 0..1. */
const ease = (u: number) => u * u * (3 - 2 * u);
const clamp01 = (u: number) => Math.min(1, Math.max(0, u));

/**
 * A placeholder enemy (`model: 'placeholder'`): the primitive built from its spec, animated by
 * squash and stretch (spec §9). It reads what `FallbackView` reads (the combat action, statuses and
 * the glow feedback) and poses `squash`, a group pivoted at the feet: the wind-up crouches and
 * widens, the active frames lunge long and low, a hit squashes it on a spring, death flattens it.
 */
export class PlaceholderMonsterView implements EntityView {
  readonly root = new THREE.Group();
  /** Pivot at the feet; its scale is the pose. */
  readonly squash = new THREE.Group();
  readonly height: number;
  private readonly glow = new BodyGlow();
  private readonly hitSpring = { x: 0, v: 0 };
  private readonly body: THREE.Group;
  private readonly motes: THREE.Object3D | undefined;
  private readonly crown: THREE.Object3D | undefined;
  private time = 0;
  /** The body's one material, re-glowed by the sim's `view.tint` (a Rank Construct's rune). */
  private readonly mat: THREE.MeshStandardMaterial | undefined;
  private tint: number | undefined;

  constructor(private readonly def: EnemyDef) {
    const spec: PlaceholderSpec = def.placeholder ?? { shape: 'blob', color: 0x808080 };
    this.body = buildPlaceholderMonster(spec, def.body);
    this.motes = this.body.getObjectByName('motes');
    this.crown = this.body.getObjectByName('crown');
    const first = this.body.getObjectByName('shape')?.children[0];
    this.mat = first instanceof THREE.Mesh && first.material instanceof THREE.MeshStandardMaterial ? first.material : undefined;
    this.height = def.body.height * (spec.scale ?? 1);
    this.squash.add(this.body);
    this.root.add(this.squash, this.glow.glint);
    this.glow.glint.position.set(0, this.height * 0.9, def.body.radius);
    this.glow.adopt(this.root);
  }

  telegraph(_move: EnemyMoveDef | undefined, unblockable: boolean, ticks: number): void {
    this.glow.telegraph(unblockable, ticks / TICK_HZ);
  }

  flinch(): void {
    this.glow.hit();
    this.hitSpring.x = 0.8;
    this.hitSpring.v = 0;
  }

  reel(): void {
    this.hitSpring.x = 1;
    this.hitSpring.v = 0;
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    placeEntity(this.root, e, alpha);
    if (e.view.tint !== this.tint && this.mat) {
      this.tint = e.view.tint;
      this.mat.emissive.setHex(this.tint ?? this.def.placeholder?.glow ?? 0);
    }
    this.time += dt;
    const a = e.combat?.action;
    // sy is the height, sw the width (x), sl the length (z, forward); lunge is a step forward in metres.
    let sy = 1 + 0.025 * Math.sin(this.time * 2.4), sw = 1 - 0.015 * Math.sin(this.time * 2.4), sl = sw, lunge = 0;
    let sink = 0;
    if (a?.kind === 'attack') {
      const mv = this.def.moves.find((m) => m.id === a.move);
      const windup = mv?.windup ?? 12, active = mv?.active ?? 6, recovery = mv?.recovery ?? 12;
      if (a.t < windup) {
        const u = ease(clamp01(a.t / windup));
        sy = 1 - 0.3 * u; sw = sl = 1 + 0.18 * u;
      } else if (a.t < windup + active) {
        const u = ease(clamp01((a.t - windup) / Math.max(1, active * 0.4)));
        sy = 0.7 + 0.12 * u - 0.1; sw = 0.88; sl = 1.18 + 0.2 * u; lunge = this.def.body.radius * 0.5 * u;
        this.glow.endTelegraph();
      } else {
        const u = ease(clamp01((a.t - windup - active) / Math.max(1, recovery)));
        sy = 0.72 + 0.28 * u; sw = 0.9 + 0.1 * u; sl = 1.2 - 0.2 * u;
        this.glow.endTelegraph();
      }
    } else {
      this.glow.endTelegraph();
      if (a?.kind === 'hitstun' || a?.kind === 'stagger') {
        // The spring carries the blow; a knockdown keeps it flatter.
        const flat = a.kind === 'hitstun' && a.knockdown ? 0.15 : 0;
        sy -= flat;
      } else if (a?.kind === 'dead') {
        const u = ease(clamp01(a.t / 10));
        sy = 1 - 0.85 * u; sw = sl = 1 + 0.4 * u;
        sink = sinkFor(a.t);
      }
    }
    if (a?.kind !== 'frozen') spring(this.hitSpring, 140, 11, dt);
    const h = this.hitSpring.x;
    sy -= 0.32 * h; sw += 0.16 * h; sl += 0.16 * h;
    this.squash.scale.set(sw, Math.max(0.05, sy), sl);
    this.squash.position.z = lunge;
    this.squash.position.y = -sink * SINK_DEPTH;
    if (this.crown) this.crown.rotation.z = this.time * 1.6;
    if (this.motes) this.motes.rotation.y = this.time * 0.9;
    this.glow.setOpacity(1 - sink);
    // Held offstage (a summon not yet called), it isn't there to see (ENM-02), as in EnemyBodies.
    this.root.visible = sink < 1 && !e.brain?.held;
    this.glow.setStatus(glowStatusOf(e));
    this.glow.update(dt);
  }

  dispose(): void {
    this.body.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        if (!Array.isArray(m.material)) m.material.dispose();
      }
    });
    this.glow.dispose();
    this.root.removeFromParent();
  }
}

/** The view for a `model: 'placeholder'` enemy (its def's `placeholder` spec); null for any other. */
export function placeholderViewFor(def: EnemyDef | undefined): EntityView | null {
  return def?.model === 'placeholder' ? new PlaceholderMonsterView(def) : null;
}
