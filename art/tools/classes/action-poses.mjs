// Secondary movement on the authored 24 fps poses. Work in the character's
// world axes so neither a bone's roll nor the armature's scale changes the gesture.
import { Euler, Quaternion, Vector3 } from 'three';
import { durationOf, poseAt, rotOf } from './rig.mjs';
import { editor } from './shooter-clips.mjs';

// Degrees. The robe needs room at the elbow, the Soldier keeps his guard
// tucked, Pepe balances his head with open arms, the Warrior braces at the waist.
const styles = {
  player: { breath: 2.4, glance: 7, spread: 11, guard: 7, brace: 6, recoil: 9, seat: 5, tuck: 10 },
  soldier: { breath: 1.5, glance: 4, spread: 3, guard: 23, brace: 12, recoil: 5, seat: 12, tuck: 16 },
  pepe_player: { breath: 3.8, glance: 11, spread: 17, guard: 10, brace: 8, recoil: 15, seat: 3, tuck: 19 },
  pepe_warrior: { breath: 1.9, glance: 3, spread: 9, guard: 18, brace: 15, recoil: 4, seat: 8, tuck: 13 },
};
const strikes = { attack_light_1: [0.43, 1], attack_light_2: [0.45, -1], attack_light_3: [0.55, 1], attack_heavy: [0.61, -1] };
const ramp = (x) => {
  const v = Math.max(0, Math.min(1, x));
  return v * v * (3 - 2 * v);
};
const rad = Math.PI / 180;
const cycle = Math.PI * 2;

