import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { migrate } from '../../src/save/migrations';
import { SAVE_KEY, SAVE_SCHEMA, type SaveFile } from '../../src/save/schema';
import { saveSlot, loadSave } from '../../src/save/slot';
import fs from 'node:fs';
import path from 'node:path';

/**
 * App's own save flows, run on its real methods over stand-ins for the parts that need a page: leaving
 * waits for a save that was refused (QA APP-03, APP-06), Continue reads the save again (APP-02), a dead
 * player's session is saved (PLAY-16), and a dungeon left by a menu is warned about (APP-18).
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
/** Another tab saves. */
const elsewhere = (n: number) => data.set(SAVE_KEY, JSON.stringify(saveWith(n)));

type Choice = { label: string; run: () => void };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let App: Any;
const went: string[] = [];

beforeAll(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('localStorage', storage);
  const location = { search: '', hash: '', href: 'http://game.test/', origin: 'http://game.test', pathname: '/', assign: (u: string) => void went.push(u) };
  vi.stubGlobal('location', location);
  vi.stubGlobal('window', { location, addEventListener() {}, setTimeout, clearTimeout, setInterval, clearInterval, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {} }) });
  vi.stubGlobal('__BUILD_ID__', 'test');
  // The slot made at import had no localStorage; point it at this one.
  vi.resetModules();
  App = (await import('../../src/app/App')).App;
}, 60_000);
afterAll(() => vi.unstubAllGlobals());

/** App with the slot of its own module graph, in play from the stored save. */
async function app(sprouts: number, action?: { kind: string; t: number }) {
  const slot = (await import('../../src/save/slot')) as { saveSlot: typeof saveSlot; loadSave: typeof loadSave };
  slot.loadSave();
  let panel: Choice[] = [];
  const a: Any = Object.create(App.prototype);
  const player = { progress: { sprouts }, combat: { action } };
  Object.assign(a, {
    state: 'paused', mode: 'world', saves: 0, conflictPanel: 0, afterConflict: null, droppingSession: false, godUsed: false, groundWait: false, diskSave: false,
    diskReady: Promise.resolve(), leavingDungeon: false,
    stream: { region: { manifest: { id: 'sproutvale' } }, detach() {}, setPlaying() {} },
    sim: { playerEntity: () => player, toSave: (meta: object) => ({ ...saveWith(player.progress.sprouts), ...meta }), dispose() {} },
    input: { locked: false }, rpgHud: { saved() {} }, hud: { toast: vi.fn() },
    menus: { setSave: vi.fn(), title: {} }, nav: { reset() {} }, play: vi.fn(), leaveForHub: vi.fn(), toldOff: 0,
    panels: {
      errorOpen: false,
      showChoice(_: string, c: Choice[]) {
        panel = c;
        this.errorOpen = true;
        return 1;
      },
      hideError() {
        this.errorOpen = false;
      },
      showVeil() {}, hideVeil() {},
    },
  });
  // Quit's teardown needs the renderer: what matters here is the save before it and the title after it.
  a.quitToTitle = function (this: Any, saved = false) {
    if (!saved) this.saveOnExit();
    this.sim = null;
    this.state = 'title';
    this.readSave();
  };
  const press = (label: string) => panel.find((c) => c.label === label)!.run();
  return { a, press, asked: () => (a.panels.errorOpen ? panel.map((c) => c.label) : null), player, slot: slot.saveSlot };
}

beforeEach(() => {
  data.clear();
  full = false;
  went.length = 0;
  elsewhere(100);
});
const QUESTION = ['Load the newer save', 'Keep playing this one'];

describe('saved keys the browser uses (PLAY-08)', () => {
  it('are said once, when play is on screen, and not on the next visit', async () => {
    const { defaultControlPrefs, retiredBindings } = await import('../../src/input/controlPrefs');
    const saved = defaultControlPrefs();
    saved.keys.jump = ['F5', ''];
    data.set('sow.controls', JSON.stringify({ v: 2, ...saved }));
    const { a } = await app(100);
    a.retiredKeys = retiredBindings(storage);
    a.groundWait = true;
    a.state = 'playing';
    a.tellRetiredKeys();
    expect(a.hud.toast).not.toHaveBeenCalled();
    a.groundWait = false;
    a.tellRetiredKeys();
    a.tellRetiredKeys();
    expect(a.hud.toast.mock.calls).toEqual([["The browser uses F5, so the game can't. Jump: Space. Change keys in the Controls menu."]]);
    expect(retiredBindings(storage)).toEqual([]);
  });
});

