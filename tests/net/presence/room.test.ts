import type { HubRealtime } from '@metaverse/hub-sdk/realtime';
import { describe, expect, it, vi } from 'vitest';
import { ANIM, OP, type Pose } from '../../../src/net/presence/protocol';
import { placeOf, PresenceRoom, type Person, type PresenceLine, type PresenceMatch, type RoomFrame, type Whereabouts } from '../../../src/net/presence/room';
import { PretendRoom, userId } from './pretendRoom';

// What a hook hands over is the SDK's own client: this line only has to compile.
const asLine = (rt: HubRealtime): PresenceLine => rt;

const ME = userId(1), YOU = userId(2), ANNA = userId(3);
const HERE: RoomFrame = { place: 'here', pose: [25600, 1350, 5800, 64, 0], class: 'wizard', company: 'everyone', light: false };
const FRAME = 20;

/** One game: a `PresenceRoom` with its own clock, driven frame by frame. */
class Game {
  now = 50_000;
  frame: RoomFrame = { ...HERE };
  lines: PresenceLine[] = [];
  greeted: { from: Person; atMe: boolean }[] = [];
  account = true;
  readonly room: PresenceRoom;

  constructor(readonly hub: PretendRoom, readonly user = ME, wrap: (l: PresenceLine) => PresenceLine = (l) => l) {
    this.room = new PresenceRoom({
      connect: () => {
        if (!this.account) return null;
        const line = wrap(hub.line(user));
        this.lines.push(line);
        return line;
      },
      onGreet: (from, atMe) => this.greeted.push({ from, atMe }),
      now: () => this.now,
      random: () => 0,
    });
  }

  /** Frames for so many milliseconds. Nothing arrives between them. */
  frames(ms: number, change: Partial<RoomFrame> = {}): void {
    Object.assign(this.frame, change);
    for (const end = this.now + ms; this.now < end; ) {
      this.now += FRAME;
      this.room.update(this.frame);
    }
  }

  /** Frames while the server answers after each of a few steps. */
  async play(ms: number, change: Partial<RoomFrame> = {}): Promise<void> {
    Object.assign(this.frame, change);
    for (const end = this.now + ms; this.now < end; ) {
      this.frames(Math.min(200, end - this.now));
      await this.hub.tick();
    }
    this.room.update(this.frame);
  }

  /** The room's clock now, for what a test lets the room say. */
  get t(): number {
    return this.now - 4000;
  }

  get seen(): string[] {
    return this.room.people.map((p) => p.u);
  }
}

const entry = (user: string, slot: number, x = 25600, extra: object = {}) => ({ s: slot, u: user, c: 1, p: [x, 1350, 5800, 0, 0], ...extra });

/** In the room, with one other in the list. */
async function met(): Promise<{ hub: PretendRoom; g: Game }> {
  const hub = new PretendRoom(), g = new Game(hub);
  await g.play(200);
  hub.say(ME, OP.NEAR, { t: g.t, all: 1, add: [entry(YOU, 17)] });
  await g.play(600);
  expect(g.seen).toEqual([YOU]);
  return { hub, g };
}

