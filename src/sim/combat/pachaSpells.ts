import { SPELLS, type SpellId } from '../../content/spells';
import { DT } from '../../content/tuning';
import type { InputCommand } from '../commands';
import type { Entity, EntityId } from '../entity';
import type { Vec3 } from '../math';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { flatDist, toWorld, yawTo } from './geometry';
import { behindWall, resolveHit } from './hits';
import type { CombatCtx } from './playerCombat';
import { wishDir } from './playerCombat';
import { alive, chestOf, clearLine, hostile, powerHit } from './powers/common';
import { spellPower, type SpawnSpellProjectile } from './spells';
import { blinkSpot } from './staffTraits';
import { applyStatus } from './statuses';

/**
 * Pacha's spells (expansion plan §6.5, content/packs/pacha/spells.ts): each reads its numbers off its
 * `SpellDef.effect`. The spell cast path calls `firePachaSpell` on the release tick; SimWorld calls
 * `stepPachaSpells` once a tick. Everything lives on entities as plain data (a rain, an orb and a
 * familiar are entities of their own; Petal Ward is on its caster), so the state hash, snapshots and
 * a restore carry it. Ice Lance and Thunderclap need nothing here but their effect: they are a
 * projectile and a ring the ordinary cast path fires. Pure.
 */

/** A Pacha spell's own entity: a rain of embers or stars, an Arcane Orb, a Mote Familiar. */
export interface PachaArea {
  spell: SpellId;
  owner: EntityId;
  /** Ticks since it was cast. */
  age: number;
  /** One strike's damage before defense (spell power × MV at the cast). */
  damage: number;
  woven: boolean;
}

/** Petal Ward on its caster: the damage it can still take, and the ticks it has left. */
export interface PetalWard {
  hp: number;
  ticks: number;
}

/** A Mote Familiar's lap: radians per tick, and its height above the feet (m). */
const ORBIT_SPEED = 0.06;
const ORBIT_HEIGHT = 1.6;
/** The golden angle: a rain's strikes spread over its circle without a pattern to see. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Nothing in reach: a rain lands this far ahead (m), and a familiar's Bolt is that far from its mote. */
const AHEAD = 6;

const zero = (): Vec3 => ({ x: 0, y: 0, z: 0 });

function fx(ctx: CombatCtx, id: SpellId, entity: EntityId, pos: Vec3, radius?: number): void {
  const name = SPELLS[id].fx;
  if (name) ctx.events.push({ type: 'spellFx', fx: name, entity, pos: { ...pos }, ...(radius !== undefined ? { radius } : {}) });
}

/** Strike every foe of `owner` within `radius` of `at` once. */
function strike(ctx: CombatCtx, owner: Entity, id: SpellId, a: PachaArea, at: Vec3, radius: number, physics: PhysicsWorld): void {
  const def = SPELLS[id];
  for (const t of ctx.entities) {
    if (!hostile(owner, t)) continue;
    if (flatDist(at, t.tf.pos) > radius + (t.body?.radius ?? 0) || Math.abs(t.tf.pos.y - at.y) > radius + (t.body?.height ?? 1.8)) continue;
    if (behindWall(physics, at, t)) continue;
    const out = resolveHit(ctx, owner, t, powerHit(id, a.damage, at, { area: true, ...(a.woven ? { woven: true } : {}) }));
    if (out === 'hit' && def.status && alive(t)) applyStatus(ctx, t, def.status.id, def.status.stacks, owner.id);
  }
}

/** Where a rain lands: on the target, else where the screen's centre is, else ahead; never past `range`. */
function rainCentre(p: Entity, range: number, target: Entity | null, point: Vec3 | undefined): Vec3 {
  const at = target ? { ...target.tf.pos } : point ? { ...point } : toWorld(p.tf.pos, p.tf.yaw, [0, 0, Math.min(AHEAD, range)]);
  const d = flatDist(p.tf.pos, at);
  if (d <= range) return at;
  const k = range / d;
  return { x: p.tf.pos.x + (at.x - p.tf.pos.x) * k, y: at.y, z: p.tf.pos.z + (at.z - p.tf.pos.z) * k };
}

/**
 * The release of a Pacha spell with an `effect`. False for any other spell (the ordinary cast path
 * fires it); a Pacha spell without one still shows its effect here first.
 */
