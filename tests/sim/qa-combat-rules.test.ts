import { describe, expect, it } from 'vitest';
import { SANDBOX, type LevelDef } from '../../src/content/sandbox';
import type { InputCommand, UiAction } from '../../src/sim/commands';
import { computeEnemyHitZones } from '../../src/sim/combat/ballistics';
import { applyStatus } from '../../src/sim/combat/statuses';
import type { Entity } from '../../src/sim/entity';
import { applyAffix } from '../../src/sim/systems/affixes';
import type { SimWorld } from '../../src/sim/SimWorld';
import { BTN, cmd, combatWorld } from './combatHelpers';
import { ctxOf } from './m1bHelpers';

/** Rules around the weapon bar, gun rounds and menus while dead (QA SIM-07 to SIM-09, SIM-11 to SIM-13). */

const YARD: LevelDef = { ...SANDBOX, enemies: [], shapes: [] };
/** A 1 m wall across x = -16.5 to -15.5. */
const WALLED: LevelDef = { ...YARD, shapes: [{ kind: 'box', pos: [-16, 2, 0], half: [0.5, 2, 6] }] };

async function soldier(gun: string, owned = 1, level = YARD): Promise<{ w: SimWorld; p: Entity; tick: (ui?: UiAction[], o?: Parameters<typeof cmd>[0], aim?: InputCommand['aim']) => void }> {
  const { w } = await combatWorld({ level });
  const p = w.spawnPlayer(1, { x: -10, y: 0, z: 0 }, 0, 'soldier');
  const prog = p.progress!;
  prog.inventory[gun] = owned;
  prog.equipment.staff = gun;
  prog.weapons = [gun, null, null, null];
  prog.activeWeaponSlot = 0;
  const tick = (ui?: UiAction[], o: Parameters<typeof cmd>[0] = {}, aim?: InputCommand['aim']) => {
    const c = cmd(o);
    if (aim) c.aim = aim;
    if (ui) c.ui = ui;
    w.tick(new Map([[1, c]]));
  };
  tick();
  return { w, p, tick };
}
const mag = (w: SimWorld) => w.gunRuntime(1)!.runtime.mag;

describe('the weapon bar', () => {
  it.each(['gun_shotgun', 'gun_handgun', 'gun_sniper'])('%s: an empty slot, and back, is never a reload (SIM-07)', async (gun) => {
    const { w, p, tick } = await soldier(gun);
    p.progress!.mags![0]!.n = 1;
    const go = (slot: number) => tick([{ kind: 'selectWeaponSlot', slot }]);
    // A fresh draw reads the bar's magazine.
    p.progress!.weapons![1] = 'gun_mg';
    p.progress!.inventory.gun_mg = 1;
    go(1);
    go(0);
    expect(mag(w)).toBe(1);
    for (const slot of [2, 3, 0, 2, 0]) {
      go(slot);
      expect(mag(w), `slot ${slot}`).toBe(1);
    }
    w.dispose();
  });

  it('two of the same sidearm keep a magazine each', async () => {
    const { w, p, tick } = await soldier('gun_handgun', 2);
    p.progress!.weapons![1] = 'gun_handgun';
    tick();
    const full = mag(w);
    expect(w.gunRuntime(1)!.runtime.dual?.offhandMag).toBe(full);
    w.dispose();
  });

  it('one sidearm on two slots is not a pair (SIM-08)', async () => {
    const { w, p, tick } = await soldier('gun_handgun');
    p.progress!.weapons![1] = 'gun_handgun';
    tick();
    expect(w.gunRuntime(1)!.runtime.dual).toBeUndefined();
    p.progress!.inventory.gun_handgun = 2;
    tick();
    expect(w.gunRuntime(1)!.runtime.dual).toBeDefined();
    w.dispose();
  });

  it('a slot number that is none changes nothing (SIM-13)', async () => {
    const { w, p, tick } = await soldier('gun_mg');
    tick([{ kind: 'selectWeaponSlot', slot: NaN }]);
    tick([{ kind: 'equipWeaponSlot', slot: NaN, weaponId: 'gun_mg' }]);
    expect(p.progress!.activeWeaponSlot).toBe(0);
    expect(p.progress!.weapons).toEqual(['gun_mg', null, null, null]);
    w.dispose();
  });
});

