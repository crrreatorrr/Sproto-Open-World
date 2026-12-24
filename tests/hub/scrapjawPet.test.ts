import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Q_SCRAPJAW } from '../../src/content/packs/m5';
import type { HubApi } from '../../src/hub/link';
import { NOT_CONFIRMED, SCRAPJAW_PET, ScrapjawPet } from '../../src/hub/scrapjawPet';
import { loadGoals, type GoalCalls, type HubInit } from '../../src/hub/sdkNext';
import { migrate } from '../../src/save/migrations';
import { SAVE_SCHEMA, type SaveFile } from '../../src/save/schema';

/**
 * This game's own hub item (src/hub/scrapjawPet.ts), on a stand-in for the SDK's goals that behaves
 * as 0.17.0's: `reportGoal` never rejects and answers the new items, `announceEarned` shows an item
 * once the inventory has it. accountVisit.test.ts runs the same on the real SDK.
 */
const fixture = migrate(JSON.parse(fs.readFileSync(path.join(__dirname, '../save/fixtures', `save-v${SAVE_SCHEMA}.json`), 'utf8')) as object);
const save = (beaten: boolean): SaveFile => ({ ...fixture, world: { ...fixture.world, flags: beaten ? { 'boss.scrapjaw.dead': 1 } : {} } });
const EARNED = 'You earned Scrapjaw. Use it in the plaza.';