export function shapeActions(T, id, node, clip, editable) {
  const style = styles[id];
  const loops = ['idle', 'stun', 'victory', 'ride'];
  const actions = [...loops, 'hit', 'defeat', 'mount', 'dismount', 'roll', 'dash', 'slide', 'cast', 'cast_big', 'block', ...Object.keys(strikes)];
  for (const name of actions) {
    const anim = clip(name);
    const duration = durationOf(anim);
    const tracks = anim.listChannels().filter(c => c.getTargetPath() === 'rotation');
    // Blender writes just two keys for a static head or spine and may
    // share their output. Expand onto the authored grid before editing.
    const grid = tracks.map(c => c.getSampler().getInput()).reduce((a, b) => a.getCount() > b.getCount() ? a : b);
    const times = grid.getArray();
    const frames = Array.from(times, t => editable(poseAt(anim, t)));
    const outputs = tracks.map(c => c.getSampler().getOutput().clone().setArray(new Float32Array(times.length * 4)));
    for (const [i, time] of times.entries()) {
      const t = time / duration;
      const pose = frames[i];
      const ed = editor(T, pose);
      const turn = (joint, pitch, yaw = 0, roll = 0) =>
        ed.rotateWorld(node(joint), new Quaternion().setFromEuler(new Euler(pitch * rad, yaw * rad, roll * rad, 'YXZ')));
      const wave = Math.sin(t * cycle);
      const arc = Math.sin(t * Math.PI);
      const pulse = (peak) => t < peak ? ramp(t / peak) : ramp((1 - t) / (1 - peak));
      const { breath, glance, spread, guard, brace, recoil, seat, tuck } = style;
      if (name === 'idle') {
        // Chest expands before the chin rises. Leave the idle stance and feet anchored.
        turn('Spine1', -breath * wave);
        turn('Head', breath * Math.sin(cycle * (t - 0.09)), glance * wave, -0.24 * spread * wave);
        turn('LeftArm', -breath * wave, 0, spread * (0.42 + 0.18 * wave));
        turn('LeftForeArm', -guard * (0.65 + 0.15 * wave));
      } else if (name === 'hit' || name === 'stun' || name === 'defeat') {
        // Absorb a blow through the shoulders, then let the heavier head follow.
        const hit = name === 'hit', stagger = name === 'stun';
        const force = hit ? pulse(0.23) : stagger ? wave : pulse(0.4);
        const lag = hit ? pulse(0.35) : stagger ? Math.sin(cycle * (t - 0.12)) : pulse(0.54);
        turn('Spine1', brace * force, -recoil * force, (stagger ? 0.55 : 0.26) * spread * force);
        turn('Head', -recoil * lag, glance * lag, -recoil * lag * 0.6);
        turn('LeftArm', -guard * force, 0, (spread - guard) * force);
        turn('LeftForeArm', -(guard + 12) * Math.abs(force));
      } else if (name === 'victory') {
        // A high, open wave versus a bent-elbow cheer on the uniformed bodies.
        turn('Head', -breath * (2 + wave), glance * wave);
        const raise = ramp((t - 0.17) / 0.18) * ramp((0.8 - t) / 0.2);
        turn('LeftArm', -guard * raise, 0, -spread * (1 + 0.6 * wave) * raise);
        turn('LeftForeArm', guard * (1.25 + 0.35 * wave) * raise);
        turn('LeftHand', 0, 0, spread * Math.sin(2 * cycle * t) * raise);
        if (id === 'pepe_warrior' || id === 'pepe_player') {
          // Keep the raised fist beside the cheek, outside the cap and eyes.
          const hand = node('LeftHand'), arm = node('LeftArm');
          const direction = new Vector3(id === 'pepe_warrior' ? 0.92 : 0.55, 1, 0.36);
          const target = ed.at(arm).add(direction.normalize().multiplyScalar(ed.at(hand).distanceTo(ed.at(arm))));
          ed.aim(arm, ed.at(hand), ed.at(hand).lerp(target, raise));
        }
      } else if (name === 'mount' || name === 'ride' || name === 'dismount') {
        // Match the seated spine at both joins. Pelvis height is set by the saddle.
        const riding = name === 'ride';
        const seated = riding ? 1 : ramp(name === 'mount' ? t : 1 - t);
        const lean = seat * seated + (riding ? breath * wave : brace * arc);
        turn('Spine', lean);
        turn('Head', -0.84 * lean, riding ? glance * wave : -glance * arc);
        turn('LeftForeArm', -guard * seated * 0.58);
        for (const [side, sign] of [['Left', 1], ['Right', -1]]) {
          turn(side + 'Leg', seat * seated * 0.52, 0, sign * spread * seated * 0.48);
          turn(side + 'Foot', -seat * seated * 0.52, sign * spread * seated);
        }
      } else if (name === 'roll' || name === 'dash' || name === 'slide') {
        const slide = name === 'slide', roll = name === 'roll';
        const effort = slide ? ramp(t * 4) : arc * arc;
        const pitch = (roll ? tuck : slide ? -0.5 * brace : brace) * effort;
        turn('Spine1', pitch, 0, (roll ? 1 : -0.5) * spread * effort);
        turn('Head', roll ? tuck * effort : -0.8 * pitch);
        turn('LeftArm', -guard * effort, 0, (roll ? -8 : spread) * effort);
        turn('LeftForeArm', -tuck * effort);
      } else if (strikes[name]) {
        // Lead the eyes into the strike, recover the free arm on follow-through.
        const [peak, direction] = strikes[name];
        const strike = pulse(peak);
        turn('Head', -brace * strike * 0.5, direction * glance * pulse(peak - 0.12));
        if (name === 'attack_light_3') {
          // Duck to the left of the returning butt on the overhead swing.
          // The Wizard drives hit sampling, so only move his head and free arm.
          const duck = ramp((t - 0.08) / 0.19) * ramp((0.81 - t) / 0.16);
          turn('Neck', -8 * duck, 0, -21 * duck);
          // Keep the balancing hand off the brow as the staff goes up.
          const lift = ramp((t - 0.05) / 0.12) * ramp((0.42 - t) / 0.11);
          const arm = node('LeftArm'), wrist = node('LeftHand');
          const out = new Vector3(0.75, 0.88, 1).normalize();
          const guide = ed.at(arm).addScaledVector(out, ed.at(wrist).distanceTo(ed.at(arm)));
          ed.aim(arm, ed.at(wrist), ed.at(wrist).lerp(guide, 0.88 * lift));
          if (id !== 'player') {
            const clearance = id === 'soldier' ? 17 : id === 'pepe_player' ? 24 : 30;
            turn('RightArm', 0, -clearance * duck, 0);
            turn('RightHand', 0, (clearance + 16) * duck, 0);
          }
        }
        const hand = ed.at(node('LeftHand')).applyMatrix4(ed.world().get(T.rig.byName.get('socket_staff')).clone().invert());
        const free = ramp((Math.hypot(hand.x, hand.z) - 0.12) / 0.21);
        turn('LeftArm', direction * brace * strike * free, 0, spread * strike * free);
        turn('LeftForeArm', -guard * pulse(peak + 0.12) * free);
      } else if (name === 'cast') {
        const release = pulse(0.5);
        turn('Head', -breath * 2 * release, glance * wave);
        turn('LeftArm', -brace * release, 0, spread * wave);
        turn('LeftForeArm', -guard * wave);
      } else {
        // Block and the charged cast both finish with two hands on the shaft.
        // Bend the elbow around the ribs without pulling the palm off its grip.
        const block = name === 'block';
        const held = block ? ramp(t * 4) : ramp((t - 0.28) / 0.28);
        turn('Head', (block ? brace : -glance) * held, glance * arc * 0.5);
        const arm = node('LeftArm'), elbow = node('LeftForeArm'), wrist = node('LeftHand');
        const target = ed.at(wrist);
        const rotation = rotOf(ed.world().get(wrist));
        const pole = ed.at(elbow).sub(ed.at(arm)).normalize();
        pole.addScaledVector(new Vector3(1, -1, 0), held * spread / 40);
        if (!block && id === 'pepe_warrior') {
          // The short forearm falls shy of the shaft on the retargeted cast.
          const shaft = ed.world().get(T.rig.byName.get('socket_staff'));
          const point = target.clone().applyMatrix4(shaft.clone().invert());
          point.x *= 0.3;
          point.z *= 0.3;
          target.lerp(point.applyMatrix4(shaft), held);
          turn('LeftShoulder', 0, -24 * held);
        }
        if (held > 0) {
          ed.reach(arm, elbow, wrist, target, pole);
          ed.setWorldRot(wrist, rotation);
        }
      }
      for (const [k, ch] of tracks.entries()) {
        const n = ch.getTargetNode();
        const q = pose.get(n).r.normalize();
        if (loops.includes(name)) q.slerp(frames[0].get(n).r, ramp((t - 0.86) / 0.14));
        outputs[k].setElement(i, q.toArray());
      }
    }
    for (const [k, ch] of tracks.entries()) {
      const sampler = ch.getSampler();
      const old = sampler.getOutput();
      sampler.setInput(grid).setOutput(outputs[k]);
      if (!old.listParents().some(p => p.propertyType === 'AnimationSampler')) old.dispose();
    }
  }
}
