import { describe, expect, it } from 'vitest';
import { PLAYER_STATS } from '../../src/content/combat';
import type { ClassId } from '../../src/content/classes';
import { computeGunStats } from '../../src/content/guns';
import { noSkills, type SkillRanks } from '../../src/content/progression';
import { SANDBOX, type LevelDef } from '../../src/content/sandbox';
import { SPELLS } from '../../src/content/spells';
import { PERK, classCast, classResist, countCast } from '../../src/sim/combat/classPerks';
import { resolveHit, type HitInfo } from '../../src/sim/combat/hits';
import type { InputCommand, UiAction } from '../../src/sim/commands';
import { spellCost, startCast } from '../../src/sim/combat/spells';
import { applyStatus } from '../../src/sim/combat/statuses';
import type { Entity } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import type { SimWorld } from '../../src/sim/SimWorld';
import { recompute } from '../../src/sim/systems/rpg';
import { BTN, cmd, combatWorld } from './combatHelpers';
import { ctxOf } from './m1bHelpers';

/** Every class passive, signature skill and milestone perk does what the Skills menu says (QA SIM-01, SIM-10). */

const YARD: LevelDef = { ...SANDBOX, enemies: [], shapes: [] };

interface Bench {
  w: SimWorld;
  p: Entity;
  foe: (def?: string, z?: number) => Entity;
  tick: (o?: Parameters<typeof cmd>[0], x?: { ui?: UiAction[]; aim?: InputCommand['aim'] }) => SimEvent[];
  hit: (t: Entity, o?: Partial<HitInfo>) => number;
}

async function bench(cls: ClassId, skills: Partial<SkillRanks> = {}, gun?: string): Promise<Bench> {
  const { w } = await combatWorld({ level: YARD });
  const p = w.spawnPlayer(1, { x: -10, y: 0, z: 0 }, 0, cls);
  p.progress!.skills = { ...noSkills(), ...skills };
  if (gun) {
    p.progress!.inventory[gun] = 1;
    p.progress!.equipment.staff = gun;
    p.progress!.weapons = [gun, null, null, null];
    p.progress!.activeWeaponSlot = 0;
  }
  recompute(p);
  const tick: Bench['tick'] = (o = {}, x = {}) => {
    const c = cmd(o);
    if (x.aim) c.aim = x.aim;
    if (x.ui) c.ui = x.ui;
    w.tick(new Map([[1, c]]));
    return [...w.events];
  };
  tick();
  const hit: Bench['hit'] = (t, o = {}) => {
    const hp = t.vitals!.hp;
    resolveHit(ctxOf(w), p, t, {
      move: 'light1', base: 40, kind: 'physical', poise: 10, hitstun: 10, knockdown: false, pushback: 0, hitstop: 0, unblockable: true,
      heavy: false, crit: false, mana: 0, from: { ...p.tf.pos }, projectile: false, melee: true, ...o,
    });
    return hp - t.vitals!.hp;
  };
  const foe: Bench['foe'] = (def = 'dummy_passive', z = 2) => {
    const e = w.spawnEnemy(def, { x: -10, y: 0, z }, Math.PI);
    e.combat!.level = p.combat!.level;
    e.combat!.defense = { physical: 0, arcane: 0 };
    return e;
  };
  return { w, p, foe, tick, hit };
}
const GUN = { move: 'gun_shot', melee: false, projectile: true, gun: true } as const;
const BOLT = { move: 'bolt', melee: false, projectile: true, kind: 'arcane' } as const;
/** An enemy's blow on the player. */
const blow = (b: Bench, foe: Entity, o: Partial<HitInfo> = {}) => {
  const hp = b.p.vitals!.hp;
  const out = resolveHit(ctxOf(b.w), foe, b.p, {
    move: 'x', base: 20, kind: 'physical', poise: 10, hitstun: 18, knockdown: false, pushback: 0, hitstop: 0, unblockable: false,
    heavy: false, crit: false, mana: 0, from: { ...foe.tf.pos }, projectile: false, ...o,
  });
  return { out, lost: hp - b.p.vitals!.hp };
};
const parry = (b: Bench, foe: Entity) => {
  b.p.tf.yaw = 0;
  b.p.combat!.action = { kind: 'block', t: 0, parryTicks: 9 };
  return blow(b, foe).out;
};
const act = (b: Bench): string | undefined => b.p.combat!.action?.kind;
const swing = (move = 'light1') => ({ kind: 'attack', move, t: 5, clipT: 0, charge: 0, charging: false, charged: false, hit: [], lunge: 0, lungeDir: { x: 0, z: 1 } }) as never;

