import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface Slot {
  seed: number;
  x: number;
  z: number;
  dist2: number;
  state: 'graze' | 'flee';
}
interface Clock {
  stride: number;
  blend: number;
  next: number;
  x: number;
  z: number;
}

export type AnimalPose = (row: number, slot: Slot, now: number, dt: number, size: number, cruise: number) => void;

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
export function animalRig(batch: THREE.InstancedMesh, asset: GLTF, source: THREE.SkinnedMesh, material: THREE.Material): AnimalPose {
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
  return (row, slot, now, dt, size, cruise) => {
    let c = clocks.get(slot);
    if (!c) {
      c = { stride: slot.seed * moveDuration / (2 * Math.PI), blend: cruise ? 1 : 0, next: 0, x: slot.x, z: slot.z };
      clocks.set(slot, c);
    }
    const speed = dt ? Math.hypot(slot.x - c.x, slot.z - c.z) / dt : 0;
    c.x = slot.x;
    c.z = slot.z;
    const fleeing = slot.state === 'flee';
    const moving = cruise || fleeing || speed > .02;
    const pace = cruise || (fleeing ? 1.95 : THREE.MathUtils.clamp(1.4 * speed / size, .55, 1.45));
    c.stride = (c.stride + dt * pace) % moveDuration;
    c.blend = THREE.MathUtils.damp(c.blend, moving ? 1 : 0, fleeing ? 22 : 10, dt);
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
  };
}