describe('leaving waits for a refused save', () => {
  it('Return to Hub stays while the question is up, then leaves with the session kept (APP-03)', async () => {
    const { a, asked, press } = await app(1500);
    elsewhere(800);
    a.returnToHub();
    expect(asked()).toEqual(QUESTION);
    expect(a.leaveForHub).not.toHaveBeenCalled();
    press('Keep playing this one');
    expect(stored()).toBe(1500);
    expect(a.leaveForHub).toHaveBeenCalledTimes(1);
  });

  it('or with the newer save, the session kept beside it', async () => {
    const { a, press } = await app(1500);
    elsewhere(800);
    a.returnToHub();
    press('Load the newer save');
    expect(stored()).toBe(800);
    expect(a.leaveForHub).toHaveBeenCalledTimes(1);
    expect(a.play).not.toHaveBeenCalled();
    expect(data.get('sow.save.other')).toContain('"sprouts":1500');
  });

  it('without a conflict it saves and leaves at once', async () => {
    const { a, asked } = await app(1500);
    a.returnToHub();
    expect(asked()).toBeNull();
    expect(stored()).toBe(1500);
    expect(a.leaveForHub).toHaveBeenCalledTimes(1);
  });

  const portal = { type: 'portalTravel', entity: 7, portal: 'p', to: 'dungeon:L01' };
  const enter = (a: Any) => {
    a.playerId = 7;
    a.present({ get: () => null }, portal);
  };

  it('a dungeon portal waits for the answer (APP-06)', async () => {
    const { a, asked, press } = await app(6000);
    elsewhere(800);
    enter(a);
    expect(asked()).toEqual(QUESTION);
    expect(went).toEqual([]);
    press('Keep playing this one');
    expect(stored()).toBe(6000);
    expect(went).toEqual(['http://game.test/?dungeon=L01']);
  });

  it('a dungeon portal stays when the storage refused the save, unless the player goes anyway (APP-06)', async () => {
    const { a, asked, press } = await app(6000);
    full = true;
    enter(a);
    expect(went).toEqual([]);
    expect(asked()).toEqual(['Stay', 'Leave without saving']);
    press('Stay');
    expect(asked()).toBeNull();
    full = false;
    enter(a);
    expect(stored()).toBe(6000);
    expect(went).toHaveLength(1);
  });

  it('Quit to title keeps the session up until the question is answered', async () => {
    const { a, asked, press } = await app(1500);
    elsewhere(800);
    a.quitFromMenu();
    expect(asked()).toEqual(QUESTION);
    expect(a.state).toBe('paused');
    press('Keep playing this one');
    expect(a.state).toBe('title');
    expect(stored()).toBe(1500);
  });
});

describe('the title and the way out', () => {
  it('Continue plays the save as it is now, not as the title read it (APP-02)', async () => {
    const { a } = await app(0);
    Object.assign(a, { state: 'title', sim: null });
    a.readSave();
    elsewhere(9000);
    await a.continueGame();
    expect(a.play).toHaveBeenCalledTimes(1);
    expect(a.play.mock.calls[0][0].player.sprouts).toBe(9000);
  });

  it('Continue starts nothing when the save is gone', async () => {
    const { a } = await app(0);
    Object.assign(a, { state: 'title', sim: null });
    a.readSave();
    data.clear();
    await a.continueGame();
    expect(a.play).not.toHaveBeenCalled();
    expect(a.menus.setSave).toHaveBeenLastCalledWith(false, '');
  });

  it('quitting while dead saves; behind the loading veil still does not (PLAY-16)', async () => {
    data.clear();
    const { a } = await app(77, { kind: 'dead', t: 10 });
    a.quitFromMenu();
    expect(stored()).toBe(77);
    const held = await app(500);
    held.a.groundWait = true;
    held.a.quitFromMenu();
    expect(stored()).toBe(77);
  });

  it('a stale tab’s exit is kept aside; the next title asks, and either answer keeps both', async () => {
    const { a, slot, asked, press } = await app(300);
    elsewhere(9000);
    a.saveOnExit();
    expect(stored()).toBe(9000);
    Object.assign(a, { state: 'title', sim: null });
    a.panels.errorOpen = false;
    a.readSave();
    await Promise.resolve();
    expect(asked()).toEqual(['Keep my save', 'Use the other one']);
    press('Use the other one');
    expect(stored()).toBe(300);
    expect(data.get('sow.save.other')).toContain('"sprouts":9000');
    expect(slot.kept()).toBeNull();
  });
});