describe('joining', () => {
  it('asks the hub with the version, then tells its settings and where it is', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    await g.play(200, { class: 'pepe_warrior', company: 'friends', light: true });
    expect(hub.joins).toEqual([{ body: { v: 1 }, metadata: { v: '1' } }]);
    g.frames(20);
    await hub.tick();
    expect(hub.take(ME).slice(0, 2)).toEqual([[2, { class: 2, show: 1, slow: 1 }], [1, HERE.pose]]);
    expect(g.room.joined).toBe(true);
    expect(asLine).toBeTypeOf('function');
  });

  it('waits until there is a pose to tell, and asks for no line before', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    await g.play(400, { pose: null });
    expect(g.lines).toHaveLength(0);
    await g.play(400, { pose: HERE.pose });
    expect(g.lines).toHaveLength(1);
  });

  it('shows nobody before the room has said who is here from the start', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    await g.play(200);
    hub.say(ME, OP.NEAR, { t: g.t, add: [entry(YOU, 17)] });
    hub.say(ME, OP.MOVES, { t: g.t, p: [[17, 0, 0, 0, 0, 0]] });
    hub.say(ME, OP.GREETED, { from: 17, to: 4 });
    await g.play(1000);
    expect(g.seen).toEqual([]);
    expect(g.greeted).toEqual([]);
    hub.say(ME, OP.NEAR, { t: g.t, all: 1 });
    hub.say(ME, OP.NEAR, { t: g.t, add: [entry(YOU, 17)] });
    await g.play(600);
    expect(g.seen).toEqual([YOU]);
  });

  it('leaves for good when the room speaks another version', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    await g.play(200);
    hub.say(ME, OP.HELLO, { v: 2, you: { slot: 4 } });
    await g.play(200);
    expect(g.room.joined).toBe(false);
    await g.play(1000);
    g.now += 3_600_000;
    await g.play(1000);
    expect(g.lines).toHaveLength(1);
  });

  it('never looks at what Nakama itself tells about the others in the room', async () => {
    const hub = new PretendRoom(true);
    const touched: string[] = [];
    const g = new Game(hub, ME, (line) => ({
      disconnect: () => line.disconnect(),
      onState: (cb) => line.onState(cb),
      joinViaRpc: async (...a) => {
        const match = await line.joinViaRpc(...a);
        return new Proxy(match, { get: (m, key) => (touched.push(String(key)), Reflect.get(m, key)) });
      },
    }));
    const other = new Game(hub, YOU);
    for (let i = 0; i < 6; i++) await Promise.all([g.play(200), other.play(200)]);
    expect(g.seen).toEqual([YOU]);
    expect(touched).toContain('send');
    expect(touched.filter((k) => ['presences', 'onPresence', 'label', 'self'].includes(k))).toEqual([]);
  });

  it('says nothing when it fails, and tries again when the code allows', async () => {
    const said = [vi.spyOn(console, 'warn'), vi.spyOn(console, 'error'), vi.spyOn(console, 'log')];
    const cases: [PretendRoom['refuse'], number][] = [[{ rpc: 'rooms_full' }, 60_000], [{ match: 'full' }, 60_000], [{ rpc: 'unsupported' }, 300_000], [{ match: 'unsupported' }, 300_000], [{ rpc: 'unauthorized' }, Infinity], [{ match: 'session_closed' }, Infinity]];
    for (const [refuse, wait] of cases) {
      const hub = new PretendRoom(), g = new Game(hub);
      hub.refuse = refuse;
      await g.play(400);
      expect(g.lines, JSON.stringify(refuse)).toHaveLength(1);
      hub.refuse = {};
      g.now += Math.min(wait, 3_600_000) - 1000;
      await g.play(200);
      expect(g.lines, JSON.stringify(refuse)).toHaveLength(1);
      g.now += 1000;
      await g.play(400);
      expect(g.lines, JSON.stringify(refuse)).toHaveLength(wait === Infinity ? 1 : 2);
      expect(g.room.joined).toBe(wait !== Infinity);
    }
    for (const s of said) {
      expect(s).not.toHaveBeenCalled();
      s.mockRestore();
    }
  });

  it('plays alone without an account', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    g.account = false;
    await g.play(400);
    g.account = true;
    await g.play(400);
    expect(g.lines).toHaveLength(0);
    // Until the player changes the setting.
    await g.play(400, { company: 'friends' });
    expect(g.lines).toHaveLength(1);
  });
});

