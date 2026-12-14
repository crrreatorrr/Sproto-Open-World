import { DT, TICK_HZ } from '../../content/tuning';
import { flatDist, segmentSegmentDistSq } from '../combat/geometry';
import type { Entity } from '../entity';
import type { Vec3 } from '../math';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { startTalk, type RpgCtx } from './rpg';

/** A friendly fly-by. The shooting systems supply the actual visible segment, clipped by scenery.
 * The condor is never an enemy, a lock-on target, a solid obstacle or a source of loot. */
export function signalCondor(bird: Entity, caller: Entity, from: Vec3, to: Vec3, now: number, radius = 0): boolean {
  const flight = bird.npc?.flight;
  if (!flight || flight.visitor !== undefined || now < flight.cooldown || bird.offLayer || !caller.progress) return false;
  if (flatDist(caller.tf.pos, flight.home) > 40) return false;
  const c = bird.tf.pos;
  // A short capsule along the wings accounts for their changing silhouette.
  const x = Math.cos(bird.tf.yaw) * 0.83, z = -Math.sin(bird.tf.yaw) * 0.83;
  const a = { x: c.x - x, y: c.y, z: c.z - z };
  const b = { x: c.x + x, y: c.y, z: c.z + z };
  if (segmentSegmentDistSq(from, to, a, b) > (0.82 + radius) ** 2) return false;
  flight.visitor = caller.id;
  flight.until = now + 8 * TICK_HZ;
  return true;
}

/** Keep the visit in the simulation so the dialogue, location, camera and saved snapshots agree. */
export function flyCondor(ctx: RpgCtx, bird: Entity, physics: PhysicsWorld): void {
  const state = bird.npc!.flight!;
  const { home } = state;
  const tf = bird.tf;
  const p = tf.pos;
  const caller = state.visitor === undefined ? undefined : ctx.entities.find(e => e.id === state.visitor);
  const progress = caller?.progress;
  const speaking = progress?.dialogue?.npc === bird.npc!.id;
  const cancel = !caller || !progress || caller.combat?.action?.kind === 'dead' || bird.offLayer ||
    flatDist(caller.tf.pos, home) > 44 || Math.abs(caller.tf.pos.y - home.y) > 18;
  if (state.visitor !== undefined && (cancel || (state.talking ? !speaking : ctx.now > state.until))) {
    state.visitor = undefined;
    state.talking = false;
    state.cooldown = ctx.now + 2 * TICK_HZ;
  }

  const t = ctx.now * DT;
  // Cross the player's initial line of sight, then bank over the village green.
  const a = t * 0.48;
  let x = home.x + 13 * Math.sin(a);
  let y = home.y + 0.85 * Math.sin(2 * a);
  let z = home.z + 11 * (Math.cos(a) - 1);
  let yaw = Math.atan2(13 * Math.cos(a), -11 * Math.sin(a));
  let speed = 11;
  if (state.visitor !== undefined && caller && progress) {
    const at = caller.tf.pos;
    const angle = caller.tf.yaw;
    // Pick the approach once. Camera steering during a talk must not spin the bird around the player.
    state.approach ??= angle;
    const dir = { x: Math.sin(state.approach), y: 0, z: Math.cos(state.approach) };
    const eye = { x: at.x, y: at.y + 2.35, z: at.z };
    const hoverDistance = 2.15;
    const wall = physics.sphereCast(eye, { x: dir.x * hoverDistance, y: 0, z: dir.z * hoverDistance }, 0.42);
    const gap = Math.min(wall?.distance ?? hoverDistance, hoverDistance);
    if (gap < 1.3) {
      state.approach += Math.PI / 2;
      return;
    }
    x = at.x + dir.x * gap;
    z = at.z + dir.z * gap;
    y = eye.y + 0.07 * Math.sin(3 * t);
    yaw = state.approach + Math.PI;
    const distance = Math.hypot(x - p.x, y - p.y, z - p.z);
    speed = Math.min(14, 1 + distance * 3);
    if (distance > 2) yaw = Math.atan2(x - p.x, z - p.z);
    if (!state.talking && distance < 0.12 && !caller.riding && !progress.shop && !progress.atShrine && !progress.phone && !progress.dialogue) {
      startTalk(ctx, caller, bird.npc!.id);
      state.talking = true;
    }
    if (speaking) state.talking = true;
  } else {
    state.approach = undefined;
    if (Math.hypot(x - p.x, z - p.z) > 1) yaw = Math.atan2(x - p.x, z - p.z);
  }
  const fraction = Math.min(1, speed * DT / Math.max(0.001, Math.hypot(x - p.x, y - p.y, z - p.z)));
  p.x += (x - p.x) * fraction;
  p.y += (y - p.y) * fraction;
  p.z += (z - p.z) * fraction;
  const turn = Math.atan2(Math.sin(yaw - tf.yaw), Math.cos(yaw - tf.yaw));
  tf.yaw += Math.max(-5 * DT, Math.min(5 * DT, turn));
}
