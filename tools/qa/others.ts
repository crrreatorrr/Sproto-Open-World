/**
 * The other players (src/net/presence, src/render/views/OtherPlayers.ts) in the running game, before
 * anything in the game calls them: twelve pretended people around you, told by a pretended room that
 * speaks the real message format. Dev server only, no hub, nothing is saved:
 *
 *   http://localhost:5180/tools/qa/others.html
 *
 * Start a game. It takes you to the open valley and puts them around you: walking, running, on the
 * bull, flying, jumping, waving, two of them friends with a name, one who is suddenly somewhere else
 * every few seconds and one who comes and goes. The buttons show fewer, make everybody ride or wave,
 * let the line come late or lose it for a moment, and turn it all off. In the console, `__others` has
 * the parts.
 *
 *   people=0..12  how many at the start      stay=1  do not go to the valley
 *   late=900      every message comes this much later (ms)
 */
import type * as THREE from 'three';
import type { AssetLoader } from '../../src/assets/AssetLoader';
import { classOf } from '../../src/content/classes';
import { ANIM, OP, yawByte, type Pose } from '../../src/net/presence/protocol';
import type { PresenceLine, PresenceMatch } from '../../src/net/presence/room';
import { OtherPlayers, placeOf, poseOf, PresenceRoom } from '../../src/render/views/OtherPlayers';
import { deviceQuality } from '../../src/render/autoQuality';
import type { QualityLevel } from '../../src/render/quality';
import type { Entity } from '../../src/sim/entity';

/** What this page needs of the app (src/app/App.ts), some of it private there. */
interface App {
  state: 'title' | 'loading' | 'playing' | 'paused' | 'error';
  groundWait: boolean;
  blue: unknown;
  settings: { quality: QualityLevel | 'auto' };
  assets: AssetLoader;
  stream: { heightAt(x: number, z: number): number | null; region: unknown } | null;
  sim: { view(): { dreaming: boolean }; playerEntity(p: number): Entity };
  world: { sync(view: unknown, alpha: number, dt: number): void };
  renderer: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; compile(o: THREE.Object3D): Promise<void>; compileFor(o: THREE.Object3D, cave: boolean, shadows: boolean): Promise<void>; frameStats(): { calls: number } };
}
interface Qa { ready: boolean; app: App; teleport(x: number, z: number): boolean }

const params = new URLSearchParams(location.search);
/** Sproutvale, over the open valley, as in tests/e2e/graphics-cost.mjs. */
const VALLEY = { x: 250, z: 200 };
const TICK = 200;
/** The most a frame may take (tests/e2e/camps.mjs). */
const DRAW_CALLS = 200;

/* ------------------------------------------------------------- the people */

interface Now { x: number; z: number; up?: number; yaw: number; anim: number }
interface Actor { c: number; name?: string; does: string; waves?: number; at(t: number): Now | null }

const TURN = Math.PI * 2;
/** Round a circle at a speed (m/s): right of you is +x, ahead of you is −z. */
const round = (x: number, z: number, r: number, speed: number, anim: number, up = 0) => (t: number): Now => {
  const a = (t * speed) / r;
  return { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, up, yaw: -a, anim };
};
const stand = (x: number, z: number) => (): Now => ({ x, z, yaw: Math.atan2(-x, -z), anim: ANIM.idle });
const JUMP = { every: 1.6, time: 0.75, height: 1.25 };

export const CAST: Actor[] = [
  { c: 2, does: 'stands and waves', waves: 6, at: stand(-2.4, -5) },
  { c: 3, name: 'Moss', does: 'a friend, stands and waves back', waves: 6, at: stand(2.2, -5.5) },
  { c: 0, does: 'walks', at: round(-4.5, -11, 3, 1.5, ANIM.walk) },
  { c: 1, does: 'runs', at: round(4.5, -14, 5, 5.2, ANIM.run) },
  { c: 0, does: 'rides at a trot', at: round(-6, -17, 8, 7, ANIM.ride) },
  { c: 2, name: 'Quick_Fern', does: 'a friend, rides at a gallop', at: round(0, -24, 20, 15, ANIM.ride) },
  { c: 1, does: 'flies', at: round(0, -30, 22, 14, ANIM.fly, 9) },
  {
    c: 3, does: 'jumps', at: (t) => {
      const u = (t % JUMP.every) / JUMP.time;
      return { x: 6.5, z: -8, yaw: -0.7, up: u < 1 ? 4 * JUMP.height * u * (1 - u) : 0, anim: u < 1 ? ANIM.jump : ANIM.idle };
    },
  },
  { c: 0, does: 'is suddenly somewhere else', at: (t) => (t % 6 < 3 ? stand(-7, -8.5) : stand(7.5, -14))() },
  { c: 1, does: 'comes and goes', at: (t) => (t % 7 < 4 ? stand(1.2, -8.5)() : null) },
  {
    c: 0, does: 'runs, stops, runs back', at: (t) => {
      const u = t % 8, go = u < 2 ? u : u < 4 ? 2 : u < 6 ? 6 - u : 0, runs = u < 2 || (u >= 4 && u < 6);
      return { x: -9 + go * 5.2, z: -13, yaw: u < 4 ? Math.PI / 2 : -Math.PI / 2, anim: runs ? ANIM.run : ANIM.idle };
    },
  },
  { c: 3, does: 'walks the other way', at: (t) => ({ ...round(3, -10, 6, 2, ANIM.walk)(-t), yaw: ((t * 2) / 6) + Math.PI }) },
];

