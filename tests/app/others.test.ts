import fs from 'node:fs';
import * as THREE from 'three';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEYS } from '../../src/input/bindings';
import { TOUCH_KEYS } from '../../src/input/touch/TouchInput';
import type { PresenceLine } from '../../src/net/presence/room';
import { PretendRoom, userId } from '../net/presence/pretendRoom';
import { all, el, type El } from '../ui/pretendPage';
import { makeWorld, scripted } from '../sim/helpers';

/**
 * The other players in the running game: App's real frames, with a real sim in each of two pages, and a
 * stand-in for everything else. The room is the SDK's mock server. Every row of the table "where you are,
 * what happens" goes through here, and the setting, the session and the line.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const ME = userId(1), YOU = userId(2);
const POSE = 1, SETTINGS = 2, GREET = 3, OUT = 15;
const FRAME = 1000 / 60;

/** Answers to everything, and is nothing: the parts of App these frames only pass by. */
function soft(own: Record<PropertyKey, unknown> = {}): Any {
  return new Proxy(function stand() {}, {
    get(_t, k) {
      if (k in own) return own[k];
      if (k === 'then' || k === Symbol.iterator) return undefined;
      if (k === Symbol.toPrimitive) return () => 0;
      return (own[k] = soft());
    },
    set: (_t, k, v) => ((own[k] = v), true),
    apply: () => soft(),
  });
}

/** One material for everybody, as the models' templates have it. */
const MATERIAL = new THREE.MeshStandardMaterial();
function man() {
  const root = new THREE.Group(), hips = new THREE.Bone();
  hips.name = 'Hips';
  root.add(hips, new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.4).translate(0, 0.9, 0), MATERIAL));
  return root;
}

let clock = 1_000_000;
let App: Any, FixedLoop: Any;
const page = { hidden: false };

beforeAll(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  const location = { search: '', hash: '', href: 'http://game.test/', origin: 'http://game.test', pathname: '/', assign() {} };
  vi.stubGlobal('location', location);
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('window', { location, performance, addEventListener() {}, setTimeout, clearTimeout, setInterval, clearInterval, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener() {} }) });
  App = (await import('../../src/app/App')).App;
  ({ FixedLoop } = await import('../../src/app/loop'));
  // Only now: what App loads looks for a page when it is loaded, and these tests have no more of one than this.
  vi.stubGlobal('document', { get hidden() { return page.hidden; }, createElement: (tag: string) => (tag === 'canvas' ? canvas() : el(tag)) });
}, 120_000);
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
beforeEach(() => void (page.hidden = false));

/** The names are written on one. */
const canvas = () => ({ width: 0, height: 0, getContext: () => soft({ measureText: (t: string) => ({ width: t.length * 12 }) }) });

const settle = () => new Promise((r) => setTimeout(r, 0));
const pages: Page[] = [];
afterEach(() => {
  for (const p of pages.splice(0)) p.a.sim?.dispose();
});

/** A visit to a hub, as App knows one (src/hub/link.ts). */
class Link {
  seesOthers = true;
  lines = 0;
  loads = 0;
  readonly api = null;
  readonly status = 'connected';
  readonly endedText = () => '';
  constructor(public playerId: string, private readonly room: PretendRoom) {}
  realtime = async (): Promise<() => PresenceLine> => {
    this.loads++;
    return () => {
      this.lines++;
      return this.room.line(this.playerId);
    };
  };
}

class Page {
  a: Any;
  input: () => ReturnType<typeof scripted> = () => ({ ...scripted(0), move: { x: 0, y: 0 }, pressed: 0, held: 0 });
  readonly link: Link;
  readonly crowd: number[] = [];
  calls = 100;
  /** What the menus and the HUD are given, and the actions that are held (down) or went down in this frame. */
  readonly hub: Any[] = [];
  readonly shown: Any[] = [];
  readonly lines: string[] = [];
  readonly down = new Set<unknown>();
  readonly pressed = new Set<unknown>();

  constructor(readonly room: PretendRoom, readonly user: string) {
    this.link = new Link(user, room);
  }

