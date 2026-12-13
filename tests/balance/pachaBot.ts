import { CLASSES, type ClassId } from '../../src/content/classes';
import { ELEMENT_MULT, elementAffinity, enemyElement, moveElement } from '../../src/content/elements';
import { AFFINITY_MULT, ENEMIES, type EnemyDef, type RuneAnswer } from '../../src/content/enemies';
import { ITEMS } from '../../src/content/items';
import { MASTERY_XP, PACHA_MASTERY_MULT } from '../../src/content/mastery';
import { BRANCHES, SKILL_MAX_RANK, noSkills, pointsForLevel, xpForLevel, type SkillId, type SkillRanks } from '../../src/content/progression';
import { SANDBOX, type LevelDef } from '../../src/content/sandbox';
import { SPELLS, WOVEN, type SpellId } from '../../src/content/spells';
import { BTN, idleInput, type InputCommand } from '../../src/sim/commands';
import { hurtChest } from '../../src/sim/combat/geometry';
import { currentRune } from '../../src/sim/combat/sigils';
import { spellCost } from '../../src/sim/combat/spells';
import type { Entity } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';
import { affixXp } from '../../src/sim/systems/affixes';
import { spellKill } from '../../src/sim/systems/mastery';
import { grantXp, recompute } from '../../src/sim/systems/rpg';

/**
 * The Pacha balance bot (implementation plan §8 Q1). `bot.ts` is the slice's bot: it melees
 * everything that isn't physical-resistant, which in Pacha (every creature warded) would be a staff
 * doing a tenth. This one plays the way a player who has read §6.3 does, by commands only and
 * deterministically:
 *
 * - **Kit.** A class, a level, a Magic Mastery rank and a weapon. Skill points go where that class
 *   puts them (`BUILDS`); Mastery's extra points go on the Magic branch first, as the sim spends them.
 *   The loadout is picked for the fight from what the kit knows, as a player does at a shrine.
 * - **Casting.** Against a warded (or physical-resistant) foe it casts the best ready spell in its
 *   loadout for the target (the element chart and the status profile), then Arcane Bolt as the filler,
 *   from 6–10 m. A gun in Pacha is the filler's trigger (combat/pachaGunfire.ts).
 * - **Weaving for mana.** Short of mana it closes in and lands light hits (4 mana each, warded or
 *   not), then casts woven: the loop the lessons teach.
 * - **Runes.** Against a Rank Construct it reads the rune (sim/combat/sigils.ts) and gives that answer.
 * - **Everywhere else** (the regions today) it melees with a staff or holds the trigger with a gun,
 *   and weaves its spells in as the slice's bot does.
 *
 * It dodges a blow or a circle about to land and drinks a tonic when low, as `bot.ts` does.
 */

/** A flat floor inside Pacha (zoneAt says 'pacha' there), and the sandbox yard for the regions. */
export const PACHA_AT = { x: 5500, y: 0, z: 300 } as const;
const LEVEL: LevelDef = {
  ...SANDBOX,
  enemies: [],
  edge: undefined,
  shapes: [{ kind: 'box', pos: [PACHA_AT.x, -0.5, PACHA_AT.z], half: [120, 0.5, 120] }],
};

/** Where each class puts its skill points, in order, each up to rank 10. Mastery points go on Magic first. */
export const BUILDS: Record<ClassId, readonly SkillId[]> = {
  wizard: ['spellPower', 'focus', 'protection', 'defense', 'stamina', 'attack', 'marksmanship', 'handling', 'logistics'],
  soldier: ['marksmanship', 'handling', 'defense', 'logistics', 'spellPower', 'focus', 'stamina', 'attack', 'protection'],
  pepe_warrior: ['attack', 'defense', 'stamina', 'spellPower', 'focus', 'protection', 'marksmanship', 'handling', 'logistics'],
  pepe: ['spellPower', 'marksmanship', 'defense', 'focus', 'attack', 'handling', 'stamina', 'protection', 'logistics'],
};