describe('Wizard', () => {
  it('Arcane Conduit: spells cost 10% less, and a round that lands gives mana back (SIM-10)', async () => {
    const b = await bench('wizard');
    expect(spellCost(b.p, 'blast', false)).toBeCloseTo(SPELLS.blast.cost * 0.9, 9);
    b.p.vitals!.mana = 10;
    b.hit(b.foe(), GUN);
    expect(b.p.vitals!.mana).toBeCloseTo(10.4, 9);
  });

  it('Arcane Surge: 6% spell crit a rank, and stronger statuses', async () => {
    const b = await bench('wizard', { protection: 5 });
    const foe = b.foe();
    let crits = 0;
    for (let i = 0; i < 400; i++) {
      (b.w as unknown as { now: number }).now++;
      foe.vitals!.hp = foe.vitals!.hpMax;
      if (b.hit(foe, BOLT) > 45) crits++;
    }
    expect(crits / 400).toBeGreaterThan(0.22);
    expect(crits / 400).toBeLessThan(0.38);
    applyStatus(ctxOf(b.w), foe, 'burn', 1, b.p.id);
    const strong = foe.statuses!.burn!.perTick;
    b.p.progress!.skills.protection = 0;
    applyStatus(ctxOf(b.w), foe, 'burn', 1, b.p.id);
    expect(strong / foe.statuses!.burn!.perTick).toBeCloseTo(1.3, 6);
  });

  it('Arcane Surge and Runic Rounds raise an elemental gun\'s proc chance', () => {
    const base = computeGunStats('raygun').elementChance;
    expect(computeGunStats('raygun', 1, { elementChanceBonus: 0.15 }).elementChance).toBeCloseTo(base + 0.15, 6);
    expect(computeGunStats('mg', 1, { elementChanceBonus: 0.15 }).elementChance).toBe(0);
  });

  it('Weaver: a woven cast is 25% faster', async () => {
    const release = async (skills: Partial<SkillRanks>) => {
      const b = await bench('wizard', skills);
      b.p.combat!.lastHitTick = b.w.now;
      startCast(ctxOf(b.w), b.p, 'bolt');
      return (b.p.combat!.action as { release: number }).release;
    };
    expect(await release({})).toBe(SPELLS.bolt.wovenRelease);
    expect(await release({ focus: 10 })).toBe(Math.round(SPELLS.bolt.wovenRelease / 1.25));
  });

  it("Archmage's Ward: a protection spell raises a shield, and an elemental round is followed by a bolt", async () => {
    const b = await bench('wizard', { focus: 10, spellPower: 10 });
    classCast(ctxOf(b.w), b.p, 'frostNova', false);
    expect(b.p.petalWard!.hp).toBeCloseTo(b.p.vitals!.hpMax * PERK.shieldFrac, 9);
    const foe = b.foe('dummy_passive', 8);
    b.p.combat!.perk = { echo: [foe.id] };
    b.tick();
    expect(b.w.entities.filter((e) => e.projectile?.spell === 'bolt')).toHaveLength(1);
    expect(b.p.combat!.perk?.echo).toBeUndefined();
  });

  it('Spellblade: a melee hit gives back 8% of max mana', async () => {
    const b = await bench('wizard', { defense: 10 });
    b.p.vitals!.mana = 0;
    b.hit(b.foe());
    expect(b.p.vitals!.mana).toBeCloseTo(b.p.vitals!.manaMax * 0.08, 9);
  });

  it('Aegis Parry: a parry sets off a free shockwave, and the parried enemy stays open', async () => {
    const b = await bench('wizard', { defense: 10, stamina: 10 });
    const foe = b.foe('grunt', 1.5), other = b.foe('dummy_passive', 3);
    const mana = b.p.vitals!.mana;
    expect(parry(b, foe)).toBe('parried');
    const ev = b.tick();
    expect(ev.some((e) => e.type === 'hit' && e.target === other.id && e.move === 'frostNova')).toBe(true);
    expect(other.statuses?.chill ?? other.combat!.action?.kind === 'frozen').toBeTruthy();
    expect(foe.combat!.action).toMatchObject({ kind: 'stagger', reason: 'parried' });
    expect(b.p.vitals!.mana).toBeGreaterThanOrEqual(mana);
  });

  it('Runic Rounds: a round renews the statuses on its target', async () => {
    const b = await bench('wizard', { handling: 10 });
    const foe = b.foe();
    applyStatus(ctxOf(b.w), foe, 'burn', 1, b.p.id);
    const full = foe.statuses!.burn!.ticks;
    foe.statuses!.burn!.ticks = 3;
    b.hit(foe, GUN);
    expect(foe.statuses!.burn!.ticks).toBe(full);
  });

  it('Mana-Fed Mag: a reload costs a little mana and feeds three shots', async () => {
    const b = await bench('wizard', { handling: 10, logistics: 10 }, 'gun_mg');
    b.foe('dummy_passive', 8);
    b.p.vitals!.mana = 50;
    (b.w.gunRuntime(1)!.runtime as { mag: number }).mag = 5;
    b.tick({ press: BTN.reload });
    for (let i = 0; i < 400 && !b.p.combat!.perk?.manaShots; i++) b.tick();
    expect(b.p.combat!.perk!.manaShots).toBe(3);
    const aim = { from: { x: -10, y: 1.4, z: 0 }, dir: { x: 0, y: 0, z: 1 } };
    let arcane = 0;
    for (let i = 0; i < 90; i++) arcane += b.tick({ hold: BTN.light }, { aim }).filter((e) => e.type === 'hit' && e.move === 'gun_mana').length;
    expect(b.p.combat!.perk!.manaShots).toBe(0);
    expect(arcane).toBeGreaterThan(0);
    expect(arcane).toBeLessThanOrEqual(3);
  });
});

