/**
 * What the class passives, signature skills and milestone perks do in a fight (unification plan §4.1).
 * `systems/classSkills.ts` turns a class and its ranks into numbers; the combat code calls in here to
 * apply them. The short-lived state (a shield, a stack, a boosted shot) is plain data on the
 * entity's `combat.perk`, so snapshots carry it; it is never saved. Pure.
 */
import { PLAYER_MOVES, type PlayerMoveId } from '../../content/combat';
import { computeGunStats, gunDef } from '../../content/guns';
import { PROTECTION_SPELLS } from '../../content/progression';
import { SPELLS, WOVEN, type SpellId } from '../../content/spells';
import { STATUS, type StatusId } from '../../content/statuses';
import type { Action, Entity, EntityId } from '../entity';
import { fnv1a } from '../hash';
import { computeClassModifiers, type ClassCombatModifiers, type ClassModifierContext } from '../systems/classSkills';
import type { HitInfo } from './hits';
import type { CombatCtx } from './playerCombat';

/** The numbers the menu's words leave open ("brief", "a sliver", "bonus"). */
export const PERK = {
  /** Chaos Freestyle: the next weapon type must land within this, and the bonus lasts this long. */
  chainTicks: 180,
  /** Archmage's Ward: a shield worth this share of max health, for this long. */
  shieldFrac: 0.1,
  shieldTicks: 180,
  /** Battle Ward: super-armor and the reflected blows last this long. */
  wardTicks: 180,
  /** Unstoppable Juggernaut: the damage reduction after a melee kill. */
  resistTicks: 180,
  /** War-Cast: how long after a hit or a block it counts, and what it does. */
  warCastWindow: WOVEN.window,
  warCastPoise: 1.5,
  warCastRadius: 4,
  warCastShove: 1.5,
  /** Mana-Fed Mag: the mana a reload spends, and the arcane share it adds to a shot. */
  magMana: 5,
  magDamage: 0.25,
  /** Quickdraw: how long the faster fire lasts after a swap. */
  quickTicks: 120,
  /** Deadeye: how long a stack lasts. */
  deadeyeTicks: 180,
  /** Point-Blank Breacher: the flinch of a close shot (a spell's). */
  breachHitstun: 20,
  /** Bayonet Momentum: the shove of a boosted shot (m). */
  bayonetPush: 1.5,
  /** Freestyle Finisher's burst. */
  finisher: { sprouts: 3, stamina: 30, ammo: 0.1 },
} as const;

/** A deterministic chance: the same tick, pair and salt always agree. Mixed, or neighbouring ticks would roll alike. */
function roll(now: number, id: number, salt: number, chance: number): boolean {
  if (chance <= 0) return false;
  let h = fnv1a(`${salt}:${id}:${now}`) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296 < chance;
}

/** What a player's blow was struck with. */
export type WeaponType = 'melee' | 'gun' | 'spell';

export interface PerkState {
  lastType?: WeaponType;
  lastTypeAt?: number;
  /** Chaos Freestyle: ticks left. */
  chain?: number;
  /** The next blow hits harder (Riposte Rush), or the next shot or spell is a critical (Evasive Counter). */
  empowered?: boolean;
  sureCrit?: boolean;
  /** The tick one of those was spent on: everything else landing on that tick shares it. */
  empoweredAt?: number;
  sureCritAt?: number;
  /** A melee blow was blocked on this tick. */
  blockedAt?: number;
  /** War-Cast: the spell that carries it, and until when. */
  war?: { spell: SpellId; until: number };
  /** Battle Ward and Juggernaut run until these ticks. */
  wardUntil?: number;
  resistUntil?: number;
  /** The last tick spent sliding or dashing, and the last tick firing or reloading (the Soldier's Unshaken). */
  movingAt?: number;
  gunBusyAt?: number;
  /** Casts since the start, and the spell the last free one was. */
  casts?: number;
  surge?: { spell: SpellId; status: StatusId; until: number };
  /** Deadeye. */
  stacks?: number;
  stacksUntil?: number;
  /** Quickdraw: faster fire until this tick, and the gun put away. */
  quickUntil?: number;
  stowed?: { slot: number; at: number };
  /** Shots left with Bayonet Momentum and with Mana-Fed Mag. */
  bayonet?: number;
  manaShots?: number;
  /** The share of the gun's magazine to put back this tick. */
  refill?: number;
  /** Enemies an elemental round just set off: a small Arcane Bolt follows. */
  echo?: EntityId[];
  /** Aegis Parry: the shockwave goes off this tick. */
  shockwave?: boolean;
  /** An enemy finished with a different weapon type than the hit before. */
  finished?: EntityId[];
}

