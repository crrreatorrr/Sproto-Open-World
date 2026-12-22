import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { settle, steer } from './animalSpace';

interface Slot {
  seed: number;
  x: number;
  z: number;
  dist2: number;
  state: 'graze' | 'flee';
}
interface Clock {
  speed: number;
  ground: boolean;
  stride: number;
  blend: number;
  next: number;
  x: number;
  z: number;
}

interface GroundSlot extends Slot { heading: number; normal?: number }
export interface AnimalPose {
  settle: typeof settle;
  (row: number, slot: Slot, now: number, dt: number, size: number, cruise: number): void;
  step(slot: GroundSlot, heading: number, distance: number, dt: number, size: number, now: number): void;
}

// Forward travel of a full cycle in exported units. The lamb is .7 units long. Match the contact
// intervals in mammal_motion.py and wildlife_motion.py, including the
// shorter effective stride of animals with long tails.
const STRIDE: Readonly<Record<string, number>> = {
  cow: .335, deer: .45, sheep: .31, lost_lamb: .345 * .7, goat: .36, cat: .335, otter: .225,
  rabbit: .43, snow_hare: .53, squirrel: .31, marmot: .245,
  hen: .2782, duck: .17261, egret: .3989, pigeon: .23504, gull: .23668, crow: .21009,
  frog: 1.9, glow_snail: .72,
};

// Integral of a jump's forward velocity. Keep the frog still during the
// crouch, then advance in the air. Mammals also step between bounds.
function travel(phase: number, frog: boolean): number {
  if (!frog) return phase;
  // Accelerate through push-off, coast at constant speed in the air,
  // then brake on the front feet as they absorb the landing.
  const lap = Math.floor(phase);
  const t = THREE.MathUtils.clamp((phase - lap - .18) / .57, 0, 1);
  const ramp = .14;
  if (t < ramp) return lap + t * t / (2 * ramp * (1 - ramp));
  if (t > 1 - ramp) return lap + 1 - (1 - t) ** 2 / (2 * ramp * (1 - ramp));
  return lap + (t - ramp / 2) / (1 - ramp);
}

// GLTFLoader binds skins in world space. Geometry has already been moved into
// that space with bindMatrix. Reuse Three's skinning chunks for positions and
// normals, selecting a row of joint matrices for each instance in the draw.
const SKIN = /* glsl */ `
  #define USE_SKINNING
  attribute vec4 skinIndex;
  attribute vec4 skinWeight;
  const mat4 bindMatrix = mat4(1.);
  const mat4 bindMatrixInverse = mat4(1.);
  uniform highp sampler2D poses;

  mat4 getBoneMatrix(float index) {
    int x = 4 * int(index);
    return mat4(
      texelFetch(poses, ivec2(x, gl_InstanceID), 0),
      texelFetch(poses, ivec2(x + 1, gl_InstanceID), 0),
      texelFetch(poses, ivec2(x + 2, gl_InstanceID), 0),
      texelFetch(poses, ivec2(x + 3, gl_InstanceID), 0)
    );
  }
`;

function bind(material: THREE.Material, poses: THREE.DataTexture): void {
  material.customProgramCacheKey = () => 'sow-animal';
  material.onBeforeCompile = shader => {
    shader.uniforms.poses = { value: poses };
    shader.vertexShader = shader.vertexShader.replace('#include <skinning_pars_vertex>', SKIN);
  };
}

export function canAnimate(asset: GLTF, skin: THREE.SkinnedMesh): boolean {
  return !!skin.skeleton?.bones.length && !!(skin.material as THREE.MeshStandardMaterial).map &&
    ['uv', 'skinWeight', 'skinIndex'].every(key => skin.geometry.hasAttribute(key)) &&
    asset.animations.some(c => c.name === 'idle' && c.duration > 0) &&
    asset.animations.some(c => c.name !== 'idle' && c.duration > 0);
}

/** One mixer per species. Only active animals get sampled. The texture starts
 * at bind pose so a model arriving between update and render is visible. */
