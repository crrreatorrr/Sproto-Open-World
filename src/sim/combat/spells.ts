import { EMERALD } from '../../content/world/starwell';
import { rayCapsule } from './ballistics';
import { STAFFS } from '../../content/combat';
import { PROTECTION_SPELLS, SKILL_EFFECT, protectionMult } from '../../content/progression';
import { charmOf, knowsSpell, staffOf } from '../systems/rpg';
import { ENEMIES } from '../../content/enemies';
import { staffSpellMult } from '../../content/packs/c2';
import { SPELL_BASE, SPELLS, WOVEN, weaponSpell, type SpellDef, type SpellId } from '../../content/spells';
import { DT } from '../../content/tuning';
import { idleInput, type InputCommand } from '../commands';
import type { Entity } from '../entity';
import type { Vec3 } from '../math';
import type { PhysicsWorld } from '../physics/PhysicsWorld';
import { resolveAim } from './aim';
import { angleTo, flatDist, toWorld, yawTo } from './geometry';
import { PERK, classCast, classMods, countCast, surging, warCast } from './classPerks';
import { behindWall, resolveHit, type HitInfo } from './hits';
import type { CombatCtx } from './playerCombat';
import { wishDir } from './playerCombat';
import { castChargeMult, holdChargedBolt } from './staffTraits';
import { firePachaSpell } from './pachaSpells';
import { ECHO_POWER, advanceVerse, echoAt, traitSpellDef, verseMult } from '../systems/staffTraits';
import { spellCostMult } from '../../content/pachaTraits';
import { advanceChannel } from './powers/ember';
import { firePower, powerRefused, seekerMods } from './powers/index';
import { applyStatus } from './statuses';

/** Spawns a projectile entity (SimWorld owns ids). */
export type SpawnSpellProjectile = (e: Omit<Entity, 'id'>) => Entity;

const SPELL_TARGET_RANGE = 25;
const SPELL_CONE = (60 * Math.PI) / 180;

const chest = (e: Entity): Vec3 => ({ x: e.tf.pos.x, y: e.tf.pos.y + (e.body?.height ?? 1.8) * 0.55, z: e.tf.pos.z });
const enemyOf = (p: Entity, e: Entity) => !!e.combat && !!e.body && e.combat.team !== p.combat!.team && e.combat.action?.kind !== 'dead';
/** Spells reach this much further (flat, m) to a target flying overhead. */
const airReach = (e: Entity) => (e.brain ? (ENEMIES[e.brain.def].drake?.spellReach ?? 0) : 0);

/** Where a shot aims: the target's chest, led by the target's flight if it is a flier. */
function aimPoint(from: Vec3, t: Entity, speed: number): Vec3 {
  const c = chest(t);
  if (!t.brain || !ENEMIES[t.brain.def].drake) return c;
  const time = Math.hypot(c.x - from.x, c.y - from.y, c.z - from.z) / speed;
  return { x: c.x + t.tf.vel.x * time, y: c.y + t.tf.vel.y * time, z: c.z + t.tf.vel.z * time };
}

/** The numbers a cast uses: the spell's, changed by the caster's Pacha staff trait. */
export function castDef(p: Entity | undefined, id: SpellId): SpellDef {
  return traitSpellDef(p, weaponSpell(p?.progress?.equipment.staff, id));
}

/** Spell power: SPELL_BASE × the staff's spellPower (and trait) × (1 + 0.04 · Spell Power) × MV, ×1.2 when woven (more with Scholar's Knot). */
export function spellPower(id: SpellId, woven: boolean, caster?: Entity): number {
  const p = caster?.progress;
  const staff = p ? staffOf(p) : STAFFS.staff_sproto;
  const skill = 1 + SKILL_EFFECT.spellPower * (p?.skills.spellPower ?? 0);
  const wovenMult = WOVEN.damage + (p ? (charmOf(p)?.wovenBonus ?? 0) : 0);
  return SPELL_BASE * staff.spellPower * staffSpellMult(p?.equipment.staff) * skill * castDef(caster, id).mv * (woven ? wovenMult : 1);
}

/**
 * Start a cast if it's off cooldown and affordable (plan §4.4). Woven when cast within
 * WOVEN.window ticks of landing a melee hit: half the release time, +20% damage.
 */