export const perkRun = (e: Entity): PerkState => (e.combat!.perk ??= {});

/** The player's class numbers now, or null for anyone else. */
export function classMods(e: Entity, ctx: ClassModifierContext = {}): ClassCombatModifiers | null {
  const p = e.progress;
  if (!p) return null;
  return computeClassModifiers(p.class, p.skills, { recentWeaponChain: (e.combat?.perk?.chain ?? 0) > 0, ...ctx });
}

export const isSpellMove = (move: string): move is SpellId => Object.hasOwn(SPELLS, move);

/** What a player's hit was struck with; null for a side effect (a chained shock, a reflected blow or shot). */
function weaponType(info: HitInfo): WeaponType | null {
  if (info.reflected || info.fixedDamage !== undefined) return null;
  if (info.gun) return 'gun';
  if (isSpellMove(info.move)) return 'spell';
  return info.melee || info.move === 'plunge' ? 'melee' : null;
}

/** The crit chance of the gun in hand (Ordnance Caster). */
function gunCrit(e: Entity, mods: ClassCombatModifiers): number {
  const gun = gunDef(e.progress!.equipment.staff);
  return gun ? computeGunStats(gun.id, e.progress!.level, { critBonus: mods.gunCritBonus }).critChance : 0;
}

/** Spend a one-blow bonus: it covers everything that lands on the same tick. */
function spend(run: PerkState, key: 'empowered' | 'sureCrit', now: number): boolean {
  if (run[key]) {
    delete run[key];
    run[`${key}At`] = now;
    return true;
  }
  return run[`${key}At`] === now;
}

/** A player's blow, about to land, with their class's bonuses on it. */
export function classStrike(ctx: CombatCtx, attacker: Entity, target: Entity, info: HitInfo): HitInfo {
  const type = weaponType(info);
  const mods = type && attacker.combat ? classMods(attacker) : null;
  if (!mods) return info;
  const run = attacker.combat!.perk;
  const out = { ...info };
  if (run && spend(run, 'empowered', ctx.now)) out.base *= mods.riposteEmpowerMult;
  if (type === 'melee') {
    if (info.move === 'plunge') out.base *= mods.plungeDmgMult;
    else if (info.move === 'riposte' || info.move === 'guardCounter') out.base *= mods.counterRiposteMult;
  }
  // The Soldier's CQC Specialist is for the gun-butt and staff heavies; the Warrior's poise is on every blow.
  if (mods.classId !== 'soldier' || cqc(attacker, info)) out.poise *= mods.poiseDmgMult;
  if (type === 'gun' && mods.pointBlankRange > 0 && Math.hypot(target.tf.pos.x - attacker.tf.pos.x, target.tf.pos.z - attacker.tf.pos.z) <= mods.pointBlankRange) {
    out.base *= mods.pointBlankDmgMult;
    out.poise *= mods.pointBlankDmgMult;
    out.hitstun = Math.max(out.hitstun, PERK.breachHitstun);
  }
  if (type === 'spell' && run?.war?.spell === info.move && ctx.now < run.war.until) out.poise *= PERK.warCastPoise;
  if (!out.crit) {
    const chance = type === 'spell' ? mods.spellCritBonus + mods.spellInheritsGunCritFrac * (mods.spellInheritsGunCritFrac > 0 ? gunCrit(attacker, mods) : 0)
      : type === 'melee' ? ((run?.chain ?? 0) > 0 ? mods.weaponChainCritBonus : 0) : 0;
    out.crit = (type !== 'melee' && !!run && spend(run, 'sureCrit', ctx.now)) || roll(ctx.now, attacker.id * 4096 + target.id, 31, chance);
  }
  return out;
}

const cqc = (e: Entity, info: HitInfo): boolean => !info.projectile && (info.heavy || !!gunDef(e.progress!.equipment.staff));

/** How much longer the stagger of a poise this blow broke lasts (CQC Specialist). */
export function staggerMult(attacker: Entity, info: HitInfo): number {
  const mods = attacker.progress?.class === 'soldier' && weaponType(info) === 'melee' ? classMods(attacker) : null;
  return mods && cqc(attacker, info) ? mods.poiseDmgMult : 1;
}

/** The share of a blow's damage a player's class takes off it. */
export function classResist(e: Entity, now: number): number {
  const run = e.combat?.perk;
  if (!run || !e.progress) return 0;
  const mods = classMods(e, { slidingOrDashing: now - (run.movingAt ?? -9) <= 1 })!;
  return Math.min(0.9, mods.damageResist + (now < (run.resistUntil ?? 0) ? mods.meleeKillDamageResist : 0));
}

