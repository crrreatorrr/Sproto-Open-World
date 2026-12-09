import * as THREE from 'three';
import type { AssetLoader } from '../../assets/AssetLoader';

/** The spine joint the pack rides on, by rig: the Mixamo class bodies, then the Wizard. */
const SPINES = ['mixamorigSpine2', 'mixamorigSpine1', 'Spine02', 'mixamorigSpine'];
/** From that joint to the middle of the pack, in the player's own frame (m): up a little, and behind. */
const BACK = new THREE.Vector3(0, 0.0, -0.23);
/** The model's size on the back (art/tools/build_jetpack.py builds it in metres). */
const SCALE = 1.15;
/** Where the flames start when the model has no nozzle nodes, in its own frame. */
const NOZZLES = [new THREE.Vector3(-0.172, -0.25, -0.012), new THREE.Vector3(0.172, -0.25, -0.012)];
/** How fast the burn comes up and dies (1/s); the ignition flare's decay (1/s). */
const BURN_RATE = 16;
const FLARE_DECAY = 7;
/** Flame length at full thrust and in a hover (m, before SCALE). */
const THRUST_LENGTH = 1.1;
const HOVER_LENGTH = 0.45;
/** The pack's own cyan glow, at rest and at a full burn. */
const GLOW_IDLE = 1.4;
const GLOW_BURN = 4.5;
/** Sparks: how many each player has, how many a second at full thrust, and how long one lives (s). */
const SPARKS = 48;
const SPARK_RATE = 70;
const SPARK_LIFE = 0.42;

export type JetFlame = 'thrust' | 'hover' | null;

/**
 * The plasma plume: a cone along -Y with uv.y from the nozzle (0) to the tip (1). Scrolling noise
 * tears its edge, it runs white-hot at the nozzle through cyan to violet at the tip, and at full
 * thrust it shows a row of shock diamonds. Additive, so it glows over anything behind it.
 */
const PLUME_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormalV = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const PLUME_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPower;
  uniform float uDiamonds;
  uniform float uSeed;
  uniform vec3 uHot;
  uniform vec3 uMid;
  uniform vec3 uTip;
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewDir;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  void main() {
    float v = vUv.y;
    // Torn, rushing turbulence: two octaves scrolling down the plume.
    vec2 q = vec2(vUv.x * 6.0 + uSeed, v * 5.0 - uTime * 9.0);
    float n = noise(q) * 0.65 + noise(q * 2.3 + 4.1) * 0.35;
    // Bright where the cone faces the eye, soft at its silhouette.
    float facing = pow(abs(dot(vNormalV, vViewDir)), 1.4);
    float body = pow(1.0 - v, 1.6) * facing;
    float torn = smoothstep(0.15, 0.75, n + (1.0 - v) * 0.55);
    float diamonds = uDiamonds * smoothstep(0.55, 1.0, 0.5 + 0.5 * cos(v * 34.0 - uTime * 2.0)) * (1.0 - v) * (1.0 - v);
    vec3 col = mix(uMid, uHot, smoothstep(0.35, 0.0, v));
    col = mix(col, uTip, smoothstep(0.45, 1.0, v));
    float a = (body * torn + diamonds * 0.8) * uPower;
    gl_FragColor = vec4(col * (1.0 + diamonds * 1.5), clamp(a, 0.0, 1.0));
  }
