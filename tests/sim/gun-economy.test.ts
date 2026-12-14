import { describe, expect, it } from 'vitest';
import { STARTER_GUNS } from '../../src/content/classes';
import { AFFINITY_MULT, ENEMIES } from '../../src/content/enemies';
import { GUN_TYPE_IDS, GUNS, computeGunStats, hasInfiniteReserve, type GunType } from '../../src/content/guns';
import { SANDBOX } from '../../src/content/sandbox';
import { defaultAmmo, type Entity } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import type { SimWorld } from '../../src/sim/SimWorld';
import { BTN, cmd, combatWorld } from './combatHelpers';

/**
 * D-1, the gun economy: starter guns never run out (QA ENM-03), a round goes through defense,
 * affinity and the level gap like every other hit (BOSS-05), guns are tuned to the staffs' band, and
 * a shot from past an enemy's leash says why it did nothing (NEW-1).
 */

const LEVEL = { ...SANDBOX, enemies: [], edge: undefined, shapes: [] };

/** A Soldier (player 1) with `gun` in hand at (30, 0, 30), facing +z. */
async function soldier(gun: string): Promise<{ w: SimWorld; p: Entity }> {
  const { w } = await combatWorld({ level: LEVEL });
  const p = w.spawnPlayer(1, { x: 30, y: 0, z: 30 }, 0, 'soldier');
  p.progress!.equipment.staff = gun;
  p.progress!.weapons = [gun, null, null, null];
  p.progress!.activeWeaponSlot = 0;
  return { w, p };
}

/** Hold the trigger (and reload when dry), aimed at `at` from just behind the shooter. */
function fire(w: SimWorld, p: Entity, at: { x: number; y: number; z: number }, reload = false) {
  const from = { x: p.tf.pos.x, y: p.tf.pos.y + 1.4, z: p.tf.pos.z - 2 };
  const len = Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z);
  const c = cmd({ hold: BTN.light, ...(reload ? { press: BTN.reload } : {}) });
  c.aim = { from, dir: { x: (at.x - from.x) / len, y: (at.y - from.y) / len, z: (at.z - from.z) / len } };
  w.tick(new Map([[1, c]]));
  return w.events;
}

describe('ENM-03: the starter guns never run out', () => {
  it('every starter gun has an infinite reserve; the found sidearms still use theirs', () => {
    for (const g of STARTER_GUNS) expect(hasInfiniteReserve(g), g).toBe(true);
    expect(hasInfiniteReserve('gun_handgun')).toBe(false);
    expect(hasInfiniteReserve('gun_machinepistol')).toBe(false);
  });

  for (const gun of STARTER_GUNS) {
    it(`${gun}: held for longer than its magazine and whole reserve, it keeps firing and reloading`, async () => {
      const { w, p } = await soldier(gun);
      const type = GUNS[gun.slice(4) as GunType];
      const ammo = (p.progress!.ammo ??= defaultAmmo());
      const reserve = ammo[type.ammoType];
      // The old limit: one magazine plus the reserve (QA: 156 shots for the MG, then 0 / 0).
      const limit = computeGunStats(type.id).magSize + reserve;
      let shots = 0;
      let reloads = 0;
      let dry = 0;
      for (let t = 0; t < 60 * 240 && shots <= limit + 5; t++) {
        fire(w, p, { x: 30, y: 1, z: 60 });
        for (const g of w.gunEvents) {
          if (g.fired) shots++;
          if (g.reloadStarted) reloads++;
          if (g.dryFire) dry++;
        }
      }
      expect(shots).toBeGreaterThan(limit);
      expect(reloads).toBeGreaterThan(0);
      expect(dry).toBe(0);
      expect(ammo[type.ammoType]).toBe(reserve);
      w.dispose();
    }, 60_000);
  }
});

describe('BOSS-05: a gun hit goes through defense, affinity and the level gap', () => {
  /** One scoped Sniper shot (no falloff at 12 m) into the body of a fresh `def` at the player's level; its hit event. */
  async function shot(def: string, tweak: (e: Entity) => void = () => {}): Promise<Extract<SimEvent, { type: 'hit' }>> {
    const { w, p } = await soldier('gun_sniper');
    w.tick(new Map([[1, cmd()]]));
    // Scoped: the hip spread would miss at 12 m.
    w.tick(new Map([[1, cmd({ press: BTN.aim })]]));
    const e = w.spawnEnemy(def, { x: 30, y: 0, z: 42 }, Math.PI);
    e.combat!.level = p.combat!.level;
    e.combat!.defense = { physical: 0, arcane: 0 };
    tweak(e);
    let hit: Extract<SimEvent, { type: 'hit' }> | undefined;
    for (let t = 0; t < 30 && !hit; t++) {
      hit = fire(w, p, { x: 30, y: (e.body?.height ?? 1.8) * 0.4, z: 42 }).find((x): x is Extract<SimEvent, { type: 'hit' }> => x.type === 'hit' && x.target === e.id);
    }
    w.dispose();
    expect(hit, def).toBeDefined();
    expect(hit!.move).toBe('gun_shot');
    return hit!;
  }

  it('defense takes its share, as for a staff (base × 100 / (100 + defense))', async () => {
    const plain = await shot('grunt');
    const armoured = await shot('grunt', (e) => (e.combat!.defense.physical = 100));
    expect(plain.crit).toBe(armoured.crit);
    expect(armoured.damage).toBeCloseTo(plain.damage / 2, -0.5);
  });

  it('a physical-resistant foe takes half, as from the staff', async () => {
    const resist = Object.keys(ENEMIES).find((d) => ENEMIES[d].profile.damage.physical === 'resist' && !ENEMIES[d].dummy)!;
    const plain = await shot('grunt');
    const resisted = await shot(resist);
    expect(resisted.affinity).toBe('resist');
    expect(resisted.damage).toBeCloseTo(plain.damage * AFFINITY_MULT.resist, -0.5);
  });

  it('a foe four levels up takes ×0.8, one four levels down ×1.2', async () => {
    const plain = await shot('grunt');
    const above = await shot('grunt', (e) => (e.combat!.level += 4));
    const below = await shot('grunt', (e) => (e.combat!.level = 1));
    expect(above.damage).toBeCloseTo(plain.damage * 0.8, -0.5);
    expect(below.damage).toBeGreaterThanOrEqual(plain.damage);
  });
});

