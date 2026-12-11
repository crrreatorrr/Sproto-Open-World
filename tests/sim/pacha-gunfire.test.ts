import { afterEach, describe, expect, it } from 'vitest';
import { ENEMIES } from '../../src/content/enemies';
import { inPacha } from '../../src/content/mastery';
import { SANDBOX, type LevelDef } from '../../src/content/sandbox';
import { SPELLS, type SpellId } from '../../src/content/spells';
import type { Entity } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import type { Vec3 } from '../../src/sim/math';
import { initPhysics } from '../../src/sim/physics/PhysicsWorld';
import { SimWorld } from '../../src/sim/SimWorld';
import { masteryOf } from '../../src/sim/systems/mastery';
import { pachaGunSpell } from '../../src/sim/combat/pachaGunfire';
import { BTN, hold, idle, press, step, teleport } from './combatHelpers';

/**
 * Expansion plan §6.3 (owner question 2): in Pacha, Gunfire becomes Arcane Bolt for the gun
 * classes, and the rocket and slug guns go back to being Blast and Static Snare.
 */

const PACHA: Vec3 = { x: 5500, y: 0, z: 300 };
const YARD: Vec3 = { x: 0, y: 0, z: 0 };
/** The sandbox yard plus a flat floor inside Pacha, with no enemies of its own and no edge. */
const LEVEL: LevelDef = {
  ...SANDBOX,
  enemies: [],
  edge: undefined,
  shapes: [{ kind: 'box', pos: [PACHA.x, -0.5, PACHA.z], half: [60, 0.5, 60] }],
};

const original = ENEMIES.dummy_passive.profile;
afterEach(() => {
  ENEMIES.dummy_passive.profile = original;
});
const ward = (): void => {
  ENEMIES.dummy_passive.profile = { damage: { physical: 'warded', arcane: 'normal' }, status: original.status };
};

/** A Soldier holding `gun`, who knows no spells and has none in a slot, a dummy 8 m in front. */
async function world(gun = 'gun_mg', at: Vec3 = PACHA, foe = 'dummy_passive') {
  await initPhysics();
  const w = new SimWorld(LEVEL, 1);
  const p = w.spawnPlayer(0, at, 0, 'soldier');
  const prog = p.progress!;
  prog.spells = [];
  prog.loadout = [null, null, null, null];
  prog.equipment.staff = gun;
  prog.weapons = [gun, null, null, null];
  p.vitals!.mana = p.vitals!.manaMax = 200;
  const d = w.spawnEnemy(foe, { x: at.x, y: 0, z: at.z + 8 }, Math.PI);
  step(w);
  return { w, p, d };
}

const fired = (w: SimWorld) => w.gunEvents.filter((g) => g.fired).length;
const mag = (w: SimWorld) => w.gunRuntime(0)!.runtime.mag;
const playerShots = (w: SimWorld) => w.entities.filter((e) => e.projectile && e.projectile.team === 'player');
const of = <T extends SimEvent['type']>(evs: SimEvent[], type: T) => evs.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

/** Run `n` ticks of `c`, collecting events, gun shots and the spells of the player's projectiles. */
function run(w: SimWorld, n: number, c: (i: number) => ReturnType<typeof idle>) {
  const events: SimEvent[] = [];
  const spells = new Set<SpellId | undefined>();
  let shots = 0;
  for (let i = 0; i < n; i++) {
    events.push(...step(w, c(i)));
    shots += fired(w);
    for (const s of playerShots(w)) spells.add(s.projectile!.spell);
  }
  return { events, spells, shots };
}

const trigger = (i: number) => (i === 0 ? press(BTN.light) : hold(BTN.light));
const hitsOn = (evs: SimEvent[], d: Entity) => of(evs, 'hit').filter((h) => h.target === d.id);