`;

/** A soft round sprite, drawn once: the nozzle glow and the sparks. */
function glowTexture(): THREE.Texture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5, dy = (y + 0.5) / size - 0.5;
      const d = Math.min(1, Math.hypot(dx, dy) * 2);
      const a = Math.pow(1 - d, 2.2);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.needsUpdate = true;
  return tex;
}

interface Nozzle {
  /** The flame hangs here, on the model's nozzle node (or the stand-in point). */
  anchor: THREE.Object3D;
  plume: THREE.Mesh;
  core: THREE.Mesh;
  glow: THREE.Sprite;
  plumeMat: THREE.ShaderMaterial;
  coreMat: THREE.ShaderMaterial;
}

/**
 * The Jetpack charm's look: the model from art/tools/build_jetpack.py (models/gear/jetpack.glb),
 * downloaded the first time the pack is worn, on the player's back, with a flame from each nozzle.
 * It hangs from the player's pivot and follows the spine joint's height and sway; it keeps the
 * body's facing.
 *
 * The flames: a torn plasma plume and a white-hot core from each nozzle, a glow at the nozzle's
 * mouth, a flare as the jet lights, sparks thrown into the world behind, and the pack's own cyan
 * lights brightening with the burn. A hover burns short and pulsing; full thrust long, with shock
 * diamonds down the plume.
 */
export class JetpackModel {
  readonly root = new THREE.Group();
  private readonly pack = new THREE.Group();
  private readonly nozzles: Nozzle[] = [];
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  private readonly glowTex = glowTexture();
  private readonly glowMat: THREE.SpriteMaterial;
  private model: { root: THREE.Object3D; dispose(): void } | null = null;
  private packGlow: THREE.MeshStandardMaterial | null = null;
  private requested = false;
  private disposed = false;
  private spine: THREE.Object3D | null | undefined;
  private burn = 0;
  private length = 0;
  private flare = 0;
  private wasOn = false;
  private t = 0;
  private readonly at = new THREE.Vector3();
  // Sparks live in the world, so they trail behind a moving player.
  private readonly sparks: THREE.Points;
  private readonly sparkPos: Float32Array;
  private readonly sparkVel = new Float32Array(SPARKS * 3);
  private readonly sparkAge = new Float32Array(SPARKS).fill(SPARK_LIFE);
  private readonly sparkCol: Float32Array;
  private sparkNext = 0;
  private sparkDebt = 0;
  private readonly tmp = new THREE.Vector3();
  private readonly down = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();

  constructor(private readonly assets?: AssetLoader) {
    this.root.add(this.pack);
    this.pack.scale.setScalar(SCALE);
    this.glowMat = this.mat(new THREE.SpriteMaterial({ map: this.glowTex, color: 0x7fe9ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    // A cone along -Y, its base at the nozzle and uv.y running down to the tip.
    const plumeGeo = this.geo(new THREE.CylinderGeometry(0.062, 0.02, 1, 20, 12, true).translate(0, -0.5, 0));
    flipV(plumeGeo);
    const coreGeo = this.geo(new THREE.CylinderGeometry(0.03, 0.006, 1, 14, 6, true).translate(0, -0.5, 0));
    flipV(coreGeo);
    for (let i = 0; i < NOZZLES.length; i++) {
      const anchor = new THREE.Object3D();
      anchor.position.copy(NOZZLES[i]);
      this.pack.add(anchor);
      const plumeMat = this.plume(0x3fd8ff, 0xc7f6ff, 0x6a3cff, i * 3.7);
      const coreMat = this.plume(0xffffff, 0xe8fbff, 0x9fe8ff, i * 5.3 + 1.9);
      const plume = new THREE.Mesh(plumeGeo, plumeMat);
      const core = new THREE.Mesh(coreGeo, coreMat);
      for (const m of [plume, core]) {
        m.frustumCulled = false;
        m.renderOrder = 2;
        m.visible = false;
      }
      const glow = new THREE.Sprite(this.glowMat);
      glow.renderOrder = 3;
      glow.visible = false;
      anchor.add(plume, core, glow);
      this.nozzles.push({ anchor, plume, core, glow, plumeMat, coreMat });
    }
    this.sparkPos = new Float32Array(SPARKS * 3);
    this.sparkCol = new Float32Array(SPARKS * 3);
    const g = this.geo(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 3).setUsage(THREE.DynamicDrawUsage));
    const sm = this.mat(new THREE.PointsMaterial({ size: 0.09, map: this.glowTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
    this.sparks = new THREE.Points(g, sm);
    this.sparks.frustumCulled = false;
    this.sparks.visible = false;
    this.root.visible = false;
  }

  private plume(mid: number, hot: number, tip: number, seed: number): THREE.ShaderMaterial {
    return this.mat(
      new THREE.ShaderMaterial({
        vertexShader: PLUME_VERT,
        fragmentShader: PLUME_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uPower: { value: 0 },
          uDiamonds: { value: 0 },
          uSeed: { value: seed },
          uHot: { value: new THREE.Color(hot) },
          uMid: { value: new THREE.Color(mid) },
          uTip: { value: new THREE.Color(tip) },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
  }

  private geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }

  private mat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  /** A new body: find its spine again. */
  forgetBody(): void {
    this.spine = undefined;
  }

  /** The first time it is worn: download the model and hang the flames on its nozzles. */
  private load(): void {
    if (this.requested || !this.assets) return;
    this.requested = true;
    void this.assets.instance('jetpack', 'now').then((m) => {
      if (this.disposed || !m.real) {
        m.dispose();
        return;
      }
      this.model = m;
      this.pack.add(m.root);
      m.root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        // The glow is this pack's own copy: the burn brightens it for this player only.
        const own = list.map((mat) => {
          if (mat.name !== 'jetpack_glow') return mat;
          this.packGlow ??= this.mat((mat as THREE.MeshStandardMaterial).clone());
          return this.packGlow;
        });
        mesh.material = Array.isArray(mesh.material) ? own : own[0];
      });
      for (const [i, name] of ['nozzle_L', 'nozzle_R'].entries()) {
        const node = m.root.getObjectByName(name);
        if (!node) continue;
        node.add(this.nozzles[i].anchor);
        this.nozzles[i].anchor.position.set(0, 0, 0);
      }
    });
  }

  /**
   * Once a frame, after the body's pose: show it or not, sit it on the back, and burn the flames
   * (`flame`: full thrust, a hover, or out). `pivot` is the group the pack hangs from; `body` is
   * the animated model.
   */
  update(worn: boolean, flame: JetFlame, pivot: THREE.Object3D, body: THREE.Object3D | undefined, dt: number): void {
    this.root.visible = worn;
    if (!worn) {
      this.burn = this.length = this.flare = 0;
      this.wasOn = false;
      this.sparks.visible = false;
      return;
    }
    this.load();
    if (body) {
      if (this.spine === undefined) {
        this.spine = null;
        for (const name of SPINES) if ((this.spine = body.getObjectByName(name) ?? null)) break;
      }
      if (this.spine) {
        this.spine.getWorldPosition(this.at);
        pivot.worldToLocal(this.at);
        this.root.position.set(this.at.x + BACK.x, this.at.y + BACK.y, this.at.z + BACK.z);
      } else {
        this.root.position.set(0, 1.25, BACK.z);
      }
    }
    this.t += dt;
    const on = flame !== null;
    if (on && !this.wasOn) this.flare = 1;
    this.wasOn = on;
    this.flare = Math.max(0, this.flare - FLARE_DECAY * dt * this.flare - dt);
    this.burn = THREE.MathUtils.damp(this.burn, on ? 1 : 0, BURN_RATE, dt);
    // A hover breathes: short, pulsing. Thrust runs long; the flare kicks it out on ignition.
    const pulse = flame === 'hover' ? 0.82 + 0.18 * Math.sin(this.t * 13) : 1;
    const goal = flame === 'thrust' ? THRUST_LENGTH : flame === 'hover' ? HOVER_LENGTH * pulse : 0;
    this.length = THREE.MathUtils.damp(this.length, goal, BURN_RATE * 0.7, dt);
    const lit = this.burn > 0.02;
    const diamonds = flame === 'thrust' ? this.burn : 0;
    for (let i = 0; i < this.nozzles.length; i++) {
      const n = this.nozzles[i];
      n.plume.visible = n.core.visible = n.glow.visible = lit;
      if (!lit) continue;
      // Two flickers out of step between the nozzles.
      const flicker = 0.9 + 0.07 * Math.sin(this.t * 53 + i * 2.1) + 0.05 * Math.sin(this.t * 97 + i * 4.3);
      const len = Math.max(0.05, this.length * flicker * (1 + 0.55 * this.flare));
      const width = 0.85 + 0.35 * this.burn + 0.5 * this.flare;
      n.plume.scale.set(width, len, width);
      n.core.scale.set(width * 0.9, len * 0.45, width * 0.9);
      for (const [mat, k] of [[n.plumeMat, 1], [n.coreMat, 1.2]] as const) {
        mat.uniforms.uTime.value = this.t;
        mat.uniforms.uPower.value = this.burn * k * (flame === 'hover' ? 0.75 : 1);
        mat.uniforms.uDiamonds.value = diamonds;
      }
      const g = 0.26 * (0.7 + 0.3 * this.burn + 0.9 * this.flare) * flicker;
      n.glow.scale.set(g, g, g);
    }
    this.glowMat.opacity = Math.min(1, this.burn * 0.9 + this.flare * 0.5);
    if (this.packGlow) this.packGlow.emissiveIntensity = GLOW_IDLE + (GLOW_BURN - GLOW_IDLE) * Math.min(1, this.burn + this.flare * 0.5) * (0.92 + 0.08 * Math.sin(this.t * 41));
    this.updateSparks(pivot, flame, dt);
  }

  /** Throw sparks from the nozzles into the world, and age the ones already out. */
  private updateSparks(pivot: THREE.Object3D, flame: JetFlame, dt: number): void {
    let scene: THREE.Object3D = pivot;
    while (scene.parent) scene = scene.parent;
    if (this.sparks.parent !== scene && (scene as THREE.Scene).isScene) scene.add(this.sparks);
    const rate = flame === 'thrust' ? SPARK_RATE : flame === 'hover' ? SPARK_RATE * 0.3 : 0;
    this.sparkDebt += rate * this.burn * dt + (this.flare > 0.9 ? 6 : 0);
    let alive = false;
    while (this.sparkDebt >= 1) {
      this.sparkDebt -= 1;
      const n = this.nozzles[this.sparkNext % this.nozzles.length];
      const k = this.sparkNext % SPARKS;
      this.sparkNext++;
      n.anchor.getWorldPosition(this.tmp);
      n.anchor.getWorldQuaternion(this.q);
      this.down.set((rnd(this.sparkNext) - 0.5) * 0.9, -1, (rnd(this.sparkNext + 7) - 0.5) * 0.9).applyQuaternion(this.q).normalize();
      const speed = 3 + 4 * rnd(this.sparkNext + 13);
      this.sparkPos.set([this.tmp.x, this.tmp.y, this.tmp.z], k * 3);
      this.sparkVel.set([this.down.x * speed, this.down.y * speed, this.down.z * speed], k * 3);
      this.sparkAge[k] = 0;
    }
    for (let k = 0; k < SPARKS; k++) {
      const age = (this.sparkAge[k] += dt);
      const i = k * 3;
      if (age >= SPARK_LIFE) {
        this.sparkCol[i] = this.sparkCol[i + 1] = this.sparkCol[i + 2] = 0;
        continue;
      }
      alive = true;
      this.sparkVel[i + 1] -= 6 * dt;
      for (let a = 0; a < 3; a++) {
        this.sparkVel[i + a] *= 1 - 2.5 * dt;
        this.sparkPos[i + a] += this.sparkVel[i + a] * dt;
      }
      // White-hot, cooling to cyan, then out.
      const life = 1 - age / SPARK_LIFE;
      this.sparkCol[i] = life * life * 0.9;
      this.sparkCol[i + 1] = life * 0.95;
      this.sparkCol[i + 2] = life;
    }
    this.sparks.visible = alive;
    const g = this.sparks.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }

  dispose(): void {
    this.disposed = true;
    this.model?.dispose();
    this.sparks.removeFromParent();
    this.root.removeFromParent();
    this.glowTex.dispose();
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
  }
}

/** A cylinder's uv.y runs bottom (0) to top (1); the plume wants 0 at the nozzle (its top). */
function flipV(g: THREE.BufferGeometry): void {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
}

/** A cheap repeatable 0–1 hash, for the sparks' spread (no Math.random in the render either). */
function rnd(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}
