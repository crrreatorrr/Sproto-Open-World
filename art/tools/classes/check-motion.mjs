// Sample the actual compressed bodies, including the skinned soles, at 60 Hz.
// Usage: node art/tools/classes/check-motion.mjs [path/to/characters] [--report-only]
import { Vector3, Quaternion } from 'three';
import path from 'node:path';
import { skinned, skinOf } from './retarget.mjs';
import { io, durationOf, poseAt, posOf, rigOf, worldOf } from './rig.mjs';

const dir = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'public/assets/models/characters';
const travel = { walk: [0, 1.8], run: [0, 5.2], run_back: [0, -5.2], strafe_l: [5.2, 0], strafe_r: [-5.2, 0] };
const required = (
  'idle walk run run_back strafe_l strafe_r jump dash slide roll hit stun victory defeat block cast cast_big ' +
  'attack_light_1 attack_light_2 attack_light_3 attack_heavy mount ride dismount aim hold shoot reload ' +
  'aim_1h hold_1h shoot_1h reload_1h dual dual_shoot_r dual_shoot_l dual_reload dual_reload_r dual_reload_l'
).split(' ');
let failed = 0;
const check = (ok, message) => {
  if (!ok) {
    console.error(message);
    failed++;
  }
};
const results = [];
for (const id of ['player', 'soldier', 'pepe_player', 'pepe_warrior']) {
  const doc = await io.read(path.join(dir, id + '.glb'));
  const rig = rigOf(doc),
    clips = doc.getRoot().listAnimations();
  const skin = skinOf(doc, rig, 1);
  const feet = rig.order.filter((n) => /Foot$/.test(n.getName()));
  check(feet.length === 2, id + ' missing feet');
  for (const socket of ['socket_weapon', 'socket_staff', 'socket_weapon_l'])
    check(rig.byName.has(socket), id + ' missing ' + socket);
  for (const name of required)
    check(
      clips.some((c) => c.getName() === name),
      id + ' missing ' + name,
    );
  for (const clip of clips) {
    const name = clip.getName(),
      d = durationOf(clip),
      steps = Math.ceil(60 * d);
    const key = id + '/' + name;
    check(d > 0 && Number.isFinite(d), key + ' invalid duration');
    // A stable ankle alone can hide a crouching double bounce. Check the
    // hip rise and knee flexion per rig. Warrior carries weight lower,
    // while Pepe pushes up further as he rolls across his broad forefoot.
    if (name === 'walk') {
      const hips = rig.byName.get(id === 'player' ? 'Hips' : 'mixamorig:Hips');
      for (const foot of feet) {
        const shin = rig.parent.get(foot), thigh = rig.parent.get(shin);
        const strike = foot.getName().includes('Left') ? 0 : 0.5;
        const contact = worldOf(rig, poseAt(clip, strike * d));
        const middle = worldOf(rig, poseAt(clip, (strike + 0.25) * d));
        const rise = posOf(middle.get(hips)).y - posOf(contact.get(hips)).y;
        const knee = posOf(middle.get(shin));
        const bend = posOf(middle.get(thigh)).sub(knee).angleTo(knee.clone().sub(posOf(middle.get(foot))));
        check(rise > 0.025 && rise < (id === 'pepe_player' ? 0.08 : 0.065), key + ' weight transfer ' + foot.getName());
        check(bend > 0.15 && bend < (id === 'pepe_warrior' ? 0.83 : id === 'soldier' ? 0.6 : 0.72), key + ' mid-stance knee ' + foot.getName());
      }
    }
    const tracks = new Set();
    for (const c of clip.listChannels()) {
      const track = c.getTargetNode().getName() + '.' + c.getTargetPath();
      check(!tracks.has(track), key + ' duplicate ' + track);
      tracks.add(track);
      const times = c.getSampler().getInput().getArray();
      check(
        times.every((x, i) => Number.isFinite(x) && (i === 0 || times[i - 1] < x)),
        key + ' bad times',
      );
    }
    const first = poseAt(clip, 0),
      gait = travel[name];
    let previous,
      seam = 0,
      floor = Infinity,
      peak = -Infinity,
      speedError = 0,
      peakSlip = 0,
      samples = 0,
      maxStep = 0;
    const frames = [];
    let staffMinY = Infinity;
    let gripGap = 0;
    let previousMesh, soleSlip = 0, contacts = 0;
    const leftHand = rig.byName.get(id === 'player' ? 'LeftHand' : 'mixamorig:LeftHand');
    for (let i = 0; i <= steps; i++) {
      const p = poseAt(clip, (d * i) / steps),
        w = worldOf(rig, p);
      for (const [node, m] of w) check(m.elements.every(Number.isFinite), key + ' non-finite ' + node.getName());
      for (const [node, { r }] of p) {
        if (!r) continue;
        const q = new Quaternion().fromArray(r);
        check(Math.abs(1 - q.length()) < 0.001, key + ' non-unit ' + node.getName());
        q.normalize();
        if (previous) maxStep = Math.max(maxStep, q.angleTo(new Quaternion().fromArray(previous.get(node).r).normalize()));
        if (i === steps) seam = Math.max(seam, q.angleTo(new Quaternion().fromArray(first.get(node).r).normalize()));
      }
      previous = p;
      const staff = w.get(rig.byName.get('socket_staff'));
      if (staff && ((name === 'block' && i >= steps * 0.3) || (name === 'cast_big' && i >= steps * 0.6))) {
        const p = posOf(w.get(leftHand)).applyMatrix4(staff.clone().invert());
        gripGap = Math.max(gripGap, Math.hypot(p.x, p.z));
      }
      if (staff)
        staffMinY = Math.min(
          staffMinY,
          new Vector3(0, -1.095, 0).applyMatrix4(staff).y,
          new Vector3(0, 0.8, 0).applyMatrix4(staff).y,
        );
      // A planted ankle can still have a sliding shoe when the sole is
      // partly skinned to the shin. Follow the same vertices through contact.
      const mesh = skinned(skin, w);
      let y = Infinity, sum = 0, touching = 0;
      for (const [j, v] of mesh.entries()) {
        y = Math.min(y, v.y);
        if (!previousMesh || !gait || v.y > 0.006 || previousMesh[j].y > 0.006) continue;
        const prev = previousMesh[j];
        sum += Math.hypot((v.x - prev.x) * steps / d + gait[0], (v.z - prev.z) * steps / d + gait[1]);
        touching++;
      }
      previousMesh = mesh;
      if (touching) {
        soleSlip += sum / touching;
        contacts++;
      }
      floor = Math.min(floor, y);
      peak = Math.max(peak, y);
      frames.push(feet.map((n) => posOf(w.get(n))));
    }
    // The planted part of each step, excluding heel/toe roll. A stationary sole in world
    // space should move at the inverse of sim velocity within the in-place animation.
    if (name === 'ride') {
      // Measure in the mounted model's local frame, before the saddle bob.
      const seated = worldOf(rig, first);
      const hipY = posOf(seated.get(rig.byName.get(id === 'player' ? 'Hips' : 'mixamorig:Hips'))).y;
      check(hipY > 1.74 && hipY < 1.90, key + ' off saddle ' + hipY.toFixed(3));
      for (const foot of feet) {
        const ankle = posOf(seated.get(foot));
        const side = Math.abs(ankle.x);
        check(side > 0.35 && side < 0.53 && hipY - ankle.y > 0.42, key + ' leg splay ' + foot.getName());
      }
    }
    if (name.startsWith('strafe')) {
      const left = feet.findIndex((n) => n.getName().includes('Left'));
      const widths = frames.map((row) => row[left].x - row[1 - left].x);
      check(Math.min(...widths) > 0.12 && Math.max(...widths) < 0.77, key + ' crossed or overextended step');
    }
    if (gait) {
      for (let f = 0; f < 2; f++) {
        const low = Math.min(...frames.map((row) => row[f].y));
        for (let i = 1; i <= steps; i++) {
          const a = frames[i - 1][f],
            b = frames[i][f];
          if (Math.max(a.y, b.y) > low + 0.014) continue;
          const delta = new Vector3().subVectors(b, a).multiplyScalar(steps / d);
          const error = Math.hypot(delta.x + gait[0], delta.z + gait[1]);
          speedError += error;
          peakSlip = Math.max(peakSlip, error);
          samples++;
        }
      }
      check(contacts > 0 && soleSlip / contacts < 0.12, key + ' sliding sole ' + (soleSlip / contacts).toFixed(3));
      check(peakSlip < 0.35, key + ' peak foot slip ' + peakSlip.toFixed(2));
      check(samples > 0 && speedError / samples < 0.12, key + ' foot slip ' + (speedError / samples).toFixed(2));
      check(seam < 0.012, key + ' rotation seam');
      check(floor > -0.026 && floor < 0.028, key + ' floor ' + floor.toFixed(3));
    }
    check(gripGap < 0.105, key + ' support wrist away from shaft ' + gripGap.toFixed(3));
    if (['idle', 'stun', 'victory', 'ride'].includes(name))
      check(seam < 0.012, key + ' rotation seam');
    // At 60 Hz even the fastest dash and saddle entry stay under 36 degrees
    // per sample. Catch sudden elbow flips and wrist discontinuities.
    check(maxStep < Math.PI / 5, key + ' abrupt rotation ' + (maxStep * 180 / Math.PI).toFixed(2));
    if (!/^(aim|shoot|hold|reload|dual)/.test(name))
      check(staffMinY >= -0.015, key + ' staff grounds ' + staffMinY.toFixed(3));
    check(floor > -0.015, key + ' floor ' + floor.toFixed(3));
    results.push({
      staffMinY,
      gripGap: gripGap || null,
      body: id,
      clip: name,
      seconds: d,
      frames: steps + 1,
      channels: tracks.size,
      minY: floor,
      maxY: peak,
      maxStepDeg: (maxStep * 180) / Math.PI,
      seamDeg: (seam * 180) / Math.PI,
      soleSlip: contacts ? soleSlip / contacts : null,
      peakSlip: samples ? peakSlip : null,
      slip: samples ? speedError / samples : null,
    });
  }
}
console.log(JSON.stringify(results, null, 2));
if (failed && !process.argv.includes('--report-only')) process.exitCode = 1;