  async open(over: Record<string, unknown> = {}): Promise<this> {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);
    camera.position.set(0, 30, -30);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const { crowd } = this;
    this.a = Object.create(App.prototype);
    Object.assign(this.a, {
      state: 'playing', mode: 'world', lastTime: 0, frameCount: 0, groundWait: false, feedbackHold: null, blue: null, enteringBlue: false,
      lateLoads: false, others: null, othersLoad: 'later', hubLink: this.link, hubItems: null, overlay: null, portraits: null, panelStick: 0, playerId: null,
      settings: { quality: 'high', others: 'everyone' }, loop: new FixedLoop(), asideFor: 0,
      sim: await makeWorld(),
      groundAt: () => 0, compileLate: async () => {},
      assets: { instance: async () => ({ root: man(), clips: [], real: true, dispose() {} }), onRecovered: () => () => {} },
      input: soft({ pad: soft({ move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, wasPressed: () => false, isDown: () => false, device: 'kbm' }), wasPressed: (a: unknown) => this.pressed.has(a), isDown: (a: unknown) => this.down.has(a), consumeMouseDelta: () => ({ x: 0, y: 0 }), touch: soft({ takeLook: () => ({ x: 0, y: 0 }), takeCut: () => false }), locked: true }),
      panels: soft({ errorOpen: false }), nav: soft({ open: false, top: null, has: () => false }), renderer: soft({ scene, camera, frameStats: () => ({ calls: this.calls }) }),
      commands: soft({ hasUi: false, take: () => this.input(), wheelOpen: false }), spellWheel: soft({ frame: () => false, open: false }), rig: soft({ yaw: 0, aimRay: () => null }), fountainGate: { step: () => false },
      stream: soft({ canThrow: false, sinkAt: () => 0, crowdDraws: 0, streamer: null, set crowdRoom(n: number) { crowd.push(n); } }),
      target: new THREE.Vector3(), polish: soft(), menus: soft({ root: el('div'), setHub: (h: Any) => this.hub.push(h) }), rpgHud: soft({ update: (s: Any) => this.shown.push(s), feed: (t: string) => this.lines.push(t) }), rpgMenus: soft(), questLead: null, hubNews: [],
      // What these frames are not about.
      syncSimMenus: () => null, lockPoint: () => null, streamFrame: () => false, afterTick() {}, autosave() {}, syncEquipment() {}, sharpenStaff() {}, menuSounds() {}, touchFrame() {}, tellRetiredKeys() {},
      settleRecoil() {}, speakerPoint: () => null, cameraOccluders: () => [], hudCombat: () => ({}), weaponBarFrame() {}, rpgFrame() {}, bossFrame() {}, idleFrame() {}, feedbackFrame() {},
      loadPortraits() {}, loadFeedback() {},
      ...Object.fromEntries(['world', 'gameMenu', 'audio', 'hud', 'fx', 'gunFx', 'numbers', 'surgeMeter', 'uploads', 'resolution', 'viewmodel', 'player', 'bossHud'].map((k) => [k, soft()])),
      hud: soft({ root: el('div') }),
      ...over,
    });
    pages.push(this);
    return this;
  }

  frame(): void {
    this.a.frame(clock);
  }
  /** Everybody this page draws: who has a body, and is not on the way out. */
  get drawn(): number {
    return this.a.others ? [...this.a.others.view.figures.values()].filter((f: Any) => !f.leaving).length : 0;
  }
  /** Every body in the picture, also of whoever is on the way out. */
  get bodies(): string[] {
    return [...this.a.others.view.figures.keys()].map((p: Any) => p.u);
  }
  get people(): string[] {
    return (this.a.others?.people ?? []).map((p: Any) => p.u);
  }
  get entity(): Any {
    return this.a.sim.playerEntity(0);
  }
  set(settings: object): void {
    this.a.settings = { ...this.a.settings, ...settings };
  }
}

/** Frames of all pages for so many seconds, with the room's answers in between. */
async function play(seconds: number, ...who: Page[]): Promise<void> {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    clock += FRAME;
    for (const p of who) p.frame();
    if (i % 12 === 0) await who[0].room.tick();
  }
  await settle();
}

/** Two games in the same place, who see each other. */
async function met(over: Record<string, unknown> = {}): Promise<{ room: PretendRoom; me: Page; you: Page }> {
  const room = new PretendRoom(true), me = await new Page(room, ME).open(over), you = await new Page(room, YOU).open(over);
  await play(0.1, me, you);
  // startLateLoads fetches what play did not wait for.
  for (let i = 0; i < 50 && !(me.a.others && you.a.others); i++) await new Promise((r) => setTimeout(r, 20));
  await play(3, me, you);
  expect([me.people, you.people, me.drawn, you.drawn]).toEqual([[YOU], [ME], 1, 1]);
  room.take(ME);
  return { room, me, you };
}

