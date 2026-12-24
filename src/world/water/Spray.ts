import * as THREE from 'three';
import { G, flightTime } from './hydraulics';
import { GAPS_GLSL, waterLook } from './look';
import { landing, type Stream } from './modelWater';
import { acrossBasin, type Basin } from './WaterMap';

/**
 * Every drop in the air: jets, splashes, and the spray under waterfalls, in one draw. A drop's path is a
 * formula of time (a throw, with drag), worked out in the vertex shader, so the CPU writes a drop once and
 * then leaves it alone. Fountains and falls repeat theirs, a little differently each time.
 */

/** Falling water in the world: where it lands, how wide it is and how far it fell. */
export interface FallFoot {
  x: number;
  y: number;
  z: number;
  width: number;
  drop: number;
  /** The way the sheet runs across (a unit vector). */
  ax: number;
  az: number;
  /** How far in front of (x, z) it hangs (m), at even heights from its foot to its crest: sheet.ts. */
  lean: readonly number[];
  /** The same for the water that is drawn, which hangs a little clear of the model's own (kitWater.ts). */
  drawn?: readonly number[];
}

/** Where to fetch this frame's numbers from: a prop's place in the world. */
export interface Placement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
}

/** A model's stream, where its prop stands. A bigger fountain throws higher, so its water is up longer. */
export function placeStream(s: Stream, at: Placement): Stream {
  const c = Math.cos(at.yaw) * at.scale, n = Math.sin(at.yaw) * at.scale, slow = 1 / Math.sqrt(at.scale);
  return {
    x: at.x + s.x * c + s.z * n,
    y: at.y + s.y * at.scale,
    z: at.z - s.x * n + s.z * c,
    vx: (s.vx * c + s.vz * n) * slow,
    vy: s.vy * at.scale * slow,
    vz: (-s.vx * n + s.vz * c) * slow,
    time: s.time / slow,
    width: s.width * at.scale,
    glows: s.glows,
  };
}

/** Drops at full quality: ones that repeat, then a ring of slots for one-off splashes. */
const REPEATING = 700;
const SPLASHES = 260;

export class Spray {
  readonly mesh: THREE.Mesh;
  private readonly from: THREE.InstancedBufferAttribute;
  private readonly toss: THREE.InstancedBufferAttribute;
  private readonly drop: THREE.InstancedBufferAttribute;
  private readonly time = { value: 0 };
  private readonly pixel = { value: 0.001 };
  /** Pools whose water shines by itself: what splashes out of them does too. */
  glowing: readonly Basin[] = [];
  private next = 0;
  /** Whether anything in reach throws drops, and when the last splash will have come down. */
  private fed = false;
  private busyUntil = -Infinity;
  private seed = 1;