describe('the guns are tuned to the staffs (D-1)', () => {
  /** Rounds a second into one target over a magazine and its reload (the blast spares the body it struck). */
  const sustained = (g: GunType, level = 1) => {
    const s = computeGunStats(g, level);
    return (s.damage * s.pellets * s.magSize) / (s.magSize / s.fireRate + s.reloadTime);
  };

  it("a gun's damage doesn't grow with the player's level (Gunslinger points do that)", () => {
    for (const g of GUN_TYPE_IDS) expect(computeGunStats(g, 30).damage, g).toBe(computeGunStats(g, 1).damage);
  });

  it('no gun outdoes the starter MG on one target by more than the best staff outdoes the Sprout Staff', () => {
    // Fighter's Might, 32 against the Sprout Staff's 20: 1.6×. (BOSS-05 found the Raygun at 2×, Big
    // Bullets at 3.4×, before the level curve's 5.4×.)
    const mg = sustained('mg');
    for (const g of GUN_TYPE_IDS) {
      expect(sustained(g) / mg, g).toBeLessThanOrEqual(1.6);
      expect(sustained(g) / mg, g).toBeGreaterThanOrEqual(0.5);
    }
  });
});

describe('NEW-1: a hit from past the leash says so', () => {
  it("the Toy MG from just past a Grunt's leash does nothing, and the sim says it was out of reach", async () => {
    const { w, p } = await soldier('gun_mg');
    const leash = ENEMIES.grunt.leashRange;
    // The Grunt at home, the Soldier two metres past its leash, inside the MG's range.
    const e = w.spawnEnemy('grunt', { x: 30, y: 0, z: 30 + leash + 2 }, Math.PI);
    const hp = e.vitals!.hp;
    const out: SimEvent[] = [];
    for (let t = 0; t < 60; t++) out.push(...fire(w, p, { x: 30, y: 1, z: e.tf.pos.z }));
    const far = out.filter((x) => x.type === 'outOfReach');
    expect(far.length).toBeGreaterThan(0);
    expect(far.every((x) => x.type === 'outOfReach' && x.attacker === p.id && x.target === e.id)).toBe(true);
    expect(out.some((x) => x.type === 'hit' && x.target === e.id)).toBe(false);
    expect(e.vitals!.hp).toBe(hp);
    w.dispose();
  });

  it('inside the leash the same shots land, and say nothing of reach', async () => {
    const { w, p } = await soldier('gun_mg');
    const e = w.spawnEnemy('grunt', { x: 30, y: 0, z: 30 + ENEMIES.grunt.leashRange - 6 }, Math.PI);
    const out: SimEvent[] = [];
    for (let t = 0; t < 30; t++) out.push(...fire(w, p, { x: 30, y: 1, z: e.tf.pos.z }));
    expect(out.some((x) => x.type === 'hit' && x.target === e.id)).toBe(true);
    expect(out.some((x) => x.type === 'outOfReach')).toBe(false);
    w.dispose();
  });

  it('the leash is measured from its home, as the brain measures it: drawn out toward a player past it, it is still out of their reach', async () => {
    // The brain chooses whom to chase by the player's distance from its home (brain.ts pickTarget):
    // a player outside that circle is one it will never come for, wherever it stands now.
    const { w, p } = await soldier('gun_mg');
    const leash = ENEMIES.grunt.leashRange;
    const e = w.spawnEnemy('grunt', { x: 30, y: 0, z: 30 + leash + 1 }, Math.PI);
    // Pulled toward the player, near the edge of its ground: 5 m inside it, 6 m from the player.
    e.tf.pos = { x: 30, y: 0, z: 36 };
    e.tf.prevPos = { ...e.tf.pos };
    w.physics.teleport(e.id, e.tf.pos);
    const ev = fire(w, p, { x: 30, y: 0.6, z: 36 });
    expect(ev.some((x) => x.type === 'outOfReach' && x.target === e.id)).toBe(true);
    w.dispose();
  });
});