describe('where you are', () => {
  it('the overworld, the Rootdeep and Pacha: you see and are seen, once play has begun', async () => {
    const { room, me, you } = await met();
    expect(room.joins.map((j) => j.body)).toEqual([{ v: 1 }, { v: 1 }]);
    for (const x of [4200, 5200]) {
      for (const p of [me, you]) p.a.sim.teleportPlayer(0, { x, y: 1, z: 200 });
      await play(3, me, you);
      expect([me.people, you.people, me.drawn, you.drawn]).toEqual([[YOU], [ME], 1, 1]);
    }
    expect(room.heard.every((h) => h.good)).toBe(true);
  });

  it('a dungeon, the yard, the waves: nothing is loaded and nobody is asked', async () => {
    const room = new PretendRoom(true);
    for (const mode of ['dungeon', 'yard', 'waves']) {
      const p = await new Page(room, ME).open({ mode });
      await play(1, p);
      expect([mode, p.a.others, p.link.loads, p.a.othersLoad]).toEqual([mode, null, 0, 'soon']);
    }
    expect(room.joins).toEqual([]);
  });

  it('the dream: hidden at once, nobody is drawn in it, and both are back when it ends', async () => {
    const { room, me, you } = await met();
    me.entity.dream = { lucidity: 100, shrine: 'none' };
    clock += FRAME;
    me.frame();
    expect([me.drawn, me.people]).toEqual([0, []]);
    await room.tick();
    expect(room.take(ME, POSE).at(-1)).toBe(0);
    await play(1, me, you);
    expect([me.people, you.people, you.drawn]).toEqual([[], [], 0]);
    expect(room.take(ME)).toEqual([]);
    delete me.entity.dream;
    await play(2, me, you);
    expect([me.people, you.people, me.drawn, you.drawn]).toEqual([[YOU], [ME], 1, 1]);
  });

  it('falling asleep in the middle of a frame: that frame shows nobody already', async () => {
    const { me } = await met();
    me.a.afterTick = () => void (me.entity.dream = { lucidity: 100, shrine: 'none' });
    clock += FRAME;
    me.frame();
    expect([me.drawn, me.crowd.at(-1)]).toEqual([0, Infinity]);
  });

  it('the Infinite Blue: hidden from the first step into it', async () => {
    const { room, me, you } = await met();
    me.a.enteringBlue = true;
    clock += FRAME;
    me.frame();
    await room.tick();
    expect([me.drawn, room.take(ME)]).toEqual([0, [[POSE, 0]]]);
    Object.assign(me.a, { enteringBlue: false, blue: { room: soft(), seconds: 0 } });
    await play(1, me, you);
    expect([me.people, you.people, room.take(ME)]).toEqual([[], [], []]);
    me.a.blue = null;
    await play(2, me, you);
    expect([me.people, you.people]).toEqual([[YOU], [ME]]);
  });

  it('a pause, the feedback window, loading ground, a hidden tab: nothing is sent, and everybody stays', async () => {
    const { room, me, you } = await met();
    const covers: [string, () => void, () => void][] = [
      ['a pause', () => (me.a.state = 'paused'), () => (me.a.state = 'playing')],
      ['the feedback window', () => (me.a.feedbackHold = { state: 'playing', locked: true }), () => (me.a.feedbackHold = null)],
      ['loading ground', () => (me.a.groundWait = true), () => (me.a.groundWait = false)],
    ];
    for (const [what, on, off] of covers) {
      on();
      await play(1, me, you);
      room.take(ME);
      await play(5, me, you);
      expect([what, room.take(ME), me.people, me.drawn]).toEqual([what, [], [YOU], 1]);
      off();
      await play(1, me, you);
      expect([what, room.take(ME, POSE).length > 0]).toEqual([what, true]);
    }
    page.hidden = true;
    await play(0.3, me);
    room.take(ME);
    await play(3, me);
    expect(room.take(ME)).toEqual([]);
    expect(room.joins).toHaveLength(2);
  });

  it('a pause: whoever is hidden in its menu goes from the picture at once, and nobody else moves', async () => {
    const { room, me, you } = await met(), third = await new Page(room, userId(3)).open();
    await play(0.1, me, you, third);
    for (let i = 0; i < 50 && !third.a.others; i++) await new Promise((r) => setTimeout(r, 20));
    await play(3, me, you, third);
    expect(me.bodies.sort()).toEqual([YOU, userId(3)]);
    me.a.state = 'paused';
    await play(0.5, me, you, third);
    const update = vi.spyOn(me.a.others.view, 'update');
    me.a.others.room.hide(YOU);
    clock += FRAME;
    me.frame();
    expect([me.bodies, me.a.others.view.stats().figures, update.mock.calls.length]).toEqual([[userId(3)], 1, 0]);
    // Shown again, they come back with the game.
    me.a.others.room.unhide(YOU);
    me.a.state = 'playing';
    await play(1, me, you, third);
    expect(me.bodies.sort()).toEqual([YOU, userId(3)]);
  });

  it('the title: the line closes, nobody is left, and a new game opens one again', async () => {
    const { room, me, you } = await met();
    const { sim } = me.a;
    Object.assign(me.a, { state: 'title', sim: null });
    clock += FRAME;
    me.frame();
    expect([me.people, me.drawn, room.members.has(ME)]).toEqual([[], 0, false]);
    await play(1, me, you);
    expect([room.members.has(ME), you.people]).toEqual([false, []]);
    Object.assign(me.a, { state: 'playing', sim });
    await play(2, me, you);
    expect([me.people, you.people, me.link.lines, me.link.loads]).toEqual([[YOU], [ME], 2, 1]);
  });

  it('another place in the same world: nobody is carried over', async () => {
    const { me, you } = await met();
    const clear = vi.spyOn(me.a.others.view, 'clear');
    await play(0.5, me, you);
    expect(clear).not.toHaveBeenCalled();
    me.a.sim.teleportPlayer(0, { x: 300, y: 1, z: 300 });
    clock += FRAME;
    me.frame();
    expect([clear.mock.calls.length, me.drawn]).toEqual([1, 0]);
  });
});