  constructor() {
    const n = REPEATING + SPLASHES, g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, -1, 0, 0, 0, -1, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const attribute = () => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    // Place and start time; velocity and seconds in the air; size, drag (less than 0: the drop glows), seconds between repeats (0: once), seed.
    g.setAttribute('aFrom', (this.from = attribute()));
    g.setAttribute('aToss', (this.toss = attribute()));
    g.setAttribute('aDrop', (this.drop = attribute()));
    g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, this.material());
    this.mesh.name = 'water_spray';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1.7;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
  }

  /** Lit like everything else, so it never shines in a storm or a cave. */
  private material(): THREE.MeshLambertMaterial {
    const m = new THREE.MeshLambertMaterial({ color: 0xe9f8f8, transparent: true, opacity: 0.92, depthWrite: false });
    m.name = 'water_spray';
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { uSprayTime: this.time, uPixel: this.pixel, uGaps: waterLook.uGaps });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
uniform float uSprayTime;
uniform float uPixel;
attribute vec4 aFrom;
attribute vec4 aToss;
attribute vec4 aDrop;
varying float vSpray;
varying float vShine;
varying vec3 vPuff;${GAPS_GLSL}`)
        // A diamond, stretched the way it moves on screen, and never thinner than most of a pixel. The big ones are puffs of
        // mist: round, soft, and they grow.
        .replace('#include <project_vertex>', `
  float age = uSprayTime - aFrom.w, turn = 0.0;
  if (aDrop.z > 0.0) {
    turn = floor(age / aDrop.z);
    age -= turn * aDrop.z;
  }
  float luck = fract(sin(aDrop.w * 12.9898 + mod(turn, 64.0) * 78.233) * 43758.5453);
  vec3 toss = aToss.xyz * vec3(0.9 + 0.2 * luck, 0.97 + 0.06 * luck, 1.1 - 0.2 * luck);
  float alive = step(0.0, age) * step(age, aToss.w) * step(0.001, aDrop.x);
  vShine = step(aDrop.y, -0.001);
  float k = max(0.1, abs(aDrop.y)), slip = (1.0 - exp(-k * age)) / k, sink = (age - slip) / k;
  vec3 place = aFrom.xyz + toss * slip - vec3(0.0, ${G.toFixed(2)} * sink, 0.0);
  place += roundGaps(place);
  vec3 speed = toss * exp(-k * age) - vec3(0.0, ${G.toFixed(2)} * slip, 0.0);
  vec4 mvPosition = viewMatrix * vec4(place, 1.0);
  vec2 way = (viewMatrix * vec4(speed, 0.0)).xy;
  float fast = length(way), thin = 0.75 * uPixel * max(0.1, -mvPosition.z), size = max(aDrop.x, thin);
  way = fast > 0.01 ? way / fast : vec2(0.0, 1.0);
  float puff = step(0.3, aDrop.x), left = clamp(age / aToss.w, 0.0, 1.0);
  size *= mix(1.0, 0.5 + left, puff);
  mvPosition.xy += alive * (way * position.y * (size + (1.0 - puff) * fast * 0.022) + vec2(way.y, -way.x) * position.x * size);
  vPuff = vec3(position.xy, puff);
  gl_Position = projectionMatrix * mvPosition;
  vSpray = alive * mix(min(1.0, aDrop.x / thin) * smoothstep(0.0, 0.06, left) * (1.0 - smoothstep(0.75, 1.0, left)), 0.17 * sin(3.14159 * left), puff);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vSpray;\nvarying float vShine;\nvarying vec3 vPuff;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vShine * vec3(0.32, 0.72, 0.86);')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  if (vSpray < 0.01) discard;\n  float round = 1.0 - min(1.0, (abs(vPuff.x) + abs(vPuff.y)) * 1.0);\n  diffuseColor.a *= vSpray * mix(1.0, round * round * (3.0 - 2.0 * round), vPuff.z);');
    };
    m.customProgramCacheKey = () => 'water-spray-v4';
    return m;
  }

  /** Before each draw: the clock, a pixel's width a metre from the camera, and whether there is anything to draw. */
  frame(now: number, camera: THREE.PerspectiveCamera, height: number): void {
    this.time.value = now;
    this.pixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, height);
    this.mesh.visible = this.fed || now < this.busyUntil;
  }

  /**
   * The streams and falls in reach, nearest first. `density` thins them out on low quality. Each one's drops
   * follow from where it is, so those of a fall that stays in reach do not jump when something else comes or goes.
   */
  setSources(streams: readonly Stream[], falls: readonly FallFoot[], density: number): void {
    const room = Math.floor(REPEATING * density);
    let i = 0;
    const put = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, drag: number, period: number) => {
      if (i < room) this.write(i++, x, y, z, -this.random() * period, vx, vy, vz, life, size, drag, period);
    };
    for (const f of falls) for (let n = Math.round(70 * density), k = n; n > 0; n--) {
      if (n === k) this.reseed(f.x, f.z, 0);
      const a = this.random() * Math.PI * 2, out = 0.6 + 2.4 * this.random(), up = 1.5 + Math.min(4.5, Math.sqrt(f.drop) * 0.75) * this.random();
      const life = flightTime(up, 1.1, 0);
      put(f.x + (this.random() - 0.5) * f.width, f.y + 0.1, f.z + (this.random() - 0.5) * f.width, Math.cos(a) * out, up, Math.sin(a) * out, life, 0.025 + 0.06 * this.random() ** 2, 1.1, life * (1 + this.random()));
      // One in four brings a puff of mist, which hangs in the air (drag 9) and drifts off.
      if (n % 4 > 0) continue;
      const soar = 0.8 + 0.12 * Math.sqrt(f.drop);
      put(f.x + (this.random() - 0.5) * f.width, f.y + 0.4, f.z + (this.random() - 0.5) * f.width, Math.cos(a) * out * 6, 9 * soar * (0.6 + this.random()), Math.sin(a) * out * 6, 2.2 + 1.6 * this.random(), 0.9 + 1.3 * this.random(), 9, 3.8 + this.random());
    }
    // Models with many thin strands share what is left.
    const each = Math.min(14, Math.max(3, (room - i) / Math.max(1, streams.length) / density)) * density;
    for (const s of streams) {
      const end = landing(s), side = Math.min(0.12, s.width / 2), shine = s.glows ? -1 : 1;
      this.reseed(s.x, s.z, 1);
      for (let n = each * 0.6; n > this.random(); n--) {
        const w = 1 + (this.random() - 0.5) * 0.12;
        put(s.x + (this.random() - 0.5) * side, s.y, s.z + (this.random() - 0.5) * side, s.vx * w, s.vy, s.vz * w, s.time, 0.014 + 0.022 * this.random(), 0.1 * shine, s.time * (1 + 0.5 * this.random()));
      }
      this.reseed(s.x, s.z, 2);
      for (let n = each * 0.4; n > this.random(); n--) {
        const a = this.random() * Math.PI * 2, out = 0.2 + 0.5 * this.random(), up = 0.7 + 1.1 * this.random(), life = flightTime(up, 0.5, 0);
        put(end.x, end.y + 0.02, end.z, Math.cos(a) * out, up, Math.sin(a) * out, life, 0.012 + 0.016 * this.random(), 0.5 * shine, life * (1.2 + this.random()));
      }
    }
    for (; i < REPEATING; i++) this.drop.array[i * 4] = 0;
    this.sent();
    this.fed = streams.length + falls.length > 0;
  }

  /** Something hits the water at (x, y, z): a crown of drops, `size` from 0 (a step) to 1 (a big landing). */
  splash(x: number, y: number, z: number, size: number, vx: number, vz: number, density: number, now: number): void {
    for (let n = Math.round((5 + 22 * size) * density); n > 0; n--) {
      const a = this.random() * Math.PI * 2, out = (0.5 + 1.6 * size) * (0.5 + this.random()), up = (1.2 + 3 * size) * (0.55 + 0.6 * this.random());
      const c = Math.cos(a), s = Math.sin(a), r = 0.15 + 0.25 * size;
      this.once(x + c * r, y + 0.02, z + s * r, c * out + vx * 0.25, up, s * out + vz * 0.25, 0.05, 0.016 + 0.065 * size * this.random() + 0.012 * this.random(), 0.6, now);
    }
    this.sent();
  }

  /** Drops thrown straight up out of a closing crater at (x, y, z), `up` m/s at the fastest. */
  column(x: number, y: number, z: number, up: number, size: number, density: number, now: number): void {
    for (let n = Math.round((4 + 26 * size) * density); n > 0; n--) {
      const v = up * (0.35 + 0.65 * this.random()), a = this.random() * Math.PI * 2, out = v * 0.11 * this.random(), r = 0.12 * size * this.random();
      this.once(x + Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(a) * out, v, Math.sin(a) * out, 0.03, 0.02 + 0.075 * size * this.random(), 0.25, now);
    }
    // A big one drags mist up with it.
    if (size > 0.6) for (let n = Math.round(10 * size * density); n > 0; n--) {
      const a = this.random() * Math.PI * 2, out = 5 * this.random();
      this.once(x, y + 0.3, z, Math.cos(a) * out, up * (0.5 + 2.2 * this.random()), Math.sin(a) * out, 0, 0.5 + 0.7 * size * this.random(), 6, now);
    }
    this.sent();
  }

  /** One drop off something wet, `high` metres over the water or ground it falls to. */
  drip(x: number, y: number, z: number, high: number, now: number): void {
    this.once(x, y, z, 0, 0, 0, high, 0.013 + 0.01 * this.random(), 0.3, now);
    this.sent();
  }

  private once(x: number, y: number, z: number, vx: number, vy: number, vz: number, high: number, size: number, drag: number, now: number): void {
    const life = flightTime(vy, drag, high);
    let shine = 1;
    for (const b of this.glowing) if (Math.abs(y - b.y) < 1.5 && acrossBasin(b, x, z) < 1) shine = -1;
    this.write(REPEATING + this.next, x, y, z, now, vx, vy, vz, life, size, drag * shine, 0);
    this.busyUntil = Math.max(this.busyUntil, now + life);
    this.next = (this.next + 1) % SPLASHES;
  }

  /** Something `r` wide drops into a well: fine drops jump up all round it, and fall back inside the wall. */
  crown(x: number, y: number, z: number, r: number, size: number, density: number, now: number): void {
    const n = Math.round((24 + 50 * size) * density);
    for (let i = 0; i < n; i++) {
      // One in four jumps high and straight; the rest lean out.
      const a = ((i + this.random()) / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), high = i % 4 === 0;
      const up = (0.8 + 1.7 * size) * (0.55 + 0.5 * this.random()) * (high ? 1.4 : 1), out = (0.3 + 0.8 * size) * (0.4 + this.random()) * (high ? 0.4 : 1);
      this.once(x + c * r, y + 0.01, z + s * r, c * out, up, s * out, 0, 0.009 + 0.015 * this.random() * (0.4 + size), 0.2, now);
    }
    this.sent();
  }

  private write(i: number, x: number, y: number, z: number, t: number, vx: number, vy: number, vz: number, life: number, size: number, drag: number, period: number): void {
    this.from.setXYZW(i, x, y, z, t);
    this.toss.setXYZW(i, vx, vy, vz, life);
    this.drop.setXYZW(i, size, drag, period, this.random());
  }

  private sent(): void {
    this.from.needsUpdate = this.toss.needsUpdate = this.drop.needsUpdate = true;
  }

  /** The same place gives the same numbers. */
  private reseed(x: number, z: number, salt: number): void {
    this.seed = (Math.imul(Math.round(x * 16), 73856093) ^ Math.imul(Math.round(z * 16), 19349663) ^ Math.imul(salt + 1, 83492791)) & 0x7fffffff;
    // The first numbers of neighbouring seeds are alike.
    for (let i = 0; i < 3; i++) this.random();
  }

  /** A small seeded generator, so a run can be repeated. */
  private random(): number {
    this.seed = (Math.imul(this.seed, 1103515245) + 12345) & 0x7fffffff;
    return this.seed / 0x80000000;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.removeFromParent();
  }
}