export function firePachaSpell(
  ctx: CombatCtx, p: Entity, id: SpellId, woven: boolean, cmd: InputCommand, physics: PhysicsWorld, spawn: SpawnSpellProjectile,
  target: Entity | null, point: Vec3 | undefined,
): boolean {
  const def = SPELLS[id];
  const e = def.effect;
  if (!e) {
    if (def.fx) fx(ctx, id, p.id, p.tf.pos);
    return false;
  }
  const base = { spell: id, owner: p.id, age: 0, damage: spellPower(id, woven, p), woven };
  switch (e.kind) {
    case 'rain': {
      const at = rainCentre(p, e.range, target, point);
      if (flatDist(p.tf.pos, at) > 1) p.tf.yaw = yawTo(p.tf.pos, at);
      spawn({ kind: 'area', tf: { pos: at, prevPos: { ...at }, yaw: 0, prevYaw: 0, vel: zero() }, pachaArea: base, view: { model: 'pacha_rain' } });
      return true;
    }
    case 'orb': {
      const aim = target ? chestOf(target) : point;
      if (aim && flatDist(p.tf.pos, aim) > 1) p.tf.yaw = yawTo(p.tf.pos, aim);
      const from = toWorld(p.tf.pos, p.tf.yaw, [0, 1.2, 0.8]);
      const vel = { x: Math.sin(p.tf.yaw) * e.speed, y: 0, z: Math.cos(p.tf.yaw) * e.speed };
      spawn({ kind: 'projectile', tf: { pos: from, prevPos: { ...from }, yaw: p.tf.yaw, prevYaw: p.tf.yaw, vel }, pachaArea: base, view: { model: 'blastOrb' } });
      fx(ctx, id, p.id, from);
      return true;
    }
    case 'familiar': {
      // One mote at a time: a new cast sends the old one home.
      for (const o of ctx.entities) if (o.pachaArea?.owner === p.id && o.pachaArea.spell === id) o.pachaArea.age = e.ticks;
      const at = { x: p.tf.pos.x, y: p.tf.pos.y + ORBIT_HEIGHT, z: p.tf.pos.z + e.orbit };
      spawn({ kind: 'projectile', tf: { pos: at, prevPos: { ...at }, yaw: 0, prevYaw: 0, vel: zero() }, pachaArea: base, view: { model: 'bolt' } });
      fx(ctx, id, p.id, at);
      return true;
    }
    case 'shield':
      p.petalWard = { hp: (p.vitals?.hpMax ?? 0) * e.hpFrac, ticks: e.ticks };
      fx(ctx, id, p.id, p.tf.pos);
      return true;
    case 'teleport': {
      const c = p.combat!;
      const w = wishDir(cmd);
      const dir = w.mag > 0.2 ? { x: w.x / w.mag, z: w.z / w.mag } : { x: Math.sin(p.tf.yaw), z: Math.cos(p.tf.yaw) };
      const to = p.riding ? null : blinkSpot(ctx, p, dir, physics, e.distance);
      fx(ctx, id, p.id, p.tf.pos);
      if (to) {
        const from = { ...p.tf.pos };
        p.tf.pos = to;
        p.tf.prevPos = { ...to };
        p.tf.vel = zero();
        p.tf.yaw = Math.atan2(dir.x, dir.z);
        physics.teleport(p.id, to);
        ctx.events.push({ type: 'blink', entity: p.id, from, to: { ...to } });
      }
      // Untouchable for the step's frames, even with nowhere to land (the Momentum staff's blink action).
      c.action = { kind: 'blink', t: 0 };
      return true;
    }
  }
}

/** Petal Ward takes what it can of a blow's damage. Returns what is left for the health bar. */
export function absorbWard(target: Entity, damage: number): number {
  const w = target.petalWard;
  if (!w || damage <= 0) return damage;
  const took = Math.min(w.hp, damage);
  w.hp -= took;
  if (w.hp <= 0) delete target.petalWard;
  return damage - took;
}

function stepRain(ctx: CombatCtx, e: Entity, owner: Entity, a: PachaArea, r: { radius: number; ticks: number; every: number; strike: number }, physics: PhysicsWorld): boolean {
  if ((a.age - 1) % r.every === 0) {
    const k = (a.age - 1) / r.every;
    const n = Math.ceil(r.ticks / r.every);
    let at = e.tf.pos;
    if (r.strike < r.radius) {
      const dist = r.radius * Math.sqrt((k + 0.5) / n);
      at = { x: at.x + Math.sin(k * GOLDEN) * dist, y: at.y, z: at.z + Math.cos(k * GOLDEN) * dist };
    }
    strike(ctx, owner, a.spell, a, at, r.strike, physics);
    fx(ctx, a.spell, owner.id, at, r.strike);
  }
  return a.age >= r.ticks;
}

