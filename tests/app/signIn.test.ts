import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { migrate } from '../../src/save/migrations';
import { SAVE_KEY, SAVE_SCHEMA, type SaveFile } from '../../src/save/schema';

/**
 * Leaving for the hub's sign-in screen (App.signIn) and what earns Pet Scrapjaw (App.checkPet), on
 * App's real methods over stand-ins, as in saveFlow.test.ts: the game in play is saved first, a save
 * that was refused is asked about, a dungeon run is only left on the player's word, and only a save
 * that was really read or written for the account is looked at.
 */
const data = new Map<string, string>();
let full = false;
const storage = {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (full) throw new Error('QuotaExceededError');
    data.set(k, v);
  },
  removeItem: (k: string) => void data.delete(k),
};
const fixture = (): SaveFile => migrate(JSON.parse(fs.readFileSync(path.join(__dirname, '../save/fixtures', `save-v${SAVE_SCHEMA}.json`), 'utf8')));
let clock = Date.parse('2026-12-21T10:00:00.000Z');
const saveWith = (sprouts: number): SaveFile => ({ ...fixture(), savedAt: new Date((clock += 1000)).toISOString(), player: { ...fixture().player, sprouts } });
const stored = () => JSON.parse(data.get(SAVE_KEY)!).player.sprouts;

type Choice = { label: string; run: () => void };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** App's own module, loaded on the page `search`. */
async function loadApp(search: string) {
  const location = { search, hash: '', href: `http://game.test/${search}`, origin: 'http://game.test', pathname: '/', assign() {} };
  vi.stubGlobal('location', location);
  vi.stubGlobal('window', { location, addEventListener() {}, setTimeout, clearTimeout, setInterval, clearInterval, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {} }) });
  vi.resetModules();
  const App: Any = (await import('../../src/app/App')).App;
  const { saveSlot, loadSave } = await import('../../src/save/slot');
  return { App, saveSlot, loadSave };
}
type Page = Awaited<ReturnType<typeof loadApp>>;

function make({ App, saveSlot, loadSave }: Page, sprouts: number) {
  loadSave();
  let panel: Choice[] = [];
  let question = '';
  const link = { signIn: vi.fn(), pet: { check: vi.fn(async () => {}) }, signInLabel: '', hasItems: true, endedText: () => '' };
  const a: Any = Object.create(App.prototype);
  Object.assign(a, {
    state: 'paused', saves: 0, conflictPanel: 0, afterConflict: null, droppingSession: false, godUsed: false, diskSave: false, hubNews: [],
    diskReady: Promise.resolve(), hubLink: link, hubLoad: Promise.resolve(link), connectHub: async () => link,
    stream: { region: { manifest: { id: 'sproutvale' } } },
    sim: { playerEntity: () => ({}), toSave: (meta: object) => ({ ...saveWith(sprouts), ...meta }) },
    input: { locked: false }, rpgHud: { saved() {} }, hud: { toast: vi.fn() }, menus: { setSave() {}, setHub: vi.fn(), title: {} },
    panels: {
      errorOpen: false,
      showChoice(text: string, c: Choice[]) {
        question = text;
        panel = c;
        this.errorOpen = true;
        return 1;
      },
      hideError() {
        this.errorOpen = false;
      },
    },
  });
  const press = (label: string) => panel.find((c) => c.label === label)!.run();
  return { a, link, press, saveSlot, asked: () => (a.panels.errorOpen ? { question, answers: panel.map((c) => c.label) } : null) };
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

let world: Page;
let dungeon: Page;
beforeAll(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('__BUILD_ID__', 'test');
  world = await loadApp('');
  dungeon = await loadApp('?dungeon=L01&shrine=x&seed=3');
}, 120_000);
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => {
  data.clear();
  full = false;
  data.set(SAVE_KEY, JSON.stringify(saveWith(100)));
});