describe('telling where you are', () => {
  it('five times a second while you move, and every two seconds while you stand', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    await g.play(400);
    hub.take(ME);
    for (let i = 0; i < 500; i++) {
      g.frame.pose = [25600 + i, 1350, 5800, 64, 2];
      g.frames(20);
    }
    await hub.tick();
    const moving = hub.take(ME, 1).length;
    expect(moving).toBeGreaterThanOrEqual(49);
    expect(moving).toBeLessThanOrEqual(51);
    g.frames(10_000);
    await hub.tick();
    expect(hub.take(ME, 1).length).toBe(5);
    // Setting off is told at once, not on the next beat of two seconds.
    await g.play(600);
    hub.take(ME);
    g.frame.pose = [30000, 1350, 5800, 64, 2];
    g.frames(20);
    await hub.tick();
    expect(hub.take(ME, 1)).toEqual([[30000, 1350, 5800, 64, 2]]);
  });

  it('in the air without moving once a second, turned by one step and back: only what changes reaches the others', async () => {
    const hub = new PretendRoom(), g = new Game(hub), up: Pose = [25600, 2010, 5800, 255, ANIM.jump];
    await g.play(400, { pose: up });
    hub.take(ME);
    g.frames(10_000);
    await hub.tick();
    const told = hub.take(ME, OP.POSE) as Pose[];
    expect(told.length).toBeGreaterThanOrEqual(9);
    expect(told.length).toBeLessThanOrEqual(10);
    told.forEach((pose, i) => expect(pose, String(i)).toEqual([25600, 2010, 5800, i % 2 ? 255 : 0, ANIM.jump]));
    // Whoever pauses up there says nothing, and what changes is told at once and as it is.
    await g.play(5000, { place: 'paused' });
    expect(hub.take(ME)).toEqual([]);
    g.frames(20, { place: 'here', pose: [25600, 2009, 5800, 255, ANIM.jump] });
    await hub.tick();
    expect(hub.take(ME)).toEqual([[OP.POSE, [25600, 2009, 5800, 255, ANIM.jump]]]);
  });

  it('so the others see somebody up there for as long as they play, and no longer', async () => {
    for (const light of [false, true]) {
      const hub = new PretendRoom(true), a = new Game(hub), b = new Game(hub, YOU);
      a.frame.light = light;
      b.frame.pose = [25700, 2010, 5900, 64, ANIM.jump];
      const both = async (ms: number, each: (now: Person['now']) => void = () => {}) => {
        for (let i = 0; i < ms / 200; i++) {
          a.frames(200);
          b.frames(200);
          await hub.tick();
          if (a.room.people[0]) each(a.room.people[0].now);
        }
      };
      await both(3000);
      let frames = 0;
      const yaws = new Set<number>();
      await both(16_000, (now) => {
        frames++;
        yaws.add(now.yaw);
        expect(now).toMatchObject({ y: 20.1, anim: ANIM.jump, hangs: false, jumps: 0 });
      });
      expect(frames).toBe(80);
      // And nobody sees them turn to and fro for it.
      expect(yaws.size).toBe(1);
      b.frame.place = 'paused';
      let hangs = 0;
      await both(5000, (now) => void (now.hangs && hangs++));
      expect(hangs).toBeGreaterThan(5);
    }
  });

  it('five times a second with any screen, not four and a half', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    await g.play(400);
    hub.take(ME);
    // Twelve frames of 17 ms are 204: a beat counted from the last pose would lose one in fifty.
    const from = g.now;
    for (let i = 0; g.now < from + 20_000; i++) {
      g.now += 17;
      g.frame.pose = [25600 + i, 1350, 5800, 64, 2];
      g.room.update(g.frame);
    }
    await hub.tick();
    expect(hub.take(ME, 1).length).toBeGreaterThanOrEqual(100);
  });

  it('writes nothing the room would drop, whatever happens in the game', async () => {
    const hub = new PretendRoom(true), g = new Game(hub), other = new Game(hub, YOU);
    const steps: Partial<RoomFrame>[] = [{}, { pose: [30000, 0, 0, 255, 5] }, { pose: null }, { pose: HERE.pose, place: 'paused' }, { place: 'here', light: true }, { place: 'away' }, { place: 'here', company: 'friends' }, { company: 'off', place: 'out' }, { company: 'everyone', place: 'here', class: 'pepe' }];
    for (const s of steps) {
      await Promise.all([g.play(400, s), other.play(400)]);
      for (const p of g.room.people) g.room.greet(p);
    }
    g.room.refresh();
    await hub.tick();
    expect(hub.heard.filter((h) => !h.good)).toEqual([]);
    expect(new Set(hub.heard.map((h) => h.op))).toEqual(new Set([1, 2, 3, 4]));
  });

  it('sends the settings again only when they change', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    await g.play(2000);
    expect(hub.take(ME, 2)).toEqual([{ class: 0, show: 0, slow: 0 }]);
    await g.play(1000, { company: 'friends' });
    expect(hub.take(ME, 2)).toEqual([{ class: 0, show: 1, slow: 0 }]);
    await g.play(1000, { light: true });
    expect(hub.take(ME, 2)).toEqual([{ class: 0, show: 1, slow: 1 }]);
  });

  it('makes a new connection for another class, which the room takes only once', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    await g.play(600);
    await g.play(600, { class: 'soldier' });
    expect(g.lines).toHaveLength(2);
    expect(hub.take(ME, 2)).toEqual([{ class: 0, show: 0, slow: 0 }, { class: 1, show: 0, slow: 0 }]);
  });
});

