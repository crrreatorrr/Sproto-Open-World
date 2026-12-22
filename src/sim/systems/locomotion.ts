import { MOUNT } from '../../content/mounts';
import { DT, JETPACK, MOVE } from '../../content/tuning';
import { BTN, idleInput, type CommandMap } from '../commands';
import { classMods } from '../combat/classPerks';
import type { Motion } from '../combat/playerCombat';
import { wishDir } from '../combat/playerCombat';
import type { Entity } from '../entity';
import type { SimEvent } from '../events';
import { approach, clamp, turnToward, wrapAngle } from '../math';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { jetHover, jetLift, jetStatsOf, jetTick } from './jetpack';
import { faceBull, flightJumps, flyBull, gallopInput, holdPaceUphill, noseStop, steerBull } from './riding';

const JUMP_SPEED = Math.sqrt(2 * MOVE.gravity * MOVE.jumpHeight);
const NO_ONE: ReadonlySet<number> = new Set();

/**
 * A free runner's turn: their line swings onto the stick and keeps its speed, heading for `want`
 * (m/s). Says whether it did, or whether the stick is so far round that this is a reversal.
 */
function carveRun(vel: { x: number; z: number }, wish: { x: number; z: number }, want: number): 'carved' | 'reversing' | null {
  const speed = Math.hypot(vel.x, vel.z);
  if (speed < MOVE.carveFrom) return null;
  const line = Math.atan2(vel.x, vel.z);
  const off = wrapAngle(Math.atan2(wish.x, wish.z) - line);
  if (Math.abs(off) > MOVE.carveMax) return 'reversing';
  const heading = line + clamp(off, -MOVE.carveRate * DT, MOVE.carveRate * DT);
  const next = approach(speed, want, (want > speed ? MOVE.accel : MOVE.decel) * DT);
  vel.x = Math.sin(heading) * next;
  vel.z = Math.cos(heading) * next;
  return 'carved';
}

/**
 * Moves every character through Rapier's character controller. Free players steer with their
 * command (camera-relative, acceleration, sprint, jump with buffer and coyote time); an action or
 * a brain sets `motion` instead (roll, lunge, enemy walking). Pushback adds on top. Entities in
 * hit-stop don't move at all.
 */