export interface Kit {
  cls: ClassId;
  level: number;
  /** Magic Mastery rank, 1 (none) to 10. */
  mastery: number;
  /** The item in the weapon slot: a staff, or a gun for the gun classes. */
  weapon: string;
  spells: readonly SpellId[];
}

/** The base game's four powers, which every class knows by level 20 on the main path. */
export const BASE_SPELLS: readonly SpellId[] = ['bolt', 'blast', 'frostNova', 'chainZap'];
/** Pacha's eight, by the Mastery rank their tome opens at (content/packs/pacha/shop.ts). */
export const PACHA_SPELLS_BY_RANK: readonly [SpellId, number][] = [
  ['iceLance', 2], ['emberfall', 3], ['thunderclap', 3], ['moonstep', 4], ['petalWard', 5], ['arcaneOrb', 6], ['moteFamiliar', 7], ['starfall', 9],
];
export const spellsAtRank = (rank: number): SpellId[] => [...BASE_SPELLS, ...PACHA_SPELLS_BY_RANK.filter(([, r]) => r <= rank).map(([s]) => s)];

/** The skill ranks a kit's points buy: Mastery's on the Magic branch first, then the class's build. */
export function skillsFor(cls: ClassId, level: number, mastery: number): SkillRanks {
  const s = noSkills();
  let magic = mastery - 1;
  for (const k of BRANCHES.magic.skills) {
    const n = Math.min(SKILL_MAX_RANK - s[k], magic);
    s[k] += n;
    magic -= n;
  }
  let pts = pointsForLevel(level);
  for (const k of BUILDS[cls]) {
    const n = Math.min(SKILL_MAX_RANK - s[k], pts);
    s[k] += n;
    pts -= n;
  }
  return s;
}

const isGun = (item: string): boolean => !!ITEMS[item]?.gun;

/** What a spell does to one target in one cast, in MVs, before the element chart and status profile. */
function castMv(s: SpellId, foes: number): number {
  const d = SPELLS[s];
  const e = d.effect;
  if (e?.kind === 'rain') return (e.ticks / e.every) * d.mv;
  // An orb drifts past: it pulses on a foe for about half its flight.
  if (e?.kind === 'orb') return ((e.range / e.speed) * 60 * 0.5 / e.every) * d.mv;
  if (e?.kind === 'familiar') return (e.ticks / e.every) * d.mv;
  if (d.chain) return d.mv * (1 + Math.min(foes - 1, d.chain.jumps) * d.chain.falloff);
  if (d.projectile?.pierce) return d.mv * Math.min(foes, 1 + d.projectile.pierce) ** 0.5;
  // Burn ticks after a hit: about another half.
  return d.mv * (d.status?.id === 'burn' ? 1.5 : 1);
}

/** How well a spell lands on this foe: the element chart, then its status profile. */
function spellMult(s: SpellId, def: EnemyDef): number {
  const d = SPELLS[s];
  const el = ELEMENT_MULT[elementAffinity(moveElement(s), enemyElement(def.id))];
  const st = d.status ? def.profile.status[d.status.id] : 'normal';
  const stm = st === 'weak' ? 1.3 : st === 'resist' ? 0.8 : st === 'immune' ? 0.7 : 1;
  return el * stm * AFFINITY_MULT[def.profile.damage.arcane === 'immune' ? 'normal' : def.profile.damage.arcane];
}

const DAMAGE: ReadonlySet<SpellId> = new Set(Object.values(SPELLS).filter((d) => d.mv > 0).map((d) => d.id));