describe('where you are', () => {
  const at = (w: Partial<Whereabouts> = {}) => placeOf({ mode: 'world', state: 'playing', company: 'everyone', dreaming: false, blue: false, waiting: false, hidden: false, ...w });

  it('decides what is told', () => {
    expect(at()).toBe('here');
    expect(at({ company: 'friends' })).toBe('here');
    // The dream and the Infinite Blue hide you, also when you pause in them or the page is hidden.
    for (const w of [{ dreaming: true }, { blue: true }]) {
      expect(at(w)).toBe('away');
      expect(at({ ...w, state: 'paused', hidden: true })).toBe('away');
    }
    for (const w of [{ state: 'paused' }, { state: 'loading' }, { waiting: true }, { hidden: true }] as Partial<Whereabouts>[]) expect(at(w), JSON.stringify(w)).toBe('paused');
    for (const w of [{ mode: 'dungeon' }, { mode: 'yard' }, { mode: 'waves' }, { state: 'title' }, { state: 'error' }, { company: 'off' }] as Partial<Whereabouts>[]) {
      expect(at(w), JSON.stringify(w)).toBe('out');
      expect(at({ ...w, dreaming: true, hidden: true }), JSON.stringify(w)).toBe('out');
    }
  });

  it('the open world: you see others and they see you', async () => {
    const hub = new PretendRoom(true), a = new Game(hub), b = new Game(hub, YOU);
    b.frame.pose = [25700, 1350, 5900, 0, 0];
    for (let i = 0; i < 6; i++) await Promise.all([a.play(200), b.play(200)]);
    expect([a.seen, b.seen]).toEqual([[YOU], [ME]]);
    expect(a.room.people[0].now).toMatchObject({ x: 257, y: 13.5, z: 59 });
  });

  it('the dream and the Infinite Blue: hides you at once, and nobody is there', async () => {
    const { hub, g } = await met();
    hub.take(ME);
    g.frames(20, { place: 'away' });
    expect(g.seen).toEqual([]);
    // What the room sent before it knew leaves no ghost behind.
    hub.say(ME, OP.NEAR, { t: g.t, all: 1, add: [entry(ANNA, 18)] });
    await g.play(3000);
    expect(hub.take(ME)).toEqual([[1, 0]]);
    expect(g.seen).toEqual([]);
    // Back again: a pose, and the list starts from nothing.
    g.frames(20, { place: 'here' });
    hub.say(ME, OP.MOVES, { t: g.t, p: [[17, 0, 0, 0, 0, 0]] });
    hub.say(ME, OP.NEAR, { t: g.t, add: [entry(ANNA, 18)] });
    await g.play(400);
    expect(hub.take(ME)).toEqual([[1, HERE.pose]]);
    expect(g.seen).toEqual([]);
    hub.say(ME, OP.NEAR, { t: g.t, all: 1, add: [entry(YOU, 17)] });
    await g.play(600);
    expect(g.seen).toEqual([YOU]);
  });

  it('a pause, a hidden tab, loading: sends nothing, and everybody stays until the room starts over', async () => {
    const { hub, g } = await met();
    hub.take(ME);
    const [you] = g.room.people;
    await g.play(12_000, { place: 'paused' });
    expect(hub.take(ME)).toEqual([]);
    expect(g.seen).toEqual([YOU]);
    g.frames(20, { place: 'here' });
    hub.say(ME, OP.NEAR, { t: g.t, all: 1, add: [entry(YOU, 17), entry(ANNA, 18)] });
    await g.play(600);
    expect(hub.take(ME)[0]).toEqual([1, HERE.pose]);
    expect(g.seen).toEqual([YOU, ANNA]);
    // The same person: nobody blinks for it.
    expect(g.room.people[0]).toBe(you);
  });

  it('knows for how long a pause has news: the room tells nothing to whoever has been silent for ten seconds', async () => {
    const { g } = await met();
    expect(g.room.hasNews).toBe(true);
    await g.play(7000, { place: 'paused' });
    expect(g.room.hasNews).toBe(true);
    await g.play(4000);
    expect([g.room.hasNews, g.seen]).toEqual([false, [YOU]]);
    g.frames(20, { place: 'here' });
    expect(g.room.hasNews).toBe(true);
    // Standing still is no silence.
    await g.play(30_000);
    expect(g.room.hasNews).toBe(true);
  });

  it('the dream while the room still answers: it hears nothing until the player is back', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    g.frames(20);
    await g.play(1000, { place: 'away' });
    expect(g.room.joined).toBe(true);
    expect(hub.take(ME)).toEqual([]);
    await g.play(200, { place: 'here' });
    expect(hub.take(ME)).toMatchObject([[2, { class: 0 }], [1, HERE.pose]]);
  });

  it('a dungeon, the title, the arena, the yard, the waves, Off: closes the connection', async () => {
    const { hub, g } = await met();
    hub.take(ME);
    g.frames(20, { place: 'out' });
    expect(g.seen).toEqual([]);
    expect(g.room.joined).toBe(false);
    await g.play(1000);
    expect(hub.members.size).toBe(0);
    expect(hub.take(ME)).toEqual([]);
    expect(g.lines).toHaveLength(1);
    await g.play(400, { place: 'here' });
    expect(g.lines).toHaveLength(2);
    expect(g.room.joined).toBe(true);
  });

  it('never connects from anywhere but the open world', async () => {
    for (const place of ['away', 'paused', 'out'] as const) {
      const g = new Game(new PretendRoom());
      await g.play(1000, { place });
      expect(g.lines, place).toHaveLength(0);
    }
  });

  it('lets go of a room that answers after the player has gone', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    g.frames(20);
    g.frames(20, { place: 'out' });
    await g.play(1000);
    expect(g.room.joined).toBe(false);
    expect(hub.members.size).toBe(0);
    expect(hub.take(ME)).toEqual([]);
  });

  it('lets go of it too when the answer was already on its way', async () => {
    const sent: number[] = [];
    let answer = (_m: PresenceMatch): void => {};
    const line: PresenceLine = { joinViaRpc: () => new Promise((r) => (answer = r)), onState: () => () => {}, disconnect: () => {} };
    const g = new Game(new PretendRoom(), ME, () => line);
    g.frames(20);
    g.frames(20, { place: 'out' });
    answer({ send: (op) => sent.push(op) > 0, onMessage: () => () => {}, onRejoin: () => () => {}, onClose: () => () => {} });
    await Promise.resolve();
    expect(g.room.joined).toBe(false);
    g.room.refresh();
    g.frames(400);
    expect(sent).toEqual([]);
  });
});

