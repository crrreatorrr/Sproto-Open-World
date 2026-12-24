import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HubItemsFeature } from '../../src/app/hubItems';
import { HubLink, type HubApi } from '../../src/hub/link';
import type { LooksFrame } from '../../src/render/looks/HubLooks';
import { HubItemsScreen } from '../../src/ui/hubItems';
import type { MenuNav } from '../../src/ui/MenuNav';
import { ItemsHub, settle } from '../hub/itemsHub';

/** The account's items on the player (src/app/hubItems.ts): when their code comes, and what they wait for. */

const element = () => ({ append() {}, dataset: {} });
const frame = { player: {}, body: {} } as unknown as LooksFrame;

function enter(hub: ItemsHub, signedIn = true) {
  const link = new HubLink(hub as unknown as HubApi);
  link.bankable = signedIn;
  link.init = (signedIn ? hub.init() : null) as HubLink['init'];
  const looks = { frame: vi.fn(), dispose: vi.fn(), shown: {} };
  const load = vi.fn(async () => ({ HubLooks: vi.fn(function () { return looks; }) }) as never);
  const changed = vi.fn(), signIn = vi.fn();
  const feature = new HubItemsFeature(link, { ui: element() as unknown as HTMLElement, nav: {} as MenuNav, compile: async () => {}, changed, signIn }, load);
  return { feature, link, load, looks, changed };
}

beforeEach(() => vi.stubGlobal('document', { createElement: element }));
afterEach(() => vi.unstubAllGlobals());

describe('the hub items in play', () => {
  it('nothing worn: no code is fetched, however long the game goes on', async () => {
    const { feature, load } = enter(new ItemsHub('hpos_speed_trail'));
    for (let i = 0; i < 100; i++) feature.frame(frame);
    await settle();
    expect(load).not.toHaveBeenCalled();
  });

  it('what is worn is drawn from the visit\'s own answer: the list may never come', async () => {
    const hub = new ItemsHub('hpos_speed_trail');
    hub.row = { trail: 'hpos_speed_trail' };
    hub.gate = new Promise(() => {});
    const { feature, load, looks } = enter(hub);
    feature.frame(frame);
    feature.frame(frame);
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    feature.frame(frame);
    expect(looks.frame).toHaveBeenCalledWith({ trail: 'hpos_speed_trail', pet: null, outfit: null }, frame);
    expect(hub.calls).toEqual([]);
  });

  it('code that does not load is let go: play goes on without it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const hub = new ItemsHub('hpos_speed_trail');
    hub.row = { trail: 'hpos_speed_trail' };
    const { feature, load } = enter(hub);
    load.mockRejectedValue(new Error('gone'));
    feature.frame(frame);
    await settle();
    expect(() => feature.frame(frame)).not.toThrow();
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('asks for the list on its own for the name of a title, and says when it has it', async () => {
    const hub = new ItemsHub('fighter_duelist_title');
    hub.plaza = { title: 'fighter_duelist_title' };
    const { feature, changed } = enter(hub);
    expect([feature.title, hub.calls]).toEqual(['', ['getInventory']]);
    await settle();
    expect(feature.title).toBe('Duelist');
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('and where the visit could not say what is worn: the list says it', async () => {
    const hub = new ItemsHub('pet_kennel_pup');
    hub.row = { pet: 'pet_kennel_pup' };
    const init = hub.init.bind(hub);
    hub.init = () => ({ ...init(), worn: undefined }) as never;
    const { feature, load } = enter(hub);
    expect(feature.items.worn('pet')).toBeNull();
    await settle();
    feature.frame(frame);
    expect([feature.items.worn('pet'), hub.calls, load.mock.calls.length]).toEqual(['pet_kennel_pup', ['getInventory'], 1]);
  });

  it('once the visit is over what is worn stays on', async () => {
    const hub = new ItemsHub('pet_kennel_pup');
    hub.row = { pet: 'pet_kennel_pup' };
    const { feature } = enter(hub);
    hub.close();
    expect(feature.items.ended).toBe(true);
    expect(feature.items.worn('pet')).toBe('pet_kennel_pup');
  });

  it('a visit that was over before the page loaded: its list still comes, and is known to be past changing', async () => {
    const hub = new ItemsHub('pet_kennel_pup');
    const link = new HubLink(hub as unknown as HubApi);
    link.bankable = true;
    link.init = hub.init() as HubLink['init'];
    link.noteSessionState({ status: 'ended', reason: 'expired', savesContinue: true });
    const { items } = new HubItemsFeature(link, { ui: element() as unknown as HTMLElement, nav: {} as MenuNav, compile: async () => {}, changed() {}, signIn() {} });
    await items.load();
    expect([items.ended, items.status, items.owns('pet_kennel_pup')]).toEqual([true, 'ready', true]);
    await items.load();
    expect(hub.calls).toEqual(['getInventory']);
  });

  it('news of the visit draws the open screen anew: its Sign in comes with the SDK’s word that the visit is over', () => {
    const { link } = enter(new ItemsHub());
    const redraw = vi.spyOn(HubItemsScreen.prototype, 'redraw');
    link.noteSessionState({ status: 'ended', reason: 'expired', savesContinue: true });
    expect(redraw).toHaveBeenCalledTimes(1);
    redraw.mockRestore();
  });

  it('nobody signed in: nothing is worn and the hub is not asked', async () => {
    const hub = new ItemsHub('pet_kennel_pup');
    const { feature, load } = enter(hub, false);
    feature.frame(frame);
    await settle();
    expect([load.mock.calls.length, hub.calls, feature.items.status]).toEqual([0, [], 'signed-out']);
  });

  it('nothing on the way to Play waits for the items', () => {
    const app = fs.readFileSync(path.join(import.meta.dirname, '../../src/app/App.ts'), 'utf8');
    const uses = app.split('\n').filter((l) => /loadHubItems\(|hubItems\b/.test(l) && !/^\s*(\/?\*|import)/.test(l));
    expect(uses.length).toBeGreaterThan(5);
    // One call, let go; and no other line awaits anything of them.
    expect(uses.filter((l) => l.includes('this.loadHubItems('))).toEqual([expect.stringMatching(/^\s*void this\.loadHubItems\(link\);$/)]);
    expect(uses.filter((l) => /\bawait\b/.test(l) && !l.includes("import('./hubItems')"))).toEqual([]);
  });
});