describe('Sign in', () => {
  it('saves the game in play first, then leaves for this same address', async () => {
    const { a, link, asked } = make(world, 1500);
    link.signIn.mockImplementation(() => expect(stored()).toBe(1500));
    a.signIn();
    await settled();
    expect(asked()).toBeNull();
    expect(link.signIn.mock.calls).toEqual([[undefined]]);
  });

  it('from the Hub items screen it goes the same way: the game in play is saved first', async () => {
    const { a, link } = make(world, 1500);
    let host: Any;
    vi.doMock('../../src/app/hubItems', () => ({ HubItemsFeature: vi.fn(function (_link: unknown, h: unknown) { host = h; }) }));
    a.menus.root = {};
    await a.loadHubItems({ ...link, bankable: false });
    vi.doUnmock('../../src/app/hubItems');
    link.signIn.mockImplementation(() => expect(stored()).toBe(1500));
    host.signIn();
    await settled();
    expect(link.signIn.mock.calls).toEqual([[undefined]]);
  });

  it('at the title there is nothing to save', async () => {
    const { a, link } = make(world, 1500);
    Object.assign(a, { sim: null, state: 'title' });
    a.signIn();
    await settled();
    expect(stored()).toBe(100);
    expect(link.signIn).toHaveBeenCalledTimes(1);
  });

  it('waits for the answer when another tab played on', async () => {
    const { a, link, asked, press } = make(world, 1500);
    data.set(SAVE_KEY, JSON.stringify(saveWith(800)));
    a.signIn();
    await settled();
    expect(asked()?.answers).toEqual(['Load the newer save', 'Keep playing this one']);
    expect(link.signIn).not.toHaveBeenCalled();
    press('Keep playing this one');
    await settled();
    expect(stored()).toBe(1500);
    expect(link.signIn).toHaveBeenCalledTimes(1);
  });

  it('a save the browser refused is asked about: Stay stays', async () => {
    const { a, link, asked, press } = make(world, 1500);
    full = true;
    a.signIn();
    await settled();
    expect(asked()?.question).toMatch(/what you earned since the last save is lost/);
    expect(link.signIn).not.toHaveBeenCalled();
    press('Stay');
    await settled();
    expect(link.signIn).not.toHaveBeenCalled();
    a.signIn();
    press('Leave without saving');
    await settled();
    expect(link.signIn).toHaveBeenCalledTimes(1);
  });

  it('a dungeon run is left only on the player’s word, and the way back is the overworld', async () => {
    const { a, link, asked, press } = make(dungeon, 1500);
    a.signIn();
    await settled();
    expect(asked()?.question).toMatch(/Leaving now ends this dungeon run/);
    expect(link.signIn).not.toHaveBeenCalled();
    press('Stay');
    await settled();
    expect(asked()).toBeNull();
    expect(link.signIn).not.toHaveBeenCalled();
    a.signIn();
    press('Leave the dungeon');
    await settled();
    expect(link.signIn.mock.calls).toEqual([['?seed=3']]);
  });
});

