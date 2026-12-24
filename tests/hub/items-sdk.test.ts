import { describe, expect, it, vi } from 'vitest';
import * as core from '@metaverse/hub-sdk/core';
import { HUB_GAME_ID } from '../../src/hub/config';
import { HubItems } from '../../src/hub/items';
import { hasHubItems, type ItemsApi } from '../../src/hub/itemsSdk';
import { startHub, type HubApi } from '../../src/hub/link';

/**
 * The same against the hub SDK itself and its own mock hub (0.17.0). The vendored 0.16.1 has neither:
 * these tests skip themselves until it is replaced.
 */
interface MockHub {
  enter(game: string): Promise<string>;
  page(game: string, opts: { hash: string }): { env: Parameters<typeof core.createHubSdk>[0] };
  player(): { give(id: string): void };
  plaza(): { rpc(id: string, body: object): Promise<unknown> };
  fail(rpc: string, how: string | { error: string }, times?: number): void;
  calls(rpc: string): number;
}
const mock = (await import('@metaverse/hub-sdk/mock')) as unknown as { createMockHub?(opts?: { features?: string[] }): MockHub };
const ready = typeof mock.createMockHub === 'function';

async function visit(hub: MockHub) {
  const page = hub.page(HUB_GAME_ID, { hash: await hub.enter(HUB_GAME_ID) });
  const link = await startHub({ api: core.createHubSdk(page.env) as HubApi, starting: true }).ready;
  return { link, api: link.api as unknown as ItemsApi & { rpc(id: string): Promise<unknown> } };
}

describe.skipIf(!ready)('hub items over hub SDK 0.17.0', () => {
  const hubWith = (...ids: string[]) => {
    const hub = mock.createMockHub!();
    for (const id of ids) hub.player().give(id);
    return hub;
  };

  it('knows the three looks, what gives them, and the slots they go in', async () => {
    const hub = hubWith('hpos_speed_trail');
    const { link, api } = await visit(hub);
    expect(hasHubItems(api, link.bankable)).toBe(true);
    const items = new HubItems(api, link.init);
    await items.load();
    expect(items.rows().filter((r) => r.kind === 'wear').map((r) => [r.id, r.owned])).toEqual([['hpos_speed_trail', true], ['pet_kennel_pup', false], ['duel_warlock_robe', false]]);
    expect(items.rows().filter((r) => r.kind === 'reward').map((r) => r.id)).toEqual(['pet_scrapjaw']);
    expect(await items.toggle('hpos_speed_trail')).toBe('saved');
    // The next visit wears it from its first answer.
    const next = await visit(hub);
    expect(new HubItems(next.api, next.link.init).worn('trail')).toBe('hpos_speed_trail');
  });

  it('a hub from before the items has none', async () => {
    const { link, api } = await visit(mock.createMockHub!({ features: [] }));
    expect(link.bankable).toBe(true);
    expect(hasHubItems(api, link.bankable)).toBe(false);
  });

  it('a read that fails, a lost answer and a closed visit', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const hub = hubWith('pet_kennel_pup');
    const { link, api } = await visit(hub);
    const items = new HubItems(api, link.init);
    hub.fail('inventory.get', 'offline', 3);
    await items.load();
    expect(items.status).toBe('failed');
    await items.load();
    while (items.status === 'failed') await items.load();
    hub.fail('loadout.equip', 'lost_answer', 1);
    expect(await items.toggle('pet_kennel_pup')).toBe('saved');
    hub.fail('loadout.equip', { error: 'maintenance' }, 1);
    expect(await items.toggle('pet_kennel_pup')).toBe('later');
    hub.fail('loadout.equip', { error: 'unsupported' }, 1);
    expect(await items.toggle('pet_kennel_pup')).toBe('refused');
    await api.rpc('session.close');
    expect(await items.toggle('pet_kennel_pup')).toBe('ended');
    expect(items.worn('pet')).toBe('pet_kennel_pup');
  });
});
