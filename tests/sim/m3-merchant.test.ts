import { describe, expect, it } from 'vitest';
import { ITEMS } from '../../src/content/items';
import { JET_PARTS } from '../../src/content/jetpack';
import { MERCHANTS, merchantPrice } from '../../src/content/loot';
import { WEAPON_BOX_SHOPS } from '../../src/content/packs/overworldMix';
import type { UiAction } from '../../src/sim/commands';
import { BTN } from './combatHelpers';
import { choose, evs, interact, standBy, tick1, ui, village } from './m3Helpers';

/** Plan §5 the merchant: buy{merchant, item}, only while its shop is open, stock and price enforced. */

const buy = (item: string): UiAction => ({ kind: 'buy', merchant: 'merchant_village', item });

async function shopOpen(sprouts = 1000) {
  const v = await village();
  v.prog().sprouts = sprouts;
  standBy(v.w, 'merchant_village');
  const e1 = tick1(v.w, interact());
  expect(evs(e1, 'talk')).toMatchObject([{ npc: 'merchant_village', node: 'hello' }]);
  const e2 = tick1(v.w, choose(0)); // "Show me your wares."
  expect(evs(e2, 'dialogueEnd').length).toBe(1);
  expect(v.prog().shop).toBe('merchant_village');
  expect(v.prog().dialogue).toBeNull();
  return v;
}

describe('the merchant (plan §5)', () => {
  it('sells Nobu, two charms, +1 Tonic charge, the Jetpack and its parts and (after Scrapjaw) the Seeker Swarm tome', () => {
    expect(Object.keys(MERCHANTS.merchant_village.stock).sort()).toEqual(['charm_jetpack', 'charm_quick_step', 'charm_second_wind', 'jet_fuel_cell', 'jet_fuel_purifier', 'staff_brick_phone', 'staff_nobu', 'tome_seeker_swarm', 'tonic_upgrade']);
  });

  it('sells one Jetpack for 300 Sprouts, and it flies in the charm slot', async () => {
    const { w, prog } = await shopOpen();
    expect(evs(tick1(w, ui([buy('charm_jetpack')])), 'bought')).toMatchObject([{ item: 'charm_jetpack', price: 300 }]);
    expect(prog().sprouts).toBe(700);
    expect(evs(tick1(w, ui([buy('charm_jetpack')])), 'refused')).toMatchObject([{ action: 'buy', reason: 'Sold out.' }]);
    tick1(w, ui([{ kind: 'equip', item: 'charm_jetpack' }]));
    expect(prog().equipment.charm).toBe('charm_jetpack');
    w.dispose();
  });

  it('sells as many of each Jetpack part as fit on the Jetpack, then is sold out', async () => {
    const { w, prog } = await shopOpen();
    for (const [item, price] of [['jet_fuel_cell', 60], ['jet_fuel_purifier', 90]] as const) {
      expect(MERCHANTS.merchant_village.stock[item]).toBe(JET_PARTS[item].max);
      const before = prog().sprouts;
      for (let i = 0; i < JET_PARTS[item].max; i++) expect(evs(tick1(w, ui([buy(item)])), 'bought')).toMatchObject([{ item, price }]);
      expect(prog().inventory[item]).toBe(JET_PARTS[item].max);
      expect(prog().sprouts).toBe(before - price * JET_PARTS[item].max);
      expect(evs(tick1(w, ui([buy(item)])), 'refused')).toMatchObject([{ action: 'buy', reason: 'Sold out.' }]);
    }
    w.dispose();
  });

  it('buy is refused while the shop is closed, even standing next to the merchant', async () => {
    const { w, prog } = await village();
    prog().sprouts = 1000;
    standBy(w, 'merchant_village');
    const e = tick1(w, ui([buy('staff_nobu')]));
    expect(evs(e, 'refused')).toMatchObject([{ action: 'buy', reason: 'That shop is not open.' }]);
    expect(prog().inventory.staff_nobu).toBeUndefined();
    expect(prog().sprouts).toBe(1000);
    w.dispose();
  });

  it('"Not today." does not open the shop', async () => {
    const { w, prog } = await village();
    standBy(w, 'merchant_village');
    tick1(w, interact());
    tick1(w, choose(1));
    expect(prog().shop).toBeNull();
    expect(prog().dialogue).toBeNull();
    w.dispose();
  });

  it('with the shop open: the price is deducted, the item arrives, the stock runs out', async () => {
    const { w, prog } = await shopOpen(300);
    const e = tick1(w, ui([buy('staff_nobu')]));
    expect(evs(e, 'bought')).toMatchObject([{ merchant: 'merchant_village', item: 'staff_nobu', price: ITEMS.staff_nobu.price }]);
    expect(evs(e, 'itemGained')).toMatchObject([{ item: 'staff_nobu', count: 1 }]);
    expect(prog().sprouts).toBe(300 - 120);
    expect(prog().inventory.staff_nobu).toBe(1);
    // One in stock: the second is sold out, and costs nothing.
    const e2 = tick1(w, ui([buy('staff_nobu')]));
    expect(evs(e2, 'refused')).toMatchObject([{ action: 'buy', reason: 'Sold out.' }]);
    expect(prog().sprouts).toBe(180);
    expect(prog().inventory.staff_nobu).toBe(1);
    w.dispose();
  });

  it('an item the merchant does not stock is refused', async () => {
    const { w, prog } = await shopOpen();
    const e = tick1(w, ui([buy('staff_fighters_might')]));
    expect(evs(e, 'refused')).toMatchObject([{ action: 'buy' }]);
    expect(prog().inventory.staff_fighters_might).toBeUndefined();
    expect(prog().sprouts).toBe(1000);
    w.dispose();
  });

  it('not enough Sprouts is refused and changes nothing', async () => {
    const { w, prog } = await shopOpen(79);
    const e = tick1(w, ui([buy('charm_quick_step')]));
    expect(evs(e, 'refused')).toMatchObject([{ action: 'buy', reason: 'Not enough Sprouts.' }]);
    expect(prog().sprouts).toBe(79);
    expect(prog().inventory.charm_quick_step).toBeUndefined();
    expect(w.world.flags['bought:merchant_village:charm_quick_step'] ?? 0).toBe(0);
    w.dispose();
  });

  it('the Tonic Flask raises the tonic maximum by one, for good', async () => {
    const { w, prog } = await shopOpen();
    tick1(w, ui([buy('tonic_upgrade')]));
    expect(prog().tonics).toEqual({ charges: 4, max: 4 });
    w.dispose();
  });

  it('a shop for another merchant is refused', async () => {
    const { w, prog } = await shopOpen();
    const e = tick1(w, ui([{ kind: 'buy', merchant: 'merchant_elsewhere', item: 'staff_nobu' }]));
    expect(evs(e, 'refused')).toMatchObject([{ action: 'buy', reason: 'That shop is not open.' }]);
    expect(prog().sprouts).toBe(1000);
    w.dispose();
  });

  it('closeMenu closes the shop: buying is refused again and gameplay input works', async () => {
    const { w, p, prog } = await shopOpen();
    // While the shop is open, attack input is ignored.
    tick1(w, ui([], BTN.light));
    expect(p.combat!.action).toBeNull();
    tick1(w, ui([{ kind: 'closeMenu' }]));
    expect(prog().shop).toBeNull();
    const e = tick1(w, ui([buy('staff_nobu')]));
    expect(evs(e, 'refused')).toMatchObject([{ action: 'buy', reason: 'That shop is not open.' }]);
    tick1(w, ui([], BTN.light));
    expect(p.combat!.action?.kind).toBe('attack');
    w.dispose();
  });

  it('several purchases in one tick are each validated in order', async () => {
    const { w, prog } = await shopOpen(200);
    const e = tick1(w, ui([buy('staff_nobu'), buy('charm_quick_step'), buy('charm_second_wind')]));
    expect(evs(e, 'bought').map((b) => b.item)).toEqual(['staff_nobu', 'charm_quick_step']);
    expect(evs(e, 'refused')).toMatchObject([{ action: 'buy', reason: 'Not enough Sprouts.' }]);
    expect(prog().sprouts).toBe(0);
    w.dispose();
  });
});

