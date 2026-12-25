import fs from 'node:fs';
import path from 'node:path';
import { HubSdkError, beginHubVisit, createHubSdk } from '@metaverse/hub-sdk/core';
import { createMockHub, type MockHub, type MockPage } from '@metaverse/hub-sdk/mock';
import { hubVisitStarting } from '@metaverse/hub-sdk/progress';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HubLink } from '../../src/hub/link';
import { NOT_CONFIRMED, SCRAPJAW_PET } from '../../src/hub/scrapjawPet';
import { ENDED_KEPT_NOWHERE, ENDED_NOT_IN_ACCOUNT } from '../../src/hub/sessionEnd';
import { normalizeAccountSave } from '../../src/save/accountSave';
import { DEVICE_STAYS } from '../../src/save/deviceNote';
import { migrate } from '../../src/save/migrations';
import { SAVE_BAK_KEY, SAVE_KEY, SAVE_SCHEMA, type SaveFile } from '../../src/save/schema';
import type { SaveSlot } from '../../src/save/slot';
import { refusalText } from '../../src/save/syncNotice';

/**
 * One login from start to end: App's own save and sign-in methods, the save slot and the hub link on
 * the real SDK, against the mock hub that comes with it. signIn.test.ts, scrapjawPet.test.ts and
 * tests/app/signIn.test.ts cover the parts on doubles.
 */
const GAME = 'sproto-open-world';
const HOUR = 3_600_000;

/** The page that is open now: App's modules see its save slot and its hub visit. */
const open = vi.hoisted(() => ({ slot: null as unknown, visit: null as unknown }));
vi.mock('../../src/save/slot', async (original) => {
  const m = await original<typeof import('../../src/save/slot')>();
  const slot = () => open.slot as SaveSlot;
  return {
    ...m,
    saveSlot: new Proxy({}, { get: (_, key) => slot()[key as keyof SaveSlot] }),
    loadSave: () => slot().loadSave(),
    writeSave: (save: SaveFile) => slot().writeSave(save),
  };
});
vi.mock('../../src/hub/link', async (original) => ({ ...(await original<object>()), pageHubVisit: () => open.visit }));

const fixture = (): SaveFile => migrate(JSON.parse(fs.readFileSync(path.join(__dirname, '../save/fixtures', `save-v${SAVE_SCHEMA}.json`), 'utf8')));
/** The world as the sim holds it: only what these tests change. */
interface Play { sprouts: number; beaten: boolean }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let App: Any;
let slots: typeof import('../../src/save/slot');
let links: typeof import('../../src/hub/link');