describe('Soldier', () => {
  it('Ordnance Caster: spells crit and burn at a share of the gun\'s own chance', async () => {
    const b = await bench('soldier', { focus: 10, marksmanship: 9 }, 'gun_raygun');
    const foe = b.foe();
    let crits = 0;
    for (let i = 0; i < 1000; i++) {
      (b.w as unknown as { now: number }).now++;
      foe.vitals!.hp = foe.vitals!.hpMax;
      delete foe.statuses;
      if (b.hit(foe, BOLT) > 45) crits++;
    }
    const want = 0.25 * computeGunStats('raygun', 1, { critBonus: 0.36 }).critChance;
    expect(crits / 1000).toBeGreaterThan(want * 0.6);
    expect(crits / 1000).toBeLessThan(want * 1.5);
  });

  it('Suppressive Barrage: a cast puts back 30% of the magazine, out of the reserve', async () => {
    const b = await bench('soldier', { focus: 10, spellPower: 10 }, 'gun_machinepistol');
    const rt = b.w.gunRuntime(1)!.runtime as { mag: number; magSize: number };
    rt.mag = 0;
    const reserve = b.p.progress!.ammo!.light;
    classCast(ctxOf(b.w), b.p, 'bolt', false);
    b.tick();
    expect(rt.mag).toBe(Math.ceil(rt.magSize * 0.3));
    expect(b.p.progress!.ammo!.light).toBe(reserve - rt.mag);
  });

  it('CQC Specialist: heavies and the gun-butt do 35% more poise damage, a light with a staff does not', async () => {
    const poise = async (heavy: boolean, gun?: string) => {
      const b = await bench('soldier', { defense: 10 }, gun ?? 'staff_sproto');
      const foe = b.foe('brute');
      const at = foe.combat!.poise;
      b.hit(foe, { heavy });
      return at - foe.combat!.poise;
    };
    expect(await poise(true)).toBeCloseTo(13.5, 6);
    expect(await poise(false)).toBeCloseTo(10, 6);
    expect(await poise(false, 'gun_mg')).toBeCloseTo(13.5, 6);
  });

  it('Unshaken: attacks and reloads go on through a hit, and a slide takes 15% less', async () => {
    const b = await bench('soldier', { defense: 10, stamina: 10 }, 'gun_mg');
    const foe = b.foe('grunt');
    b.p.combat!.action = swing();
    blow(b, foe);
    expect(act(b)).toBe('attack');
    b.p.combat!.action = null;
    blow(b, foe);
    expect(act(b)).toBe('hitstun');
    b.p.combat!.action = null;
    (b.w.gunRuntime(1)!.runtime as { mag: number }).mag = 5;
    b.tick({ press: BTN.reload });
    blow(b, foe);
    expect(act(b)).not.toBe('hitstun');
    b.p.combat!.perk!.movingAt = b.w.now;
    expect(classResist(b.p, b.w.now)).toBeCloseTo(0.15, 9);
    expect(classResist(b.p, b.w.now + 5)).toBe(0);
  });

  it('Quickdraw: the gun put away reloads after 3 s, and the new one fires 15% faster for 2 s', async () => {
    const b = await bench('soldier', { logistics: 10 }, 'gun_mg');
    const prog = b.p.progress!;
    prog.inventory.gun_sniper = 1;
    prog.weapons![1] = 'gun_sniper';
    (b.w.gunRuntime(1)!.runtime as { mag: number }).mag = 1;
    b.tick();
    b.tick({}, { ui: [{ kind: 'selectWeaponSlot', slot: 1 }] });
    expect(b.p.combat!.perk!.quickUntil! - b.w.now).toBeGreaterThan(110);
    for (let i = 0; i < 170; i++) b.tick();
    expect(prog.mags![0]!.n).toBe(1);
    for (let i = 0; i < 20; i++) b.tick();
    expect(prog.mags![0]!.n).toBeGreaterThan(10);
  });
});

