import * as THREE from 'three';

/** Points kept behind the runner, how far apart they are (m), and how long one lasts (s). */
const POINTS = 22;
const SPACING = 0.22;
const LIFE = 0.6;
/** A jump in place larger than this (m) starts a new trail instead of one drawn across the world. */
const BREAK = 3;
/** How fast it comes up and dies away (1/s). */
const RATE = 9;
/** It starts this far behind the heels and is whole a little later (m), so it is never over the body. */
const CLEAR = 0.15;
const WHOLE = 0.7;

/** A soft ribbon, three vertices across: how far to the side and how high each runs (m), and how much it shows. */
interface Band { side: readonly number[]; up: readonly number[]; alpha: readonly number[]; from: THREE.Color; to: THREE.Color }

const CORE = new THREE.Color(0xc8f6ff), SKY = new THREE.Color(0x27b4ff), DEEP = new THREE.Color(0x2a50ff);
const BANDS: readonly Band[] = [
  // The wake on the ground, seen from behind and above.
  { side: [-0.44, 0, 0.44], up: [0.06, 0.06, 0.06], alpha: [0, 0.6, 0], from: SKY, to: DEEP },
  // A low wall of light off each heel, seen from the side. All of it stays below the hip.
  { side: [-0.15, -0.18, -0.22], up: [0.04, 0.24, 0.58], alpha: [0.6, 0.42, 0], from: SKY, to: DEEP },
  { side: [0.15, 0.18, 0.22], up: [0.04, 0.24, 0.58], alpha: [0.6, 0.42, 0], from: SKY, to: DEEP },
  // The bright line at the foot of each.
  { side: [-0.21, -0.15, -0.09], up: [0.08, 0.1, 0.08], alpha: [0, 0.9, 0], from: CORE, to: SKY },
  { side: [0.09, 0.15, 0.21], up: [0.08, 0.1, 0.08], alpha: [0, 0.9, 0], from: CORE, to: SKY },
];
const ACROSS = 3;

interface Point { x: number; y: number; z: number }
interface Crumb extends Point { age: number }

/**
 * The Speed Trail: ribbons of light behind the heels of someone who runs. It lies low and behind, is
 * drawn before the telegraphs, the shots and every other glow, and writes no depth, so none of them is
 * ever under it. One draw, and nothing at all while nobody runs.
 */
export class SpeedTrail {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly crumbs: Crumb[] = [];
  private readonly position: THREE.BufferAttribute;
  private readonly color: THREE.BufferAttribute;
  private strength = 0;

  constructor() {
    const count = BANDS.length * POINTS * ACROSS;
    this.position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.color = new THREE.BufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const index: number[] = [];
    for (let b = 0; b < BANDS.length; b++) for (let i = 0; i < POINTS - 1; i++) for (let k = 0; k < ACROSS - 1; k++) {
      const a = (b * POINTS + i) * ACROSS + k;
      index.push(a, a + 1, a + ACROSS, a + 1, a + ACROSS + 1, a + ACROSS);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.position);
    g.setAttribute('color', this.color);
    g.setIndex(index);
    // Light, not paint: the tone curve would wash its blue out in the sun.
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false }));
    this.mesh.name = 'look:speed-trail';
    // Under the telegraphs (2), the shots and the sparks (5 and up).
    this.mesh.renderOrder = 1.2;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** `at`: the runner's feet. `running`: on the ground and fast enough now. */
  update(at: Readonly<Point>, running: boolean, dt: number): void {
    const crumbs = this.crumbs;
    this.strength = THREE.MathUtils.damp(this.strength, running ? 1 : 0, RATE, dt);
    for (const c of crumbs) c.age += dt;
    while (crumbs.length && crumbs[crumbs.length - 1].age > LIFE) crumbs.pop();
    const head = crumbs[0];
    const gap = head ? Math.hypot(at.x - head.x, at.y - head.y, at.z - head.z) : Infinity;
    if (gap > BREAK) crumbs.length = 0;
    if (running && gap >= SPACING) {
      const c = crumbs.length === POINTS - 1 ? crumbs.pop()! : { x: 0, y: 0, z: 0, age: 0 };
      c.x = at.x;
      c.y = at.y;
      c.z = at.z;
      c.age = 0;
      crumbs.unshift(c);
    }
    this.mesh.visible = this.strength > 0.02 && crumbs.length > 1;
    if (this.mesh.visible) this.lay(at);
  }

  /** Lay the ribbons along the way just run, from the runner's feet back. */
  private lay(at: Readonly<Point>): void {
    const { crumbs, position, color } = this;
    const last = crumbs.length - 1;
    let far = 0, fx = 0, fz = 1;
    for (let i = 0; i < POINTS; i++) {
      const c = i === 0 ? at : crumbs[Math.min(i - 1, last)];
      const next = crumbs[Math.min(i, last)];
      const dx = c.x - next.x, dz = c.z - next.z, d = Math.hypot(dx, dz);
      if (d > 1e-4) {
        fx = dx / d;
        fz = dz / d;
      }
      const left = i === 0 ? 1 : i > crumbs.length ? 0 : Math.max(0, 1 - crumbs[i - 1].age / LIFE);
      const shown = this.strength * left * THREE.MathUtils.smoothstep(far, CLEAR, WHOLE);
      // It narrows and sinks as it fades.
      const size = 0.35 + 0.65 * left;
      for (let b = 0; b < BANDS.length; b++) {
        const { side, up, alpha, from, to } = BANDS[b];
        for (let k = 0; k < ACROSS; k++) {
          const v = (b * POINTS + i) * ACROSS + k, s = side[k] * size;
          // Across the way ahead: that way turned a quarter.
          position.setXYZ(v, c.x + fz * s, c.y + up[k] * size + 0.02, c.z - fx * s);
          color.setXYZW(v, to.r + (from.r - to.r) * left, to.g + (from.g - to.g) * left, to.b + (from.b - to.b) * left, alpha[k] * shown);
        }
      }
      far += d;
    }
    position.needsUpdate = color.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