/* --------------------------------------------------------------- the room */

/** The room, as far as this page needs it: it lets everybody in the cast be seen, and answers a wave with one. */
class PretendedRoom {
  count = Number(params.get('people') ?? CAST.length);
  riding = false;
  /** Every message comes this much later (ms), and none before the one before it: a busy line. */
  late = Number(params.get('late') ?? 0);
  private readonly way: { due: number; opCode: number; body: object }[] = [];
  /** Where the cast plays (their z grows towards you), and since when. */
  stage = { x: 0, z: 0, turn: 0 };
  /** A test stops the clock of the cast here, to look at one moment. */
  hold: number | null = null;
  private readonly began = performance.now();
  private hear: ((m: { opCode: number; json(): unknown }) => void) | null = null;
  private state: ((s: string) => void) | null = null;
  private rejoin: (() => void) | null = null;
  private seen = new Map<number, string>();
  private visible = false;
  private first = true;
  private lost = false;
  private timer = 0;

  constructor(private readonly ground: (x: number, z: number) => number | null) {}

  line(): PresenceLine {
    return {
      joinViaRpc: async () => {
        this.visible = false;
        window.clearInterval(this.timer);
        this.timer = window.setInterval(() => this.tick(), TICK);
        return this.match();
      },
      onState: (cb) => ((this.state = cb), () => (this.state = null)),
      disconnect: () => window.clearInterval(this.timer),
    };
  }

  /** The line breaks, and is back after some seconds. */
  lose(seconds = 3): void {
    this.lost = true;
    this.visible = false;
    this.way.length = 0;
    this.state?.('reconnecting');
    window.setTimeout(() => {
      this.lost = false;
      this.state?.('open');
      this.rejoin?.();
    }, seconds * 1000);
  }

  wave(i: number, to?: number): void {
    if (this.seen.has(i)) this.say(OP.GREETED, to === undefined ? { from: i } : { from: i, to });
  }

  private match(): PresenceMatch {
    return {
      send: (op, data) => {
        if (this.lost) return false;
        if (op === OP.POSE) {
          if (!this.visible) this.first = true;
          this.visible = data !== '0';
        }
        if (op === OP.GREET) window.setTimeout(() => this.wave((data as { to: number }).to, 119), 900);
        return true;
      },
      onMessage: (cb) => {
        this.hear = cb;
        this.say(OP.HELLO, { v: 1, you: 119 });
        return () => (this.hear = null);
      },
      onRejoin: (cb) => ((this.rejoin = cb), () => (this.rejoin = null)),
      onClose: () => () => {},
    };
  }

  private say(opCode: number, body: object): void {
    if (this.lost) return;
    this.way.push({ due: performance.now() + this.late, opCode, body });
    if (this.late) window.setTimeout(() => this.arrive(), this.late);
    this.arrive();
  }

  private arrive(): void {
    while (this.way.length && this.way[0].due <= performance.now()) {
      const { opCode, body } = this.way.shift()!;
      this.hear?.({ opCode, json: () => body });
    }
  }

  private pose(i: number, seconds: number): Pose | null {
    const now = CAST[i].at(seconds);
    if (!now) return null;
    const { x: sx, z: sz, turn } = this.stage, sin = Math.sin(turn), cos = Math.cos(turn);
    const x = sx + now.x * cos + now.z * sin, z = sz - now.x * sin + now.z * cos;
    const ride = this.riding && now.anim < ANIM.ride;
    return [Math.round(x * 100), Math.round(((this.ground(x, z) ?? 0) + (ride ? 0 : (now.up ?? 0))) * 100), Math.round(z * 100), yawByte((now.yaw + turn) % TURN), ride ? ANIM.ride : now.anim];
  }