describe('the people near you', () => {
  it('come, move and go', async () => {
    const { hub, g } = await met();
    const [you] = g.room.people;
    hub.say(ME, OP.MOVES, { t: g.t, p: [[17, 25600, 1350, 5800, 0, 1], [99, 0, 0, 0, 0, 0]] });
    await g.play(200);
    hub.say(ME, OP.MOVES, { t: g.t, p: [[17, 25650, 1350, 5800, 0, 1]] });
    await g.play(1200);
    expect(you.now.x).toBe(256.5);
    hub.say(ME, OP.NEAR, { t: g.t, del: [17], add: [entry(ANNA, 18)] });
    await g.play(600);
    expect(g.seen).toEqual([ANNA]);
  });

  it('are forgotten, taken away and added in this order', async () => {
    const { hub, g } = await met();
    hub.say(ME, OP.NEAR, { t: g.t, all: 1, del: [18], add: [entry(ANNA, 18)] });
    await g.play(600);
    expect(g.seen).toEqual([ANNA]);
  });

  it('stay the same when only a name comes or goes, and are somebody else with another id', async () => {
    const { hub, g } = await met();
    const [you] = g.room.people;
    hub.say(ME, OP.NEAR, { t: g.t, add: [entry(YOU, 17, 25600, { n: 'Kenji' })] });
    await g.play(600);
    expect(g.room.people[0]).toBe(you);
    expect(you.name).toBe('Kenji');
    hub.say(ME, OP.NEAR, { t: g.t, add: [entry(YOU, 17)] });
    await g.play(600);
    expect(you.name).toBeUndefined();
    hub.say(ME, OP.NEAR, { t: g.t, add: [entry(ANNA, 17)] });
    await g.play(600);
    expect(g.room.people).toHaveLength(1);
    expect(g.room.people[0]).not.toBe(you);
  });

  it('never include yourself', async () => {
    const { hub, g } = await met();
    const mine = hub.members.get(ME)!.slot;
    hub.say(ME, OP.NEAR, { t: g.t, add: [entry(ME, mine)] });
    await g.play(600);
    expect(g.seen).toEqual([YOU]);
  });

  it('survive any nonsense the room could send', async () => {
    const { hub, g } = await met();
    for (const op of [0, 5, 11, 12, 13, 14, 15, 99]) for (const body of ['', '{', 'null', '[]', '7', '"x"', '{}', '{"t":-1}', '{"t":"x","p":[]}', `{"t":${g.t},"p":[null,[17],[17,1.5,0,0,0,0]]}`, `{"t":${g.t},"add":[{}],"del":["17"]}`]) hub.say(ME, op, body);
    await g.play(600);
    expect(g.seen).toEqual([YOU]);
    expect(g.room.people[0].now.x).toBe(256);
  });

  it('can be hidden on this page for good', async () => {
    const { hub, g } = await met();
    g.room.hide(YOU);
    expect(g.seen).toEqual([]);
    hub.say(ME, OP.NEAR, { t: g.t, all: 1, add: [entry(YOU, 20), entry(ANNA, 18)] });
    hub.say(ME, OP.GREETED, { from: 20 });
    await g.play(600);
    expect(g.seen).toEqual([ANNA]);
    expect(g.greeted).toEqual([]);
    // Or until the player wants to see them again.
    g.room.unhide(YOU);
    await g.play(200);
    expect(g.seen.sort()).toEqual([YOU, ANNA]);
  });
});