/** QA OW-002: a Weapon Box charges the price on its stock line and holds back guns above your level. */
describe('the Weapon Box (OW-002)', () => {
  const box = WEAPON_BOX_SHOPS.find((b) => b.id === 'weapon_box_sproutvale')!;
  const buyGun = (item: string): UiAction => ({ kind: 'buy', merchant: box.id, item });

  async function boxOpen(sprouts: number, level: number) {
    const v = await village();
    v.prog().sprouts = sprouts;
    v.prog().level = level;
    v.prog().shop = box.id; // the box's dialogue opens it; the sim only checks the open shop
    return v;
  }

  it('every Weapon Box gun costs its listed price', async () => {
    for (const g of box.guns) {
      const { w, prog } = await boxOpen(1000, 30);
      const e = tick1(w, ui([buyGun(g.item)]));
      expect(evs(e, 'bought')).toMatchObject([{ merchant: box.id, item: g.item, price: g.price }]);
      expect(prog().sprouts).toBe(1000 - g.price);
      expect(prog().inventory[g.item]).toBe(1);
      w.dispose();
    }
  });

  it('a gun is not free with no Sprouts', async () => {
    const { w, prog } = await boxOpen(0, 30);
    const e = tick1(w, ui([buyGun('gun_handgun')]));
    expect(evs(e, 'bought')).toEqual([]);
    expect(evs(e, 'refused')).toMatchObject([{ action: 'buy', reason: 'Not enough Sprouts.' }]);
    expect(prog().inventory.gun_handgun).toBeUndefined();
    w.dispose();
  });

  it('a gun above your level is refused and changes nothing', async () => {
    const { w, prog } = await boxOpen(1000, 2);
    const e = tick1(w, ui([buyGun('gun_shotgun')])); // minLevel 3
    expect(evs(e, 'refused')).toMatchObject([{ action: 'buy', reason: 'Reach level 3 first.' }]);
    expect(prog().sprouts).toBe(1000);
    expect(prog().inventory.gun_shotgun).toBeUndefined();
    expect(w.world.flags[`bought:${box.id}:gun_shotgun`] ?? 0).toBe(0);
    expect(evs(tick1(w, ui([buyGun('gun_machinepistol')])), 'bought')).toMatchObject([{ price: 110 }]); // minLevel 2
    w.dispose();
  });

  it('every item any merchant stocks has a price', () => {
    for (const [id, m] of Object.entries(MERCHANTS)) {
      for (const item of Object.keys(m.stock)) expect(merchantPrice(id, item), `${id} ${item}`).toBeGreaterThan(0);
    }
  });
});