/** A player's own blow landed: mana back, statuses refreshed, stacks, and what a kill sets off. */
export function classLanded(ctx: CombatCtx, attacker: Entity, target: Entity, info: HitInfo, killed: boolean): void {
  const type = weaponType(info);
  const mods = type ? classMods(attacker) : null;
  const c = attacker.combat;
  const v = attacker.vitals;
  if (!mods || !c || !v) return;
  if (mods.classId === 'pepe') chain(ctx, attacker, type!, mods, killed ? target.id : null);
  const mana = type === 'gun' ? mods.gunHitManaFrac * GUN_HIT_MANA : type === 'melee' ? mods.meleeHitManaFrac * v.manaMax : 0;
  if (mana > 0) v.mana = Math.min(v.manaMax, v.mana + mana);
  if (type === 'gun') {
    if (mods.gunHitTriggersWeave) c.lastHitTick = ctx.now;
    if (mods.gunHitRefreshesStatuses && target.statuses) refresh(target);
  }
  if (type === 'melee') {
    if (info.move === 'guardCounter' && mods.riposteEmpowerMult > 1) rush(attacker, mods);
    if (killed && mods.meleeKillDamageResist > 0) perkRun(attacker).resistUntil = ctx.now + PERK.resistTicks;
    if (killed && mods.meleeKillReloadsGun) {
      const run = perkRun(attacker);
      run.refill = 1;
      run.bayonet = mods.bayonetBoostShots;
    }
  }
}

/** Arcane Conduit gives back `gunHitManaFrac` of this for every round that lands. */
const GUN_HIT_MANA = 20;

/** Runic Rounds: whatever is on the target runs its whole length again. */
function refresh(target: Entity): void {
  const st = target.statuses!;
  if (st.burn) st.burn.ticks = Math.max(st.burn.ticks, STATUS.burn.ticks);
  if (st.chill) st.chill.ticks = Math.max(st.chill.ticks, STATUS.chill.ticks);
  if (st.shock) st.shock.ticks = Math.max(st.shock.ticks, STATUS.shock.ticks);
}

/** Pepe's weapon types in a row: Chaos Freestyle, and the Freestyle Finisher on a kill. */
function chain(ctx: CombatCtx, e: Entity, type: WeaponType, mods: ClassCombatModifiers, killed: EntityId | null): void {
  const run = perkRun(e);
  const changed = run.lastType !== undefined && run.lastType !== type;
  if (changed && ctx.now - run.lastTypeAt! <= PERK.chainTicks) run.chain = PERK.chainTicks;
  if (changed && killed !== null && mods.freestyleFinisherBurst) (run.finished ??= []).push(killed);
  run.lastType = type;
  run.lastTypeAt = ctx.now;
}

/** The status a spell of this player adds to what it hits: Wild Surge's, or the gun in hand's (Ordnance Caster). */
export function spellStatus(ctx: CombatCtx, attacker: Entity, target: Entity, info: HitInfo): StatusId | null {
  if (weaponType(info) !== 'spell') return null;
  const surge = attacker.combat?.perk?.surge;
  if (surge && surge.spell === info.move && ctx.now < surge.until) return surge.status;
  const gun = attacker.progress?.class === 'soldier' ? gunDef(attacker.progress.equipment.staff) : undefined;
  if (!gun?.element) return null;
  const mods = classMods(attacker)!;
  if (!mods.spellInheritsGunElement || !roll(ctx.now, attacker.id * 4096 + target.id, 32, mods.spellInheritsGunCritFrac * gun.base.elementChance)) return null;
  return gun.element === 'fire' ? 'burn' : gun.element === 'shock' ? 'shock' : 'chill';
}

/** Wacky Overdrive: a gun's critical leaves a random status, unless the gun is a legendary. */
export function critStatus(ctx: CombatCtx, attacker: Entity, target: Entity, info: HitInfo): StatusId | null {
  if (!info.gun || !info.crit || attacker.progress?.class !== 'pepe') return null;
  if (!classMods(attacker)!.nonLegendaryCritMiniProc || gunDef(attacker.progress.equipment.staff)?.rarity === 'legendary') return null;
  return randomStatus(ctx.now, target.id);
}

function randomStatus(now: number, id: number): StatusId {
  return roll(now, id, 33, 1 / 3) ? 'burn' : roll(now, id, 34, 1 / 2) ? 'shock' : 'chill';
}

const heal = (e: Entity, frac: number): void => {
  const v = e.vitals!;
  v.hp = Math.min(v.hpMax, v.hp + v.hpMax * frac);
};

/** Riposte Rush: a parry or a guard counter heals and empowers the next attack. */
function rush(e: Entity, mods: ClassCombatModifiers): void {
  heal(e, mods.parryHealFrac);
  perkRun(e).empowered = true;
}

