import { DIALOGUE } from '../../content/dialogue';
import { BARK_COOLDOWN_S, BARK_RADIUS, BARK_SHOW_S, DEFAULT_PAUSE_S, TURN_SPEED, WALK_SPEED, travelFlag } from '../../content/life';
import { NPCS, type NpcDef } from '../../content/npcs';
import { DT, TICK_HZ } from '../../content/tuning';
import type { Entity, NpcWalk, WorldState } from '../entity';
import type { SimEvent } from '../events';
import type { Vec3 } from '../math';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { checkAll } from './rpg';

/**
 * Life in every region (expansion plan §5.6, Pacha L1): residents walk their loop, stop at each
 * point facing their task, and stop to face whoever talks to them; a resident with a bark says
 * its line when a player comes near; a traveller goes to its next stop each time a player rests.
 * Runs once a tick, after `vitals`. Everything it keeps is on the NPC entity or in the world's
 * flags, so it hashes, snapshots and (for a traveller's stop) saves with the rest of the sim.
 */
export interface WanderCtx {
  now: number;
  entities: readonly Entity[];
  events: SimEvent[];
  world: WorldState;
  physics: PhysicsWorld;
  /** Bodies that must not move this tick: no ground under them yet. */
  still: ReadonlySet<number>;
  /** The world streams in cells: a traveller set down at a stop is settled onto the ground there. */
  streamed: boolean;
  /** Where a content id is (a traveller's stop is a trigger). */
  locate(id: string): Readonly<Vec3> | null;
  /** An NPC moved: its quest marker follows it. Called only on a tick it moved. */
  moved(id: string, pos: Readonly<Vec3>): void;
  fly(npc: Entity): void;
}

/** Near enough to a route point to stand at it (m). */
const ARRIVE = 0.02;
// Eleven stops shifts the pattern each lap on both the five- and six-stop
// routes. Ordinary pauses give each new distraction room to read.
const NOBU_RESTS = ['sniff', null, 'look', null, null, 'sniff', null, 'look', null, 'look', null] as const;
const REST_SECONDS = { sniff: 2.75, look: 3 };
/** Blocked this long (someone standing in the way), a walker gives up on the point and goes on (ticks). */
const STUCK_TICKS = 3 * TICK_HZ;
/** A player this far above or below doesn't count as passing by (m). */
const BARK_HEIGHT = 4;

