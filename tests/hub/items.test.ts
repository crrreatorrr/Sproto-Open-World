import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HubItems } from '../../src/hub/items';
import { HubLink, type HubApi } from '../../src/hub/link';
import { ItemsHub, settle, type Trouble } from './itemsHub';

/** The account's items from every game (src/hub/items.ts). */

const ALL = ['hpos_speed_trail', 'pet_kennel_pup', 'duel_warlock_robe', 'fighter_duelist_title', 'pet_scrapjaw'];
const visit = (hub: ItemsHub) => new HubItems(hub, hub.init());
const names = (items: HubItems) => items.rows().map((r) => r.name);
async function loaded(hub: ItemsHub): Promise<HubItems> {
  const items = visit(hub);
  await items.load();
  return items;
}

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('hub items: whether there are any', () => {
  it('a hub without them shows nothing', () => {
    const hub = new ItemsHub();
    const link = new HubLink(hub as unknown as HubApi);
    link.bankable = true;
    expect(link.hasItems).toBe(true);
    hub.features = [];
    expect(link.hasItems).toBe(false);
    expect(new HubLink(null).hasItems).toBe(false);
  });

  it('without a visit the screen can still ask to sign in', async () => {
    const hub = new ItemsHub();
    hub.session = false;
    expect(new HubLink(hub as unknown as HubApi).hasItems).toBe(true);
    const items = new HubItems(hub, null);
    await items.load();
    expect(items.status).toBe('signed-out');
    expect(hub.calls).toEqual([]);
  });
});

describe('hub items: what is worn', () => {
  it("comes with the visit's own answer, without another call", () => {
    const hub = new ItemsHub(...ALL);
    hub.plaza = { trail: 'hpos_speed_trail', title: 'fighter_duelist_title' };
    hub.row = { pet: 'pet_kennel_pup' };
    const items = visit(hub);
    expect([items.worn('trail'), items.worn('pet'), items.worn('outfit')]).toEqual(['hpos_speed_trail', 'pet_kennel_pup', null]);
    expect(hub.calls).toEqual([]);
  });

  it('an answer that is no answer wears nothing', () => {
    for (const worn of [undefined, null, 'x', [], { trail: 5, 'a b': 'x', pet: 'no spaces here' }]) {
      const items = new HubItems(new ItemsHub(), { worn } as never);
      expect([items.worn('trail'), items.worn('pet')]).toEqual([null, null]);
    }
  });

  it('nothing on purpose stays nothing, whatever is worn in the plaza', async () => {
    const hub = new ItemsHub(...ALL);
    hub.plaza = { trail: 'hpos_speed_trail', pet: 'pet_kennel_pup' };
    const items = await loaded(hub);
    expect(await items.toggle('hpos_speed_trail')).toBe('saved');
    expect(hub.row).toEqual({ trail: null });
    // The slot this change did not name still shows the plaza's.
    expect([items.worn('trail'), items.worn('pet')]).toEqual([null, 'pet_kennel_pup']);
  });
});

describe('hub items: the list', () => {
  it('has what is used here, then this game\'s own reward, then the titles', async () => {
    const items = await loaded(new ItemsHub('hpos_speed_trail'));
    expect(names(items)).toEqual(['Speed Trail', 'Kennel Pup', 'Warlock Robe', 'Scrapjaw', 'Duelist']);
    const [trail, pup] = items.rows();
    expect(trail).toMatchObject({ kind: 'wear', owned: true, worn: false, does: 'A speed trail when you run.' });
    expect(pup).toMatchObject({ kind: 'wear', owned: false, howTo: 'Free every dog in NOBU: Saviour Dog.' });
    expect(items.rows()[3]).toMatchObject({ kind: 'reward', does: 'Not worn here. Used in HPOS10I and the plaza.' });
    expect(items.rows()[4]).toMatchObject({ kind: 'title', does: 'A title. Titles are chosen in the plaza.' });
  });

  it('shows 18+ things only to an account that said yes, and never draws one without it', async () => {
    const hub = new ItemsHub('test_mature_pet', 'test_mature_title');
    hub.row = { pet: 'test_mature_pet' };
    hub.plaza = { title: 'test_mature_title' };
    const items = await loaded(hub);
    expect(names(items)).not.toContain('Grown-up Pet');
    expect(names(items)).not.toContain('Grown-up');
    expect([items.worn('pet'), items.title]).toEqual([null, '']);
    hub.matureOk = true;
    await items.load();
    expect(names(items)).toContain('Grown-up Pet');
    expect([items.worn('pet'), items.title]).toEqual(['test_mature_pet', 'Grown-up']);
  });

  it('leaves out what is not out yet and what is gone', async () => {
    const items = await loaded(new ItemsHub('test_soon', 'test_gone'));
    expect(names(items)).not.toContain('Soon');
    expect(names(items)).not.toContain('Gone');
  });

  it("has the title's name once the list is here", async () => {
    const hub = new ItemsHub(...ALL);
    hub.plaza = { title: 'fighter_duelist_title' };
    const items = visit(hub);
    expect(items.title).toBe('');
    await items.load();
    expect(items.title).toBe('Duelist');
  });

  it.each<Trouble>(['offline', 'empty', 'nothing', { code: 'inventory_unavailable' }])('that did not load (%o) is never an empty one', async (trouble) => {
    const hub = new ItemsHub(...ALL);
    hub.trouble.getInventory.push(trouble);
    const items = await loaded(hub);
    expect([items.status, items.inventory]).toEqual(['failed', null]);
    await items.load();
    expect([items.status, items.rows().length]).toEqual(['ready', 5]);
    // Failing later, the last good copy stays, and so does what is worn.
    await items.toggle('hpos_speed_trail');
    hub.trouble.getInventory.push(trouble);
    await items.load();
    expect([items.status, items.rows().length, items.worn('trail')]).toEqual(['failed', 5, 'hpos_speed_trail']);
  });

  it('an older answer that comes late is dropped', async () => {
    const hub = new ItemsHub(...ALL);
    const items = await loaded(hub);
    let open = () => {};
    hub.gate = new Promise((r) => (open = r));
    const slow = items.load();
    hub.gate = null;
    expect(await items.toggle('pet_kennel_pup')).toBe('saved');
    hub.row = {};
    open();
    await slow;
    await settle();
    expect(items.worn('pet')).toBe('pet_kennel_pup');
  });
});

