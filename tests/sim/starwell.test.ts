import { it, expect } from 'vitest';
import { BTN } from '../../src/sim/commands';
import { INVENTORY_CAP } from '../../src/content/items';
import { EMERALD } from '../../src/content/world/starwell';
import { evs, stand, tick1, ui, village } from './m3Helpers';

it('normal attack fires a mana-powered laser at only the first target and stops at walls', async () => {
  const { w, p, prog } = await village({ populate: false });
  prog().inventory[EMERALD] = 1;
  tick1(w, ui([{ kind: 'equip', item: EMERALD }]));
  const dummy = w.spawnEnemy('dummy_straw', { x: 256, y: 13.5, z: 66 }, 0);
  const far = w.spawnEnemy('dummy_straw', { x: 256, y: 13.5, z: 72 }, 0);
  const mana = p.vitals!.mana;
  const fire = () => Array.from({ length: 24 }, (_, i) => tick1(w, {
    ...ui([], i === 0 ? BTN.light : 0),
    aim: { from: { x: 256, y: 14.6, z: 54 }, dir: { x: 0, y: 0, z: 1 } },
  })).flat();
  const first = fire();
  expect(evs(first, 'emeraldRay')).toHaveLength(1);
  expect(evs(first, 'hit').map(h => h.target)).toEqual([dummy.id]);
  expect(evs(first, 'hit')[0].damage).toBeGreaterThan(0);
  expect(p.vitals!.mana).toBeLessThan(mana);
  expect(w.entities.some(e => e.projectile)).toBe(false);
  expect(far.vitals!.hp).toBe(far.vitals!.hpMax);
  w.physics.addBarrier(999999, { x: 256, y: 15, z: 62 }, [2, 2, 0.15], 0);
  tick1(w);
  const second = fire();
  expect(evs(second, 'hit')).toHaveLength(0);
  expect(evs(second, 'emeraldRay')[0]?.to.z).toBeLessThan(62.1);
  w.dispose();
});

it('keeps the emerald in the bucket until there is room, then allows switching back and forth', async () => {
  const { w, p, prog } = await village({ populate: false });
  stand(w, 243.6, 88.15);
  for (let i = 0; i < 30; i++) tick1(w);
  const prior = prog().equipment.staff;
  const attack = ui([], BTN.light);
  tick1(w, attack);
  for (let i = 0; i < 600; i++) tick1(w, { ...ui([]), held: BTN.light });
  expect(prog().inventory[EMERALD]).toBeUndefined();
  expect(p.combat!.action).toBeNull();
  tick1(w);
  const before = { ...prog().inventory };
  for (let i = 0; i < INVENTORY_CAP; i++) prog().inventory['filler' + i] = 1;
  expect(tick1(w, attack)).toEqual([]);
  expect(p.wellStart).toBeDefined();
  expect(prog().inventory[EMERALD]).toBeUndefined();
  prog().inventory = before;
  tick1(w);
  tick1(w, attack);
  expect(prog().equipment.staff).toBe(EMERALD);
  tick1(w, ui([], BTN.swapWeapon));
  expect(prog().equipment.staff).toBe(prior);
  tick1(w);
  tick1(w, ui([], BTN.swapWeapon));
  expect(prog().equipment.staff).toBe(EMERALD);
  w.dispose();
});
