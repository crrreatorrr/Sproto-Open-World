import { describe, expect, it } from 'vitest';
import type { ClassId } from '../../src/content/classes';
import { JET_PARTS, jetpackStats } from '../../src/content/jetpack';
import { JETPACK } from '../../src/content/tuning';
import { migrate } from '../../src/save/migrations';
import { BTN, idleInput, type InputCommand } from '../../src/sim/commands';
import { jetPartsText, jetpackText } from '../../src/ui/rpgText';
import { tick1, ui, village, VILLAGE_Y } from './m3Helpers';

/** The Jetpack charm (prototype): hold Jump in the air to fly on its fuel; it refills on the ground. */

const godOn = ui([{ kind: 'godMode', on: true }]);
const wear = ui([{ kind: 'equip', item: 'charm_jetpack' }]);
const jump = (press: boolean): InputCommand => ({ ...idleInput(0), held: BTN.jump, pressed: press ? BTN.jump : 0 });

async function wearing(cls?: ClassId) {
  const v = await village({ populate: false, cls });
  tick1(v.w, godOn);
  expect(v.prog().inventory.charm_jetpack).toBe(1);
  tick1(v.w, wear);
  expect(v.prog().equipment.charm).toBe('charm_jetpack');
  for (let i = 0; i < 5; i++) tick1(v.w);
  return v;
}

/** Hold Jump from the ground for `ticks`; returns the highest the feet got. */
function holdJump(w: Parameters<typeof tick1>[0], p: { tf: { pos: { y: number } } }, ticks: number): number {
  let top = p.tf.pos.y;
  for (let i = 0; i < ticks; i++) {
    tick1(w, jump(i === 0));
    top = Math.max(top, p.tf.pos.y);
  }
  return top;
}

describe('the Jetpack', () => {
  it('god mode hands it out, and it goes in the charm slot', async () => {
    await wearing();
  });

  it('a tap of Jump is still a plain jump', async () => {
    const { w, p } = await wearing();
    tick1(w, jump(true));
    let top = p.tf.pos.y;
    for (let i = 0; i < 60; i++) {
      tick1(w);
      top = Math.max(top, p.tf.pos.y);
    }
    expect(top - VILLAGE_Y).toBeLessThan(1.4);
    expect(p.loco!.jet!.fuel).toBeGreaterThan(0.99);
  });

  it('holding Jump flies far above a jump, burns fuel, and falls once the tank is dry', async () => {
    const { w, p } = await wearing();
    const fuelTicks = Math.ceil(JETPACK.fuelSeconds * 60);
    const top = holdJump(w, p, fuelTicks + JETPACK.holdTicks + 30);
    expect(top - VILLAGE_Y).toBeGreaterThan(8);
    expect(p.loco!.jet!.fuel).toBe(0);
    expect(p.loco!.jet!.on).toBe(false);
    expect(p.tf.vel.y).toBeLessThan(0);
  });

  it('refills on the ground, not in the air', async () => {
    const { w, p } = await wearing();
    holdJump(w, p, 90);
    const spent = p.loco!.jet!.fuel;
    expect(spent).toBeLessThan(0.8);
    for (let i = 0; i < 600 && !p.loco!.grounded; i++) tick1(w);
    expect(p.loco!.grounded).toBe(true);
    for (let i = 0; i < 300; i++) tick1(w);
    expect(p.loco!.jet!.fuel).toBe(1);
  });

  it('does nothing unworn', async () => {
    const { w, p, prog } = await wearing();
    tick1(w, wear); // equipping the charm worn takes it off
    expect(prog().equipment.charm).toBeNull();
    const top = holdJump(w, p, 120);
    expect(top - VILLAGE_Y).toBeLessThan(1.4);
  });
});