describe('gunfire in Pacha', () => {
  it('maps each gun to its spell', () => {
    expect(pachaGunSpell('gun_mg')).toBe('bolt');
    expect(pachaGunSpell('gun_handgun')).toBe('bolt');
    expect(pachaGunSpell('gun_shotgun')).toBe('bolt');
    expect(pachaGunSpell('gun_raygun')).toBe('bolt');
    expect(pachaGunSpell('gun_bazooka')).toBe('blast');
    expect(pachaGunSpell('gun_duckgun')).toBe('blast');
    expect(pachaGunSpell('gun_sniper')).toBe('staticSnare');
    expect(pachaGunSpell('gun_bigbullets')).toBe('staticSnare');
  });

  it("a Soldier's trigger casts the Arcane Bolt: mana spent, no round fired, the magazine untouched", async () => {
    const { w, p, d } = await world();
    expect(inPacha(p.tf.pos.x, p.tf.pos.z)).toBe(true);
    const mag0 = mag(w);
    const mana0 = p.vitals!.mana;
    const first = step(w, press(BTN.light));
    expect(of(first, 'castStart')).toMatchObject([{ entity: p.id, spell: 'bolt' }]);
    expect(p.combat!.action).toMatchObject({ kind: 'cast', spell: 'bolt' });
    expect(mana0 - p.vitals!.mana).toBeGreaterThanOrEqual(SPELLS.bolt.cost - 0.5);
    const { events, spells, shots } = run(w, 40, () => idle());
    expect(of(events, 'cast')).toMatchObject([{ spell: 'bolt' }]);
    expect(spells).toEqual(new Set(['bolt']));
    expect(hitsOn(events, d)).toMatchObject([{ move: 'bolt', kind: 'arcane' }]);
    expect(shots + fired(w)).toBe(0);
    expect(mag(w)).toBe(mag0);
    expect(p.progress!.spells).toEqual([]);
    w.dispose();
  });

  it('holding the trigger casts again as the cooldown allows, and never reloads or zooms', async () => {
    const { w, p } = await world();
    const mag0 = mag(w);
    const { events, shots } = run(w, 90, (i) => (i === 0 ? press(BTN.light | BTN.aim) : hold(BTN.light)));
    const casts = of(events, 'castStart').filter((e) => e.entity === p.id);
    expect(casts.length).toBeGreaterThanOrEqual(3);
    expect(casts.every((c) => c.spell === 'bolt')).toBe(true);
    // A held trigger doesn't repeat a cooldown refusal every tick.
    expect(of(events, 'cooldown')).toEqual([]);
    expect(shots).toBe(0);
    step(w, press(BTN.reload));
    const rt = w.gunRuntime(0)!.runtime;
    expect(rt.reloadTicks).toBe(0);
    expect(rt.scopeZoom).toBe(0);
    expect(mag(w)).toBe(mag0);
    w.dispose();
  });

  it('the bolt does full damage to a warded creature, and its kill is a spell kill', async () => {
    const plain = await world();
    const a = run(plain.w, 40, (i) => (i === 0 ? press(BTN.light) : idle()));
    const full = hitsOn(a.events, plain.d)[0];
    expect(full.damage).toBeGreaterThan(0);
    plain.w.dispose();

    ward();
    const warded = await world();
    const b = run(warded.w, 40, (i) => (i === 0 ? press(BTN.light) : idle()));
    const hit = hitsOn(b.events, warded.d)[0];
    expect(hit).toMatchObject({ move: 'bolt', kind: 'arcane', affinity: 'normal', damage: full.damage });
    expect(hit.warded).toBeUndefined();
    warded.w.dispose();

    // A kill with it counts for Magic Mastery (thrice, in Pacha).
    const k = await world('gun_mg', PACHA, 'grunt');
    k.d.vitals!.hp = 1;
    const xp0 = masteryOf(k.p.progress!).xp;
    const c = run(k.w, 40, (i) => (i === 0 ? press(BTN.light) : idle()));
    expect(of(c.events, 'death')).toMatchObject([{ entity: k.d.id, killer: k.p.id }]);
    expect(masteryOf(k.p.progress!).xp).toBe(xp0 + ENEMIES.grunt.xp * 3);
    k.w.dispose();
  });

  it('a bazooka casts Blast and a sniper casts Static Snare', async () => {
    for (const [gun, spell] of [['gun_bazooka', 'blast'], ['gun_duckgun', 'blast'], ['gun_sniper', 'staticSnare'], ['gun_bigbullets', 'staticSnare']] as const) {
      const { w, p, d } = await world(gun);
      const mana0 = p.vitals!.mana;
      const mag0 = mag(w);
      const { events, spells, shots } = run(w, 60, trigger);
      expect(of(events, 'castStart').map((e) => e.spell), gun).toEqual([spell]);
      expect(spells, gun).toEqual(new Set([spell]));
      expect(hitsOn(events, d)[0], gun).toMatchObject({ move: spell, kind: 'arcane' });
      expect(mana0 - p.vitals!.mana, gun).toBeGreaterThan(SPELLS[spell].cost - 5);
      expect(shots, gun).toBe(0);
      expect(mag(w), gun).toBe(mag0);
      // The spell's cooldown holds the next cast back.
      expect(p.combat!.cooldowns[spell], gun).toBeGreaterThan(0);
      w.dispose();
    }
  });

  it('outside Pacha the same gun fires rounds as before, and leaving Pacha brings them back', async () => {
    const { w, p } = await world('gun_mg', YARD);
    expect(inPacha(p.tf.pos.x, p.tf.pos.z)).toBe(false);
    const mag0 = mag(w);
    const mana0 = p.vitals!.mana;
    const { events, shots } = run(w, 60, trigger);
    expect(shots).toBeGreaterThanOrEqual(9);
    expect(mag(w)).toBeLessThan(mag0);
    expect(of(events, 'castStart')).toEqual([]);
    expect(p.vitals!.mana).toBeGreaterThanOrEqual(mana0);
    w.dispose();

    const there = await world();
    expect(run(there.w, 30, trigger).shots).toBe(0);
    teleport(there.w, there.p, YARD);
    for (let i = 0; i < 30; i++) step(there.w);
    const back = run(there.w, 60, trigger);
    expect(back.shots).toBeGreaterThanOrEqual(9);
    expect(of(back.events, 'castStart')).toEqual([]);
    there.w.dispose();
  });

  it('out of mana: no cast and no round', async () => {
    const { w, p } = await world();
    p.vitals!.mana = 0;
    const mag0 = mag(w);
    const first = step(w, press(BTN.light));
    expect(of(first, 'noMana')).toMatchObject([{ entity: p.id, spell: 'bolt' }]);
    const { events, spells, shots } = run(w, 20, () => hold(BTN.light));
    expect(of([...first, ...events], 'castStart')).toEqual([]);
    // Held, it doesn't repeat the refusal every tick.
    expect(of(events, 'noMana')).toEqual([]);
    expect(spells.size).toBe(0);
    expect(shots + fired(w)).toBe(0);
    expect(mag(w)).toBe(mag0);
    w.dispose();
  });

  it('dual wielding, the right trigger casts and the left does nothing', async () => {
    const { w, p } = await world('gun_handgun');
    p.progress!.weapons = ['gun_handgun', 'gun_handgun', null, null];
    p.progress!.inventory.gun_handgun = 2;
    step(w);
    expect(w.gunRuntime(0)!.runtime.dual).toBeDefined();
    const left = run(w, 30, (i) => (i === 0 ? press(BTN.aim) : hold(BTN.aim)));
    expect(left.shots).toBe(0);
    expect(of(left.events, 'castStart')).toEqual([]);
    const right = run(w, 30, trigger);
    expect(right.shots).toBe(0);
    expect(of(right.events, 'castStart').map((e) => e.spell)).toEqual(['bolt', 'bolt']);
    w.dispose();
  });
});