/** A player parried a blow. */
export function classParry(e: Entity): void {
  const mods = classMods(e);
  if (!mods) return;
  if (mods.riposteEmpowerMult > 1) rush(e, mods);
  else if (mods.parryHealFrac > 0) heal(e, mods.parryHealFrac);
  if (mods.evasiveCounterGuaranteesCrit) perkRun(e).sureCrit = true;
  if (mods.parryTriggersShockwave) perkRun(e).shockwave = true;
}

/** A player dodged at the last moment (Evasive Counter). */
export function classPerfectDodge(e: Entity): void {
  const mods = classMods(e);
  if (!mods?.evasiveCounterGuaranteesCrit) return;
  heal(e, mods.parryHealFrac);
  perkRun(e).sureCrit = true;
}

/** Can a blow knock this player out of what they are doing? */
export function classArmor(e: Entity, now: number): boolean {
  const a: Action | null = e.combat?.action ?? null;
  const run = e.combat?.perk;
  if (now < (run?.wardUntil ?? 0) || now - (run?.gunBusyAt ?? -9) <= 1) return true;
  if (a?.kind !== 'attack' && a?.kind !== 'plunge') return false;
  const mods = classMods(e);
  if (!mods?.uninterruptibleHeavy) return false;
  if (a.kind === 'plunge' || mods.classId === 'soldier') return true;
  return a.charging || a.charged || PLAYER_MOVES[a.move as PlayerMoveId]?.mv >= 2;
}

/** The share of a flinch or a guard break a player's class keeps: Vanguard Poise, while swinging or blocking. */
export const staggerTaken = (e: Entity, a: Action | null): number =>
  a?.kind === 'attack' || a?.kind === 'plunge' || a?.kind === 'block' ? 1 - (classMods(e)?.swingStaggerReduction ?? 0) : 1;

/** A spell leaves the hand: what the class adds to the cast itself. */
export function classCast(ctx: CombatCtx, e: Entity, id: SpellId, woven: boolean): void {
  const mods = classMods(e);
  if (!mods) return;
  const cd = e.combat!.cooldowns;
  if (woven && mods.weaveCooldownTrimTicks > 0) {
    for (const k of Object.keys(cd) as SpellId[]) if (k !== id) cd[k] = Math.max(0, cd[k]! - mods.weaveCooldownTrimTicks);
  }
  if (mods.castRefillsMagFrac > 0) perkRun(e).refill = mods.castRefillsMagFrac;
  if (PROTECTION_SPELLS.includes(id)) {
    if (mods.protectionGrantsShield) {
      const hp = e.vitals!.hpMax * PERK.shieldFrac;
      if (hp > (e.petalWard?.hp ?? 0)) e.petalWard = { hp, ticks: PERK.shieldTicks };
    }
    if (mods.protectionGrantsSuperArmor) perkRun(e).wardUntil = ctx.now + PERK.wardTicks;
  }
}

/** Is the next cast Wild Surge's free one? */
export function surging(e: Entity): boolean {
  const n = classMods(e)?.wildSurgeEveryN ?? 0;
  return n > 0 && ((e.combat?.perk?.casts ?? 0) + 1) % n === 0;
}

/** Count a cast that was just paid for; the free one marks its spell with a random status. */
export function countCast(ctx: CombatCtx, e: Entity, id: SpellId): void {
  if (!classMods(e)?.wildSurgeEveryN) return;
  const free = surging(e);
  const run = perkRun(e);
  run.casts = (run.casts ?? 0) + 1;
  if (free) run.surge = { spell: id, status: randomStatus(ctx.now, e.id), until: ctx.now + PERK.chainTicks };
}

/** War-Cast: a spell started just after a melee hit or a block carries more poise damage, and a shove as it leaves. */
export function warCast(ctx: CombatCtx, e: Entity, id: SpellId): void {
  const c = e.combat!;
  if (c.perk) delete c.perk.war;
  if (ctx.now - Math.max(c.lastHitTick, c.perk?.blockedAt ?? -999) > PERK.warCastWindow || !classMods(e)?.warCastBonusPoise) return;
  perkRun(e).war = { spell: id, until: ctx.now + PERK.chainTicks };
}

/** An elemental round took hold: Archmage's Ward sends a small Arcane Bolt after it. */
export function elementalProc(e: Entity, target: Entity): void {
  if (classMods(e)?.elementalProcEchoesBolt) (perkRun(e).echo ??= []).push(target.id);
}

/** Count down what runs on a clock. */
export function tickPerks(e: Entity): void {
  const run = e.combat?.perk;
  if (run?.chain && --run.chain <= 0) delete run.chain;
}