describe('fighting from the Jetpack', () => {
  /** Fly up for `upTicks`, then `ticks` more with `held` (and a press of `press` every 15 ticks). Returns the height gained over those ticks. */
  async function fight(cls: ClassId, held: number, press: number, ticks = 60, upTicks = 50) {
    const v = await wearing(cls);
    for (let i = 0; i < upTicks; i++) tick1(v.w, jump(i === 0));
    const from = v.p.tf.pos.y;
    const fuel = v.p.loco!.jet!.fuel;
    let burning = 0, swings = 0, casts = 0, shots = 0;
    for (let i = 0; i < ticks; i++) {
      const ev = tick1(v.w, { ...idleInput(0), held, pressed: i % 15 === 0 ? press : 0 });
      swings += ev.filter((e) => e.type === 'swing').length;
      casts += ev.filter((e) => e.type === 'cast').length;
      shots += v.w.gunEvents.filter((g) => g.fired).length;
      if (v.p.loco!.jet!.on) burning++;
    }
    return { ...v, rise: v.p.tf.pos.y - from, burnt: fuel - v.p.loco!.jet!.fuel, burning, swings, casts, shots };
  }

  it('swings and casts with Jump held keep climbing', async () => {
    for (const [cls, bit] of [['wizard', BTN.light], ['pepe_warrior', BTN.light], ['wizard', BTN.spell1], ['pepe', BTN.spell1]] as const) {
      const r = await fight(cls, BTN.jump | bit, bit);
      expect(r.swings + r.casts, `${cls} ${bit}`).toBeGreaterThan(0);
      expect(r.burning, `${cls} ${bit}`).toBe(60);
      expect(r.rise, `${cls} ${bit}`).toBeGreaterThan(5);
    }
  });

  it('a gun fires mid-flight, and the trigger alone hovers', async () => {
    for (const cls of ['soldier', 'pepe'] as const) {
      const r = await fight(cls, BTN.light, 0);
      expect(r.shots, cls).toBeGreaterThan(3);
      expect(r.burning, cls).toBe(60);
      expect(Math.abs(r.rise), cls).toBeLessThan(1.5);
      expect(r.p.loco!.jet!.hover, cls).toBe(true);
    }
  });

  it('letting go of Jump to cast hovers, on half the fuel', async () => {
    const r = await fight('wizard', BTN.spell1, BTN.spell1);
    expect(r.casts).toBeGreaterThan(1);
    expect(Math.abs(r.rise)).toBeLessThan(1.5);
    const thrust = (60 / 60) / JETPACK.fuelSeconds;
    expect(r.burnt).toBeGreaterThan(thrust * JETPACK.hoverBurn * 0.8);
    expect(r.burnt).toBeLessThan(thrust * JETPACK.hoverBurn * 1.2);
  });

  it('a plain jump and a swing do not hover: the jet has to have flown first', async () => {
    const r = await fight('wizard', BTN.light, BTN.light, 60, 2);
    expect(r.burning).toBe(0);
  });

  it('a dodge cuts the jet', async () => {
    const r = await fight('wizard', BTN.jump, 0, 10);
    expect(r.burning).toBe(10);
    tick1(r.w, { ...idleInput(0), held: BTN.jump | BTN.dodge, pressed: BTN.dodge, move: { x: 0, y: 1 } });
    for (let i = 0; i < 5 && r.p.combat?.action?.kind !== 'dodge'; i++) tick1(r.w, { ...idleInput(0), held: BTN.jump, move: { x: 0, y: 1 } });
    expect(r.p.combat?.action?.kind).toBe('dodge');
    expect(r.p.loco!.jet!.on).toBe(false);
  });
});

