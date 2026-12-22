import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/** App's own answers to a few sim events, run on its real methods over stand-ins for the parts that need a page. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
let App: Any;

beforeAll(async () => {
  const location = { search: '', hash: '', href: 'http://game.test/', origin: 'http://game.test', pathname: '/' };
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
  vi.stubGlobal('location', location);
  vi.stubGlobal('window', { location, addEventListener() {}, setTimeout, clearTimeout, setInterval, clearInterval, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {} }) });
  vi.stubGlobal('__BUILD_ID__', 'test');
  App = (await import('../../src/app/App')).App;
}, 60_000);
afterAll(() => vi.unstubAllGlobals());

function app(extra: object = {}): Any {
  const a: Any = Object.create(App.prototype);
  return Object.assign(a, {
    playerId: 1, input: { pad: { rumble() {} } }, hud: { toast: vi.fn(), waveBanner: vi.fn() }, rpgHud: { feed: vi.fn() }, rpgMenus: { event() {}, wanted: () => null },
    nav: { top: null }, gameMenu: { screen: {}, refuse: vi.fn() },
  }, extra);
}
const view = (e: object = {}) => ({ now: 0, entities: [], events: [], get: () => ({ id: 1, tf: { pos: { x: 0, y: 0, z: 0 }, yaw: 0 }, ...e }) });

describe('a refusal is said where the player looks (QA PLAY-02)', () => {
  const refused = { type: 'refused', entity: 1, reason: 'That skill is at its highest rank.' };
  it('in the tabbed menu when it is open, which hides the HUD', () => {
    const a = app();
    a.nav.top = a.gameMenu.screen;
    a.present(view(), refused);
    expect(a.gameMenu.refuse).toHaveBeenCalledWith(refused.reason);
    expect(a.hud.toast).not.toHaveBeenCalled();
  });
  it('as a toast anywhere else', () => {
    const a = app();
    a.present(view(), refused);
    expect(a.hud.toast).toHaveBeenCalledWith(refused.reason, { now: true });
  });
});

describe('the end card (QA PLAY-15)', () => {
  const frame = (wanted: unknown) => {
    const a = app({
      endCardPending: true, bossMoment: 0, rig: {}, bossHud: { update() {} }, world: {}, showEndCard: vi.fn(),
      rpgMenus: { wanted: () => wanted },
    });
    a.bossFrame(view(), { combat: { lock: null }, progress: {} }, 0.016, false);
    return a.showEndCard;
  };
  it("waits for the talk that the quest's last press opened on the same tick", () => expect(frame({})).not.toHaveBeenCalled());
  it('shows once nothing is open', () => expect(frame(null)).toHaveBeenCalledTimes(1));
});

describe('a perk unlocked (QA SIM-01)', () => {
  it("names the class's own perk, as the Skills tab does", () => {
    const a = app();
    a.present(view({ progress: { class: 'pepe_warrior' } }), { type: 'perk', entity: 1, perk: 'magic10' });
    expect(a.hud.waveBanner).toHaveBeenCalledWith('Perk unlocked', 'War-Cast');
  });
});

describe('a dungeon boss is named, not its id (QA DNG-02)', () => {
  const started = (boss: string) => {
    const a = app({ mode: 'dungeon', dungeonView: {}, audio: { dungeon() {} }, sim: { dungeonEvents: [{ type: 'encounterStarted', encounterId: 'x', enemies: [], boss }], gunEvents: [] } });
    a.afterTick(view());
    return a.hud.toast.mock.calls[0][0] as string;
  };
  it.each(['bigObama', 'hexAuditor', 'miniTinubu', 'tinubu', 'obamaDuo'])('%s', (id) => {
    const said = started(id);
    expect(said).not.toContain(id);
    expect(said).toMatch(/^Boss encounter: [A-Z]/);
  });
});