describe('Go, to another game with the party', () => {
  /** The party as App made it, with the host App gave it. */
  async function withParty(page: Page, canTravel = true) {
    const m = make(page, 1500), settle = vi.fn(async () => {});
    let host: Any, fromPlaza: unknown;
    vi.doMock('../../src/app/party', () => ({ PartyFeature: vi.fn(function (this: Any, _link: unknown, h: unknown, from: unknown) { host = h; fromPlaza = from; Object.assign(this, { settle, news: 'NEWS', trip: true }); }) }));
    Object.assign(m.a, { menus: { ...m.a.menus, root: {} }, hud: { ...m.a.hud, root: {} } });
    Object.assign(m.link, { exitToHub: vi.fn(), canTravel });
    await m.a.loadParty(m.link, true);
    vi.doUnmock('../../src/app/party');
    return { ...m, exit: (m.link as Any).exitToHub as ReturnType<typeof vi.fn>, host, fromPlaza, settle };
  }

  it('leaves as Return to Hub does: held, saved, and once the hub has the last answer', async () => {
    const { a, exit, host, fromPlaza, settle } = await withParty(world);
    let answered = () => {};
    settle.mockReturnValue(new Promise<void>((done) => (answered = done)));
    a.state = 'playing';
    a.pause = vi.fn(() => (a.state = 'paused'));
    host.leave();
    expect([fromPlaza, a.pause.mock.calls.length, stored()]).toEqual([true, 1, 1500]);
    await settled();
    expect([settle.mock.calls.length, exit.mock.calls.length]).toEqual([1, 0]);
    answered();
    await settled();
    expect(exit).toHaveBeenCalledOnce();
  });

  it('a save that could not be written is asked about first', async () => {
    const { exit, host, asked } = await withParty(world);
    full = true;
    host.leave();
    await settled();
    expect(asked()?.question).toMatch(/what you earned since the last save is lost/);
    expect(exit).not.toHaveBeenCalled();
  });

  it('a dungeon run is left only on the player’s word', async () => {
    const { exit, host, asked, press } = await withParty(dungeon);
    host.leave();
    await settled();
    expect(asked()?.question).toMatch(/Leaving now ends this dungeon run/);
    press('Stay');
    await settled();
    expect(exit).not.toHaveBeenCalled();
    host.leave();
    press('Leave the dungeon');
    await settled();
    expect(exit).toHaveBeenCalledOnce();
  });

  it('the title and the pause menu have its line and its button; a visit without an account loads nothing', async () => {
    const { a } = await withParty(world), without = await withParty(world, false);
    a.hubNews = ['OTHER'];
    a.showHub();
    expect(a.menus.setHub.mock.lastCall[0]).toMatchObject({ news: 'OTHER NEWS', trip: true });
    expect([without.host, without.a.party]).toEqual([undefined, undefined]);
  });
});

describe('the game on this device stays here', () => {
  it('is said once, at the first visit', async () => {
    // A page on which nothing was played yet: play on this device's save keeps it.
    const page = await loadApp('');
    const visit = async (): Promise<string[]> => {
      const { a, link, saveSlot } = make(page, 1500);
      const api = { loadSave: async () => ({ data: null, updatedAt: 0 }), writeSave: async (body: unknown) => ({ data: body, updatedAt: 1 }) };
      Object.assign(link, { api, hasItems: false, status: 'connected', bankable: true, playerId: 'p1', subscribe: () => () => {} });
      vi.stubGlobal('document', { addEventListener() {} });
      vi.doMock('../../src/hub/link', () => ({ pageHubVisit: () => ({ link, ready: Promise.resolve(link) }), cameFromPlaza: () => false }));
      Object.assign(a, { state: 'title', sim: null, hubLink: null, hubLoad: null, connectHub: page.App.prototype.connectHub });
      await a.connectHub();
      expect(saveSlot.owner()).toBe('account');
      await saveSlot.followHub(null);
      return a.hubNews;
    };
    const { DEVICE_STAYS } = await import('../../src/save/deviceNote');
    expect(await visit()).toEqual([DEVICE_STAYS]);
    expect(await visit()).toEqual([]);
    vi.doUnmock('../../src/hub/link');
  }, 60_000);
});

describe('the end of a hub session', () => {
  it('the title and the pause menu go by where the save is now: a write this browser refused changes the words', async () => {
    const { a, link, saveSlot } = make(world, 1500);
    link.endedText = ((safe: { here: boolean }) => (safe.here ? 'kept here' : 'kept nowhere')) as never;
    const heard = saveSlot.subscribe(() => a.onSaveSlot());
    const shown = () => a.menus.setHub.mock.lastCall[0];
    expect(a.writeSaveNow()).toBe('saved');
    a.showHub();
    expect(shown()).toMatchObject({ ended: 'kept here', blocked: false });
    full = true;
    expect(a.writeSaveNow()).toBe('failed');
    expect(shown()).toMatchObject({ ended: 'kept nowhere', blocked: true });
    full = false;
    expect(a.writeSaveNow()).toBe('saved');
    expect(shown()).toMatchObject({ ended: 'kept here', blocked: false });
    // While a visit settles, nobody knows where the save is: nothing is said about it.
    saveSlot.hold();
    expect(shown()).toMatchObject({ owner: 'pending', ended: '' });
    heard();
    await saveSlot.followHub(null);
  });
});