export function locomotion(
  entities: Entity[],
  commands: CommandMap,
  physics: PhysicsWorld,
  events: SimEvent[],
  motion: ReadonlyMap<number, Motion>,
  frozen: ReadonlySet<number>,
  hasGround: (x: number, z: number) => boolean = () => true,
  /** Players whose gun's trigger is held or zoom is up (the Jetpack hovers for them). */
  shooting: ReadonlySet<number> = NO_ONE,
): void {
  for (const e of entities) {
    const loco = e.loco;
    if (!loco) continue;
    const tf = e.tf;
    const isPlayer = e.owner !== undefined;
    const cmd = isPlayer ? (commands.get(e.owner!) ?? idleInput(tf.yaw)) : idleInput(tf.yaw);
    if (e.riding) {
      gallopInput(e, cmd, wishDir(cmd).mag);
      if (isPlayer) flightJumps(e, cmd, events);
    }
    if (frozen.has(e.id)) continue;
    // In the air on the bull, it flies: no gravity, and swings and spells don't slow it.
    if (e.riding?.state === 'riding' && e.riding.flight) {
      flyBull(e, cmd, physics, hasGround, events);
      continue;
    }
    const m = motion.get(e.id);
    const steer = isPlayer ? (m ? m.inputScale : 1) : 0;
    // The Jetpack charm: holding Jump in the air fires it, and fighting there hovers (sim/systems/jetpack.ts).
    const jetStats = isPlayer ? jetStatsOf(e) : null;
    const jet = jetStats ? jetTick(e, cmd, steer, shooting.has(e.id), jetStats) : null;
    const jetting = jet !== null;

    if (steer > 0) {
      const w = wishDir(cmd);
      const free = steer >= 1;
      const sprintHeld = (cmd.held & BTN.sprint) !== 0;
      const canSprint = free && sprintHeld && w.mag >= MOVE.sprintMinStick && (loco.grounded || loco.sprinting) && (e.vitals ? e.vitals.stamina > 0 : true);
      const riding = e.riding?.state === 'riding';
      // The bull does the running: its gallop is the rider's toggle, whatever their stamina.
      loco.sprinting = riding ? e.riding!.gallop && w.mag >= MOVE.sprintMinStick : canSprint;
      // A bull keeps its grip over the crest of a bump: only a real jump or a fall takes it away.
      const ground = loco.grounded || (riding && loco.coyote > 0) ? 1 : jetting ? JETPACK.airControl : MOVE.airControl;
      if (riding) {
        steerBull(tf.vel, w, (loco.sprinting ? MOUNT.gallopSpeed : MOUNT.trotSpeed) * steer, ground);
      } else {
        // Fuel Purifiers make the Jetpack fly faster (content/jetpack.ts).
        const top = (loco.sprinting ? MOVE.sprintSpeed : MOVE.runSpeed) * steer * (jetting ? jetStats!.speed : 1) * ((e.combat?.perk?.chain ?? 0) > 0 ? classMods(e)!.moveSpeedMult : 1);
        const turn = free && loco.grounded && w.mag > 0.1 ? carveRun(tf.vel, w, w.mag * top) : null;
        if (turn !== 'carved') {
          const tx = w.x * top, tz = w.z * top;
          const rate = (turn === 'reversing' ? MOVE.pivotAccel : w.mag > 1e-4 ? MOVE.accel : MOVE.decel) * ground * DT;
          const dx = tx - tf.vel.x, dz = tz - tf.vel.z;
          const dl = Math.hypot(dx, dz);
          if (dl <= rate) {
            tf.vel.x = tx;
            tf.vel.z = tz;
          } else {
            tf.vel.x += (dx / dl) * rate;
            tf.vel.z += (dz / dl) * rate;
          }
        }
      }
      if (m?.faceYaw !== undefined) tf.yaw = turnToward(tf.yaw, m.faceYaw, MOVE.turnRate * DT);
      else if (riding) faceBull(tf, w);
      else if (w.mag > 0.1) tf.yaw = turnToward(tf.yaw, Math.atan2(w.x, w.z), (free ? MOVE.runTurnRate : MOVE.turnRate) * DT);

      // Jump: buffered press, coyote time after a ledge. Only when free.
      if (free) {
        if (cmd.pressed & BTN.jump) loco.jumpBuffer = MOVE.jumpBufferTicks;
        else if (loco.jumpBuffer > 0) loco.jumpBuffer--;
        if (loco.jumpBuffer > 0 && (loco.grounded || loco.coyote > 0)) {
          tf.vel.y = JUMP_SPEED;
          loco.grounded = false;
          loco.coyote = 0;
          loco.jumpBuffer = 0;
          loco.landedTicks = 0;
          events.push({ type: 'jump', entity: e.id });
        }
      }
    } else {
      // A dodge or a stagger in the saddle doesn't end the gallop.
      loco.sprinting = e.riding?.state === 'riding' && e.riding.gallop;
      loco.jumpBuffer = 0;
      tf.vel.x = m?.vx ?? 0;
      tf.vel.z = m?.vz ?? 0;
    }

    // Pushback from hits, spread over a few ticks.
    const push = e.combat?.push;
    let px = 0, pz = 0;
    if (push && push.ticks > 0) {
      px = push.x / DT;
      pz = push.z / DT;
      if (--push.ticks <= 0) e.combat!.push = null;
    }

    if (!loco.grounded) tf.vel.y = jet === 'thrust' ? jetLift(tf.vel.y, jetStats!) : jet === 'hover' ? jetHover(tf.vel.y) : Math.max(-MOVE.maxFall, tf.vel.y - MOVE.gravity * DT);
    else tf.vel.y = 0; // snap-to-ground keeps the capsule on slopes; a downward push sinks it into the skin

    const want = { x: (tf.vel.x + px) * DT, y: tf.vel.y * DT, z: (tf.vel.z + pz) * DT };
    if (e.riding?.state === 'riding' && !e.riding.squeezed) noseStop(physics, tf, want);
    // A player won't leave the built world: they run along the map's edge, or a cell still loading.
    // In the saddle it is the edge of the bull's wider collider that must stay on built ground.
    const lead = e.riding?.state === 'riding' ? MOUNT.rideRadius : 0;
    const out = (d: number) => d + Math.sign(d) * lead;
    if (isPlayer) {
      if (!hasGround(tf.pos.x + out(want.x), tf.pos.z)) want.x = 0;
      if (!hasGround(tf.pos.x + out(want.x), tf.pos.z + out(want.z))) want.z = 0;
    }
    let res = physics.moveCharacter(e.id, tf.pos, want);
    if (isPlayer && !hasGround(tf.pos.x + res.moved.x, tf.pos.z + res.moved.z)) {
      // A slope slid them over the line after all: this tick they stay where they were.
      physics.teleport(e.id, tf.pos);
      res = { moved: { x: 0, y: 0, z: 0 }, grounded: loco.grounded };
    }
    tf.pos.x += res.moved.x;
    tf.pos.y += res.moved.y;
    tf.pos.z += res.moved.z;

    const wasGrounded = loco.grounded;
    const rising = tf.vel.y > 0;
    loco.grounded = res.grounded && !rising;
    if (loco.grounded) {
      if (!wasGrounded) {
        events.push({ type: 'land', entity: e.id, fallSpeed: -tf.vel.y, pos: { ...tf.pos } });
        loco.landedTicks = 0;
      }
      loco.landedTicks++;
      tf.vel.y = 0;
      loco.coyote = MOVE.coyoteTicks;
    } else {
      loco.landedTicks = 0;
      if (wasGrounded && !rising) tf.vel.y = 0;
      else if (loco.coyote > 0) loco.coyote--;
      if (rising && res.moved.y < want.y - 1e-4) tf.vel.y = 0;
    }
    // Planar speed is what actually happened (walls stop you; no hidden speed builds up).
    const climbing = e.riding?.state === 'riding' && loco.grounded && res.moved.y > 0;
    if (steer > 0) {
      const asked = Math.hypot(tf.vel.x, tf.vel.z);
      tf.vel.x = (res.moved.x - px * DT) / DT;
      tf.vel.z = (res.moved.z - pz * DT) / DT;
      if (climbing) holdPaceUphill(tf.vel, asked, res.moved);
    }
    // A climbing bull's gait follows its pace along the hill, not the ground it covers on the map.
    loco.speed = Math.hypot(res.moved.x, climbing ? res.moved.y : 0, res.moved.z) / DT;
  }
}