describe('without them the game is as it is alone', () => {
  it.each([
    ['a hub without the room, SDK 0.16.1 or no visit', (p: Page) => void (p.link.seesOthers = false)],
    ['no hub at all', (p: Page) => void (p.a.hubLink = null)],
    ['the setting Off', (p: Page) => p.set({ others: 'off' })],
  ])('%s: no code, no line, no request', async (_what, without) => {
    const room = new PretendRoom(true), p = await new Page(room, ME).open();
    without(p);
    await play(2, p);
    expect(p.a.sim.now).toBeGreaterThan(100);
    expect([p.a.others, p.a.othersLoad, p.link.loads, p.link.lines, room.joins, p.crowd]).toEqual([null, 'soon', 0, 0, [], []]);
  });

  it('a room that refuses: play goes on, and it is not asked at every frame', async () => {
    const room = new PretendRoom(true), p = await new Page(room, ME).open();
    room.refuse.rpc = 'not_enabled';
    await play(0.1, p);
    for (let i = 0; i < 50 && !p.a.others; i++) await new Promise((r) => setTimeout(r, 20));
    const before = p.a.sim.now;
    await play(5, p);
    expect([room.joins.length, p.people, p.a.sim.now - before]).toEqual([1, [], 300]);
  });

  it('code that does not load is asked for again only after a change in the settings', async () => {
    const room = new PretendRoom(true), p = await new Page(room, ME).open();
    const good = p.link.realtime;
    p.link.realtime = async () => {
      p.link.loads++;
      throw new Error('offline');
    };
    await play(0.1, p);
    for (let i = 0; i < 50 && p.a.othersLoad !== 'failed'; i++) await new Promise((r) => setTimeout(r, 20));
    await play(1, p);
    expect([p.a.others, p.a.othersLoad, p.link.loads]).toEqual([null, 'failed', 1]);
    p.link.realtime = good;
    p.a.othersLoad = 'soon';
    await play(0.1, p);
    for (let i = 0; i < 50 && !p.a.others; i++) await new Promise((r) => setTimeout(r, 20));
    expect(p.a.others).not.toBeNull();
  });
});