describe('waving', () => {
  it('goes to one person you see, once in three seconds', async () => {
    const { hub, g } = await met();
    const [you] = g.room.people;
    hub.take(ME);
    expect(g.room.greet(you)).toBe(true);
    g.frames(2900);
    expect(g.room.greet(you)).toBe(false);
    g.frames(120);
    expect(g.room.greet(you)).toBe(true);
    await hub.tick();
    expect(hub.take(ME, 3)).toEqual([{ to: 17 }, { to: 17 }]);
    hub.say(ME, OP.NEAR, { t: g.t, del: [17] });
    await g.play(4000);
    expect(g.room.greet(you)).toBe(false);
  });

  it('is told apart: at you, at another, and from somebody you do not see', async () => {
    const hub = new PretendRoom(true), a = new Game(hub), b = new Game(hub, YOU), c = new Game(hub, ANNA);
    const all = async (ms: number) => {
      for (let i = 0; i < ms / 200; i++) await Promise.all([a.play(200), b.play(200), c.play(200)]);
    };
    await all(1200);
    b.room.greet(b.room.people.find((p) => p.u === ME)!);
    await all(400);
    expect(a.greeted).toEqual([{ from: a.room.people.find((p) => p.u === YOU), atMe: true }]);
    expect(c.greeted).toEqual([{ from: c.room.people.find((p) => p.u === YOU), atMe: false }]);
    expect(b.greeted).toEqual([]);
    hub.say(ME, OP.GREETED, { from: 111, to: hub.members.get(ME)!.slot });
    await all(200);
    expect(a.greeted).toHaveLength(1);
    hub.say(ME, OP.GREETED, { from: hub.members.get(YOU)!.slot, to: hub.members.get(ANNA)!.slot });
    await all(200);
    expect(a.greeted.map((g) => g.atMe)).toEqual([true, false]);
  });
});