let owned: string[];
let time: number;
let said: string[];
beforeEach(() => {
  owned = ['pet_starter'];
  time = 0;
  said = [];
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

/** What the hub does with the report: grants, grants and loses the answer, never gets it, or has the rule off. */
type Hub = 'grants' | 'lost answer' | 'unreachable' | 'rule off';

function setup(how: { hub: Hub }, init: Partial<HubInit> = {}) {
  const report = vi.fn(async (_api: object, _init: HubInit, _goal: string) => {
    if (how.hub === 'unreachable' || how.hub === 'rule off') return [];
    const isNew = !owned.includes(SCRAPJAW_PET);
    owned = [...new Set([...owned, SCRAPJAW_PET])];
    return isNew && how.hub === 'grants' ? [SCRAPJAW_PET] : [];
  });
  const goals: GoalCalls = {
    reportGoal: report,
    announceEarned: async (_api, start, show, granted) => {
      if (how.hub !== 'unreachable' && granted.some((id) => owned.includes(id) && !start.items?.includes(id))) show({ text: EARNED });
    },
  };
  const inventory = vi.fn(async () => {
    if (how.hub === 'unreachable') throw new TypeError('Failed to fetch');
    return { items: owned.map((id) => ({ id })) };
  });
  const api = { getInventory: inventory } as unknown as HubApi;
  const load = vi.fn(async (): Promise<GoalCalls | null> => goals);
  const pet = new ScrapjawPet({ api, init: { items: [...owned], ...init } as unknown as HubInit }, load, () => time);
  pet.say = (text) => void said.push(text);
  return { pet, report, load, api, inventory };
}

describe('Pet Scrapjaw', () => {
  it('goes by the flag that beating Scrapjaw sets', () => {
    expect(Q_SCRAPJAW.steps.find((s) => s.id === 'boss')?.onComplete).toContainEqual({ setFlag: 'boss.scrapjaw.dead' });
  });

  it('is asked for once, when the account’s save has the win', async () => {
    const { pet, report, load } = setup({ hub: 'grants' });
    await pet.check(null);
    await pet.check(save(false));
    expect(load).not.toHaveBeenCalled();
    await pet.check(save(true));
    time += 600_000;
    await pet.check(save(true));
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0][2]).toBe('openworld.boss_defeated');
    expect(said).toEqual([EARNED]);
  });

  it('is not asked for when the account has it already', async () => {
    owned.push(SCRAPJAW_PET);
    const { pet, load } = setup({ hub: 'grants' });
    await pet.check(save(true));
    expect(load).not.toHaveBeenCalled();
    expect(said).toEqual([]);
  });

  it('two saves in a row ask once', async () => {
    const { pet, report } = setup({ hub: 'grants' });
    await Promise.all([pet.check(save(true)), pet.check(save(true))]);
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('a lost answer: the inventory says it, and it is over', async () => {
    const { pet, report } = setup({ hub: 'lost answer' });
    await pet.check(save(false));
    await pet.check(save(true));
    expect(said).toEqual([EARNED]);
    time += 600_000;
    await pet.check(save(true));
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('unconfirmed: never “earned”, said once as not confirmed, asked again after a minute until it is there', async () => {
    const how: { hub: Hub } = { hub: 'unreachable' };
    const { pet, report } = setup(how);
    await pet.check(save(false));
    await pet.check(save(true));
    expect(said).toEqual([NOT_CONFIRMED]);
    time += 59_000;
    await pet.check(save(true));
    expect(report).toHaveBeenCalledTimes(1);
    time += 1_000;
    await pet.check(save(true));
    expect(report).toHaveBeenCalledTimes(2);
    expect(said).toEqual([NOT_CONFIRMED]);
    how.hub = 'grants';
    time += 300_000;
    await pet.check(save(true));
    expect(said).toEqual([NOT_CONFIRMED, EARNED]);
  });

  it('a hub that never confirms it is asked less and less often, with one look at the inventory each time', async () => {
    const { pet, report, inventory } = setup({ hub: 'rule off' });
    const asked: number[] = [];
    // A save every half minute, for four hours.
    for (; time <= 4 * 3_600_000; time += 30_000) {
      const before = report.mock.calls.length;
      await pet.check(save(true));
      if (report.mock.calls.length > before) asked.push(time / 60_000);
    }
    expect(asked).toEqual([0, 1, 6, 21, 81, 141, 201]);
    expect(inventory).toHaveBeenCalledTimes(asked.length);
    expect(said).toEqual([]);
  });

  it('an item that arrived while the page loaded is new: said once, and not asked for', async () => {
    owned.push(SCRAPJAW_PET);
    const { pet, report } = setup({ hub: 'grants' }, { newItems: [SCRAPJAW_PET] });
    await pet.check(save(true));
    time += 600_000;
    await pet.check(save(true));
    expect(said).toEqual([EARNED]);
    expect(report).not.toHaveBeenCalled();
  });

  it('confirmed, but the hub’s list with its name does not come: said without the name', async () => {
    const { pet, load } = setup({ hub: 'lost answer' });
    const goals = (await load())!;
    goals.announceEarned = async () => {};
    await pet.check(save(true));
    expect(said).toEqual([expect.stringMatching(/new hub item/)]);
  });

  it('an old win that cannot be confirmed is not news: nothing is said', async () => {
    const { pet } = setup({ hub: 'unreachable' });
    await pet.check(save(true));
    expect(said).toEqual([]);
  });

  it('the hub could not read the items at load: an item that may be old is not called new', async () => {
    const { pet, report } = setup({ hub: 'lost answer' }, { items: [] });
    await pet.check(save(true));
    expect(report).toHaveBeenCalledTimes(1);
    expect(said).toEqual([]);
    time += 600_000;
    await pet.check(save(true));
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('a hub that has no items yet is not asked again and again', async () => {
    const { pet, report, api } = setup({ hub: 'unreachable' });
    api.getInventory = () => Promise.reject(Object.assign(new Error('unsupported'), { code: 'unsupported' }));
    await pet.check(save(true));
    time += 600_000;
    await pet.check(save(true));
    expect(report).toHaveBeenCalledTimes(1);
    expect(said).toEqual([]);
  });

  it('without a hub session, or with an SDK without goals, nothing happens and nothing is said', async () => {
    const offline = new ScrapjawPet({ api: null, init: null }, () => Promise.reject(new Error('asked')));
    offline.say = (text) => void said.push(text);
    await offline.check(save(true));
    const { pet, load } = setup({ hub: 'grants' });
    load.mockResolvedValue(null);
    await pet.check(save(false));
    await pet.check(save(true));
    await pet.check(save(true));
    expect(load).toHaveBeenCalledTimes(1);
    expect(said).toEqual([]);
  });

  it('the SDK file with the goals is found where the vendored SDK has one', async () => {
    const has = fs.existsSync(path.join(__dirname, '../../vendor/hub-sdk/dist/entry/inventory.js'));
    const goals = await loadGoals();
    expect(typeof goals?.reportGoal).toBe(has ? 'function' : 'undefined');
    expect(typeof goals?.announceEarned).toBe(has ? 'function' : 'undefined');
  });
});