describe('the setting', () => {
  it('Off closes the line at once, also in a pause, and Everyone opens it again', async () => {
    const { room, me, you } = await met();
    me.a.state = 'paused';
    me.set({ others: 'off' });
    clock += FRAME;
    me.frame();
    expect([me.people, me.drawn, me.a.others.qa().joined]).toEqual([[], 0, false]);
    await play(1, me, you);
    expect([room.members.has(ME), you.people]).toEqual([false, []]);
    me.set({ others: 'everyone' });
    me.a.state = 'playing';
    await play(2, me, you);
    expect([me.people, you.people]).toEqual([[YOU], [ME]]);
  });

  it('Friends is told to the room', async () => {
    const { room, me } = await met();
    me.set({ others: 'friends' });
    await play(0.5, me);
    expect(room.take(ME, SETTINGS)).toEqual([{ class: 0, show: 1, slow: 0 }]);
  });

  it('Friends, chosen in the pause menu: strangers and you are gone for each other while it is still up', async () => {
    const { room, me, you } = await met();
    me.a.state = 'paused';
    await play(1, me, you);
    room.take(ME);
    me.set({ others: 'friends' });
    await play(1, me, you);
    expect(room.take(ME)).toEqual([[SETTINGS, { class: 0, show: 1, slow: 0 }]]);
    expect([you.people, you.drawn, me.people, me.bodies]).toEqual([[], 0, [], []]);
    me.a.state = 'playing';
    me.set({ others: 'everyone' });
    await play(2, me, you);
    expect([me.people, you.people, me.drawn, you.drawn]).toEqual([[YOU], [ME], 1, 1]);
  });

  it('Low graphics ask for fewer positions', async () => {
    const { room, me } = await met();
    me.set({ quality: 'low' });
    await play(0.5, me);
    expect(room.take(ME, SETTINGS)).toEqual([{ class: 0, show: 0, slow: 1 }]);
  });
});

describe('the session and the line', () => {
  it('when the session ends the line closes and everybody is gone, for good', async () => {
    const { room, me, you } = await met();
    me.link.seesOthers = false;
    clock += FRAME;
    me.frame();
    expect([me.people, me.drawn]).toEqual([[], 0]);
    await play(90, me, you);
    expect([room.members.has(ME), room.joins.length, me.link.lines]).toEqual([false, 2, 1]);
  });

  it('another player on the same page has a room of their own, with nobody hidden from the last', async () => {
    const { room, me, you } = await met();
    const third = userId(3);
    me.a.others.room.hide(YOU);
    await play(0.1, me, you);
    expect(me.people).toEqual([]);
    me.link.playerId = third;
    clock += FRAME;
    me.frame();
    expect([me.people, me.drawn]).toEqual([[], 0]);
    await play(2, me, you);
    expect([room.members.has(ME), room.members.has(third), me.people, you.people]).toEqual([false, true, [YOU], [third]]);
  });

  it('a second tab takes the place: this one hangs up itself and stays out', async () => {
    const { room, me, you } = await met();
    room.say(ME, OUT, { v: 1, reason: 'replaced' });
    await play(90, me, you);
    expect([me.people, me.drawn, room.members.has(ME), room.joins.length]).toEqual([[], 0, false, 2]);
  });

  it('a lost line takes everybody away, and they come back with it', async () => {
    const { room, me, you } = await met();
    room.server.drop(ME);
    await settle();
    clock += FRAME;
    me.frame();
    expect([me.people, me.drawn]).toEqual([[], 0]);
    for (let i = 0; i < 40 && !me.people.length; i++) {
      await new Promise((r) => setTimeout(r, 50));
      await play(0.5, me, you);
    }
    expect([me.people, me.drawn]).toEqual([[YOU], 1]);
  });
});