describe('hub items: a change', () => {
  it('is worn once the hub has saved it, and says meanwhile what is being saved', async () => {
    const hub = new ItemsHub(...ALL);
    const items = await loaded(hub);
    let open = () => {};
    hub.gate = new Promise((r) => (open = r));
    const change = items.toggle('duel_warlock_robe');
    expect([items.saving, items.worn('outfit')]).toEqual(['duel_warlock_robe', null]);
    // One at a time: a second press is not sent.
    expect(await items.toggle('pet_kennel_pup')).toBe('too-many');
    open();
    expect(await change).toBe('saved');
    expect([items.saving, items.worn('outfit')]).toEqual([null, 'duel_warlock_robe']);
    expect(hub.calls.filter((c) => c === 'equipItem')).toHaveLength(1);
  });

  it('a thing one does not have is not sent', async () => {
    const hub = new ItemsHub();
    const items = await loaded(hub);
    expect(await items.toggle('pet_kennel_pup')).toBe('not-owned');
    expect(await items.toggle('fighter_duelist_title')).toBe('not-owned');
    expect(hub.calls).toEqual(['getInventory']);
  });

  it.each([
    ['not_owned', 'not-owned'], ['bad_slot', 'bad-slot'], ['stale_seq', 'stale'], ['rate_limited', 'too-many'],
  ] as const)('refused with %s, as an answer or as an error, is %s', async (reason, result) => {
    const hub = new ItemsHub(...ALL);
    const items = await loaded(hub);
    hub.trouble.equipItem.push({ code: reason });
    expect(await items.toggle('hpos_speed_trail')).toBe(result);
    const equip = hub.equipItem;
    hub.equipItem = async () => ({ ok: false, slots: { pet: 'pet_kennel_pup' }, reason }) as never;
    expect(await items.toggle('hpos_speed_trail')).toBe(result);
    hub.equipItem = equip;
    expect(items.worn('trail')).toBeNull();
    // The hub's own row came with the refusal: another device had changed it.
    if (result !== 'not-owned') expect(items.worn('pet')).toBe('pet_kennel_pup');
  });

  it.each([['maintenance', 'later'], ['unsupported', 'refused'], ['a_new_code', 'refused']] as const)('answered with %s was not made: %s, and nothing is looked up', async (code, result) => {
    const hub = new ItemsHub(...ALL);
    const items = await loaded(hub);
    hub.trouble.equipItem.push({ code });
    expect(await items.toggle('hpos_speed_trail')).toBe(result);
    hub.equipItem = async () => ({ ok: false, slots: {}, reason: code }) as never;
    expect(await items.toggle('hpos_speed_trail')).toBe(result);
    expect(hub.calls).toEqual(['getInventory', 'equipItem']);
    expect([items.status, items.saving, items.worn('trail')]).toEqual(['ready', null, null]);
  });

  it.each([{ code: 'timeout' }, { code: 'rpc_failed', status: 502 }, { code: 'maintenance_page', status: 503 }])('whose request failed on its way (%o) may have been made', async (error) => {
    const hub = new ItemsHub(...ALL);
    const items = await loaded(hub);
    hub.equipItem = () => Promise.reject(Object.assign(new Error(error.code), error));
    expect(await items.toggle('hpos_speed_trail')).toBe('no-answer');
    expect(hub.calls).toEqual(['getInventory', 'getInventory']);
  });

  it('of which only the answer was lost is looked up, not guessed', async () => {
    const hub = new ItemsHub(...ALL);
    const items = await loaded(hub);
    hub.trouble.equipItem.push('lost');
    expect(await items.toggle('hpos_speed_trail')).toBe('saved');
    expect(items.worn('trail')).toBe('hpos_speed_trail');
    hub.trouble.equipItem.push('offline');
    expect(await items.toggle('pet_kennel_pup')).toBe('no-answer');
    hub.trouble.equipItem.push('lost');
    hub.trouble.getInventory.push('offline');
    expect(await items.toggle('pet_kennel_pup')).toBe('no-answer');
    expect(items.status).toBe('failed');
  });

  it('after the visit is over says so, goes by the code, and leaves on what is worn', async () => {
    const hub = new ItemsHub(...ALL);
    hub.row = { trail: 'hpos_speed_trail' };
    const items = await loaded(hub);
    hub.close(true);
    expect(await items.toggle('hpos_speed_trail')).toBe('ended');
    expect([items.ended, items.worn('trail')]).toEqual([true, 'hpos_speed_trail']);
    const calls = hub.calls.length;
    expect(await items.toggle('hpos_speed_trail')).toBe('ended');
    await items.load();
    expect(hub.calls).toHaveLength(calls);
  });
});