export function startCast(ctx: CombatCtx, p: Entity, id: SpellId): boolean {
  const c = p.combat!;
  const v = p.vitals!;
  const def = SPELLS[id];
  if (!knowsSpell(p, id) && !(id === 'bolt' && p.progress?.equipment.staff === EMERALD)) {
    ctx.events.push({ type: 'refused', entity: p.id, action: 'cast', reason: `You haven't learned ${def.name} yet.` });
    return false;
  }
  if ((c.cooldowns[id] ?? 0) > 0) {
    ctx.events.push({ type: 'cooldown', entity: p.id, spell: id });
    return false;
  }
  if (powerRefused(ctx, p, id)) return false;
  const woven = ctx.now - c.lastHitTick <= WOVEN.window;
  const cost = spellCost(p, id, woven);
  if (v.mana < cost) {
    ctx.events.push({ type: 'noMana', entity: p.id, spell: id });
    return false;
  }
  beginCast(ctx, p, id, woven, cost);
  return true;
}

/** Pay for a cast and start it (a staff's, or a gun's trigger in Pacha). */
export function beginCast(ctx: CombatCtx, p: Entity, id: SpellId, woven: boolean, cost: number): void {
  const def = castDef(p, id);
  p.vitals!.mana -= cost;
  // Weaver: a woven cast is a quarter faster.
  const release = woven ? Math.max(1, Math.round(def.wovenRelease / (classMods(p)?.wovenCastSpeedMult ?? 1))) : def.release;
  countCast(ctx, p, id);
  warCast(ctx, p, id);
  p.combat!.action = { kind: 'cast', spell: id, t: 0, release, woven, released: false };
  ctx.events.push({ type: 'castStart', entity: p.id, spell: id, release, woven });
}

/** Mana for a cast: the spell's cost (less with Moonward or Finished Song), less the class's share (Arcane Conduit, a woven cast with Weaver, Wild Surge's free one). */
export function spellCost(p: Entity, id: SpellId, woven: boolean): number {
  const cost = SPELLS[id].cost * spellCostMult(p.progress?.equipment.staff);
  const mods = classMods(p);
  if (!mods) return cost;
  return surging(p) ? 0 : cost * mods.spellCostMult * (woven ? mods.wovenSpellCostMult : 1);
}

/** The Wizard's Magic 20: a protection spell also cleanses one status from its caster (Burn, then Chill, then Shock). */
function cleanse(ctx: CombatCtx, p: Entity, id: SpellId): void {
  if (!PROTECTION_SPELLS.includes(id) || !p.statuses || !classMods(p)?.protectionCleansesStatus) return;
  const s = p.statuses;
  const which = s.burn ? 'burn' : s.chill ? 'chill' : s.shock ? 'shock' : null;
  if (!which) return;
  delete s[which];
  ctx.events.push({ type: 'statusEnd', entity: p.id, status: which });
  ctx.events.push({ type: 'cleanse', entity: p.id, status: which });
}