describe('a page that began with a sign-in, where the hub’s own code does not load', () => {
  it('says so, plays this browser’s save, and names the reload that tries again', async () => {
    const page = await loadApp('');
    const { a, saveSlot } = make(page, 1500);
    vi.stubGlobal('document', { addEventListener() {} });
    vi.doMock('../../src/hub/link', () => ({ pageHubVisit: () => { throw new TypeError('Failed to fetch dynamically imported module'); } }));
    Object.assign(a, { state: 'title', sim: null, hubLink: null, hubLoad: null, connectHub: page.App.prototype.connectHub });
    saveSlot.subscribe(() => a.onSaveSlot());
    const shown = () => a.menus.setHub.mock.lastCall[0];
    // Without a visit there is nothing to say.
    await a.connectHub();
    a.showHub();
    expect(shown()).toMatchObject({ status: 'offline', owner: 'device', ended: '' });
    a.hubLoad = null;
    saveSlot.hold();
    expect(shown()).toMatchObject({ status: 'connecting', ended: '' });
    await a.connectHub();
    await settled();
    expect(shown()).toMatchObject({ status: 'error', error: 'not-loaded', owner: 'device', ended: expect.stringMatching(/^The sign-in did not work\..*Reload the page/) });
    vi.doUnmock('../../src/hub/link');
  }, 60_000);
});

describe('what earns Pet Scrapjaw', () => {
  const account = (slot: Page['saveSlot']) => vi.spyOn(slot, 'owner').mockReturnValue('account');

  it('a save written for the account is looked at, and one that was refused is not', () => {
    const { a, link, saveSlot } = make(world, 1500);
    const owner = account(saveSlot);
    expect(a.writeSaveNow()).toBe('saved');
    expect(link.pet.check).toHaveBeenCalledTimes(1);
    full = true;
    expect(a.writeSaveNow()).toBe('failed');
    full = false;
    data.set(SAVE_KEY, JSON.stringify(saveWith(800)));
    expect(a.writeSaveNow()).toBe('conflict');
    expect(link.pet.check).toHaveBeenCalledTimes(1);
    owner.mockRestore();
  });

  it('a God Mode session is never looked at: it saves nothing', () => {
    const { a, link, saveSlot } = make(world, 1500);
    const owner = account(saveSlot);
    a.godUsed = true;
    expect(a.writeSaveNow()).toBe('none');
    a.signIn();
    expect(link.pet.check).not.toHaveBeenCalled();
    expect(stored()).toBe(100);
    owner.mockRestore();
  });

  it('the account’s save is looked at as the title reads it; this device’s never is', () => {
    const { a, link, saveSlot } = make(world, 1500);
    a.readSave();
    expect(a.writeSaveNow()).toBe('saved');
    expect(link.pet.check).not.toHaveBeenCalled();
    const owner = account(saveSlot);
    a.readSave();
    expect(link.pet.check).toHaveBeenCalledTimes(1);
    expect(link.pet.check).toHaveBeenCalledWith(expect.objectContaining({ player: expect.objectContaining({ sprouts: 1500 }) }));
    owner.mockRestore();
  });

  it('news is a line on the title and a toast in play', () => {
    const { a } = make(world, 1500);
    a.tellHub('');
    expect(a.hud.toast).not.toHaveBeenCalled();
    a.tellHub('one');
    expect(a.hud.toast.mock.calls).toEqual([['one']]);
    a.state = 'title';
    a.tellHub('two');
    a.tellHub('three');
    expect(a.hud.toast).toHaveBeenCalledTimes(1);
    expect(a.menus.setHub).toHaveBeenLastCalledWith(expect.objectContaining({ news: 'two three' }));
  });
});
