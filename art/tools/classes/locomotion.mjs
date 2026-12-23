/**
 * Bake player movement in the rig's world frame (+Z forward, +X left). All five
 * cycles share left touchdown at phase zero. No runtime IK or pelvis travel in XZ.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { poseAt, posOf, rotOf, worldOf } from './rig.mjs';
import { addClip, lowest, rigData, skinOf, skinned } from './retarget.mjs';
import { shapeActions } from './action-poses.mjs';
import { editor, JOINT } from './shooter-clips.mjs';

// Distances in metres, angles in radians. The pivot distances are measured
// from the ankle to the heel and forefoot contact patches, not the mesh tips.
// Tuck and split are fractions of each leg's actual reach.
const profiles = {
  player: {
    run: 0.585, flank: 0.446, base: 0.221, lift: 0.098, kick: 0.46, incline: 0.17, walk: 0.78, dip: 0.10, swing: 0.54, lean: 0.22,
    heel: -0.108, ball: 0.242, push: 0.38, rise: 0.056, clearance: 0.056,
    lane: 0.119, knee: 0.11, sway: 0.042, twist: 0.10, strideBias: 0.043,
    tuck: [0.49, 0.26], split: [0.33, -0.37], spread: 0.038, land: 0.16, brace: 0.21,
  },
  soldier: {
    run: 0.61, flank: 0.464, base: 0.216, lift: 0.082, kick: 0.435, incline: 0.16, walk: 0.79, dip: 0.091, swing: 0.57, lean: 0.2,
    heel: -0.07, ball: 0.18, push: 0.44, rise: 0.049, clearance: 0.06,
    lane: 0.076, knee: 0.06, sway: 0.036, twist: 0.075, strideBias: 0.035,
    tuck: [0.32, 0.46], split: [-0.31, 0.24], spread: 0.03, land: 0.143, brace: 0.32,
  },
  pepe_player: {
    run: 0.516, flank: 0.403, base: 0.224, lift: 0.112, kick: 0.49, incline: 0.125, walk: 0.66, dip: 0.083, swing: 0.68, lean: 0.19,
    heel: -0.082, ball: 0.26, push: 0.388, rise: 0.067, clearance: 0.084,
    lane: 0.155, knee: 0.29, sway: 0.062, twist: 0.12, strideBias: 0.034,
    tuck: [0.55, 0.5], split: [0.13, -0.22], spread: 0.115, land: 0.189, brace: 0.22,
  },
  pepe_warrior: {
    run: 0.534, flank: 0.414, base: 0.231, lift: 0.076, kick: 0.405, incline: 0.15, walk: 0.68, dip: 0.102, swing: 0.46, lean: 0.26,
    heel: -0.106, ball: 0.284, push: 0.31, rise: 0.046, clearance: 0.045,
    lane: 0.161, knee: 0.225, sway: 0.037, twist: 0.065, strideBias: 0.03,
    tuck: [0.37, 0.31], split: [0.24, -0.26], spread: 0.069, land: 0.15, brace: 0.35,
  },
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
const supportSteps = (name) => (name === 'walk' ? 16 : name.startsWith('strafe') ? 5 : name === 'run' ? 7 : 8);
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

// Piecewise cubic with velocities in metres (or radians) per cycle.
function curve(t, keys) {
  for (let i = 1; i < keys.length; i++) {
    const [end, b, vb = 0] = keys[i];
    if (t > end) continue;
    const [start, a, va = 0] = keys[i - 1];
    const u = (t - start) / (end - start);
    return a + (b - a) * smooth(u) + (end - start) * u * (1 - u) * ((1 - u) * va - u * vb);
  }
  return keys[keys.length - 1][1];
}

// Keep the airborne leg under its own hip while the other foot is
// planted. A single arc between extremes crosses the ankles midway.
function shuffle(t, support, stride, height) {
  const reach = support * 0.5 + clearance;
  if (t <= support) return [(support * 0.5 - t) * stride, 0, 0];
  const u = (t - support) / (1 - support);
  const swing = Math.sin(Math.PI * u);
  const travel = curve(t, [
    [support, -support * 0.5, -1], [support + clearance, -reach],
    [0.46, 0, 0.12], [0.69, 0, 0.12],
    [1 - clearance, reach], [1, support * 0.5, -1],
  ]);
  return [travel * stride, height * swing ** 0.7, swing * swing];
}

// Rotate around the heel on arrival and the ball of the foot at push-off.
function forwardStep(t, walk, stride, ankle, profile, length) {
  const support = supportSteps(walk ? 'walk' : 'run') / cycleSteps;
  const roll = profile.push + (walk ? 0 : 0.08);
  const heel = walk ? -Math.min(0.115, 0.010 / ankle) : 0;
  // After push-off the heel folds up behind the thigh. Bring the knee
  // through first, then unfold the shin and sweep back into ground contact.
  // Match the velocity of the planted foot for the last key before landing.
  if (!walk && t > support) {
    const off = forwardStep(support, false, stride, ankle, profile, length);
    const bias = 0.126 * length;
    const strike = support * stride / 2;
    const high = profile.kick * length;
    return {
      travel: curve(t, [
        [support, off.travel, -stride * 0.64], [0.335, bias - 0.68 * length],
        [0.615, bias - 0.135 * length, 2.98 * length], [0.872, bias + 0.445 * length],
        [1 - clearance, strike + clearance * stride, -stride], [1, strike, -stride],
      ]),
      up: curve(t, [
        [support, off.up, 1.42 * length], [0.45, high],
        [0.65, high * 0.64, -0.83 * length], [0.87, 0.135 * length, -0.91 * length], [1, 0, -0.96 * length],
      ]),
      pitch: curve(t, [[support, roll], [0.401, 1.04], [0.63, 0.56, -3.1], [0.883, -0.072], [1, 0]]),
    };
  }
  const u = Math.max(0, (t - support) / (1 - support));
  // Build pressure before rotating fully off the ball. Place both ends
  // of this first, shallow roll on sample keys, including shorter run clips.
  const release = walk ? 8 / 32 : 2 / 32;
  const liftOff = walk ? 12 / 32 : 5 / 32;
  const preload = 0.016 / profile.ball;
  const ease = (value) => smooth(Math.min(1, Math.max(0, value)));
  const lift = Math.sin(Math.PI * u);
  const pitch = t <= support
    ? heel * (1 - ease(t / 0.11))
      + preload * ease((t - release) / (liftOff - release))
      + (roll - preload) * ease((t - liftOff) / (support - liftOff))
    : roll + (heel - roll) * ease((u - 0.16) / 0.57) + 0.1 * lift ** 2;
  const pivot = pitch < 0 ? profile.heel : profile.ball;
  const sin = Math.sin(pitch), cos = Math.cos(pitch);
  const travel = 0.5 * support - t + (walk ? ease(u / (1 - 2 * clearance)) : 0);
  return {
    // The sole flexes under load. Transfer the pivot to the toes as
    // the heel comes up, keeping the ankle steady during initial flex.
    travel: travel * stride + (ankle * sin + pivot * (1 - cos)) * (pitch < 0 ? 1 : 0.78 + 0.22 * ease(pitch / 0.19)),
    up: ankle * (cos - 1) + pivot * sin + profile.clearance * lift * (1 + 0.27 * Math.sin(tau * u)),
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

// Automatic weights attach parts of the Wizard and Soldier soles to
// the shin. Keep the boot rigid below the ankle, tapering into the cuff.
// Only transfer leg weights already paired with the corresponding foot.
function bindBoots(T) {
  const mesh = T.rig.order.find(n => n.getSkin() && n.getMesh()).getMesh();
  const skin = skinOf(T.doc, T.rig, 1);
  const points = skinned(skin, T.ref.world);
  let index = 0;
  for (const prim of mesh.listPrimitives()) {
    const weights = prim.getAttribute('WEIGHTS_0');
    for (let i = 0; i < weights.getCount(); i++, index++) {
      const { j, w } = skin.verts[index];
      const foot = j.findIndex((bone, k) => w[k] > 0 && /Foot$/.test(skin.joints[bone].getName()));
      if (foot < 0) continue;
      const ankle = skin.joints[j[foot]];
      const shin = j.indexOf(skin.joints.indexOf(T.rig.parent.get(ankle)));
      if (shin < 0) continue;
      const depth = T.ref.pos(ankle).y - points[index].y;
      const transfer = smooth(Math.max(0, Math.min(1, (depth + 0.025) / 0.09))) * w[shin];
      w[foot] += transfer;
      w[shin] -= transfer;
      weights.setElement(i, w);
    }
  }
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
  if (id === 'player' || id === 'soldier') bindBoots(T);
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
    const run = name === 'run';
    const forward = walk || run;
    const lateral = name === 'strafe_l' ? 1 : -1;
    const drive = walk ? 0.42 : side ? 0.58 : back ? 0.75 : 1;
    const support = supportSteps(name) / cycleSteps;
    const stride = duration * (walk ? 1.8 : 5.2);
    const wave = Math.cos(tau * (phase + (run ? 0.115 : 0.045)));
    const load = 0.5 + 0.5 * Math.cos(2 * tau * (phase - support * 0.5));
    // Jump phases 0..0.75 are ascent, tuck and extension. The last quarter
    // absorbs impact and recovers, sampled only after actual ground contact.
    const air = jump ? Math.sin(Math.PI * Math.min(1, phase / 0.75)) ** 2 : 0;
    const impact = jump && phase > 0.75 ? Math.sin(Math.PI * (phase - 0.75) * 4) ** 2 : 0;
    const compression = 0.5 + 0.5 * Math.cos(2 * tau * (phase - 0.025));
    const dip = jump ? 0.02 + profile.land * impact
      : walk ? (id === 'pepe_warrior' ? 0.026 : 0.006) + profile.rise * compression
      : side ? profile.dip * (0.88 + 0.27 * load)
      : run ? profile.dip * (0.26 + 0.71 * load)
      : profile.dip * (0.53 + 0.41 * load);
    const yaw = jump ? Math.sign(profile.split[1]) * profile.twist * air
      : side ? -lateral * 0.09 + 0.032 * wave
      : (back ? 1 : -1) * (walk ? profile.twist : profile.twist + 0.025) * wave;
    const roll = jump ? profile.sway * air
      : side ? -lateral * 0.027 - profile.sway * 0.32 * wave
      : -profile.sway * (walk ? 1 : 0.78) * Math.sin(tau * (phase + (walk ? 0 : 0.1)));
    const pitch = jump ? profile.lean * air + profile.brace * impact
      : run ? profile.lean + profile.incline + 0.04 * load
      : side ? profile.lean + 0.014 * load
      : drive * (back ? profile.lean * 0.53 : profile.lean) + 0.024 * load;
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
      const p = base.at(foot);
      p.y -= sole;
      let toe;
      if (jump) {
        const k = sign > 0 ? 0 : 1;
        p.y += air * profile.tuck[k] * length;
        p.z += air * profile.split[k] * length;
        p.x += sign * profile.spread * air;
        toe = air * (profile.split[k] > 0 ? 0.18 : 0.7);
      } else if (forward) {
        const boot = forwardStep(t, walk, stride, p.y, profile, length);
        p.z = base.at(thigh).z - (walk ? profile.strideBias : length * 0.126) + boot.travel;
        p.x = base.at(hips).x + sign * (profile.lane * (walk ? 1 : 0.68));
        p.y += boot.up;
        toe = boot.pitch;
      } else if (side) {
        const lead = sign === lateral;
        const [travel, up, swing] = shuffle(t, support, stride, profile.lift * (lead ? 1 : 0.88));
        // Pass in separate lanes. Keep the trailing foot behind the leading one.
        p.x = base.at(hips).x + sign * profile.base + lateral * travel;
        p.z += sign * lateral * (profile.ball * 0.35);
        p.y += up;
        toe = swing * (lead ? 0.05 : 0.14);
      } else {
        const [travel, up, swing] = step(t, support, stride, length * 0.225);
        p.z = base.at(thigh).z - profile.strideBias * 0.46 - travel;
        p.y += up;
        p.x = base.at(hips).x + sign * profile.lane;
        toe = swing * (profile.push * 0.52) * (1 + 0.62 * Math.sin((tau * (t - support)) / (1 - support)));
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
      ed.reach(thigh, shin, foot, p, new Vector3(sign * (profile.knee + (side ? 0.19 : 0)), 0, 1));
      const opening = side ? sign * (sign === lateral ? 0.225 : 0.048) : 0;
      ed.setWorldRot(foot, turn(Y, opening).multiply(turn(X, toe)).multiply(rotOf(standing.get(foot))));
    }
    // Counter-rotate the chest and keep the gaze near horizontal. The gun
    // overlays replace these upper tracks but retain the planted lower body.
    ed.rotateWorld(node('Spine'), turn(X, pitch).multiply(turn(Y, -1.8 * yaw)));
    ed.rotateWorld(node('Head'), turn(Z, -roll * 0.8).multiply(turn(X, -0.75 * pitch)).multiply(turn(Y, 0.65 * yaw)));
    for (const { arm, elbow, hand, sign } of limbs) {
      const beat = jump ? air : Math.cos(tau * (phase + (run ? 0.063 : -0.02))) * (back ? -1 : 1);
      if (sign > 0) {
        ed.rotateWorld(arm, turn(X, side ? -0.19 + 0.11 * beat : profile.swing * drive * beat - (run ? 0.12 : 0))
          .multiply(turn(Z, side ? 0.28 + 0.08 * wave : 0.085 * drive)));
        ed.rotateWorld(elbow, turn(X, run ? -1.07 + 0.1 * beat : side ? -0.88 : -drive * (0.72 - 0.16 * beat)));
      } else {
        // Keep the staff clear of the floor and let its tip trail the wrist.
        const grip = base.at(hand).add(new Vector3(-0.058, 0.045 + drive * 0.035 * beat,
          side ? 0.085 + 0.025 * beat : run ? 0.095 + 0.108 * beat : drive * 0.14 * beat));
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
    strafe_l: profile.flank,
    strafe_r: profile.flank,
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
    const fullRate = jump || name === 'walk' || name === 'run';
    const half = cycleSteps / 2;
    const extra = [half - 1, 1, supportSteps(name), (supportSteps(name) + 1) % half];
    const phases = Array.from({ length: n + 1 }, (_, i) => i)
      .filter((i) => fullRate || i % 2 === 0 || extra.includes(i % half))
      .map((i) => i / n);
    const times = phases.map((t) => d * t);
    const frames = phases.map((t) => poseAtPhase(name, t === 1 && !jump ? 0 : t, d));
    addClip(doc, name, times, frames, [...frames[0].keys()]);
  }

  shapeActions(T, id, node, clip, editable);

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
    if (['roll', 'slide', 'dash', 'defeat'].includes(name)) {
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
        // Check the deep lunge between samples too. Distribute any
        // penetration over its two bounding ankle targets.
        const lift = times.map(() => 0);
        if (name === 'attack_heavy' || name === 'attack_light_3') {
          for (let i = 1; i < times.length; i++) {
            const mid = (times[i - 1] + times[i]) * 0.5;
            const depth = -lowest(boot, worldOf(T.rig, poseAt(anim, mid)));
            for (const k of [i - 1, i]) lift[k] = Math.max(lift[k], depth);
          }
        }
        for (const [i, t] of times.entries()) {
          const pose = editable(poseAt(anim, t));
          const ed = editor(T, pose);
          const floor = Math.min(lowest(boot, ed.world()), -lift[i]);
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
  for (const name of ['roll', 'dismount', 'defeat', 'victory', 'cast_big', 'cast']) {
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
      const low = Math.max(-1, -(wrist.y - (name === 'roll' ? 0.18 : 0.15)) / (0.8 + offset));
      const upright = name === 'victory' || name === 'cast_big';
      const high = Math.min(1, (wrist.y - (upright || name === 'roll' ? 0.09 : 0.062)) / (1.095 - offset));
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