  private tick(): void {
    if (!this.visible) return;
    const t = Math.round(performance.now() - this.began), seconds = this.hold ?? t / 1000;
    const add: object[] = [], del: number[] = [], p: number[][] = [];
    if (this.first) this.seen.clear();
    CAST.forEach((a, i) => {
      const pose = i < this.count ? this.pose(i, seconds) : null, text = JSON.stringify(pose), before = this.seen.get(i);
      if (!pose) {
        if (this.seen.delete(i)) del.push(i);
      } else {
        if (before === undefined) add.push({ s: i, u: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, c: a.c, p: pose, ...(a.name ? { n: a.name } : {}) });
        else if (before !== text) p.push([i, ...pose]);
        this.seen.set(i, text);
      }
      if (a.waves && this.hold === null && before && Math.floor(t / 1000 / a.waves + i / 2) !== Math.floor((t - TICK) / 1000 / a.waves + i / 2)) window.setTimeout(() => this.wave(i));
    });
    if (this.first || add.length || del.length) this.say(OP.NEAR, { t, ...(this.first ? { all: 1 } : {}), add, del });
    if (p.length) this.say(OP.MOVES, { t, p });
    this.first = false;
  }
}

/* --------------------------------------------------------------- the page */

const qa = await new Promise<Qa>((resolve) => {
  const look = () => {
    const q = (window as unknown as { __qa?: Qa }).__qa;
    if (q?.ready) resolve(q);
    else setTimeout(look, 100);
  };
  look();
});
const app = qa.app;
const playing = () => app.state === 'playing' && !app.groundWait;
const until = async (ok: () => boolean) => {
  while (!ok()) await new Promise((r) => setTimeout(r, 100));
};
await until(playing);
if (params.get('stay') !== '1') {
  qa.teleport(VALLEY.x, VALLEY.z);
  await new Promise((r) => setTimeout(r, 300));
  await until(playing);
}

const ground = (x: number, z: number) => app.stream?.heightAt(x, z) ?? null;
const pretended = new PretendedRoom(ground);
const player = () => app.sim.playerEntity(0);
/** Put the cast in front of the camera. */
function face(): void {
  const { x, z } = player().tf.pos, eye = app.renderer.camera.position;
  pretended.stage = { x, z, turn: Math.atan2(eye.x - x, eye.z - z) };
}
face();

const view = new OtherPlayers({
  assets: app.assets,
  ground,
  // Against the light here, and in the cave, which has another.
  compile: async (o) => void (await Promise.all([app.renderer.compile(o), app.renderer.compileFor(o, true, false)])),
});
app.renderer.scene.add(view.root);
let waved = 0;
const room = new PresenceRoom({ connect: () => pretended.line(), onGreet: (from) => void (view.wave(from) && waved++) });
let on = true;

// What App's hook will do right after the entities are drawn.
const sync = app.world.sync.bind(app.world);
app.world.sync = (simView, alpha, dt) => {
  sync(simView, alpha, dt);
  const p = player(), level = deviceQuality(app.settings.quality);
  const place = placeOf({ mode: 'world', state: app.state, company: on ? 'everyone' : 'off', dreaming: app.sim.view().dreaming, blue: !!app.blue, waiting: app.groundWait, hidden: document.hidden });
  room.update({ place, pose: poseOf(p), class: classOf(p.progress?.class).id, company: on ? 'everyone' : 'off', light: level === 'low' });
  if (place === 'away') view.clear();
  // What the frame before took without them is what they have to leave.
  const spare = DRAW_CALLS - (app.renderer.frameStats().calls - view.stats().draws);
  view.update(dt, room.people, { at: p.tf.pos, camera: app.renderer.camera, quality: level, spare });
};

const panel = document.getElementById('others')!;
panel.style.display = 'flex';
const note = document.createElement('span');
const button = (text: string, press: () => void) => {
  const b = document.createElement('button');
  b.textContent = text;
  b.onclick = press;
  panel.append(b);
};
button('People 12 / 4 / 0', () => (pretended.count = pretended.count > 4 ? 4 : pretended.count > 0 ? 0 : 12));
button('All ride', () => (pretended.riding = !pretended.riding));
button('All wave', () => CAST.forEach((_, i) => pretended.wave(i)));
button('Late 0 / 0.9 / 2 s', () => (pretended.late = pretended.late === 0 ? 900 : pretended.late === 900 ? 2000 : 0));
button('Lose the line', () => pretended.lose());
button('On / Off', () => (on = !on));
button('Here', face);
panel.append(note);
setInterval(() => {
  const s = view.stats();
  note.textContent = `${s.figures} drawn, ${s.riding} riding, ${s.draws} draws${pretended.late ? `, ${pretended.late / 1000} s late` : ''}`;
}, 500);

(window as unknown as { __others: object }).__others = { room, view, pretended, cast: CAST, face, waved: () => waved, off: () => (on = false), on: () => (on = true) };