export function wander(ctx: WanderCtx): void {
  const rested = ctx.events.some((ev) => ev.type === 'shrineRest');
  const barkTicks = BARK_SHOW_S * TICK_HZ;
  // One pass for the players (all the walkers and barkers look at) and the bark on screen.
  const players: Entity[] = [];
  let barkShowing = false;
  for (const e of ctx.entities) {
    if (e.progress && e.owner !== undefined) players.push(e);
    else if (e.npc?.bark?.at !== undefined && ctx.now - e.npc.bark.at < barkTicks) barkShowing = true;
  }
  for (const e of ctx.entities) {
    if (!e.npc) continue;
    if (e.npc.flight) {
      ctx.fly(e);
      ctx.moved(e.npc.id, e.tf.pos);
      continue;
    }
    const def = NPCS[e.npc.id];
    if (!def) continue;
    if (def.route || def.travel) {
      const walk: NpcWalk = (e.npc.walk ??= { leg: 0, wait: 0, origin: def.travel ? [e.tf.pos.x, e.tf.pos.z] : [0, 0], stop: 0, face: e.tf.yaw, stuck: 0 });
      // A traveller sent to its next stop has moved (its marker too), wherever the walk leaves it.
      if (def.travel && travel(ctx, e, def, walk, rested)) ctx.moved(e.npc.id, e.tf.pos);
      // Talking to it, or at its stall: it stops and faces you.
      const talker = players.find((p) => p.progress!.dialogue?.npc === e.npc!.id || (!!def.merchant && p.progress!.shop === def.merchant));
      const { x, y, z } = e.tf.pos;
      let visitor = talker;
      const greet = def.route?.greet;
      if (greet) {
        // Keep the same leg and pause timer while a visitor is nearby. A
        // conversation takes priority over a closer passer-by in co-op.
        if (!talker && !e.offLayer) {
          let nearest = walk.greeting ? greet.leave : greet.enter;
          for (const player of players) {
            if (player.combat?.action?.kind === 'dead') continue;
            const p = player.tf.pos;
            const distance = Math.hypot(p.x - x, p.y - y, p.z - z);
            if (distance <= nearest) {
              visitor = player;
              nearest = distance;
            }
          }
        }
        walk.greeting = !!visitor;
        if (visitor && walk.rest) {
          // The visitor replaces the distraction. Never return to a
          // half-finished nose dip when the player walks away.
          delete walk.rest;
          walk.wait = Math.min(walk.wait, Math.round(0.25 * TICK_HZ));
        }
      }
      if (visitor) {
        const dx = visitor.tf.pos.x - x, dz = visitor.tf.pos.z - z;
        const bearing = Math.atan2(dx, dz);
        if (warden(e)) {
          walk.pace = 0;
          if (talker?.progress?.dialogue?.node === 'drill') {
            // Step into profile before the strike, keeping the weapon clear of the player.
            if (!walk.drillUntil) walk.face = bearing + Math.sign(Math.sin(e.tf.yaw - bearing) || 1) * Math.PI / 2;
            walk.drillUntil = ctx.now + 4 * TICK_HZ;
          } else delete walk.drillUntil;
        }
        if (!greet || dx * dx + dz * dz >= 0.04) turn(e, walk.drillUntil ? walk.face : bearing);
      } else if (walk.drillUntil && ctx.now < walk.drillUntil) {
        turn(e, walk.face);
        if (e.tf.yaw !== walk.face) walk.drillUntil++;
      } else if (def.route?.points.length && !e.settle && !ctx.still.has(e.id)) {
        if (walk.drillUntil) delete walk.drillUntil;
        walkRoute(ctx, e, def, walk);
      }
      if (e.tf.pos.x !== x || e.tf.pos.y !== y || e.tf.pos.z !== z) ctx.moved(e.npc.id, e.tf.pos);
    }
    // Out of the layer showing (a waking villager while you dream, sim/systems/dream.ts): it walks on, unheard.
    if (def.bark && !e.offLayer && bark(ctx, e, def, barkShowing, players)) barkShowing = true;
  }
}

/** A traveller is where its stop says; a rest moves it on to the next. */
function travel(ctx: WanderCtx, e: Entity, def: NpcDef, walk: NpcWalk, rested: boolean): boolean {
  const stops = def.travel!.stops;
  if (!stops.length) return false;
  const key = travelFlag(def.id);
  if (rested) ctx.world.flags[key] = ((ctx.world.flags[key] ?? 0) % stops.length) + 1;
  const stop = ctx.world.flags[key] ?? 0;
  if (stop === walk.stop) return false;
  walk.stop = stop;
  const at = stop > 0 ? ctx.locate(stops[stop - 1]) : null;
  if (!at) return false;
  e.tf.pos = { x: at.x, y: at.y, z: at.z };
  e.tf.prevPos = { ...e.tf.pos };
  ctx.physics.teleport(e.id, e.tf.pos);
  if (ctx.streamed) e.settle = true;
  walk.origin = [at.x, at.z];
  walk.leg = 0;
  walk.wait = 0;
  walk.stuck = 0;
  return true;
}