describe('Pepe Warrior', () => {
  it("Vanguard Poise and Warlord's Might: melee 15% and 5% a rank, poise 15% and 6%", async () => {
    const poise = async (attack: number) => {
      const b = await bench('pepe_warrior', { attack });
      const foe = b.foe('brute');
      const at = foe.combat!.poise;
      b.hit(foe);
      return at - foe.combat!.poise;
    };
    expect(await poise(0)).toBeCloseTo(11.5, 6);
    expect(await poise(5)).toBeCloseTo(11.5 * 1.3, 6);
    // The swing itself, against a Wizard's with the same staff.
    const dealt = async (cls: ClassId, attack: number) => {
      const b = await bench(cls, { attack }, 'staff_sproto');
      b.foe('dummy_passive', 1.5);
      let d = 0;
      for (let i = 0; i < 30; i++) for (const e of b.tick(i === 0 ? { press: BTN.light } : {})) if (e.type === 'hit' && !d) d = e.damage;
      return d;
    };
    const plain = await dealt('wizard', 0);
    expect(await dealt('pepe_warrior', 0)).toBe(Math.round(plain * 1.15));
    expect(await dealt('pepe_warrior', 4)).toBe(Math.round(plain * 1.15 * 1.2));
  });

  it('is staggered for less time while swinging', async () => {
    const b = await bench('pepe_warrior');
    const foe = b.foe('grunt');
    b.p.combat!.action = swing();
    blow(b, foe);
    expect(b.p.combat!.action).toMatchObject({ kind: 'hitstun', dur: Math.round(PLAYER_STATS.hitstun * 0.75) });
    b.p.combat!.action = null;
    blow(b, foe);
    expect(b.p.combat!.action).toMatchObject({ dur: PLAYER_STATS.hitstun });
  });

  it('Riposte Rush: a parry heals 6% and the next attack, once, does 35% more', async () => {
    const b = await bench('pepe_warrior', { defense: 10 });
    const foe = b.foe();
    b.p.vitals!.hp = 50;
    parry(b, b.foe('grunt', 1.5));
    expect(b.p.vitals!.hp).toBeCloseTo(50 + b.p.vitals!.hpMax * 0.06, 6);
    expect(b.hit(foe)).toBe(54);
    (b.w as unknown as { now: number }).now++;
    expect(b.hit(foe)).toBe(40);
  });

  it('War-Cast: a spell just after a hit shoves what is near', async () => {
    const b = await bench('pepe_warrior', { focus: 10 });
    const foe = b.foe('grunt', 3);
    b.p.progress!.spells = ['bolt'];
    b.p.combat!.lastHitTick = b.w.now;
    startCast(ctxOf(b.w), b.p, 'bolt');
    const ev: SimEvent[] = [];
    for (let i = 0; i < 20; i++) ev.push(...b.tick());
    expect(ev.some((e) => e.type === 'hit' && e.move === 'war_cast' && e.target === foe.id)).toBe(true);
  });

  it('Battle Ward: a protection spell gives super-armor and sends back 20% of a melee blow', async () => {
    const b = await bench('pepe_warrior', { focus: 10, spellPower: 10 });
    const foe = b.foe('grunt');
    classCast(ctxOf(b.w), b.p, 'frostNova', false);
    const at = foe.vitals!.hp;
    const { lost } = blow(b, foe, { base: 50 });
    expect(act(b)).not.toBe('hitstun');
    expect(at - foe.vitals!.hp).toBe(Math.round(lost * 0.2));
  });

  it('Unstoppable Juggernaut: heavies go on, lights do not, and a melee kill takes the edge off blows', async () => {
    const b = await bench('pepe_warrior', { defense: 10, stamina: 10 });
    const foe = b.foe('grunt');
    b.p.combat!.action = swing('heavy');
    blow(b, foe);
    expect(act(b)).toBe('attack');
    b.p.combat!.action = swing('light1');
    blow(b, foe);
    expect(act(b)).toBe('hitstun');
    b.hit(foe, { base: 9999 });
    expect(classResist(b.p, b.w.now)).toBeCloseTo(0.2, 9);
  });

  it('Point-Blank Breacher: rounds do 25% more within 8 m', async () => {
    const b = await bench('pepe_warrior', { handling: 10 });
    expect(b.hit(b.foe('dummy_passive', 7), GUN)).toBe(50);
    expect(b.hit(b.foe('dummy_passive', 9), GUN)).toBe(40);
  });

  it('Bayonet Momentum: a melee kill fills the gun and boosts two shots', async () => {
    const b = await bench('pepe_warrior', { handling: 10, logistics: 10 }, 'gun_mg');
    const rt = b.w.gunRuntime(1)!.runtime as { mag: number; magSize: number };
    rt.mag = 2;
    b.hit(b.foe('grunt'), { base: 9999 });
    b.tick();
    expect(rt.mag).toBe(rt.magSize);
    expect(b.p.combat!.perk!.bayonet).toBe(2);
    for (let i = 0; i < 40; i++) b.tick({ hold: BTN.light });
    expect(b.p.combat!.perk!.bayonet).toBe(0);
  });
});

