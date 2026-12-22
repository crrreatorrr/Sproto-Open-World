/**
 * One-off: measures where each foot lands in the locomotion loops of the class GLBs, for
 * src/render/anim/footContacts.ts (docs/audio/SOUND_ARCHITECTURE.md §3.12). Run it by hand with
 * `npx tsx tools/measure-foot-contacts.ts` after a locomotion clip changes, and paste its output.
 *
 * The clips are sampled as the game plays them (the same root-motion pinning, src/assets/rig.ts). A
 * foot's contact is the phase (0..1 of the loop) where its ankle comes down through 15% of its
 * height range above its lowest point, last before that point: the heel strike. One per foot per loop.
 */
import * as THREE from 'three';
import { loadPlayerRig } from './loadPlayerRig';

const BODIES = ['player', 'soldier', 'pepe_player', 'pepe_warrior'];
const CLIPS = ['walk', 'run', 'run_back', 'strafe_l', 'strafe_r'];
const STEPS = 240;
const STRIKE = 0.15;

const out: Record<string, Record<string, number[]>> = {};

for (const body of BODIES) {
  const { template, clips } = await loadPlayerRig(body);
  const feet: THREE.Object3D[] = [];
  template.traverse((o) => {
    if ((o as THREE.Bone).isBone && /foot/i.test(o.name) && !/toe|end/i.test(o.name)) feet.push(o);
  });
  feet.sort((a, b) => (/left/i.test(a.name) ? 0 : 1) - (/left/i.test(b.name) ? 0 : 1));
  const mixer = new THREE.AnimationMixer(template);
  const v = new THREE.Vector3();
  out[body] = {};
  for (const name of CLIPS) {
    const clip = clips.find((c) => c.name === name);
    if (!clip) continue;
    const action = mixer.clipAction(clip);
    action.play();
    const heights = feet.map(() => [] as number[]);
    for (let i = 0; i < STEPS; i++) {
      action.time = (clip.duration * i) / STEPS;
      mixer.update(0);
      template.updateMatrixWorld(true);
      feet.forEach((f, k) => heights[k].push(f.getWorldPosition(v).y));
    }
    action.stop();
    const contacts: number[] = [];
    for (const h of heights) {
      const lo = Math.min(...h), hi = Math.max(...h);
      const at = lo + STRIKE * (hi - lo);
      // One strike per foot per loop: walk back from its lowest point to where it came down through `at`.
      let i = h.indexOf(lo);
      for (let n = 0; n < STEPS && h[(i - 1 + STEPS) % STEPS] <= at; n++) i = (i - 1 + STEPS) % STEPS;
      const a = h[(i - 1 + STEPS) % STEPS], b = h[i];
      const t = (i - 1 + (a > b ? (a - at) / (a - b) : 1) + STEPS) % STEPS;
      contacts.push(Math.round((t / STEPS) * 1000) / 1000);
    }
    out[body][name] = contacts.sort((a, b) => a - b);
  }
}
console.log(JSON.stringify(out, null, 2));
