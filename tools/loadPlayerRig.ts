import { NodeIO, type Node as GNode } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import path from 'node:path';
import * as THREE from 'three';
import { pinRootMotion } from '../src/assets/rig';

const ROOT = path.resolve(import.meta.dirname, '..');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const clean = (n: string) => THREE.PropertyBinding.sanitizeNodeName(n);

/** Load the real animation channels without a WebGL context or textures. */
export async function loadPlayerRig(body: string) {
  const doc = await io.read(path.join(ROOT, `public/assets/models/characters/${body}.glb`));
  const groot = doc.getRoot();
  const joints = new Set(groot.listSkins().flatMap((s) => s.listJoints()));
  const objects = new Map<GNode, THREE.Object3D>();
  for (const n of groot.listNodes()) {
    const o = joints.has(n) ? new THREE.Bone() : new THREE.Object3D();
    o.name = clean(n.getName());
    o.position.fromArray(n.getTranslation());
    o.quaternion.fromArray(n.getRotation());
    o.scale.fromArray(n.getScale());
    objects.set(n, o);
  }
  const template = new THREE.Group();
  for (const [n, o] of objects) for (const c of n.listChildren()) o.add(objects.get(c)!);
  for (const n of groot.listScenes()[0].listChildren()) template.add(objects.get(n)!);
  const clips: THREE.AnimationClip[] = [];
  for (const anim of groot.listAnimations()) {
    const tracks: THREE.KeyframeTrack[] = [];
    for (const ch of anim.listChannels()) {
      const node = ch.getTargetNode();
      const s = ch.getSampler();
      if (!node || !s) continue;
      const times = Array.from(s.getInput()!.getArray()!);
      // Meshopt stores rotations as normalized shorts. Read decoded elements
      // like GLTFLoader, otherwise a constant quaternion may have length 32767.
      const output = s.getOutput()!;
      const values: number[] = [];
      for (let i = 0; i < output.getCount(); i++) values.push(...output.getElement(i, []));
      const prop = ch.getTargetPath();
      const name = `${clean(node.getName())}.${prop === 'translation' ? 'position' : prop === 'rotation' ? 'quaternion' : 'scale'}`;
      if (prop === 'rotation') tracks.push(new THREE.QuaternionKeyframeTrack(name, times, values));
      else if (prop === 'translation' || prop === 'scale') tracks.push(new THREE.VectorKeyframeTrack(name, times, values));
    }
    clips.push(new THREE.AnimationClip(anim.getName(), -1, tracks));
  }
  pinRootMotion(template, clips);
  return { template, clips };
}