describe('the setting "Other players"', () => {
  it('Friends is told to the room, and Off leaves it', async () => {
    const { hub, g } = await met();
    hub.take(ME);
    await g.play(400, { company: 'friends' });
    expect(hub.take(ME, 2)).toEqual([{ class: 0, show: 1, slow: 0 }]);
    await g.play(400, { company: 'off', place: 'out' });
    expect(hub.members.size).toBe(0);
    expect(g.seen).toEqual([]);
  });

  it('Friends chosen in a pause is told at once, and nothing else is', async () => {
    const { hub, g } = await met();
    await g.play(1000, { place: 'paused' });
    hub.take(ME);
    // While a game loads there is no player, and so no class: what the room has stays.
    await g.play(400, { company: 'friends', class: 'soldier' });
    expect(hub.take(ME)).toEqual([[OP.SETTINGS, { class: 0, show: 1, slow: 0 }]]);
    await g.play(5000);
    expect([hub.take(ME), g.lines.length]).toEqual([[], 1]);
    await g.play(1000, { place: 'here', class: 'wizard' });
    expect([hub.take(ME, OP.SETTINGS), hub.take(ME, OP.POSE)]).toEqual([[], [HERE.pose]]);
  });

  it('in a pause before the room knows you it waits for the first pose', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    g.frames(20);
    await g.play(1000, { place: 'paused' });
    await g.play(1000, { company: 'friends' });
    expect([hub.members.size, hub.take(ME)]).toEqual([1, []]);
    await g.play(200, { place: 'here' });
    expect(hub.take(ME)).toEqual([[OP.SETTINGS, { class: 0, show: 1, slow: 0 }], [OP.POSE, HERE.pose]]);
  });

  it('changing it tries a line again that was given up for good', async () => {
    const { hub, g } = await met();
    hub.say(ME, OP.OUT, { v: 1, reason: 'replaced' });
    await g.play(1000);
    g.now += 3_600_000;
    await g.play(1000);
    expect(g.lines).toHaveLength(1);
    await g.play(400, { company: 'friends' });
    expect(g.lines).toHaveLength(2);
  });
});

describe('losing the line', () => {
  it('takes everybody away at once, and starts over when the SDK is back', async () => {
    const { hub, g } = await met();
    hub.take(ME);
    hub.server.drop(ME);
    await Promise.resolve();
    // Not one more frame shows them.
    expect(g.seen).toEqual([]);
    await g.play(600);
    expect(g.lines).toHaveLength(1);
    expect(hub.take(ME).slice(0, 2)).toEqual([[2, { class: 0, show: 0, slow: 0 }], [1, HERE.pose]]);
    hub.say(ME, OP.NEAR, { t: g.t, add: [entry(ANNA, 18)] });
    await g.play(600);
    expect(g.seen).toEqual([]);
    hub.say(ME, OP.NEAR, { t: g.t, all: 1, add: [entry(YOU, 17)] });
    await g.play(600);
    expect(g.seen).toEqual([YOU]);
  });

  it('still knows its own slot afterwards, so a wave at you is one', async () => {
    const { hub, g } = await met();
    hub.server.drop(ME);
    await g.play(600);
    hub.say(ME, OP.NEAR, { t: g.t, all: 1, add: [entry(YOU, 17)] });
    hub.say(ME, OP.GREETED, { from: 17, to: hub.members.get(ME)!.slot });
    await g.play(600);
    expect(g.greeted.map((x) => x.atMe)).toEqual([true]);
  });

  it('waits a minute when the room ends without a word', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    await g.play(400);
    hub.end();
    await g.play(400);
    expect(g.room.joined).toBe(false);
    expect(g.lines).toHaveLength(1);
    g.now += 59_000;
    await g.play(400);
    expect(g.lines).toHaveLength(1);
    await g.play(1000);
    expect(g.lines).toHaveLength(2);
  });

  it('goes by the reason the room gives, and hangs up itself', async () => {
    const wait: Record<string, number> = { restart: 60_000, full: 60_000, something_new: 60_000, off: 300_000, replaced: Infinity, session_closed: Infinity };
    for (const [reason, ms] of Object.entries(wait)) {
      const { hub, g } = await met();
      hub.say(ME, OP.OUT, { v: 1, reason });
      await hub.server.flush();
      expect(g.seen, reason).toEqual([]);
      expect(hub.members.size, reason).toBe(0);
      g.now += Math.min(ms, 3_600_000) - 1000;
      await g.play(400);
      expect(g.lines, reason).toHaveLength(1);
      await g.play(1200);
      expect(g.lines, reason).toHaveLength(ms === Infinity ? 1 : 2);
    }
  });

  it('after a long rest comes back when the player plays on', async () => {
    const { hub, g } = await met();
    hub.say(ME, OP.OUT, { v: 1, reason: 'idle' });
    await g.play(5000);
    expect(g.lines).toHaveLength(1);
    await g.play(200, { pose: [25601, 1350, 5800, 64, 1] });
    expect(g.lines).toHaveLength(2);
  });
});