/** The enemy a spell goes for: the lock, else the best in a cone of the input (or facing) within range. */
export function spellTarget(ctx: CombatCtx, p: Entity, cmd: InputCommand, range = SPELL_TARGET_RANGE): Entity | null {
  const c = p.combat!;
  if (c.lock !== null) {
    const t = ctx.get(c.lock);
    if (t && enemyOf(p, t) && flatDist(p.tf.pos, t.tf.pos) <= range + airReach(t)) return t;
  }
  const w = wishDir(cmd);
  const yaw = w.mag > 0.2 ? Math.atan2(w.x, w.z) : p.tf.yaw;
  let best: Entity | null = null;
  let bestScore = Infinity;
  for (const e of ctx.entities) {
    if (!enemyOf(p, e)) continue;
    const d = flatDist(p.tf.pos, e.tf.pos);
    if (d > range + airReach(e)) continue;
    const ang = angleTo(p.tf.pos, yaw, e.tf.pos);
    if (ang > SPELL_CONE / 2) continue;
    const score = ang * 8 + d;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

/** Where a released spell goes: the lock, else the centre of the screen, else the old soft target. */
function spellAim(ctx: CombatCtx, p: Entity, cmd: InputCommand, physics: PhysicsWorld, range: number): { target: Entity | null; point?: Vec3 } {
  const lock = p.combat!.lock !== null ? ctx.get(p.combat!.lock) : undefined;
  if (!cmd.aim || (lock && enemyOf(p, lock) && flatDist(p.tf.pos, lock.tf.pos) <= range)) return { target: spellTarget(ctx, p, cmd, range) };
  const r = resolveAim(ctx.entities, physics, p, cmd.aim);
  return { target: r.target && flatDist(p.tf.pos, r.target.tf.pos) <= range ? r.target : null, point: r.point };
}

/** Advance a cast; on the release tick the spell happens. Returns false when the cast is over. */
export function advanceCast(ctx: CombatCtx, p: Entity, cmd: InputCommand, physics: PhysicsWorld, spawn: SpawnSpellProjectile): void {
  const c = p.combat!;
  const a = c.action;
  if (a?.kind !== 'cast') return;
  if (a.channel) {
    a.t++;
    advanceChannel(ctx, p, cmd, physics);
    return;
  }
  if (holdChargedBolt(ctx, p, cmd, a, spellCost(p, a.spell, a.woven))) return;
  const def = castDef(p, a.spell);
  a.t++;
  if (!a.released && a.t >= a.release) {
    a.released = true;
    c.cooldowns[a.spell] = def.cooldown;
    ctx.events.push({ type: 'cast', entity: p.id, spell: a.spell, woven: a.woven });
    // The Echo of Pip's charm: a woven spell gives some mana back as it leaves the hand.
    const back = a.woven && p.progress ? (charmOf(p.progress)?.manaPerWoven ?? 0) : 0;
    if (back > 0 && p.vitals) p.vitals.mana = Math.min(p.vitals.manaMax, p.vitals.mana + back);
    const input = cmd ?? idleInput(p.tf.yaw);
    const { target, point } = spellAim(ctx, p, input, physics, def.chain?.range ?? SPELL_TARGET_RANGE);
    advanceVerse(p, a.spell);
    // A Pacha spell fires its own way and is not echoed; Echo repeats the base spells only.
    if (!firePachaSpell(ctx, p, a.spell, a.woven, input, physics, spawn, target, point)
      && fire(ctx, p, a.spell, a.woven, target, physics, spawn, point)) a.echoAt = echoAt(p, a, def.recovery);
    cleanse(ctx, p, a.spell);
    classCast(ctx, p, a.spell, a.woven);
    if (c.perk?.war?.spell === a.spell) shove(ctx, p, WAR_CAST, physics);
  }
  // Echo: the woven spell again, at a share of its damage, at whatever is in front now.
  if (a.echoAt !== undefined && a.t === a.echoAt) {
    a.echoAt = undefined;
    const { target, point } = spellAim(ctx, p, cmd ?? idleInput(p.tf.yaw), physics, def.chain?.range ?? SPELL_TARGET_RANGE);
    fire(ctx, p, a.spell, a.woven, target, physics, spawn, point, ECHO_POWER);
  }
  if (a.t >= a.release + def.recovery) c.action = null;
}

function spellInfo(def: SpellDef, base: number, from: Vec3, woven: boolean): HitInfo {
  const id = def.id;
  return {
    move: id, base, kind: 'arcane', poise: def.poise, hitstun: def.knockdown ? 45 : 20, knockdown: !!def.knockdown, pushback: def.knockdown ? 1.5 : 0.3,
    hitstop: 0, unblockable: true, heavy: id === 'blast', crit: false, mana: 0, from, projectile: true, ...(woven ? { woven: true } : {}),
  };
}

/** A straight beam from the caster to the nearest body or solid surface.
 * Use the staff targeting path above, including the camera ray and hard lock. */
function emeraldRay(ctx: CombatCtx, p: Entity, physics: PhysicsWorld, aim: Vec3, range: number, power: number, woven: boolean): void {
  const from = toWorld(p.tf.pos, p.tf.yaw, [0, 1.35, 0]);
  const dir = { x: aim.x - from.x, y: aim.y - from.y, z: aim.z - from.z };
  const len = Math.hypot(dir.x, dir.y, dir.z);
  if (len < 1e-5) return;
  dir.x /= len;
  dir.y /= len;
  dir.z /= len;
  let distance = physics.raycast(from, dir, range)?.distance ?? range;
  let hit: Entity | undefined;
  for (const e of ctx.entities) {
    if (!e.body || !e.vitals || !enemyOf(p, e) || e.boss?.under || e.brain?.held) continue;
    const { x, y, z } = e.tf.pos;
    const d = rayCapsule(from, dir, x, z, y, y + e.body.height, e.body.radius);
    if (d >= 0 && d < distance) {
      distance = d;
      hit = e;
    }
  }
  const to = { x: from.x + dir.x * distance, y: from.y + dir.y * distance, z: from.z + dir.z * distance };
  ctx.events.push({ type: 'emeraldRay', entity: p.id, from, to });
  if (hit) resolveHit(ctx, p, hit, { ...spellInfo(castDef(p, 'bolt'), power, from, woven), contact: { a: to, b: to, radius: 0.045 } });
}

/** A spell projectile's look. */
function projectileModel(_p: Entity, id: SpellId): string {
  return id === 'blast' ? 'blastOrb' : 'bolt';
}

/**
 * A released spell. True when it was a projectile, a ring or a chain, which the Echo trait can
 * repeat; a power (content/packs/c3.ts) is its own thing. `echo`: this is that repeat, at this share
 * of the damage, and only a projectile, ring or chain repeats.
 */
function fire(ctx: CombatCtx, p: Entity, id: SpellId, woven: boolean, target: Entity | null, physics: PhysicsWorld, spawn: SpawnSpellProjectile, point?: Vec3, echo?: number): boolean {
  const def = castDef(p, id);
  const power = spellPower(id, woven, p) * castChargeMult(p) * verseMult(p) * (echo ?? 1);
  // Cast from the hand, but toward what the screen's centre is on, so the shot lands under it.
  if (point && flatDist(p.tf.pos, point) > 1) p.tf.yaw = yawTo(p.tf.pos, point);
  if (echo === undefined && firePower(ctx, p, id, power, physics, spawn)) return false;
  if (def.projectile) {
    if (id === 'bolt' && p.progress?.equipment.staff === EMERALD) {
      const aim = point ?? (target ? chest(target) : toWorld(p.tf.pos, p.tf.yaw, [0, 1.35, 10]));
      emeraldRay(ctx, p, physics, aim, def.projectile.range, power, woven);
      return true;
    }
    const from = toWorld(p.tf.pos, p.tf.yaw, [0, 1.35, 0.6]);
    const sp = def.projectile.speed;
    const aim = point ?? (target ? aimPoint(from, target, sp) : toWorld(p.tf.pos, p.tf.yaw, [0, 1.35, 10]));
    const d = { x: aim.x - from.x, y: aim.y - from.y, z: aim.z - from.z };
    const len = Math.hypot(d.x, d.y, d.z) || 1;
    const model = projectileModel(p, id);
    {
      const vx = d.x / len, vz = d.z / len, vy = d.y / len;
      spawn({
        kind: 'projectile',
        tf: { pos: { ...from }, prevPos: { ...from }, yaw: p.tf.yaw, prevYaw: p.tf.yaw, vel: { x: vx * sp, y: vy * sp, z: vz * sp } },
        projectile: {
          owner: p.id, team: p.combat!.team, kind: 'arcane', damage: power, poise: def.poise, radius: def.projectile.radius,
          life: Math.ceil(def.projectile.range / (sp * DT)), reflected: false, spell: id, explode: def.projectile.explodeRadius,
          status: def.status, interrupts: def.interruptsRanged, knockdown: def.knockdown, woven, ...seekerMods(p, id, target),
          ...(def.projectile.pierce ? { pierce: def.projectile.pierce } : {}),
        },
        view: { model },
      });
    }
    return true;
  }
  if (def.nova) {
    const at = { ...p.tf.pos };
    // Protection scales the push (a protection spell's strength).
    const push = def.nova.push * protectionMult(p.progress?.skills);
    ctx.events.push({ type: 'nova', entity: p.id, pos: at, radius: def.nova.radius });
    for (const e of ctx.entities) {
      if (!enemyOf(p, e) || flatDist(at, e.tf.pos) > def.nova.radius + (e.body?.radius ?? 0)) continue;
      // The ring runs along the ground: it can't reach a flier overhead.
      if (Math.abs(e.tf.pos.y - at.y) > def.nova.radius + (e.body?.height ?? 1.8)) continue;
      if (behindWall(physics, at, e)) continue;
      const out = resolveHit(ctx, p, e, spellInfo(def, power, at, woven));
      if (out !== 'hit') continue;
      if (def.status && e.combat?.action?.kind !== 'dead') applyStatus(ctx, e, def.status.id, def.status.stacks, p.id);
      const dx = e.tf.pos.x - at.x, dz = e.tf.pos.z - at.z;
      const dl = Math.hypot(dx, dz) || 1;
      const isDummy = !!(e.brain && ENEMIES[e.brain.def].dummy);
      if (e.combat && e.combat.action?.kind !== 'dead' && !isDummy) e.combat.push = { x: (dx / dl) * (push / 6), z: (dz / dl) * (push / 6), ticks: 6 };
    }
    return true;
  }
  if (def.chain) {
    const hand = toWorld(p.tf.pos, p.tf.yaw, [0, 1.35, 0.6]);
    const points: Vec3[] = [hand];
    const hit: number[] = [];
    let cur = target && visible(physics, hand, chest(target)) ? target : null;
    let mult = 1;
    for (let i = 0; cur && i <= def.chain.jumps; i++) {
      points.push(chest(cur));
      hit.push(cur.id);
      const out = resolveHit(ctx, p, cur, spellInfo(def, power * mult, points[points.length - 2], woven));
      if (out === 'hit' && def.status && cur.combat?.action?.kind !== 'dead') applyStatus(ctx, cur, def.status.id, def.status.stacks, p.id);
      mult *= def.chain.falloff;
      const from: Entity = cur;
      let next: Entity | null = null;
      let best = def.chain.jumpRange;
      for (const e of ctx.entities) {
        if (!enemyOf(p, e) || hit.includes(e.id)) continue;
        const d = flatDist(from.tf.pos, e.tf.pos);
        if (d <= best && visible(physics, chest(from), chest(e))) {
          best = d;
          next = e;
        }
      }
      cur = next;
    }
    if (hit.length === 0) points.push(toWorld(p.tf.pos, p.tf.yaw, [0, 1.35, 6]));
    ctx.events.push({ type: 'zap', entity: p.id, points, targets: hit });
    return true;
  }
  return false;
}

/** War-Cast's shove, and Aegis Parry's shockwave: everyone near the caster takes it. */
function shove(ctx: CombatCtx, p: Entity, hit: { move: string; base: number; radius: number; push: number; poise: number; chill?: number }, physics: PhysicsWorld): void {
  const at = { ...p.tf.pos };
  ctx.events.push({ type: 'nova', entity: p.id, pos: at, radius: hit.radius });
  for (const e of ctx.entities) {
    if (!enemyOf(p, e) || flatDist(at, e.tf.pos) > hit.radius + (e.body?.radius ?? 0) || Math.abs(e.tf.pos.y - at.y) > hit.radius + (e.body?.height ?? 1.8)) continue;
    if (behindWall(physics, at, e)) continue;
    const parried = e.combat!.action?.kind === 'stagger' && e.combat!.action.reason === 'parried';
    const out = resolveHit(ctx, p, e, {
      move: hit.move, base: hit.base, kind: 'arcane', poise: hit.poise, hitstun: 20, knockdown: false, pushback: parried ? 0 : hit.push, hitstop: 0,
      unblockable: true, heavy: false, crit: false, mana: 0, from: at, projectile: true,
    });
    if (out === 'hit' && hit.chill && e.combat?.action?.kind !== 'dead') applyStatus(ctx, e, 'chill', hit.chill, p.id);
  }
}

const WAR_CAST = { move: 'war_cast', base: 1, radius: PERK.warCastRadius, push: PERK.warCastShove, poise: 20 };

/** The casts a class gives for nothing: Aegis Parry's Frost Nova, and the small bolt after an elemental round. */
export function perkCasts(ctx: CombatCtx, p: Entity, physics: PhysicsWorld, spawn: SpawnSpellProjectile): void {
  const run = p.combat?.perk;
  if (!run) return;
  if (run.shockwave) {
    delete run.shockwave;
    const def = SPELLS.frostNova;
    // The enemy it parried is left where it stands, open to the riposte.
    shove(ctx, p, { move: 'frostNova', base: spellPower('frostNova', false, p), radius: def.nova!.radius, push: def.nova!.push, poise: def.poise, chill: def.status?.stacks }, physics);
  }
  if (run.echo) {
    // One bolt a tick, however many pellets took hold.
    const target = run.echo.map((id) => ctx.get(id)).find((t) => t && enemyOf(p, t));
    delete run.echo;
    if (target) {
      const yaw = p.tf.yaw;
      p.tf.yaw = yawTo(p.tf.pos, target.tf.pos);
      fire(ctx, p, 'bolt', false, target, physics, spawn, undefined, ECHO_POWER);
      p.tf.yaw = yaw;
    }
  }
}

function visible(physics: PhysicsWorld, a: Vec3, b: Vec3): boolean {
  const dir = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const dist = Math.hypot(dir.x, dir.y, dir.z);
  if (dist < 0.3) return true;
  const h = physics.raycast(a, dir, dist);
  return !h || h.distance >= dist - 0.3;
}

/** Face the spell's target while winding up (spells are aimed, not swung). */
export function castFacing(ctx: CombatCtx, p: Entity, cmd: InputCommand): number | undefined {
  const a = p.combat?.action;
  if (a?.kind !== 'cast' || a.released) return undefined;
  if (cmd.aim && p.combat!.lock === null && Math.hypot(cmd.aim.dir.x, cmd.aim.dir.z) > 1e-3) return Math.atan2(cmd.aim.dir.x, cmd.aim.dir.z);
  const t = spellTarget(ctx, p, cmd);
  return t ? yawTo(p.tf.pos, t.tf.pos) : undefined;
}