/** The four spells a player who reads the foe slots for it: the filler (Bolt) if the trigger isn't it, then the best. */
export function pickLoadout(kit: Kit, defs: readonly string[], inPacha: boolean): (SpellId | null)[] {
  const main = ENEMIES[defs.reduce((a, b) => (ENEMIES[b].hp > ENEMIES[a].hp ? b : a))];
  const runes = main.runes;
  const gunBolt = inPacha && isGun(kit.weapon);
  const out: SpellId[] = gunBolt || !kit.spells.includes('bolt') ? [] : ['bolt'];
  if (runes) {
    // One answer for each element the rune asks for, cheapest cooldown first.
    const want = [...new Set(runes.runes)].filter((r): r is Exclude<RuneAnswer, 'woven' | 'heavy'> => r !== 'woven' && r !== 'heavy');
    for (const el of want) {
      if (el === 'arcane' && (out.includes('bolt') || gunBolt)) continue;
      const pick = kit.spells.filter((s) => DAMAGE.has(s) && moveElement(s) === el && !out.includes(s)).sort((a, b) => SPELLS[a].cooldown - SPELLS[b].cooldown)[0];
      if (pick && out.length < 4) out.push(pick);
    }
  }
  const value = (s: SpellId) => (castMv(s, defs.length) * spellMult(s, main)) / Math.max(SPELLS[s].cooldown, 60) ** 0.5;
  for (const s of kit.spells.filter((x) => DAMAGE.has(x) && x !== 'bolt' && !out.includes(x)).sort((a, b) => value(b) - value(a))) {
    if (out.length >= 4) break;
    out.push(s);
  }
  while (out.length < 4) out.push(null as never);
  return out;
}

function xpNeeded(level: number): number {
  return xpForLevel(level);
}

export interface PachaFight {
  w: SimWorld;
  p: Entity;
  defs: string[];
  inPacha: boolean;
}

/** A flat floor with the kit's player at its centre, `defs` placed 10 m north as a camp. */
/**
 * `summons`: defs that come back on their own respawn timer while the fight lasts, as a summoned
 * placement does (SimWorld `syncSummons`; the Unsung's Nightmare Sprouts). The rest stay down, a camp.
 */
export async function pachaArena(seed: number, kit: Kit, defs: string[], where: 'pacha' | 'yard' = 'pacha', summons: readonly string[] = []): Promise<PachaFight> {
  await initPhysics();
  const at = where === 'pacha' ? PACHA_AT : { x: 0, y: 0, z: 0 };
  const w = new SimWorld(LEVEL, seed);
  const p = w.spawnPlayer(0, { ...at }, 0, kit.cls);
  const prog = p.progress!;
  if (kit.level > 1) {
    grantXp({ now: 0, entities: w.entities, events: [], world: w.world, rng: w.rng.stream('loot'), spawnPickup: () => {} }, p, xpNeeded(kit.level));
  }
  prog.skills = skillsFor(kit.cls, kit.level, kit.mastery);
  prog.points = 0;
  prog.mastery = { rank: kit.mastery, xp: MASTERY_XP[kit.mastery - 1], points: 0 };
  prog.inventory[kit.weapon] = 1;
  prog.equipment.staff = kit.weapon;
  prog.weapons = [kit.weapon, null, null, null];
  prog.spells = [...kit.spells];
  prog.attuned = [...kit.spells];
  prog.loadout = pickLoadout(kit, defs, where === 'pacha');
  recompute(p);
  p.vitals!.hp = p.vitals!.hpMax;
  p.vitals!.mana = p.vitals!.manaMax;
  p.vitals!.stamina = p.vitals!.staminaMax;
  prog.tonics.charges = prog.tonics.max;
  defs.forEach((d, i) => {
    const a = (i / defs.length) * Math.PI * 2;
    const r = defs.length > 1 ? 3 : 0;
    const e = w.spawnEnemy(d, { x: at.x + Math.sin(a) * r, y: 0, z: at.z + 10 + Math.cos(a) * r }, Math.PI);
    if (!summons.includes(d)) e.brain!.camp = 'arena';
  });
  return { w, p, defs, inPacha: where === 'pacha' };
}

export interface PachaResult {
  won: boolean;
  died: boolean;
  seconds: number;
  hpLeft: number;
  /** Damage the player dealt to enemies. */
  damage: number;
  /** Damage per second over the fight. */
  dps: number;
  /** Mastery XP the kills paid (×3 in Pacha), counted from the deaths whatever the rank cap. */
  masteryXp: number;
  /** Kill XP. */
  xp: number;
  tonics: number;
}

