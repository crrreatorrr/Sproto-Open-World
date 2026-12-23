/**
 * Bake player movement in the rig's world frame (+Z forward, +X left). All five
 * cycles share left touchdown at phase zero. No runtime IK or pelvis travel in XZ.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { poseAt, posOf, rotOf, worldOf } from './rig.mjs';
import { addClip, lowest, rigData, skinOf } from './retarget.mjs';
import { editor, JOINT } from './shooter-clips.mjs';

// Cycle seconds at 5.2 m/s, seconds at 1.8 m/s, hip compression, heel recovery,
// arm drive and chest pitch. The short legs take quicker steps than the soldier.
const profiles = {
  player: { run: 0.56, walk: 0.78, dip: 0.115, heel: 0.33, swing: 0.54, lean: 0.16 },
  soldier: { run: 0.6, walk: 0.79, dip: 0.123, heel: 0.35, swing: 0.57, lean: 0.2 },
  pepe_player: { run: 0.48, walk: 0.66, dip: 0.097, heel: 0.29, swing: 0.68, lean: 0.13 },
  pepe_warrior: { run: 0.51, walk: 0.68, dip: 0.116, heel: 0.25, swing: 0.46, lean: 0.23 },
};
const X = new Vector3(1, 0, 0),
  Y = new Vector3(0, 1, 0),
  Z = new Vector3(0, 0, 1);
const turn = (axis, angle) => new Quaternion().setFromAxisAngle(axis, angle);
const tau = Math.PI * 2;
const smooth = (x) => x * x * (3 - 2 * x);

// Continue at ground speed for one short key on either side of contact.
// This keeps the toe from braking before lift-off or sweeping in at touchdown.
// Once clear, ease the foot between the rear and front of the stride.
const cycleSteps = 32;
const clearance = 1 / cycleSteps;
const supportSteps = (name) => (name === 'walk' ? 16 : name.startsWith('strafe') ? 6 : 8);
function step(phase, support, stride, height) {
  const offset = (support * 0.5 - phase) * stride;
  if (phase <= support) return [offset, 0, 0];
  const u = (phase - support) / (1 - support);
  const lift = Math.sin(Math.PI * u);
  const swing = (phase - support - clearance) / (1 - support - 2 * clearance);
  const travel =
    swing <= 0 ? offset : swing >= 1 ? offset + stride : (smooth(swing) - 0.5) * (support + 2 * clearance) * stride;
  return [travel, height * lift * (1 + 0.24 * Math.sin(tau * u)), lift * lift];
}

// The Soldier's boots extend 7 cm behind the ankle and 18 cm in front.
// Rotate around the heel on arrival and the ball of the foot at push-off.
// Keep the ankle velocity matched to the ground between those two pivots.
function soldierStep(t, walk, stride, ankle) {
  const support = walk ? 0.5 : 7 / 32;
  const roll = walk ? 0.44 : 0.52;
  const heel = walk ? -0.115 : 0;
  const u = Math.max(0, (t - support) / (1 - support));
  const release = walk ? 0.33 : 0.13;
  const ease = (value) => smooth(Math.min(1, Math.max(0, value)));
  const lift = Math.sin(Math.PI * u);
  const pitch = t <= support
    ? heel * (1 - ease(t / 0.09)) + roll * ease((t - release) / (support - release))
    : roll + (heel - roll) * ease((u - 0.16) / 0.57) + (walk ? 0.1 : 0.44) * lift ** 2;
  const pivot = pitch < 0 ? -0.07 : 0.18;
  const sin = Math.sin(pitch), cos = Math.cos(pitch);
  // Decelerate the trailing boot, swing through, then sweep backwards
  // before landing. A separate front arc keeps the shin from snapping out.
  const reach = 0.078;
  const retract = 0.11;
  const rear = -0.5 * (support + retract);
  const front = 0.5 * (support + reach + clearance);
  let travel = 0.5 * support - t;
  if (walk) travel += ease(u);
  else if (t > support) {
    if (t < support + retract) travel += (t - support) ** 2 / (2 * retract);
    else if (t < 1 - reach) travel = rear + (front - rear) * smooth((t - support - retract) / (1 - reach - support - retract));
    else if (t < 1 - clearance) travel = front - (t - 1 + reach) ** 2 / (2 * (reach - clearance));
    else travel += 1;
  }
  return {
    travel: travel * stride + ankle * sin + pivot * (1 - cos),
    up: ankle * (cos - 1) + pivot * sin + (walk ? 0.06 : 0.182) * lift * (1 + 0.27 * Math.sin(tau * u)),
    pitch,
  };
}

function removeClip(anim) {
  for (const ch of anim.listChannels()) ch.dispose();
  for (const s of anim.listSamplers()) {
    const arrays = [s.getInput(), s.getOutput()];
    s.dispose();
    for (const a of arrays) if (a && !a.listParents().some((p) => p.propertyType === 'AnimationSampler')) a.dispose();
  }
  anim.dispose();
}

export function bakeLocomotion(doc, id) {
  const T = rigData(doc),
    profile = profiles[id];
  const J = id === 'player' ? JOINT.wizard : JOINT.mixamo;
  const node = (name) => T.rig.byName.get(J(name));
  const clip = (name) =>
    doc
      .getRoot()
      .listAnimations()
      .find((a) => a.getName() === name);
  const hips = node('Hips');
  const rest = poseAt(clip('idle'), 0);
  const standing = worldOf(T.rig, rest);
  const skin = skinOf(doc, T.rig, 1);
  const editable = (sample) =>
    new Map(
      [...sample].map(([n, e]) => [
        n,
        {
          r: new Quaternion().fromArray(e.r ?? n.getRotation()),
          t: new Vector3().fromArray(e.t ?? n.getTranslation()),
        },
      ]),
    );
  const base = editor(T, editable(rest));
  const hipParent = T.rig.parent.get(hips);
  const local = hipParent ? standing.get(hipParent).clone().invert() : new Matrix4();
  const sole = lowest(skin, standing);
  const limbs = ['Left', 'Right'].map((side, i) => {
    const [thigh, shin, foot, arm, elbow, hand] = ['UpLeg', 'Leg', 'Foot', 'Arm', 'ForeArm', 'Hand'].map((part) =>
      node(side + part),
    );
    const length = base.at(thigh).distanceTo(base.at(shin)) + base.at(shin).distanceTo(base.at(foot));
    return { thigh, shin, foot, arm, elbow, hand, length, sign: i ? -1 : 1 };
  });

  function poseAtPhase(name, phase, duration) {
    const walk = name === 'walk',
      back = name === 'run_back',
      side = name.startsWith('strafe'),
      jump = name === 'jump';
    const soldier = id === 'soldier' && (walk || name === 'run');
    const lateral = name === 'strafe_l' ? 1 : -1;
    const drive = walk ? 0.42 : side ? 0.58 : back ? 0.75 : 1;
    const support = supportSteps(name) / cycleSteps;
    const stride = duration * (walk ? 1.8 : 5.2);
    const wave = Math.cos(tau * (phase + 0.045));
    const load = 0.5 + 0.5 * Math.cos(2 * tau * (phase - support * 0.5));
    // Jump phases 0..0.75 are ascent, tuck and extension. The last quarter
    // absorbs impact and recovers, sampled only after actual ground contact.
    const air = jump ? Math.sin(Math.PI * Math.min(1, phase / 0.75)) ** 2 : 0;
    const impact = jump && phase > 0.75 ? Math.sin(Math.PI * (phase - 0.75) * 4) ** 2 : 0;
    let dip = jump ? 0.02 + 0.137 * impact : walk ? 0.027 + 0.034 * load : profile.dip * (0.41 + 0.63 * load);
    let yaw = jump ? -0.11 * air : (back ? 1 : -1) * drive * 0.14 * wave;
    let roll = jump ? 0.045 * air : -0.032 * drive * wave;
    if (soldier) {
      // Rise over the supporting leg. The upper gun layer inherits these
      // rotations, so transfer weight gently without swinging the barrel.
      dip = walk ? 0.006 + 0.049 * (0.5 + 0.5 * Math.cos(2 * tau * (phase - 0.025))) : 0.033 + 0.052 * load;
      yaw = -(walk ? 0.075 : 0.1) * wave;
      roll = -(walk ? 0.036 : 0.028) * Math.sin(tau * (phase + (walk ? 0 : 0.1)));
    }
    const pitch = jump ? 0.14 * air + 0.24 * impact : drive * (back ? -0.08 : profile.lean) + 0.024 * load;
    const pose = new Map();
    for (const [n, e] of rest) {
      if (n === hips || /Spine|Head|neck|Neck|Shoulder|Arm|Hand$|Foot$|Leg$|ToeBase/.test(n.getName()))
        pose.set(n, { r: new Quaternion().fromArray(e.r ?? n.getRotation()) });
    }
    const at = base.at(hips).addScaledVector(Y, -sole - dip);
    pose.get(hips).t = at.clone().applyMatrix4(local);
    let ed = editor(T, pose);
    ed.rotateWorld(hips, turn(Y, yaw).multiply(turn(Z, roll)));
    const targets = [];
    let drop = 0;
    for (const leg of limbs) {
      const { thigh, foot, length, sign } = leg;
      const t = (phase + (sign < 0 ? 0.5 : 0)) % 1;
      const [travel, up, swing] = step(t, support, stride, walk ? 0.105 : side ? 0.197 : profile.heel);
      const p = base.at(foot);
      p.y -= sole;
      let toe;
      if (jump) {
        p.y += air * (sign > 0 ? 0.44 : 0.29) * length;
        p.z += air * (sign > 0 ? 0.26 : -0.39) * length;
        p.x += sign * 0.044 * air;
        toe = air * (sign > 0 ? 0.18 : 0.7);
      } else if (soldier) {
        const boot = soldierStep(t, walk, stride, p.y);
        p.z = base.at(thigh).z - (walk ? 0.035 : 0.105) + boot.travel;
        p.x = base.at(hips).x + sign * (walk ? 0.076 : 0.066);
        p.y += boot.up;
        toe = boot.pitch;
      } else if (side) {
        const [travel, up, swing] = step(t, support, stride, 0.197, true);
        // Pass in separate lanes. Keep the trailing foot behind the leading one.
        p.x = sign * (0.074 + stride * support * 0.5) + lateral * travel;
        p.z += sign * lateral * 0.088;
        p.y += up;
        toe = swing * 0.15;
      } else {
        const [travel, up, swing] = step(t, support, stride, walk ? 0.105 : profile.heel, false);
        p.z = base.at(thigh).z - 0.035 + (back ? -travel : travel);
        p.y += up;
        p.x -= sign * (walk ? 0.012 : 0.043);
        toe = swing * (walk ? 0.27 : back ? 0.21 : 0.61) * (1 + 0.62 * Math.sin((tau * (t - support)) / (1 - support)));
      }
      // Lower the pelvis just enough at long reaches to avoid snapping a knee straight.
      const joint = ed.at(thigh);
      const plane = (joint.x - p.x) ** 2 + (joint.z - p.z) ** 2;
      drop = Math.max(drop, joint.y - p.y - Math.sqrt(Math.max(0, (0.985 * length) ** 2 - plane)));
      targets.push({ ...leg, p, toe });
    }
    if (drop > 0) {
      pose.get(hips).t = at.addScaledVector(Y, -drop).applyMatrix4(local);
      ed = editor(T, pose);
    }
    for (const { thigh, shin, foot, p, toe, sign } of targets) {
      ed.reach(thigh, shin, foot, p, new Vector3(sign * (side ? 0.33 : soldier ? 0.06 : 0.14), 0, 1));
      ed.setWorldRot(foot, turn(X, toe).multiply(rotOf(standing.get(foot))));
    }
    // Counter-rotate the chest and keep the gaze near horizontal. The gun
    // overlays replace these upper tracks but retain the planted lower body.
    ed.rotateWorld(node('Spine'), turn(X, pitch).multiply(turn(Y, -1.8 * yaw)));
    ed.rotateWorld(node('Head'), turn(X, -0.72 * pitch).multiply(turn(Y, 0.65 * yaw)));
    for (const { arm, elbow, hand, sign } of limbs) {
      const beat = jump ? air : Math.cos(tau * (phase - 0.02)) * (back ? -1 : 1);
      if (sign > 0) {
        ed.rotateWorld(arm, turn(X, profile.swing * drive * beat).multiply(turn(Z, 0.085 * drive)));
        ed.rotateWorld(elbow, turn(X, -drive * (0.72 - 0.16 * beat)));
      } else {
        // Keep the staff clear of the floor and let its tip trail the wrist.
        const grip = base.at(hand).add(new Vector3(-0.058, 0.045 + drive * 0.035 * beat, drive * 0.14 * beat));
        ed.reach(arm, elbow, hand, grip, new Vector3(-0.65, -1, -0.3));
        ed.setWorldRot(hand, turn(X, drive * (0.38 - 0.14 * beat)).multiply(rotOf(standing.get(hand))));
      }
    }
    const floor = lowest(skin, ed.world());
    if (floor < 0) pose.get(hips).t.y -= floor * local.elements[5];
    return pose;
  }

  const cycles = {
    walk: profile.walk,
    run: profile.run,
    run_back: profile.run * 0.9,
    strafe_l: profile.run * 0.76,
    strafe_r: profile.run * 0.76,
    jump: 0.8,
  };
  for (const [name, d] of Object.entries(cycles)) {
    const old = clip(name);
    if (old) removeClip(old);
    const jump = name === 'jump';
    // Keep the 16-key base grid. Add keys either side of each heel strike
    // and just after each toe-off, leaving the rest of the swing sparse.
    const n = jump ? 20 : cycleSteps;
    // Sample the heel and toe rotations over the full grid.
    const fullRate = jump || (id === 'soldier' && (name === 'walk' || name === 'run'));
    const half = cycleSteps / 2;
    const extra = [half - 1, 1, (supportSteps(name) + 1) % half];
    const phases = Array.from({ length: n + 1 }, (_, i) => i)
      .filter((i) => fullRate || i % 2 === 0 || extra.includes(i % half))
      .map((i) => i / n);
    const times = phases.map((t) => d * t);
    const frames = phases.map((t) => poseAtPhase(name, t === 1 && !jump ? 0 : t, d));
    addClip(doc, name, times, frames, [...frames[0].keys()]);
  }

  // Retain the authored evasions, correcting floor penetration on the actual
  // skinned mesh. Measure all keys before writing to avoid feeding back corrections.
  for (const name of ['idle', 'slide', 'roll', 'dash', 'defeat', 'stun', 'hit', 'victory', 'mount', 'dismount']) {
    const anim = clip(name);
    const s = anim
      .listChannels()
      .find((c) => c.getTargetNode() === hips && c.getTargetPath() === 'translation')
      ?.getSampler();
    if (!s) continue;
    const offsets = Array.from(s.getInput().getArray(), (t) => {
      const floor = lowest(skin, worldOf(T.rig, poseAt(anim, t)));
      return (name === 'idle' ? -floor : Math.max(0, -floor)) * local.elements[5];
    });
    const output = s.getOutput();
    for (const [i, dy] of offsets.entries()) {
      const p = output.getElement(i, []);
      p[1] += dy;
      output.setElement(i, p);
    }
    // Nonlinear knee and hip arcs can dip between two perfectly grounded keys.
    if (name === 'roll' || name === 'slide') {
      const times = s.getInput().getArray();
      const correction = times.map(() => 0);
      for (let i = 1; i < times.length; i++) {
        const y = lowest(skin, worldOf(T.rig, poseAt(anim, (times[i - 1] + times[i]) * 0.5)));
        const lift = Math.max(0, -y - 0.004) * local.elements[5];
        for (const k of [i - 1, i]) correction[k] = Math.max(correction[k], lift);
      }
      for (const [i, dy] of correction.entries()) {
        const p = output.getElement(i, []);
        p[1] += dy;
        output.setElement(i, p);
      }
    }
  }

  // The original Wizard sinks into the floor during lunges. Fix each boot
  // independently below the pelvis, preserving the sampled staff hit trajectory.
  if (id === 'player') {
    const strikes = ['attack_light_1', 'attack_light_2', 'attack_light_3', 'attack_heavy', 'block', 'cast', 'cast_big'];
    for (const { thigh, shin, foot, sign } of limbs) {
      const side = sign > 0 ? 'Left' : 'Right';
      const boot = {
        ...skin,
        verts: skin.verts.filter((v) =>
          v.j.some(
            (j, k) =>
              v.w[k] > 0.2 && skin.joints[j].getName().startsWith(side) && /Foot|Toe|Leg/.test(skin.joints[j].getName()),
          ),
        ),
      };
      for (const name of strikes) {
        const anim = clip(name);
        // Blender bakes the three rotation tracks on the same frame grid.
        const tracks = [thigh, shin, foot].map((n) =>
          anim
            .listChannels()
            .find((c) => c.getTargetNode() === n && c.getTargetPath() === 'rotation')
            .getSampler(),
        );
        const times = tracks[0].getInput().getArray();
        if (
          !tracks.every(
            (s) =>
              s.getInput().getCount() === times.length &&
              s
                .getInput()
                .getArray()
                .every((t, i) => t === times[i]),
          )
        )
          throw new Error(name + ' leg key mismatch');
        for (const [i, t] of times.entries()) {
          const pose = editable(poseAt(anim, t));
          const ed = editor(T, pose);
          const floor = lowest(boot, ed.world());
          if (floor >= 0) continue;
          const rotation = rotOf(ed.world().get(foot));
          const pole = ed.at(shin).sub(ed.at(thigh));
          ed.reach(thigh, shin, foot, ed.at(foot).addScaledVector(Y, -floor), pole);
          ed.setWorldRot(foot, rotation);
          for (const [k, n] of [thigh, shin, foot].entries()) tracks[k].getOutput().setElement(i, pose.get(n).r.toArray());
        }
      }
    }
  }

  // A roll takes the grip almost to the floor. Tip the staff across the body as
  // the wrist descends, accounting for each hand's offset along the shaft.
  // Keep the melee staff trajectories and sampled hit boxes untouched.
  const hand = node('RightHand'),
    socket = T.rig.byName.get('socket_staff');
  for (const name of ['roll', 'dismount', 'defeat', 'victory', 'cast_big']) {
    const anim = clip(name);
    const channel = anim.listChannels().find((c) => c.getTargetNode() === hand && c.getTargetPath() === 'rotation');
    if (!channel) continue;
    const sampler = channel.getSampler(),
      out = sampler.getOutput();
    let last;
    for (const [i, t] of sampler.getInput().getArray().entries()) {
      const world = worldOf(T.rig, poseAt(anim, t));
      const shaft = Y.clone().transformDirection(world.get(socket));
      const wrist = posOf(world.get(hand));
      const offset = posOf(world.get(socket)).sub(wrist).dot(shaft);
      const low = Math.max(-1, -(wrist.y - 0.15) / (0.8 + offset));
      const upright = name === 'victory' || name === 'cast_big';
      const high = Math.min(1, (wrist.y - (upright ? 0.085 : 0.062)) / (1.095 - offset));
      const y = Math.max(low, Math.min(shaft.y, high));
      const direction = new Vector3(shaft.x, 0, shaft.z);
      // Near vertical, small changes in azimuth can flip the shaft across
      // the wrist between keys. Guide the lifted tip toward the same side.
      if (upright && shaft.y > 0.68 && high < 1) {
        const guide = Math.min(1, (shaft.y - 0.68) / 0.16, (1 - high) / 0.07);
        direction.lerp(new Vector3(-0.65, 0, 0.76), smooth(guide));
      }
      if (direction.lengthSq() < 1e-8) direction.copy(Z);
      direction.setLength(Math.sqrt(Math.max(0, 1 - y * y))).y = y;
      const q = rotOf(world.get(T.rig.parent.get(hand)))
        .invert()
        .multiply(new Quaternion().setFromUnitVectors(shaft, direction))
        .multiply(rotOf(world.get(hand)))
        .normalize();
      if (last && last.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      out.setElement(i, q.toArray());
      last = q;
    }
  }
}