function stepOrb(ctx: CombatCtx, e: Entity, owner: Entity, a: PachaArea, o: { speed: number; range: number; radius: number; every: number }, physics: PhysicsWorld): boolean {
  const from = e.tf.pos;
  const step = { x: e.tf.vel.x * DT, y: 0, z: e.tf.vel.z * DT };
  const len = Math.hypot(step.x, step.z);
  if (len > 1e-6 && physics.raycast(from, step, len + 0.3)) return true; // it stops at a wall
  e.tf.pos = { x: from.x + step.x, y: from.y, z: from.z + step.z };
  if (a.age % o.every === 0) {
    const at = { x: e.tf.pos.x, y: e.tf.pos.y - 1.2, z: e.tf.pos.z };
    strike(ctx, owner, a.spell, a, at, o.radius, physics);
    fx(ctx, a.spell, owner.id, at, o.radius);
  }
  return a.age >= Math.ceil(o.range / (o.speed * DT));
}

function stepFamiliar(ctx: CombatCtx, e: Entity, owner: Entity, a: PachaArea, f: { ticks: number; every: number; range: number; orbit: number }, physics: PhysicsWorld, spawn: SpawnSpellProjectile): boolean {
  if (a.age >= f.ticks) return true;
  const ang = a.age * ORBIT_SPEED;
  e.tf.pos = { x: owner.tf.pos.x + Math.sin(ang) * f.orbit, y: owner.tf.pos.y + ORBIT_HEIGHT, z: owner.tf.pos.z + Math.cos(ang) * f.orbit };
  const v = (f.orbit * ORBIT_SPEED) / DT;
  e.tf.vel = { x: Math.cos(ang) * v, y: 0, z: -Math.sin(ang) * v };
  if (a.age % f.every !== 0) return false;
  let best: Entity | null = null;
  let bestD = f.range;
  for (const t of ctx.entities) {
    if (!hostile(owner, t)) continue;
    const d = flatDist(e.tf.pos, t.tf.pos);
    if (d <= bestD && clearLine(physics, e.tf.pos, chestOf(t))) {
      best = t;
      bestD = d;
    }
  }
  if (!best) return false;
  // A Bolt of its own: arcane, at the cast's power, from the mote toward the foe's chest.
  const bolt = SPELLS.bolt.projectile!;
  const aim = chestOf(best);
  const d = { x: aim.x - e.tf.pos.x, y: aim.y - e.tf.pos.y, z: aim.z - e.tf.pos.z };
  const len = Math.hypot(d.x, d.y, d.z) || 1;
  const from = { ...e.tf.pos };
  const yaw = Math.atan2(d.x, d.z);
  spawn({
    kind: 'projectile',
    tf: { pos: from, prevPos: { ...from }, yaw, prevYaw: yaw, vel: { x: (d.x / len) * bolt.speed, y: (d.y / len) * bolt.speed, z: (d.z / len) * bolt.speed } },
    projectile: {
      owner: owner.id, team: owner.combat!.team, kind: 'arcane', damage: a.damage, poise: SPELLS[a.spell].poise, radius: bolt.radius,
      life: Math.ceil(f.range / (bolt.speed * DT)), reflected: false, spell: a.spell, woven: a.woven,
    },
    view: { model: 'bolt' },
  });
  return false;
}

/** Advance every Pacha spell once a tick: Petal Ward wears off, rains fall, orbs drift, motes shoot. Returns the entities to remove. */
export function stepPachaSpells(ctx: CombatCtx, physics: PhysicsWorld, spawn: SpawnSpellProjectile): number[] {
  const gone: number[] = [];
  for (const e of ctx.entities) {
    if (ctx.frozen.has(e.id)) continue;
    if (e.petalWard && --e.petalWard.ticks <= 0) delete e.petalWard;
    const a = e.pachaArea;
    if (!a) continue;
    const owner = ctx.get(a.owner);
    const effect = SPELLS[a.spell]?.effect;
    // A spell's effect goes with its caster.
    if (!owner || !alive(owner) || !effect) {
      gone.push(e.id);
      continue;
    }
    a.age++;
    const over =
      effect.kind === 'rain' ? stepRain(ctx, e, owner, a, effect, physics)
      : effect.kind === 'orb' ? stepOrb(ctx, e, owner, a, effect, physics)
      : effect.kind === 'familiar' ? stepFamiliar(ctx, e, owner, a, effect, physics, spawn)
      : true;
    if (over) gone.push(e.id);
  }
  return gone;
}