const yaw = (a: Entity, b: Entity) => Math.atan2(b.tf.pos.x - a.tf.pos.x, b.tf.pos.z - a.tf.pos.z);
const dist = (a: Entity, b: Entity) => Math.hypot(b.tf.pos.x - a.tf.pos.x, b.tf.pos.z - a.tf.pos.z);
const alive = (e: Entity) => e.combat?.action?.kind !== 'dead';
const SPELL_BTN = [BTN.spell1, BTN.spell2, BTN.spell3, BTN.spell4] as const;

/** The spells that answer a rune, by its element. */
const answersRune = (s: SpellId, r: RuneAnswer): boolean => moveElement(s) === r;

/** Fight until every enemy (adds included) is down, the player dies, or `limitSec` of sim time passes. */
export function pachaFight(f: PachaFight, limitSec = 240, opts: { focus?: boolean; noShotDodge?: boolean } = {}): PachaResult {
  const { w, p, inPacha } = f;
  // `focus`: the first foe is the fight (the Unsung); the rest are summons that come back while it
  // stands (trials.ts), so the fight is won when it falls and the bot aims at it alone.
  const boss = opts.focus ? w.entities.find((e) => e.brain && e.kind !== 'player') : undefined;
  const limit = limitSec * 60;
  const prog = p.progress!;
  const gun = isGun(prog.equipment.staff);
  const tonic0 = prog.tonics.charges;
  let lastDodge = -999;
  let lastMelee = -999;
  let familiarUntil = -1;
  let weaving = false;
  let damage = 0;
  let masteryXp = 0;
  let xp = 0;
  // Damage dealt is what the enemies lost (Burn ticks and adds included).
  const lost = () => w.entities.filter((e) => e.brain && e.kind !== 'player' && e.vitals).reduce((n, e) => n + e.vitals!.hpMax - Math.max(0, e.vitals!.hp), 0);
  const done = (won: boolean, died: boolean, t: number): PachaResult => (damage = lost(), {
    won, died, seconds: t / 60, hpLeft: died ? 0 : p.vitals!.hp, damage, dps: damage / Math.max(1, t / 60), masteryXp, xp, tonics: tonic0 - prog.tonics.charges,
  });
  for (let t = 0; t < limit; t++) {
    if (!alive(p)) return done(false, true, t);
    const living = w.entities.filter((e) => e.brain && e.kind !== 'player' && alive(e) && !e.brain.held);
    if (!living.length || (boss && !alive(boss))) return done(true, false, t);
    const nearest = living.reduce((a, b) => (dist(p, a) <= dist(p, b) ? a : b));
    // Focused on a boss, it still swats a summon that's on top of it.
    const target = boss && dist(p, nearest) - nearest.body!.radius > 3.5 ? boss : nearest;
    const def = ENEMIES[target.brain!.def];
    const c: InputCommand = idleInput(yaw(p, target));
    // A gun aims as a player does, the crosshair on the target's chest (gunAim.ts), not level with the muzzle.
    if (gun) {
      const eye = { x: p.tf.pos.x, y: p.tf.pos.y + 1.6, z: p.tf.pos.z };
      const at = hurtChest(target);
      const len = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) || 1;
      c.aim = { from: eye, dir: { x: (at.x - eye.x) / len, y: (at.y - eye.y) / len, z: (at.z - eye.z) / len } };
    }
    const press = (b: number) => {
      c.pressed |= b;
      c.held |= b;
    };
    if (p.combat!.lock !== target.id) {
      if (p.combat!.lock !== null) press(BTN.lock);
      else if (t % 2 === 0) press(BTN.lock);
    }
    const d = dist(p, target) - target.body!.radius;
    const v = p.vitals!;
    const cd = (s: SpellId) => p.combat!.cooldowns?.[s] ?? 0;
    const woven = w.now - p.combat!.lastHitTick <= WOVEN.window;
    const can = (s: SpellId) => cd(s) <= 0 && v.mana >= spellCost(p, s, woven);
    const slots = prog.loadout;
    const lock = def.runes;
    // A warded or resistant body wants spells; anything else is a staff's or a gun's.
    // The Wizard Sproto plays a caster everywhere; the others swing or shoot outside Pacha.
    const caster = inPacha || !!lock || !prog.class || def.profile.damage.physical === 'resist' || def.profile.damage.physical === 'warded';
    const meleeBtn = gun ? BTN.melee : BTN.light;
    const gunBolt = inPacha && gun;
    const fillerReady = gunBolt ? cd('bolt') <= 0 && v.mana >= spellCost(p, 'bolt', woven) : slots.includes('bolt') && can('bolt');

    // Dodge a blow or a circle about to land.
    let busy = false;
    if (t - lastDodge > 40) {
      for (const e of living) {
        const a = e.combat!.action;
        if (a?.kind !== 'attack') continue;
        const m = ENEMIES[e.brain!.def].moves.find((x) => x.id === a.move);
        if (!m || m.projectile) continue;
        const near = m.area ? true : dist(p, e) - e.body!.radius < m.range + 1;
        if (near && a.t >= m.windup - 7 && a.t < m.windup) {
          c.move = { x: 1, y: -0.3 };
          press(BTN.dodge);
          lastDodge = t;
          busy = true;
          break;
        }
      }
      // A shot about to land: roll through it (its i-frames), as a player watching it come does.
      if (!busy && !opts.noShotDodge) {
        for (const e of w.entities) {
          const pr = e.projectile;
          if (!pr || pr.team === 'player' || pr.reflected) continue;
          const dx = p.tf.pos.x - e.tf.pos.x;
          const dz = p.tf.pos.z - e.tf.pos.z;
          if (Math.hypot(dx, dz) > 2.5 + pr.radius || dx * e.tf.vel.x + dz * e.tf.vel.z <= 0) continue;
          c.move = { x: 1, y: 0 };
          press(BTN.dodge);
          lastDodge = t;
          busy = true;
          break;
        }
      }
    }
    if (!busy && v.hp < v.hpMax * 0.35 && prog.tonics.charges > 0 && !p.combat!.action) {
      press(BTN.potion);
      busy = true;
    }

    let want = 1.2;
    if (!busy) {
      if (lock) {
        // Read the rune and give its answer.
        const i = currentRune(target, w.now);
        const answers: RuneAnswer[] = i >= 0 ? [lock.runes[i]] : lock.runes.filter((_, k) => k !== target.brain!.rune);
        let acted = false;
        for (const r of answers) {
          if (r === 'heavy') {
            want = 1.2;
            if (d <= 1.6 && !p.combat!.action) press(BTN.heavy);
            acted = true;
            break;
          }
          if (r === 'woven') {
            want = 1.2;
            if (woven) {
              const s = slots.findIndex((x) => x && DAMAGE.has(x) && can(x));
              if (s >= 0) press(SPELL_BTN[s]);
              else if (gunBolt && fillerReady) press(BTN.light);
            } else if (d <= 1.6 && t - lastMelee >= 12) {
              press(meleeBtn);
              lastMelee = t;
            }
            acted = true;
            break;
          }
          const s = slots.findIndex((x) => x && answersRune(x, r) && can(x));
          if (s >= 0) {
            want = 3;
            press(SPELL_BTN[s]);
            acted = true;
            break;
          }
          if (r === 'arcane' && gunBolt && fillerReady) {
            press(BTN.light);
            acted = true;
            break;
          }
        }
        // Nothing to answer with yet: light hits for mana while the cooldowns run.
        if (!acted && d <= 1.6 && t - lastMelee >= 12 && v.mana < v.manaMax * 0.9) {
          press(meleeBtn);
          lastMelee = t;
        }
      } else if (caster) {
        // Out of mana: close in and weave light hits until there's enough for a proper spell again.
        if (v.mana < Math.max(18, spellCost(p, 'bolt', false) * 2)) weaving = true;
        else if (v.mana >= Math.min(v.manaMax * 0.6, 60)) weaving = false;
        const foes = living.filter((e) => dist(p, e) < 9).length;
        let best = -1;
        let bestV = 0;
        for (let s = 0; s < 4; s++) {
          const id = slots[s];
          if (!id || id === 'bolt' || !DAMAGE.has(id) || !can(id)) continue;
          const sd = SPELLS[id];
          if (sd.nova && d > sd.nova.radius - 0.6) continue;
          if (sd.effect?.kind === 'familiar' && w.now < familiarUntil) continue;
          const reach = sd.effect && 'range' in sd.effect ? sd.effect.range : sd.projectile?.range ?? sd.chain?.range ?? 30;
          if (d > reach) continue;
          const val = castMv(id, foes) * spellMult(id, def);
          if (val > bestV) {
            bestV = val;
            best = s;
          }
        }
        const free = !p.combat!.action || p.combat!.action.kind === 'block';
        if (weaving && best < 0) {
          want = 1.2;
          if (woven && fillerReady && free) {
            if (gunBolt) press(BTN.light);
            else press(SPELL_BTN[slots.indexOf('bolt')]);
          } else if (d <= 1.6 && t - lastMelee >= 9) {
            press(meleeBtn);
            lastMelee = t;
          }
        } else {
          want = novaWanted(slots, best) ? 3 : 8;
          if (best >= 0) {
            press(SPELL_BTN[best]);
            if (SPELLS[slots[best]!].effect?.kind === 'familiar') familiarUntil = w.now + 1260;
          } else if (fillerReady && free) {
            if (gunBolt) press(BTN.light);
            else press(SPELL_BTN[slots.indexOf('bolt')]);
          }
        }
        if (!novaWanted(slots, best) && !weaving && d < 5) c.move = { x: 0, y: -1 };
      } else {
        // The regions: the staff, or the trigger, with spells woven in where a status is weak.
        want = gun ? 8 : 1.2;
        const st = def.profile.status;
        const prefer = slots.findIndex((x) => x && x !== 'bolt' && can(x) && SPELLS[x].status && st[SPELLS[x].status!.id] === 'weak' && !SPELLS[x].nova);
        if (prefer >= 0 && (woven || gun)) press(SPELL_BTN[prefer]);
        else if (gun) {
          press(BTN.light);
          const rt = w.gunRuntime(0)?.runtime;
          if (rt && rt.mag <= 0 && rt.reloadTicks <= 0) press(BTN.reload);
        } else if (d <= 1.6 && t - lastMelee >= 9) {
          press(BTN.light);
          lastMelee = t;
        }
      }
      if (d > want && !(c.move.x || c.move.y)) c.move = { x: 0, y: 1 };
    }

    w.tick(new Map([[0, c]]));
    const ev: SimEvent[] = w.events;
    for (let i = 0; i < ev.length; i++) {
      const e = ev[i];
      if (e.type === 'death' && e.killer === p.id) {
        const dead = w.entities.find((x) => x.id === e.entity);
        const dd = dead?.brain ? ENEMIES[dead.brain.def] : undefined;
        if (!dd || !dead) continue;
        const k = Math.round(dd.xp * affixXp(dead));
        xp += k;
        if (spellKill(ev, i)) masteryXp += k * (inPacha ? PACHA_MASTERY_MULT : 1);
      }
    }
  }
  return done(false, false, limit);
}

const novaWanted = (slots: readonly (SpellId | null)[], best: number): boolean => best >= 0 && !!SPELLS[slots[best]!]?.nova;

/** The class's own weapon when it walks into Pacha, and at Mastery 10 (§6.9's Heartwood Staff for the staff classes). */
export function weaponFor(cls: ClassId, mastery: number): string {
  // (The Heartwood Staff is the Unsung's reward, so a rank-6 player meets the Unsung without it.)
  if (CLASSES[cls].weapon === 'gun') return 'gun_raygun';
  if (cls === 'pepe_warrior') return mastery >= 6 ? 'itm_staff_heartwood' : 'staff_fighters_might';
  return mastery >= 6 ? 'itm_staff_heartwood' : 'staff_moonward';
}

export const kitFor = (cls: ClassId, level: number, mastery: number, weapon = weaponFor(cls, mastery)): Kit => ({
  cls, level, mastery, weapon, spells: spellsAtRank(mastery),
});