describe('gun rounds', () => {
  it("a Colossal enemy's hit zones are on its body (SIM-09)", async () => {
    const { w } = await combatWorld({ level: YARD });
    const g = w.spawnEnemy('grunt', { x: 20, y: 0, z: 20 });
    applyAffix(g, 'colossal');
    expect(g.view.scale).toBeGreaterThan(1);
    const { radius, height } = g.body!;
    for (const z of computeEnemyHitZones(g as never)) {
      if (z.kind === 'sphere') expect(z.y).toBeLessThan(height);
      else expect(z.r).toBeCloseTo(radius, 5);
    }
    w.dispose();
  });

  it.each(['gun_bazooka', 'gun_bigbullets'])('%s does not reach through a wall, and still blasts in the open (SIM-11)', async (gun) => {
    const hurt = async (level: LevelDef, gap: number) => {
      const { w, tick } = await soldier(gun, 1, level);
      const d = w.spawnEnemy('dummy_passive', { x: -16.5 - gap, y: 0, z: 0 });
      d.vitals!.hp = d.vitals!.hpMax = 1e6;
      for (let i = 0; i < 200; i++) {
        tick(undefined, { hold: BTN.light, ...(i % 30 === 0 ? { press: BTN.light } : {}) }, { from: { x: -6, y: 1.5, z: 0 }, dir: { x: -1, y: -0.03, z: 0 } });
      }
      const lost = 1e6 - d.vitals!.hp;
      w.dispose();
      return lost;
    };
    for (const gap of [0.46, 1.5]) {
      expect(await hurt(WALLED, gap), `behind it by ${gap}`).toBe(0);
      expect(await hurt(YARD, gap)).toBeGreaterThan(0);
    }
  });
});

describe('menus while dead (SIM-12)', () => {
  it('a talk does not go on, and a shop does not sell', async () => {
    const { w, p, tick } = await soldier('gun_mg');
    p.progress!.dialogue = { npc: 'elder_pepe', node: 'intro' } as never;
    p.combat!.action = { kind: 'dead', t: 0 } as never;
    tick([{ kind: 'dialogueChoose', choice: 0 }]);
    expect((p.progress!.dialogue as { node?: string } | null)?.node ?? 'intro').toBe('intro');
    const sprouts = (p.progress!.sprouts = 500);
    tick([{ kind: 'buy', merchant: 'x', item: 'y' }]);
    expect(w.events).toContainEqual(expect.objectContaining({ type: 'refused', action: 'buy', reason: "You can't buy that now." }));
    expect(p.progress!.sprouts).toBe(sprouts);
    w.dispose();
  });
});

describe('freezing a boss (BOSS-Q01)', () => {
  it.each([['sproto_beast', 0.55], ['burrowmother', 0.55], ['grunt', 1]] as const)('%s, hit by an Ice Lance whenever one is ready, is frozen at most %f of the time', async (def, most) => {
    const { w } = await combatWorld({ level: YARD });
    const foe = w.spawnEnemy(def, { x: 20, y: 0, z: 20 });
    let frozen = 0;
    const ticks = 1800;
    for (let i = 0; i < ticks; i++) {
      // Ice Lance: two stacks, every 90 ticks.
      if (i % 90 === 0) applyStatus(ctxOf(w), foe, 'chill', 2, 0);
      w.tick(new Map());
      if (foe.combat!.action?.kind === 'frozen') frozen++;
    }
    expect(frozen / ticks).toBeGreaterThan(0.2);
    expect(frozen / ticks).toBeLessThanOrEqual(most);
    w.dispose();
  });
});