export function animalRig(batch: THREE.InstancedMesh, species: string, asset: GLTF, source: THREE.SkinnedMesh, material: THREE.Material): AnimalPose {
  const { skeleton } = source;
  const stride = 16 * skeleton.bones.length;
  const capacity = batch.instanceMatrix.count;
  const rows = new Float32Array(stride * capacity);
  for (let i = 0; i < rows.length; i += 16) rows[i] = rows[i + 5] = rows[i + 10] = rows[i + 15] = 1;
  const poses = new THREE.DataTexture(rows, stride / 4, capacity, THREE.RGBAFormat, THREE.FloatType);
  poses.needsUpdate = true;
  const mixer = new THREE.AnimationMixer(asset.scene);
  const idle = mixer.clipAction(asset.animations.find(c => c.name === 'idle')!).play();
  const move = mixer.clipAction(asset.animations.find(c => c.name !== 'idle')!).play();
  const restDuration = idle.getClip().duration;
  const moveDuration = move.getClip().duration;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const distance = new THREE.MeshDistanceMaterial();
  batch.customDepthMaterial = depth;
  batch.customDistanceMaterial = distance;
  for (const m of [material, depth, distance]) bind(m, poses);
  batch.addEventListener('dispose', function release() {
    batch.removeEventListener('dispose', release);
    mixer.stopAllAction();
    mixer.uncacheRoot(asset.scene);
    poses.dispose();
    depth.dispose();
    distance.dispose();
    skeleton.dispose();
  });

  // Clocks follow the animal, even if two habitats exchange distance order.
  const clocks = new WeakMap<Slot, Clock>();
  const occupants: Slot[] = [];
  const hop = move.getClip().name === 'hop';
  const crawl = move.getClip().name === 'crawl';
  const frog = species === 'frog';
  const flight = move.getClip().name === 'fly';
  function clock(slot: Slot, cruise: number) {
    let c = clocks.get(slot);
    if (!c) {
      c = { stride: hop ? 0 : slot.seed * moveDuration / (2 * Math.PI), blend: cruise ? 1 : 0,
        next: 0, x: slot.x, z: slot.z, speed: 0, ground: false };
      clocks.set(slot, c);
    }
    return c;
  }

  function step(slot: GroundSlot, heading: number, distance: number, dt: number, size: number, now: number) {
    const c = clock(slot, 0);
    c.ground = true;
    const flee = slot.state === 'flee';
    const phase = c.stride / moveDuration;
    const airborne = hop && phase > .19 && phase < .77;
    const delta = steer(slot, heading) - slot.heading;
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    const rate = (crawl ? 1 : flee ? 10 : size > 1 ? 2.1 : 4.5) * dt;
    if (distance > 0 && !airborne) {
      slot.heading += THREE.MathUtils.clamp(turn * (1 - Math.exp(-(flee ? 16 : 7) * dt)), -rate, rate);
    }
    const length = (STRIDE[species] ?? .3) * size;
    const pace = 1 + .094 * Math.sin(now * 1.83 + slot.seed) + .069 * Math.cos(slot.seed * 3);
    const wants = distance > .025 && (Math.abs(turn) < 1.15 || airborne);
    const target = wants ? (flee ? (crawl ? 1.2 : 1.85) : pace) : 0;

    // A jump plays through contact even if its wandering target changes.
    // Finish the last landing before turning or fading back to idle.
    if (hop) {
      const active = phase > 0 || (dt > 0 && wants);
      const next = phase + (active ? (flee ? 1.48 : pace) * dt / moveDuration : 0);
      const stop = next >= 1 && !wants;
      c.speed = active && !stop ? 1 : 0;
      c.stride = stop ? 0 : (next % 1) * moveDuration;
      distance = length * (travel(stop ? 1 : next, frog) - travel(phase, frog));
    } else {
      c.speed = THREE.MathUtils.damp(c.speed, target, flee ? 13 : 7, dt);
      if (c.speed < .015) c.speed = 0;
      const cycles = dt * c.speed / moveDuration;
      c.stride = ((phase + cycles) % 1) * moveDuration;
      distance = cycles * length;
    }
    slot.x += Math.sin(slot.heading) * distance;
    slot.z += Math.cos(slot.heading) * distance;
  }

  function sample(row: number, slot: Slot, now: number, dt: number, size: number, cruise: number) {
    const c = clock(slot, cruise);
    const speed = dt ? Math.hypot(slot.x - c.x, slot.z - c.z) / dt : 0;
    c.x = slot.x;
    c.z = slot.z;
    const fleeing = slot.state === 'flee';
    if (!c.ground) {
      // A gliding eagle should hold its wings out. Insects and bats
      // continue beating their wings through the slow part of the turn.
      const pace = flight ? .85 + .23 * cruise : cruise || THREE.MathUtils.clamp(1.4 * speed / size, .55, 1.45);
      c.stride = (c.stride + dt * pace) % moveDuration;
    }
    const moving = c.ground ? c.speed > 0 : cruise || fleeing || speed > .02;
    const weight = species === 'eagle' ? THREE.MathUtils.smoothstep(cruise, .37, 1.16) : moving ? 1 : 0;
    c.blend = THREE.MathUtils.damp(c.blend, weight, flight ? 4 : fleeing || hop ? 20 : 10, dt);
    if (occupants[row] === slot && now < c.next) return;
    occupants[row] = slot;
    c.next = now + (slot.dist2 > 900 ? 1 / 12 : slot.dist2 > 256 ? 1 / 24 : 0);

    idle.time = (now * (1 + .055 * Math.cos(slot.seed)) + slot.seed) % restDuration;
    move.time = c.stride;
    idle.setEffectiveWeight(1 - c.blend);
    move.setEffectiveWeight(c.blend);
    mixer.update(0);
    asset.scene.updateMatrixWorld(true);
    skeleton.update();
    rows.set(skeleton.boneMatrices!, row * stride);
    poses.needsUpdate = true;
  }
  return Object.assign(sample, { step, settle });
}