describe('what greets them', () => {
  const part = () => ({ greeted: vi.fn(), frame: vi.fn(), cleared: vi.fn(), closed: vi.fn() });

  it('hears of a wave from somebody who is drawn, of every frame, and that everybody is gone', async () => {
    const { room, me, you } = await met(), p = (me.a.others.part = part());
    const wave = vi.spyOn(me.a.others.view, 'wave').mockReturnValue(true);
    const [person] = you.a.others.people;
    expect(you.a.others.room.greet(person)).toBe(true);
    await play(0.5, me, you);
    expect([wave.mock.calls, p.greeted.mock.calls]).toEqual([[[me.a.others.people[0]]], [[me.a.others.people[0], true]]]);
    expect(p.frame).toHaveBeenCalledTimes(30);
    wave.mockReturnValue(false);
    room.say(ME, 14, { from: me.a.others.people[0].slot });
    // The pause has the list of who is near, so it goes on there.
    me.a.state = 'paused';
    await play(0.5, me, you);
    expect([p.greeted.mock.calls.length, p.frame.mock.calls.length, p.cleared.mock.calls.length]).toEqual([1, 60, 0]);
    me.set({ others: 'off' });
    await play(0.5, me, you);
    expect([p.frame.mock.calls.length, p.cleared.mock.calls.length, p.closed.mock.calls.length]).toEqual([60, 1, 0]);
  });

  it('is made for one player: with their room and session, and ended with them', async () => {
    const { me } = await met(), { others } = me.a, { Others } = await import('../../src/net/presence/others');
    const made: { room: unknown; player: string | null; part: ReturnType<typeof part> }[] = [];
    me.a.others = new Others(me.link, () => null, others.view, (o) => {
      const p = part();
      made.push({ room: o.room, player: o.session.playerId, part: p });
      return p;
    });
    expect(made).toHaveLength(0);
    await play(0.2, me);
    expect(made.map((m) => [m.room === me.a.others.room, m.player])).toEqual([[true, ME]]);
    me.link.playerId = YOU;
    await play(0.2, me);
    expect(made.map((m) => [m.room === me.a.others.room, m.player, m.part.closed.mock.calls.length])).toEqual([[false, ME, 1], [true, YOU, 0]]);
    me.link.seesOthers = false;
    await play(0.2, me);
    expect(made.map((m) => m.part.closed.mock.calls.length)).toEqual([1, 1]);
    others.room.close();
  });
});