describe('one login on the mock hub', () => {
  let hub: MockHub;
  let disk: Map<string, string>;
  let app: Any;
  let link: HubLink;
  let play: Play;
  let toasts: string[];
  let chip: { signIn: string; error: string; ended: string; news: string; owner: string };
  let panels: string[];
  /** RPCs that do not get out while they are in here. */
  let cut: string[];
  let onVisible: (() => void)[];

  beforeAll(async () => {
    const location = { search: '', hash: '', href: 'http://game.test/', origin: 'http://game.test', pathname: '/', assign() {} };
    vi.stubGlobal('location', location);
    vi.stubGlobal('window', { location, addEventListener() {}, setTimeout, clearTimeout, setInterval, clearInterval, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {} }) });
    App = (await import('../../src/app/App')).App;
    slots = await import('../../src/save/slot');
    links = await import('../../src/hub/link');
  }, 60_000);

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] });
    hub = createMockHub({ HubSdkError, player: { name: 'sprout' } });
    disk = new Map();
    cut = [];
    const storage = { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v), removeItem: (k: string) => void disk.delete(k) };
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('document', { hidden: false, visibilityState: 'visible', addEventListener: (type: string, fn: () => void) => void (type === 'visibilitychange' && onVisible.push(fn)), removeEventListener() {} });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const settle = (ms = 10_000) => vi.advanceTimersByTimeAsync(ms);

  /** The game loads on `page` up to its title, in the order of main.ts and App.start. */
  async function load(page: MockPage): Promise<string> {
    onVisible = [];
    const { kind } = beginHubVisit(GAME, page.visit);
    const client = page.env.client!;
    const rpc: typeof client.rpc = async (...args) => {
      if (cut.includes(args[0])) throw new TypeError('Failed to fetch');
      return client.rpc(...args);
    };
    // After the visit began, as in the game: a refused ticket is out of the address by now.
    const starting = hubVisitStarting(GAME, page.env.readHash!(), page.env.session);
    const slot = slots.createSaveSlot({ storage: globalThis.localStorage, pushDelayMs: 50, retryDelayMs: 1000 });
    if (starting) slot.hold();
    open.slot = slot;
    const api = createHubSdk({ ...page.env, client: { ...client, rpc } });
    open.visit = links.startHub({ api, starting, navigate: () => {} });
    play = { sprouts: 0, beaten: false };
    toasts = [];
    panels = [];
    app = Object.create(App.prototype);
    Object.assign(app, {
      state: 'title', saves: 0, conflictPanel: 0, afterConflict: null, droppingSession: false, godUsed: false, groundWait: false, diskSave: false,
      diskReady: Promise.resolve(), sim: null, hubLoad: null, hubLink: null, hubNews: [], toldOff: 0,
      syncNotices: new (await import('../../src/save/syncNotice')).SyncNotices(),
      stream: { region: { manifest: { id: 'sproutvale' } } },
      input: { locked: false }, rpgHud: { saved() {} }, hud: { toast: (t: string) => void toasts.push(t) },
      menus: { setSave: vi.fn(), setHub: (h: typeof chip) => void (chip = h), title: {} },
      panels: { errorOpen: false, showChoice: (text: string) => panels.push(text), hideError() {}, showVeil() {}, hideVeil() {} },
    });
    slot.subscribe(() => app.onSaveSlot());
    app.showHub();
    app.readSave();
    void app.connectHub();
    await settle();
    link = app.hubLink;
    return kind;
  }

  /** The hub's own Sign out in another tab, and then the player looks at this one again. */
  async function signOutElsewhere(): Promise<void> {
    await hub.plaza().rpc('account.sign_out');
    await settle(61_000);
    for (const fn of onVisible) fn();
    await settle();
  }

  /** Continue (or a new game), as far as the saves go. */
  function start(): void {
    const save: SaveFile | null = app.bootSave;
    play = { sprouts: save?.player.sprouts ?? 0, beaten: !!save?.world.flags['boss.scrapjaw.dead'] };
    const base = save ?? { ...fixture(), world: { ...fixture().world, flags: {} } };
    app.hubNews = [];
    app.state = 'playing';
    app.sim = {
      playerEntity: () => ({}),
      toSave: (meta: object) => {
        const flags = { ...base.world.flags };
        delete flags['boss.scrapjaw.dead'];
        return { ...base, ...meta, player: { ...base.player, sprouts: play.sprouts }, world: { ...base.world, flags: play.beaten ? { ...flags, 'boss.scrapjaw.dead': 1 } : flags } };
      },
    };
  }

  async function saveWith(change: Partial<Play>): Promise<string> {
    Object.assign(play, change);
    const r = app.writeSaveNow();
    await settle();
    return r;
  }

  async function visit(player?: string): Promise<MockPage> {
    const page = hub.page(GAME, { hash: await hub.enter(GAME, { player }) });
    await load(page);
    return page;
  }

  /** The Sign in button, the hub's screen, and the way back. */
  async function signIn(page: MockPage, opts: { player?: string; cancel?: boolean } = {}): Promise<MockPage> {
    expect(chip.signIn).toBe('Sign in');
    app.signIn();
    await settle(100);
    const back = page.reload(await hub.signIn(page.left()!, opts));
    expect(await load(back)).toBe(opts.cancel ? 'cancelled' : 'signed_in');
    return back;
  }

  const cloud = (player?: string) => normalizeAccountSave(hub.player(player).save(GAME).data).save;
  const deviceSprouts = () => JSON.parse(disk.get(SAVE_KEY)!).player.sprouts;
  /** Each time the game asked for the item (a resend has the same key). */
  const asks = () => new Set(hub.calls('session.event').map((c) => c.body.key)).size;
  const pets = (player?: string) => hub.player(player).items.filter((id) => id === SCRAPJAW_PET).length;

  /** A browser with a game of its own, in play, 700 Sprouts. */
  async function deviceGame(search = ''): Promise<MockPage> {
    const page = hub.page(GAME, { search });
    await load(page);
    start();
    await saveWith({ sprouts: 650 });
    await saveWith({ sprouts: 700 });
    return page;
  }

  describe('signing in', () => {
    it('saves the game in play first, and then leaves this device’s save alone, byte for byte', async () => {
      const page = await deviceGame();
      play.sprouts = 712;
      app.signIn();
      await settle(100);
      // What was earned since the last save is in it.
      expect(deviceSprouts()).toBe(712);
      const before = [disk.get(SAVE_KEY), disk.get(SAVE_BAK_KEY)];
      await load(page.reload(await hub.signIn(page.left()!)));
      expect(chip.owner).toBe('account');
      expect(link).toMatchObject({ status: 'connected', playerId: 'player-1' });
      start();
      await saveWith({ sprouts: 5 });
      await saveWith({ sprouts: 6 });
      app.saveOnExit();
      expect([disk.get(SAVE_KEY), disk.get(SAVE_BAK_KEY)]).toEqual(before);
      expect(cloud()?.player.sprouts).toBe(6);
    });

    it('never brings the device’s save to the account: not to an empty one, and not over its own', async () => {
      await signIn(await deviceGame());
      expect(app.bootSave).toBeNull();
      expect(cloud()).toBeNull();
      expect(panels).toEqual([]);

      // Another account, with a game of its own.
      const own = await visit('other');
      start();
      await saveWith({ sprouts: 31 });
      await load(own.reload());
      expect(app.bootSave.player.sprouts).toBe(31);
      expect(cloud('other')?.player.sprouts).toBe(31);
      expect(deviceSprouts()).toBe(700);
    });

    it('comes back to the same address, with no ticket and no state left in it', async () => {
      const page = await deviceGame('?god=0&yard=0');
      const back = await signIn(page);
      expect(back.address()).toBe(`/${GAME}/?god=0&yard=0`);
      expect(chip.signIn).toBe('');
    });

    it('cancelled: the game is as it was, and the button is still there', async () => {
      const page = await deviceGame('?god=0');
      const back = await signIn(page, { cancel: true });
      expect(back.address()).toBe(`/${GAME}/?god=0`);
      expect(chip).toMatchObject({ owner: 'device', signIn: 'Sign in', ended: '', news: '' });
      expect(app.bootSave.player.sprouts).toBe(700);
    });

    it('a ticket that another site sent is taken out of the address and not used', async () => {
      await deviceGame();
      const page = hub.page(GAME, { hash: await hub.enter(GAME), search: '?god=0', referrer: 'https://elsewhere.example/' });
      expect(await load(page)).toBe('refused');
      expect(page.address()).toBe(`/${GAME}/?god=0`);
      expect(chip).toMatchObject({ owner: 'device', signIn: 'Sign in', ended: '' });
      expect(app.bootSave.player.sprouts).toBe(700);
    });

    it('says once, on the title, that this device’s game stays here', async () => {
      const back = await signIn(await deviceGame());
      expect(chip.news).toBe(DEVICE_STAYS);
      expect(toasts).toEqual([]);
      await load(back.reload());
      expect(chip.owner).toBe('account');
      expect(chip.news).toBe('');
    });

    it('has nothing to say in a browser without a game of its own, nor to a guest', async () => {
      await visit();
      expect(chip.news).toBe('');
      await deviceGame();
      hub.player('visitor').guest = true;
      await visit('visitor');
      expect(link.status).toBe('guest');
      expect(chip).toMatchObject({ news: '', signIn: 'Create account' });
    });
  });

  describe('a sign-in that fails while the page loads', () => {
    const HERE = 'You are playing without your account: what you play now stays on this browser. Sign in to try again.';

    it('a ticket that was used before: the title and the pause menu say so, and the device’s game is as it was', async () => {
      await deviceGame();
      const hash = await hub.enter(GAME);
      await load(hub.page(GAME, { hash, device: 'another' }));
      const page = hub.page(GAME, { hash, search: '?god=0' });
      await load(page);
      expect(link).toMatchObject({ status: 'error', failed: 'refused' });
      expect(chip).toMatchObject({ owner: 'device', signIn: 'Sign in', error: 'refused', ended: `The sign-in did not work. ${HERE}` });
      expect(app.bootSave.player.sprouts).toBe(700);
      // The ticket is of no more use, and out of the address.
      expect(page.address()).toBe(`/${GAME}/?god=0`);
      start();
      await saveWith({ sprouts: 710 });
      expect(chip.ended).toBe(`The sign-in did not work. ${HERE}`);
      await signIn(page);
      expect(chip).toMatchObject({ owner: 'account', signIn: '', ended: '' });
    });

    it.each(['offline', 'timeout', { error: 'rpc_failed', status: 500 }] as const)('no answer (%j): a reload tries the ticket again, and so does Sign in', async (how) => {
      for (const again of ['reload', 'sign in']) {
        const page = hub.page(GAME, { hash: await hub.enter(GAME) });
        hub.fail('authenticateCustom', how, 9);
        await load(page);
        expect(chip).toMatchObject({ owner: 'device', signIn: 'Sign in', error: 'no-answer', ended: `The hub did not answer. ${HERE}` });
        hub.fail('authenticateCustom', how, 0);
        if (again === 'reload') await load(page.reload());
        else await signIn(page);
        expect(chip).toMatchObject({ owner: 'account', signIn: '', ended: '' });
        disk.clear();
      }
    });

    it.each(['offline', 'timeout', { error: 'rpc_failed', status: 500 }] as const)('no answer (%j) when a tab is loaded again hours later: not a refusal, and a reload brings the account back', async (how) => {
      await deviceGame();
      const page = await visit();
      start();
      await saveWith({ sprouts: 10 });
      // The device slept, so nothing renewed the access token, and it has run out. The login itself is still good.
      vi.setSystemTime(Date.now() + 3 * HOUR);
      hub.fail('*', how, 9999);
      const again = page.reload();
      await load(again);
      expect(link).toMatchObject({ status: 'error', failed: 'no-answer', bankable: false });
      expect(chip).toMatchObject({ owner: 'device', signIn: 'Sign in', error: 'no-answer', ended: `The hub did not answer. ${HERE}` });
      expect(app.bootSave.player.sprouts).toBe(700);
      hub.fail('*', how, 0);
      await load(again.reload());
      expect(chip).toMatchObject({ owner: 'account', signIn: '', ended: '' });
      expect(app.bootSave.player.sprouts).toBe(10);
    });

    it('in a browser that stores nothing: never “stays on this browser”', async () => {
      globalThis.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
      hub.fail('authenticateCustom', 'offline', 9);
      await visit();
      expect(chip.ended).toMatch(/^The hub did not answer\..*keeps no progress/);
    });
  });

  describe('a session that ends', () => {
    it('run out: the game goes on saving to the account, says so once, and offers Sign in', async () => {
      const page = await visit();
      start();
      await saveWith({ sprouts: 10 });
      expect(chip).toMatchObject({ signIn: '', ended: '' });
      hub.advance(7 * HOUR);
      await settle(7 * HOUR);
      await saveWith({ sprouts: 20 });
      await saveWith({ sprouts: 30 });
      expect(chip.ended).toMatch(/has ended\. Your progress is saved\./);
      expect(chip.signIn).toBe('Sign in');
      expect(toasts).toEqual([chip.ended]);
      expect(link.bankable).toBe(true);
      expect(cloud()?.player.sprouts).toBe(30);
      // A reload goes on with it too.
      await load(page.reload());
      expect(chip.owner).toBe('account');
      expect(app.bootSave.player.sprouts).toBe(30);
    });

    it('signed out: play goes on, stays under the account on this page, and is there after the next sign-in', async () => {
      await deviceGame();
      const before = disk.get(SAVE_KEY);
      const page = await visit();
      start();
      await saveWith({ sprouts: 10 });
      await signOutElsewhere();
      await saveWith({ sprouts: 20 });
      expect(await saveWith({ sprouts: 21 })).toBe('saved');
      expect(chip.owner).toBe('account');
      expect(chip.ended).toMatch(/kept on this device until you sign in/);
      // Once, in the SDK's words, and nothing about a refused save beside it.
      expect(toasts).toEqual([chip.ended]);
      expect(cloud()?.player.sprouts).toBe(10);
      expect(disk.get(SAVE_KEY)).toBe(before);

      await signIn(page);
      expect(app.bootSave.player.sprouts).toBe(21);
      expect(cloud()?.player.sprouts).toBe(21);
      expect(panels).toEqual([]);
      expect(disk.get(SAVE_KEY)).toBe(before);
    });

    it('run out while the cloud cannot be reached: never “saved” before the account has it, and said again once it has', async () => {
      await visit();
      start();
      await saveWith({ sprouts: 10 });
      cut = ['save.put', 'save.get', 'profile.get'];
      await saveWith({ sprouts: 20 });
      hub.advance(7 * HOUR);
      await settle(7 * HOUR);
      await saveWith({ sprouts: 30 });
      expect(cloud()?.player.sprouts).toBe(10);
      expect(chip.ended).toBe(ENDED_NOT_IN_ACCOUNT);
      // Every retry fails the same way: once is enough.
      expect(toasts).toEqual([ENDED_NOT_IN_ACCOUNT]);
      cut = [];
      await settle(200_000);
      expect(cloud()?.player.sprouts).toBe(30);
      expect(chip.ended).toMatch(/Your progress is saved\./);
      expect(toasts).toEqual([ENDED_NOT_IN_ACCOUNT, chip.ended]);
    });

    it('run out while the hub refuses the save: the refusal and the end do not contradict each other', async () => {
      await visit();
      start();
      await saveWith({ sprouts: 10 });
      hub.fail('save.put', { error: 'save_too_large' }, 9999);
      await saveWith({ sprouts: 20 });
      hub.advance(7 * HOUR);
      await settle(7 * HOUR);
      await saveWith({ sprouts: 30 });
      expect(cloud()?.player.sprouts).toBe(10);
      expect(chip.ended).toBe(ENDED_NOT_IN_ACCOUNT);
      expect(toasts).toEqual([refusalText('save_too_large'), ENDED_NOT_IN_ACCOUNT]);
    });

    it.each(['from the start', 'only later'])('signed out where the browser stores nothing, %s: never “kept on this device”', async (when) => {
      const storage = globalThis.localStorage;
      const stored = storage.setItem;
      const refuse = () => { throw new Error('QuotaExceededError'); };
      if (when === 'from the start') storage.setItem = refuse;
      await visit();
      start();
      await saveWith({ sprouts: 10 });
      await signOutElsewhere();
      storage.setItem = refuse;
      expect(await saveWith({ sprouts: 20 })).toBe('failed');
      expect(cloud()?.player.sprouts).toBe(10);
      expect(chip.ended).toBe(ENDED_KEPT_NOWHERE);
      const kept = toasts.filter((t) => /kept on this/.test(t));
      // While the storage still worked, it was true.
      expect(kept).toHaveLength(when === 'only later' ? 1 : 0);
      expect(toasts.filter((t) => t === ENDED_KEPT_NOWHERE)).toHaveLength(1);
      // There is room again: the next save is stored, and the words follow.
      storage.setItem = stored;
      expect(await saveWith({ sprouts: 21 })).toBe('saved');
      expect(chip.ended).toMatch(/kept on this device until you sign in/);
    });

    it('a page that loads after a sign-out in a browser that stores nothing does not say “kept on this device”', async () => {
      const page = await visit();
      await hub.plaza().rpc('account.sign_out');
      globalThis.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
      await load(page.reload());
      expect(chip).toMatchObject({ owner: 'device', signIn: 'Sign in', ended: ENDED_KEPT_NOWHERE });
    });

    it('a save refused a moment before the reason is known is not told as something else', async () => {
      await visit();
      start();
      await saveWith({ sprouts: 10 });
      await hub.plaza().rpc('account.sign_out');
      hub.fail('save.put', 'session_closed');
      await saveWith({ sprouts: 20 });
      expect(chip.ended).toMatch(/kept on this device until you sign in/);
      expect(toasts).toEqual([chip.ended]);
    });

    it('a hub from before 0.17.0: a login that is over is told in play and in the menus too', async () => {
      hub = createMockHub({ HubSdkError, player: { name: 'sprout' }, features: [] });
      await visit();
      start();
      await saveWith({ sprouts: 10 });
      // Longer than the login lasts: the hub refuses to renew it.
      hub.advance(8 * 24 * HOUR);
      await saveWith({ sprouts: 20 });
      expect((open.slot as SaveSlot).refusal()).toBe('session_closed');
      expect(link.ended).toMatchObject({ reason: 'signed_out', savesContinue: false });
      expect(chip).toMatchObject({ owner: 'account', signIn: 'Sign in' });
      expect(chip.ended).toMatch(/kept on this device until you sign in/);
      expect(toasts).toEqual([chip.ended]);
      expect(cloud()?.player.sprouts).toBe(10);
    });

    it('a page that loads after a sign-out plays the device’s own save, never the last player’s', async () => {
      await deviceGame();
      const page = await visit();
      start();
      await saveWith({ sprouts: 10 });
      await hub.plaza().rpc('account.sign_out');
      await load(page.reload());
      expect(chip).toMatchObject({ owner: 'device', signIn: 'Sign in' });
      expect(chip.ended).toMatch(/^You are signed out of the hub\./);
      expect(app.bootSave.player.sprouts).toBe(700);
    });
  });

  describe('Pet Scrapjaw', () => {
    it('a win gives it once, whatever is saved after', async () => {
      const page = await visit();
      start();
      await saveWith({ sprouts: 10 });
      expect(asks()).toBe(0);
      await saveWith({ beaten: true });
      expect(pets()).toBe(1);
      expect(toasts).toHaveLength(1);
      expect(toasts[0]).toMatch(/^You earned Scrapjaw\. Use it in /);
      await saveWith({ sprouts: 50 });
      await load(page.reload());
      start();
      await saveWith({ sprouts: 60 });
      await visit();
      expect(asks()).toBe(1);
      expect(chip.news).toBe('');
      expect(toasts).toEqual([]);
    });

    it('an old save earns it on the title, with no question', async () => {
      hub.player().save(GAME, { v: 1, seq: 4, save: { ...fixture(), world: { ...fixture().world, flags: { 'boss.scrapjaw.dead': 1 } } } });
      await visit();
      expect(pets()).toBe(1);
      expect(chip.news).toMatch(/^You earned Scrapjaw\./);
      expect(panels).toEqual([]);
    });

    it('the device’s own win stays the device’s: no hub, no pet, and none after a sign-in', async () => {
      const page = await deviceGame();
      await saveWith({ beaten: true });
      expect(hub.calls()).toEqual([]);
      await signIn(page);
      start();
      await saveWith({ sprouts: 1 });
      expect(asks()).toBe(0);
      expect(pets()).toBe(0);
    });

    it('God Mode never earns it', async () => {
      await visit();
      start();
      app.godUsed = true;
      expect(await saveWith({ beaten: true })).toBe('none');
      app.saveOnExit();
      await settle();
      expect(asks()).toBe(0);
      expect(pets()).toBe(0);
      expect(cloud()).toBeNull();
    });

    it('a save this browser refused earns nothing until it is written', async () => {
      await visit();
      start();
      await saveWith({ sprouts: 1 });
      // Another tab played on: this one's save waits for the player.
      const key = [...disk.keys()].find((k) => /^sow\.account@[^:.]+$/.test(k))!;
      const other = JSON.parse(disk.get(key)!);
      other.seq += 3;
      other.save.savedAt = new Date(Date.now() + 5000).toISOString();
      disk.set(key, JSON.stringify(other));
      app.input = { locked: false };
      app.pause = () => {};
      expect(await saveWith({ beaten: true })).toBe('conflict');
      expect(asks()).toBe(0);
    });

    it('a lost answer is never “earned” by itself: the hub’s inventory says it, once', async () => {
      await visit();
      start();
      await saveWith({ sprouts: 1 });
      hub.fail('session.event', 'lost_answer');
      await saveWith({ beaten: true });
      expect(pets()).toBe(1);
      expect(toasts).toHaveLength(1);
      expect(toasts[0]).toMatch(/^You earned Scrapjaw\./);
    });

    it('an item won just before a reload, which the page did not hear of, is told as earned, once', async () => {
      const page = await visit();
      start();
      await saveWith({ sprouts: 1 });
      hub.fail('session.event', 'lost_answer', 9999);
      cut = ['inventory.get'];
      await saveWith({ beaten: true });
      expect(pets()).toBe(1);
      expect(toasts).toEqual([NOT_CONFIRMED]);
      cut = [];
      hub.fail('session.event', 'lost_answer', 0);
      await load(page.reload());
      expect([link.init?.items?.includes(SCRAPJAW_PET), link.init?.newItems]).toEqual([true, [SCRAPJAW_PET]]);
      expect(asks()).toBe(1);
      expect(chip.news).toMatch(/^You earned Scrapjaw\. Use it in /);
      await load(page.reload());
      expect(chip.news).toBe('');
    });

    it('a hub whose rule is off is asked a few times an hour, not every minute', async () => {
      await visit();
      start();
      await saveWith({ sprouts: 1 });
      hub.fail('session.event', { error: 'unknown_event' }, 9999);
      const before = hub.calls('inventory.get').length;
      play.beaten = true;
      for (let minute = 0; minute < 60; minute++) {
        app.writeSaveNow();
        await settle(60_000);
      }
      expect(hub.calls('inventory.get').length - before).toBeLessThanOrEqual(4);
      expect(toasts).toEqual([NOT_CONFIRMED]);
    });

    it('no answer at all: “not confirmed yet”, and it is asked again under the same key', async () => {
      await visit();
      start();
      await saveWith({ sprouts: 1 });
      cut = ['session.event', 'inventory.get'];
      await saveWith({ beaten: true });
      expect(toasts).toEqual([NOT_CONFIRMED]);
      expect(pets()).toBe(0);
      cut = [];
      await settle(120_000);
      await saveWith({ sprouts: 2 });
      await settle(120_000);
      await saveWith({ sprouts: 3 });
      expect(pets()).toBe(1);
      expect(asks()).toBe(1);
      expect(toasts).toHaveLength(2);
      expect(toasts[1]).toMatch(/^You earned Scrapjaw\./);
    });

    it('won after the session had ended: it waits, and the next sign-in brings it', async () => {
      const page = await visit();
      start();
      await saveWith({ sprouts: 1 });
      await signOutElsewhere();
      await saveWith({ beaten: true });
      expect(pets()).toBe(0);
      expect(toasts.some((t) => t.startsWith('You earned'))).toBe(false);
      await signIn(page);
      expect(pets()).toBe(1);
      expect(chip.news).toMatch(/You earned Scrapjaw\./);
    });

    it('a guest gets it too', async () => {
      hub.player('visitor').guest = true;
      await visit('visitor');
      start();
      await saveWith({ beaten: true });
      expect(pets('visitor')).toBe(1);
    });
  });
});