describe('Pepe', () => {
  it('Chaos Freestyle: a change of weapon type gives 3 s of 10% more speed', async () => {
    const b = await bench('pepe');
    const foe = b.foe('dummy_passive', -20);
    const run = () => {
      for (let i = 0; i < 40; i++) b.tick({ move: { x: 0, y: 1 } });
      return b.p.loco!.speed;
    };
    const plain = run();
    b.hit(foe);
    expect(b.p.combat!.perk!.chain).toBeUndefined();
    b.hit(foe, GUN);
    expect(b.p.combat!.perk!.chain).toBe(180);
    expect(run() / plain).toBeCloseTo(1.1, 2);
    for (let i = 0; i < 150; i++) b.tick();
    expect(b.p.combat!.perk!.chain).toBeUndefined();
  });

  it('Trickster Tempo: stamina comes back faster', async () => {
    const back = async (stamina: number) => {
      const b = await bench('pepe', { stamina });
      b.p.vitals!.stamina = 10;
      b.p.vitals!.staminaDelay = 0;
      b.tick();
      return b.p.vitals!.stamina - 10;
    };
    expect(await back(5) / await back(0)).toBeCloseTo(1.2, 6);
  });

  it('Chaos Weave: a woven spell takes 1 s off the others', async () => {
    const b = await bench('pepe', { focus: 10 });
    b.hit(b.foe(), GUN);
    expect(b.p.combat!.lastHitTick).toBe(b.w.now);
    b.p.combat!.cooldowns = { blast: 100, frostNova: 30, bolt: 40 };
    classCast(ctxOf(b.w), b.p, 'bolt', true);
    expect(b.p.combat!.cooldowns).toEqual({ blast: 40, frostNova: 0, bolt: 40 });
  });

  it('Wild Surge: every fourth cast is free and leaves a status', async () => {
    const b = await bench('pepe', { focus: 10, spellPower: 10 });
    const costs: number[] = [];
    for (let i = 0; i < 8; i++) {
      costs.push(spellCost(b.p, 'bolt', false));
      countCast(ctxOf(b.w), b.p, 'bolt');
      if (i === 3) {
        const foe = b.foe();
        b.hit(foe, BOLT);
        expect(foe.statuses && Object.keys(foe.statuses).length).toBe(1);
      }
    }
    expect(costs.map((c) => c === 0)).toEqual([false, false, false, true, false, false, false, true]);
  });

  it('Evasive Counter: after a parry the next shot is a critical, once', async () => {
    const b = await bench('pepe', { defense: 10 });
    const foe = b.foe();
    parry(b, b.foe('grunt', 1.5));
    expect(b.hit(foe, GUN)).toBe(60);
    (b.w as unknown as { now: number }).now++;
    expect(b.hit(foe, GUN)).toBe(40);
  });

  it('Freestyle Finisher: a kill with another weapon type pays Sprouts, ammo and stamina', async () => {
    const b = await bench('pepe', { defense: 10, stamina: 10 });
    const foe = b.foe('grunt', -8);
    b.p.vitals!.stamina = 10;
    b.p.vitals!.staminaDelay = 999;
    b.p.progress!.ammo!.light = 10;
    const sprouts = b.p.progress!.sprouts;
    b.hit(foe, GUN);
    b.hit(foe, { base: 9999 });
    expect(b.p.combat!.perk!.finished).toEqual([foe.id]);
    // The burst is paid with the kill's own loot.
    const other = b.foe('grunt', -8);
    b.p.combat!.perk!.finished = [other.id];
    applyStatus(ctxOf(b.w), other, 'burn', 1, b.p.id);
    other.vitals!.hp = 0.0001;
    b.tick();
    expect(b.p.progress!.sprouts).toBe(sprouts + PERK.finisher.sprouts);
    expect(b.p.vitals!.stamina).toBeCloseTo(40, 6);
    expect(b.p.progress!.ammo!.light).toBeGreaterThan(10);
  });

  it('Wacky Overdrive: a critical from a plain gun leaves a random status', async () => {
    const b = await bench('pepe', { handling: 10, logistics: 10 }, 'gun_mg');
    const foe = b.foe();
    b.hit(foe, { ...GUN, crit: true });
    expect(Object.keys(foe.statuses ?? {})).toHaveLength(1);
  });
});