describe('waving, and the list of who was near', () => {
  /** With the game's own line of prompts, and bodies that can wave (these have no clips). */
  async function near() {
    const both = await met({ rpgFrame: App.prototype.rpgFrame });
    for (const p of [both.me, both.you]) vi.spyOn(p.a.others.view, 'wave').mockReturnValue(true);
    return both;
  }
  const prompt = (p: Page) => p.shown.at(-1).prompt?.text ?? null;
  /** What the bubble says, or the line for somebody out of the picture. */
  const told = (p: Page) => (p.a.hud.root.children as El[]).filter((e) => e.classList.contains('active')).map((e) => e.textContent).concat(p.lines);
  /** Interact goes down and up again, by the key or by what the finger is on. */
  async function press(p: Page, others: Page, ...actions: unknown[]): Promise<void> {
    for (const a of actions) {
      p.down.add(a);
      p.pressed.add(a);
    }
    await play(1 / 60, p, others);
    p.pressed.clear();
    await play(0.1, p, others);
    p.down.clear();
    await play(0.3, p, others);
  }

  it('Interact waves where it has nothing else to do: your body does it, and theirs says so', async () => {
    const { room, me, you } = await near(), wave = (me.a.player.wave = vi.fn());
    expect([prompt(me), prompt(you)]).toEqual(['Wave', 'Wave']);
    await press(me, you, KEYS.interact);
    expect(room.take(ME, GREET)).toHaveLength(1);
    expect(wave).toHaveBeenCalledOnce();
    expect([told(you), told(me), prompt(you)]).toEqual([['Wizard Sproto waves at you'], [], 'Wave back']);
  });

  it('what the game has for Interact comes first, and so does a menu', async () => {
    const { room, me, you } = await near(), view = me.a.sim.view();
    const target = vi.spyOn(view, 'interactTarget').mockReturnValue({ kind: 'chest', id: 'c', name: 'Chest' });
    me.a.sim.view = () => view;
    await play(0.5, me, you);
    expect(prompt(me)).not.toBeNull();
    expect(prompt(me)).not.toBe('Wave');
    await press(me, you, KEYS.interact);
    target.mockReturnValue(null);
    await play(0.5, me, you);
    expect(prompt(me)).toBe('Wave');
    me.a.syncSimMenus = () => 'shop';
    await press(me, you, KEYS.interact);
    expect(prompt(me)).toBeNull();
    expect(room.take(ME, GREET)).toEqual([]);
  });

  it('a finger on "Totem" is no wave', async () => {
    const { room, me, you } = await near();
    await press(me, you, KEYS.interact, TOUCH_KEYS.totem);
    expect(room.take(ME, GREET)).toEqual([]);
    expect(prompt(me)).toBe('Wave');
  });

  it('nobody is there to wave at in the dream, and no bubble stays behind', async () => {
    const { me, you } = await near();
    await press(you, me, KEYS.interact);
    expect([told(me), me.lines, prompt(me)]).toEqual([['Wizard Sproto waves at you'], [], 'Wave back']);
    me.entity.dream = { lucidity: 100, shrine: 'none' };
    clock += FRAME;
    me.frame();
    expect([told(me), prompt(me)]).toEqual([[], null]);
  });

  it('the pause menu has the list from when they have come until the session ends', async () => {
    const { me } = await near();
    expect(me.hub.at(-1).nearby).toBe(true);
    me.link.seesOthers = false;
    me.a.showHub();
    expect(me.hub.at(-1).nearby).toBe(false);
    const alone = await new Page(new PretendRoom(true), ME).open();
    alone.link.seesOthers = false;
    await play(1, alone);
    alone.a.showHub();
    expect(alone.hub.map((h) => h.nearby)).toEqual([false]);
  });

  it('in a long pause the room tells nothing more, and the list does not say that anybody is still here', async () => {
    const { me, you } = await near(), { people } = me.a.greeting, from = Date.now();
    vi.useFakeTimers({ toFake: ['Date'], now: from });
    try {
      const pass = async (seconds: number, ...who: Page[]) => {
        for (let s = 0; s < seconds; s++) {
          vi.setSystemTime(Date.now() + 1000);
          await play(1, ...who);
        }
      };
      await pass(2, me, you);
      me.a.state = 'paused';
      await pass(7, me, you);
      const [who] = people.list();
      expect(people.ago(who)).toBeLessThan(1000);
      // The room is silent from now on, so nobody here can know that they leave.
      await pass(5, me, you);
      you.a.state = 'title';
      await pass(60, me, you);
      expect([me.people, me.drawn]).toEqual([[YOU], 1]);
      expect(people.ago(who)).toBeGreaterThan(55_000);
      expect(people.list()).toEqual([who]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('another player on the same page finds nobody in it whom the last one saw, and nothing is left of the last one', async () => {
    const { me, you } = await near(), first = me.a.greeting, screens = () => (me.a.menus.root as El).children.length;
    expect([first.people.list().length, screens(), (me.a.hud.root as El).children.length]).toEqual([1, 3, 1]);
    you.a.state = 'title';
    await play(0.5, me, you);
    me.link.playerId = userId(3);
    await play(0.5, me, you);
    expect(me.a.greeting).not.toBe(first);
    expect([me.a.greeting.people.list(), screens(), (me.a.hud.root as El).children.length]).toEqual([[], 3, 1]);
    me.link.seesOthers = false;
    await play(0.1, me, you);
    expect([screens(), (me.a.hud.root as El).children.length]).toEqual([0, 0]);
    first.open();
    expect(all(me.a.menus.root)).toHaveLength(1);
  });
});

it('they stand in a fountain as this player does: the water says how far down', async () => {
  const { me } = await met(), body = () => [...me.a.others.view.figures.values()][0] as Any, dry = body().root.position.y;
  const sinkAt = vi.fn(() => 0.3);
  me.a.stream.sinkAt = sinkAt;
  await play(1, me);
  const { x, y, z } = me.a.others.people[0].now;
  expect(dry - body().root.position.y).toBeCloseTo(0.3, 2);
  expect(sinkAt).toHaveBeenLastCalledWith(x, y, z, true);
});

describe('the frame has room for 200 draw calls', () => {
  it('and what the others need more than there is comes from the painted crowd', async () => {
    const { me, you } = await met(), { view } = me.a.others;
    const own = view.stats().draws;
    // One body and the names.
    expect([own, view.wanted]).toEqual([2, 2]);
    for (const [calls, room] of [[150, 200 - (150 - own) - 2], [196 + own, 2], [230, 0]]) {
      me.calls = calls;
      clock += FRAME;
      me.frame();
      expect([calls, me.crowd.at(-1)]).toEqual([calls, room]);
      // Back to where the view is not short of room itself.
      me.calls = 100;
      await play(1, me, you);
    }
    // What the crowd takes is not counted against it twice.
    me.a.stream.crowdDraws = 3;
    me.calls = 199 + own;
    clock += FRAME;
    me.frame();
    expect(me.crowd.at(-1)).toBe(2);
    you.set({ others: 'off' });
    await play(1, me, you);
    expect(me.crowd.at(-1)).toBe(Infinity);
  });
});

describe('the game itself', () => {
  it('has the same hash on every tick and the same save, with others and without', async () => {
    async function run(others: boolean) {
      const room = new PretendRoom(true), me = await new Page(room, ME).open(), you = await new Page(room, YOU).open();
      const hashes: number[] = [];
      let seen = 0;
      if (!others) me.set({ others: 'off' });
      me.input = () => scripted(me.a.sim.now);
      me.a.afterTick = () => {
        hashes.push(me.a.sim.hash());
        seen += me.drawn;
      };
      for (let i = 0; i < 12; i++) {
        await play(1, me, you);
        await new Promise((r) => setTimeout(r, 20));
      }
      const save = JSON.stringify(me.a.sim.toSave({ savedAt: 'now', build: 'test', region: 'test' }));
      return { hashes, save, seen };
    }
    const alone = await run(false), met = await run(true);
    expect([alone.seen, met.seen > 300]).toEqual([0, true]);
    expect(new Set(alone.hashes).size).toBeGreaterThan(600);
    expect(met.hashes).toEqual(alone.hashes);
    expect(met.save).toBe(alone.save);
    expect(met.save).not.toContain(YOU);
  });
});

describe('the party (src/app/party.ts), in the same frames', () => {
  it('hears of every frame, whatever covers the game, and of every fight', async () => {
    const seen: Any[] = [], p = await new Page(new PretendRoom(true), ME).open({ party: { frame: (f: Any) => seen.push(f) } });
    const look = (over: object = {}, back: object = {}) => {
      Object.assign(p.a, over);
      clock += FRAME;
      p.frame();
      Object.assign(p.a, back);
      return seen.at(-1);
    };
    p.a.panels = soft({ errorOpen: false, veilOpen: false });
    expect(look()).toEqual({ title: false, playing: true, busy: false, key: 'Esc' });
    // An enemy is after the player: five seconds from its last look.
    p.entity.combat.targetedAt = p.a.sim.now;
    expect(look().busy).toBe(true);
    p.entity.combat.targetedAt = -1e9;
    expect(look().busy).toBe(false);
    p.entity.combat.lock = 7;
    expect(look().busy).toBe(true);
    p.entity.combat.lock = null;
    const { nav, panels, spellWheel, menus } = p.a;
    expect(look({ nav: soft({ open: true, top: null, has: () => false }) }, { nav }).busy).toBe(true);
    expect(look({ panels: soft({ errorOpen: true, veilOpen: false }) }, { panels }).busy).toBe(true);
    expect(look({ spellWheel: soft({ frame: () => true, open: true }) }, { spellWheel }).busy).toBe(true);
    expect(look({ feedbackHold: {} }, { feedbackHold: null }).busy).toBe(true);
    expect(look({ groundWait: true }, { groundWait: false }).playing).toBe(false);
    expect(look({ panels: soft({ errorOpen: false, veilOpen: true }) }, { panels }).playing).toBe(false);
    expect(look({ state: 'title', nav: soft({ open: true, top: menus.title, has: () => false }) }, { state: 'playing', nav })).toMatchObject({ title: true, playing: false });
    expect(seen).toHaveLength(11);
    p.a.input.pad.device = 'touch';
    expect(look().key).toBeNull();
  });
});

it('asks before the frame is held or played, and draws right after the entities', () => {
  const src = fs.readFileSync(new URL('../../src/app/App.ts', import.meta.url), 'utf8');
  const at = (what: string) => src.indexOf(what);
  expect(at('this.othersFrame();')).toBeGreaterThan(0);
  expect(at('this.othersFrame();')).toBeLessThan(at('this.feedbackFrame();\n      return;'));
  expect(src).toMatch(/this\.world\.sync\(simView, this\.loop\.alpha, dt\);\n\s*if \(this\.others && this\.stream\)/);
});