describe('Jetpack parts', () => {
  const install = (item: string) => ui([{ kind: 'installPart', item }]);
  const META = { savedAt: '2026-12-08T12:00:00.000Z', build: 'test', region: 'sproutvale' };

  it('god mode hands out stacks of Fuel Cells and Fuel Purifiers', async () => {
    const { prog } = await wearing();
    expect(prog().inventory.jet_fuel_cell).toBeGreaterThanOrEqual(JET_PARTS.jet_fuel_cell.max);
    expect(prog().inventory.jet_fuel_purifier).toBeGreaterThanOrEqual(JET_PARTS.jet_fuel_purifier.max);
  });

  it('installing takes one from the bags for good, up to the part\'s room', async () => {
    const { w, prog } = await wearing();
    const had = prog().inventory.jet_fuel_cell;
    const ev = tick1(w, install('jet_fuel_cell'));
    expect(ev).toContainEqual(expect.objectContaining({ type: 'jetPart', item: 'jet_fuel_cell', count: 1 }));
    expect(prog().inventory.jet_fuel_cell).toBe(had - 1);
    expect(prog().jetParts).toEqual({ jet_fuel_cell: 1 });
    for (let i = 0; i < 10; i++) tick1(w, install('jet_fuel_cell'));
    expect(prog().jetParts!.jet_fuel_cell).toBe(JET_PARTS.jet_fuel_cell.max);
    expect(prog().inventory.jet_fuel_cell).toBe(had - JET_PARTS.jet_fuel_cell.max);
    const full = tick1(w, install('jet_fuel_cell'));
    expect(full).toContainEqual(expect.objectContaining({ type: 'refused', action: 'installPart' }));
  });

  it('needs a Jetpack, and the part in the bags', async () => {
    const v = await village({ populate: false });
    v.prog().inventory.jet_fuel_cell = 2;
    expect(tick1(v.w, install('jet_fuel_cell'))).toContainEqual(expect.objectContaining({ type: 'refused', reason: 'You need a Jetpack to put it on.' }));
    v.prog().inventory.charm_jetpack = 1;
    expect(tick1(v.w, install('jet_fuel_purifier'))).toContainEqual(expect.objectContaining({ type: 'refused', reason: "You don't have that." }));
    expect(tick1(v.w, install('charm_jetpack'))).toContainEqual(expect.objectContaining({ type: 'refused', action: 'installPart' }));
    tick1(v.w, install('jet_fuel_cell'));
    expect(v.prog().jetParts).toEqual({ jet_fuel_cell: 1 });
  });

  it('stats: each Fuel Cell adds a second of fuel, each Purifier 12% speed', () => {
    expect(jetpackStats(undefined)).toEqual({ fuelSeconds: JETPACK.fuelSeconds, speed: 1, maxRise: JETPACK.maxRise, thrust: JETPACK.thrust });
    const s = jetpackStats({ jet_fuel_cell: 2, jet_fuel_purifier: 3 });
    expect(s.fuelSeconds).toBe(JETPACK.fuelSeconds + 2);
    expect(s.speed).toBeCloseTo(1.36);
    expect(s.maxRise).toBeCloseTo(JETPACK.maxRise * 1.36);
    // A count past the part's room counts as full.
    expect(jetpackStats({ jet_fuel_cell: 99 }).fuelSeconds).toBe(JETPACK.fuelSeconds + JET_PARTS.jet_fuel_cell.max);
  });

  it('Fuel Cells: the tank lasts longer in the air', async () => {
    const base = await wearing();
    const cells = await wearing();
    for (let i = 0; i < 3; i++) tick1(cells.w, install('jet_fuel_cell'));
    const ticks = Math.ceil(JETPACK.fuelSeconds * 60) + JETPACK.holdTicks + 10;
    holdJump(base.w, base.p, ticks);
    holdJump(cells.w, cells.p, ticks);
    expect(base.p.loco!.jet!.fuel).toBe(0);
    expect(cells.p.loco!.jet!.fuel).toBeCloseTo(3 / 6, 1);
    expect(cells.p.loco!.jet!.on).toBe(true);
  });

  it('Fuel Purifiers: it climbs and flies faster', async () => {
    const fly = async (purifiers: number) => {
      const v = await wearing();
      for (let i = 0; i < purifiers; i++) tick1(v.w, install('jet_fuel_purifier'));
      let rise = 0;
      for (let i = 0; i < 90; i++) {
        tick1(v.w, { ...idleInput(0), move: { x: 0, y: 1 }, held: BTN.jump, pressed: i === 0 ? BTN.jump : 0 });
        rise = Math.max(rise, v.p.tf.vel.y);
      }
      return { rise, run: Math.hypot(v.p.tf.vel.x, v.p.tf.vel.z) };
    };
    const base = await fly(0);
    const fast = await fly(5);
    expect(base.rise).toBeCloseTo(JETPACK.maxRise, 1);
    expect(fast.rise).toBeCloseTo(JETPACK.maxRise * 1.6, 1);
    expect(fast.run / base.run).toBeCloseTo(1.6, 1);
  });

  it('the parts are saved, and a save past a part\'s room loads cut to it', async () => {
    // Not a god (a god's level is past the save's cap): a Jetpack and parts in the bags.
    const { w, prog } = await village({ populate: false });
    Object.assign(prog().inventory, { charm_jetpack: 1, jet_fuel_purifier: 3 });
    tick1(w, install('jet_fuel_purifier'));
    tick1(w, install('jet_fuel_purifier'));
    const save = JSON.parse(JSON.stringify(w.toSave(META)));
    expect(migrate(save).player.jetParts).toEqual({ jet_fuel_purifier: 2 });
    save.player.jetParts = { jet_fuel_purifier: 40, gone_part: 3 };
    expect(migrate(save).player.jetParts).toEqual({ jet_fuel_purifier: JET_PARTS.jet_fuel_purifier.max });
    save.player.jetParts = { jet_fuel_cell: -1 };
    expect(() => migrate(save)).toThrow();
    expect(prog().jetParts).toEqual({ jet_fuel_purifier: 2 });
  });

  it('the Gear tab reads the stats and the parts', () => {
    const p = { jetParts: { jet_fuel_cell: 2, jet_fuel_purifier: 1 } } as never;
    expect(jetpackText(p)).toBe('Fuel 5 s · Speed +12% · Climb 8.4 m/s');
    expect(jetPartsText(p)).toBe('Fuel Cell 2/5 · Fuel Purifier 1/5');
    expect(jetpackText({} as never)).toBe('Fuel 3 s · Speed base · Climb 7.5 m/s');
  });
});