describe('a late line', () => {
  /** Messages every 200 ms that come `late` ms after their time. */
  async function hear(hub: PretendRoom, g: Game, n: number, late: number): Promise<void> {
    for (let i = 0; i < n; i++) {
      hub.say(ME, OP.MOVES, { t: g.t - late, p: [] });
      await g.play(200);
    }
  }

  it('asks for two positions a second, and for five again after a good minute', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    await g.play(400);
    await hear(hub, g, 5, 0);
    hub.take(ME);
    await hear(hub, g, 2, 1600);
    expect(hub.take(ME, 2)).toEqual([]);
    await hear(hub, g, 2, 1600);
    expect(hub.take(ME, 2)).toEqual([{ class: 0, show: 0, slow: 1 }]);
    await hear(hub, g, 290, 0);
    expect(hub.take(ME, 2)).toEqual([]);
    await hear(hub, g, 20, 0);
    expect(hub.take(ME, 2)).toEqual([{ class: 0, show: 0, slow: 0 }]);
  });

  it('stays at two on Low or with the data saver', async () => {
    const hub = new PretendRoom(), g = new Game(hub);
    await g.play(400, { light: true });
    await hear(hub, g, 320, 0);
    expect(hub.take(ME, 2)).toEqual([{ class: 0, show: 0, slow: 1 }]);
  });

  it('is given up for a minute when it is three seconds late', async () => {
    const { hub, g } = await met();
    await hear(hub, g, 5, 0);
    await hear(hub, g, 3, 3200);
    expect(g.seen).toEqual([]);
    expect(g.room.joined).toBe(false);
    expect(hub.members.size).toBe(0);
    g.now += 58_000;
    await g.play(400);
    expect(g.lines).toHaveLength(1);
    await g.play(2000);
    expect(g.lines).toHaveLength(2);
  });

  it('is not blamed for a page that slept', async () => {
    const { hub, g } = await met();
    await hear(hub, g, 5, 0);
    // No frame for ten seconds, and what waited comes in one go.
    const t = g.t;
    g.now += 10_000;
    for (let i = 0; i < 40; i++) hub.say(ME, OP.MOVES, { t: t + i * 200, p: [] });
    await g.play(1000);
    expect(g.room.joined).toBe(true);
    expect(g.seen).toEqual([YOU]);
    expect(hub.take(ME, 2)).toHaveLength(1);
  });

  it('nor for one that hears the messages before it draws again', async () => {
    const { hub, g } = await met();
    await hear(hub, g, 5, 0);
    const t = g.t;
    g.now += 10_000;
    for (let i = 0; i < 40; i++) hub.say(ME, OP.MOVES, { t: t + i * 200, p: [] });
    await hub.tick();
    expect(g.room.joined).toBe(true);
    await g.play(1000);
    expect(g.seen).toEqual([YOU]);
    expect(hub.take(ME, 2)).toHaveLength(1);
  });
});