function walkRoute(ctx: WanderCtx, e: Entity, def: NpcDef, walk: NpcWalk): void {
  const route = def.route!;
  const points = route.points;
  if (walk.wait > 0) {
    turn(e, walk.face);
    if (--walk.wait === 0) {
      delete walk.rest;
      walk.leg = (walk.leg + 1) % points.length;
    }
    return;
  }
  const leg = walk.leg % points.length;
  const tx = walk.origin[0] + points[leg][0];
  const tz = walk.origin[1] + points[leg][1];
  const dx = tx - e.tf.pos.x, dz = tz - e.tf.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= ARRIVE || walk.stuck >= STUCK_TICKS) {
    // At the point: stand there facing the task, the way it walked in.
    walk.stuck = 0;
    if (def.model === 'npc_nobu' && dist <= ARRIVE) {
      const index = walk.nextRest ?? (def.id === 'nobu_pass' ? 2 : 0);
      const rest = NOBU_RESTS[index];
      walk.nextRest = (index + 1) % NOBU_RESTS.length;
      if (rest) walk.rest = rest;
    }
    if (warden(e)) walk.pace = 0;
    const seconds = walk.rest ? REST_SECONDS[walk.rest] : route.pause ?? DEFAULT_PAUSE_S;
    walk.wait = Math.max(1, Math.round(seconds * TICK_HZ));
    return;
  }
  walk.face = Math.atan2(dx, dz);
  turn(e, walk.face);
  if (route.greet && Math.cos(walk.face - e.tf.yaw) < 0.99) return;
  let speed = route.speed ?? WALK_SPEED;
  if (warden(e)) {
    // Plant through the pivot. Ease into the first stride and shorten the last.
    if (Math.cos(walk.face - e.tf.yaw) < 0.999) return;
    speed = walk.pace = Math.min(speed, (walk.pace ?? 0) + 2.7 * DT, Math.sqrt(5.4 * dist));
  }
  const stride = speed * DT;
  const step = Math.min(dist, stride);
  const { moved } = ctx.physics.moveCharacter(e.id, e.tf.pos, { x: (dx / dist) * step, y: -2 * stride, z: (dz / dist) * step });
  // The controller can add a little along the seams of the ground: never faster than a walk.
  const along = Math.hypot(moved.x, moved.z);
  const k = along > step ? step / along : 1;
  e.tf.pos.x += moved.x * k;
  e.tf.pos.y += moved.y;
  e.tf.pos.z += moved.z * k;
  if (k < 1) ctx.physics.teleport(e.id, e.tf.pos);
  walk.stuck = along < step * 0.25 ? walk.stuck + 1 : 0;
}

function warden(e: Entity): boolean {
  return e.npc?.id === 'rowan' || e.npc?.id === 'alder';
}

/** Give a centaur time to step its hindquarters around. */
function turn(e: Entity, yaw: number): void {
  const diff = Math.atan2(Math.sin(yaw - e.tf.yaw), Math.cos(yaw - e.tf.yaw));
  let speed = TURN_SPEED;
  const walk = e.npc?.walk;
  if (walk && warden(e)) {
    speed = Math.min(1, (walk.turnRate ?? 0) + 4 * DT, Math.sqrt(6 * Math.abs(diff)));
    walk.turnRate = Math.abs(diff) <= speed * DT ? 0 : speed;
  }
  const max = speed * DT;
  e.tf.yaw = Math.abs(diff) <= max ? yaw : e.tf.yaw + Math.sign(diff) * max;
}

/**
 * A bark fires once as a player comes near (not again until they have left and come back), no
 * sooner than BARK_COOLDOWN_S after the last, and never while another bark is on screen: a
 * resident that has to wait for the bubble says its line as soon as the bubble goes. Its line is
 * `def.bark`, or, when its dialogue has a `<dialogue>_barks` graph, the node that graph's entry
 * rules pick for the player passing (a bark that changes with the news). Returns whether it barked.
 */
function bark(ctx: WanderCtx, e: Entity, def: NpcDef, showing: boolean, players: readonly Entity[]): boolean {
  const st = (e.npc!.bark ??= { near: false });
  const id = e.npc!.id;
  let near: Entity | null = null;
  let talking = false;
  for (const p of players) {
    if (p.combat?.action?.kind === 'dead') continue;
    if (p.progress!.dialogue?.npc === id) talking = true;
    if (!near && Math.hypot(p.tf.pos.x - e.tf.pos.x, p.tf.pos.z - e.tf.pos.z) <= BARK_RADIUS && Math.abs(p.tf.pos.y - e.tf.pos.y) <= BARK_HEIGHT) near = p;
  }
  if (!near) {
    st.near = false;
    return false;
  }
  // Talking to it, or passing by again too soon, counts as this pass: no bark until the next.
  if (st.near) return false;
  if (talking || (st.at !== undefined && ctx.now - st.at < BARK_COOLDOWN_S * TICK_HZ)) {
    st.near = true;
    return false;
  }
  if (showing) return false;
  st.near = true;
  st.at = ctx.now;
  const news = DIALOGUE[`${def.dialogue}_barks`];
  const node = news?.entry.find((r) => checkAll(r.if, near.progress!, ctx.world))?.node ?? def.bark!;
  ctx.events.push({ type: 'npcBark', npc: id, node });
  return true;
}
