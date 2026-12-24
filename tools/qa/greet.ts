/**
 * Waving, "waves at you" and "Players nearby" (src/app/greeting.ts) in the running game, before anything
 * in the game calls them: some pretended people in the open valley, told by a pretended room that speaks
 * the real message format, and a pretended hub that takes requests, blocks and reports. Dev server only,
 * nothing is sent anywhere, nothing is saved:
 *
 *   http://localhost:5180/tools/qa/greet.html
 *
 * Start a game. It takes you to the open valley, with a stranger and a friend in front of you and a
 * stranger behind. Tap Interact to wave: they wave back. The pause menu has "Players nearby". The
 * buttons make them wave, let more people come, and choose what the hub answers. In the console,
 * `__greet` has the parts. Here the totem button and the wave are not told apart by touch, and your own
 * body does not wave: both come with the hooks.
 *
 *   people=0..14  how many there are      guest=1  you play as a guest      stay=1  do not go to the valley
 */
import type * as THREE from 'three';
import type { AssetLoader } from '../../src/assets/AssetLoader';
import { classOf } from '../../src/content/classes';
import type { SimWorld } from '../../src/sim/SimWorld';
import type { Entity } from '../../src/sim/entity';
import type { Input } from '../../src/input/Input';
import { KEYS, PAD } from '../../src/input/bindings';
import { promptLabel } from '../../src/input/glyphs';
import { ANIM, OP, yawByte, type Pose } from '../../src/net/presence/protocol';
import type { PresenceLine, PresenceMatch } from '../../src/net/presence/room';
import { Greeting, OtherPlayers, placeOf, poseOf, PresenceRoom, SocialCalls } from '../../src/render/views/OtherPlayers';
import { deviceQuality } from '../../src/render/autoQuality';
import type { QualityLevel } from '../../src/render/quality';
import type { MenuNav, Screen } from '../../src/ui/MenuNav';
import type { HudRpgState } from '../../src/ui/RpgHud';
import { PLAYERS_NEARBY } from '../../src/ui/playersNearby';
import { SocialHub, type Trouble } from '../../tests/hub/socialHub';

/** What this page needs of the app (src/app/App.ts), some of it private there. */
interface App {
  state: 'title' | 'loading' | 'playing' | 'paused' | 'error';
  groundWait: boolean;
  blue: unknown;
  settings: { quality: QualityLevel | 'auto' };
  assets: AssetLoader;
  input: Input;
  nav: MenuNav;
  commands: { gunLayout: boolean };
  menus: { root: HTMLElement; pause: Screen };
  hud: { root: HTMLElement; toast(text: string, extra?: { now?: boolean }): void };
  rpgHud: { update(s: HudRpgState, dt: number): void; feed(text: string): void };
  numbers: { update(dt: number, project: unknown): void };
  stream: { heightAt(x: number, z: number): number | null } | null;
  sim: SimWorld;
  world: { sync(view: unknown, alpha: number, dt: number): void };
  renderer: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; render(scene?: THREE.Scene): void; compile(o: THREE.Object3D): Promise<void>; compileFor(o: THREE.Object3D, cave: boolean, shadows: boolean): Promise<void> };
}
interface Qa { ready: boolean; app: App; teleport(x: number, z: number): boolean }

const params = new URLSearchParams(location.search);
/** Sproutvale, over the open valley, as in ./others.ts. */
const VALLEY = { x: 250, z: 200 };
const TICK = 200;
const YOU = 119;

/* ------------------------------------------------------------- the people */

interface Now { x: number; z: number; yaw: number; anim: number }
interface Actor { c: number; name?: string; does: string; at(t: number): Now | null }

/** Right of you is +x, ahead of you is −z. */
const stand = (x: number, z: number) => (): Now => ({ x, z, yaw: Math.atan2(-x, -z), anim: ANIM.idle });
const CAST: Actor[] = [
  { c: 0, does: 'a stranger in front of you', at: stand(-0.5, -3.2) },
  { c: 3, name: 'Moss', does: 'a friend, a little further', at: stand(2.6, -6.5) },
  { c: 1, does: 'a stranger behind the camera', at: stand(0.5, 9) },
  { c: 0, does: 'walks', at: (t) => ({ x: -5 + Math.cos(t / 3) * 3, z: -14 + Math.sin(t / 3) * 3, yaw: -t / 3, anim: ANIM.walk }) },
  { c: 2, does: 'comes and goes', at: (t) => (t % 20 < 12 ? stand(5, -11)() : null) },
  ...Array.from({ length: 9 }, (_, i): Actor => ({ c: i % 4, does: 'one of the crowd', at: stand(-9 + i * 2.2, -17 - (i % 3)) })),
];
/** A user id that no hub has. */
const idOf = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;

/* --------------------------------------------------------------- the room */

/** The room, as far as this page needs it: who is blocked is gone from it, a friend has a name, and a wave is answered. */
class PretendedRoom {
  count = Number(params.get('people') ?? 5);
  /** Whether a wave of yours is answered with one. */
  answers = true;
  stage = { x: 0, z: 0, turn: 0 };
  readonly friends = new Map<number, string>();
  private readonly began = performance.now();
  private hear: ((m: { opCode: number; json(): unknown }) => void) | null = null;
  private seen = new Map<number, string>();
  private visible = false;
  private first = true;
  private timer = 0;

  constructor(private readonly ground: (x: number, z: number) => number | null, private readonly hub: SocialHub) {
    CAST.forEach((a, i) => a.name && this.friends.set(i, a.name));
  }

  line(): PresenceLine {
    return {
      joinViaRpc: async () => {
        window.clearInterval(this.timer);
        this.timer = window.setInterval(() => this.tick(), TICK);
        return this.match();
      },
      onState: () => () => {},
      disconnect: () => window.clearInterval(this.timer),
    };
  }

  /** Somebody waves: at you, or at nobody. */
  wave(i: number, atYou = true): void {
    if (this.seen.has(i)) this.say(OP.GREETED, atYou ? { from: i, to: YOU } : { from: i });
  }

  private match(): PresenceMatch {
    return {
      send: (op, data) => {
        if (op === OP.POSE) {
          if (!this.visible) this.first = true;
          this.visible = data !== '0';
        }
        if (op === OP.GREET && this.answers) window.setTimeout(() => this.wave((data as { to: number }).to), 900);
        // Read again who is blocked and who is a friend.
        if (op === OP.REFRESH) this.first = true;
        return true;
      },
      onMessage: (cb) => {
        this.hear = cb;
        this.say(OP.HELLO, { v: 1, you: YOU });
        return () => (this.hear = null);
      },
      onRejoin: () => () => {},
      onClose: () => () => {},
    };
  }

  private say(opCode: number, body: object): void {
    this.hear?.({ opCode, json: () => body });
  }

  private pose(i: number, seconds: number): Pose | null {
    const now = i < this.count && !this.hub.blocked.has(idOf(i)) ? CAST[i].at(seconds) : null;
    if (!now) return null;
    const { x: sx, z: sz, turn } = this.stage, sin = Math.sin(turn), cos = Math.cos(turn);
    const x = sx + now.x * cos + now.z * sin, z = sz - now.x * sin + now.z * cos;
    return [Math.round(x * 100), Math.round((this.ground(x, z) ?? 0) * 100), Math.round(z * 100), yawByte((((now.yaw + turn) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)), now.anim];
  }

  private tick(): void {
    if (!this.visible) return;
    const t = Math.round(performance.now() - this.began), add: object[] = [], del: number[] = [], p: number[][] = [];
    if (this.first) this.seen.clear();
    CAST.forEach((a, i) => {
      const pose = this.pose(i, t / 1000), text = JSON.stringify(pose), before = this.seen.get(i), n = this.friends.get(i);
      if (!pose) {
        if (this.seen.delete(i)) del.push(i);
        return;
      }
      if (before === undefined) add.push({ s: i, u: idOf(i), c: a.c, p: pose, ...(n ? { n } : {}) });
      else if (before !== text) p.push([i, ...pose]);
      this.seen.set(i, text);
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
const player = (): Entity => app.sim.playerEntity(0)!;
/** The stranger behind you has asked you already: ask back, and you are friends. */
const hub = new SocialHub();
hub.asking.add(idOf(2));
let guest = params.get('guest') === '1';
const pretended = new PretendedRoom(ground, hub);
/** Put the cast in front of the camera, and the player with their back to it. */
function face(): void {
  const { x, z } = player().tf.pos, eye = app.renderer.camera.position, turn = Math.atan2(eye.x - x, eye.z - z);
  pretended.stage = { x, z, turn };
  player().tf.yaw = player().tf.prevYaw = turn + Math.PI;
}
face();

const view = new OtherPlayers({
  assets: app.assets,
  ground,
  compile: async (o) => void (await Promise.all([app.renderer.compile(o), app.renderer.compileFor(o, true, false)])),
});
app.renderer.scene.add(view.root);
let waved = 0;
// ---- what App's hook will do -------------------------------------------------
const room = new PresenceRoom({ connect: () => pretended.line(), onGreet: (from, atMe) => greeting.greeted(from, atMe) });
const calls = new SocialCalls(hub, () => guest);
const greeting = new Greeting({
  room, view, calls, account: idOf(99), nav: app.nav, menus: app.menus.root, hud: app.hud.root,
  line: (text) => app.rpgHud.feed(text),
  tell: (text) => app.hud.toast(text, { now: true }),
  waved: () => waved++,
});

function others(dt: number): void {
  const p = player(), level = deviceQuality(app.settings.quality);
  const place = placeOf({ mode: 'world', state: app.state, company: 'everyone', dreaming: app.sim.view().dreaming, blue: !!app.blue, waiting: app.groundWait, hidden: document.hidden });
  room.update({ place, pose: poseOf(p), class: classOf(p.progress?.class).id, company: 'everyone', light: level === 'low' });
  if (place === 'away') view.clear();
  view.update(dt, room.people, { at: p.tf.pos, camera: app.renderer.camera, quality: level });
}
const picture = () => greeting.frame({ me: player().tf.pos, camera: app.renderer.camera, screen: { width: app.hud.root.clientWidth, height: app.hud.root.clientHeight } });
// Right after the entities are drawn, and once the camera is where this frame shows it.
const sync = app.world.sync.bind(app.world);
app.world.sync = (simView, alpha, dt) => {
  sync(simView, alpha, dt);
  others(dt);
};
const numbers = app.numbers.update.bind(app.numbers);
app.numbers.update = (dt, project) => {
  numbers(dt, project);
  picture();
};
// While the game is paused as well.
const render = app.renderer.render.bind(app.renderer);
let last = performance.now();
app.renderer.render = (scene) => {
  const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (app.state === 'paused') {
    others(dt);
    picture();
  }
  render(scene);
};
// The Interact prompt, when nothing else has it.
const update = app.rpgHud.update.bind(app.rpgHud);
app.rpgHud.update = (s, dt) => {
  const { input } = app, { pad } = input;
  const text = greeting.prompt({ player: player(), taken: app.nav.open || !!app.blue || app.sim.view().interactTarget(0) !== null, input, gun: app.commands.gunLayout });
  update(text && !s.prompt ? { ...s, prompt: { key: promptLabel(pad.device, pad.style, KEYS.interact, PAD.interact), text } } : s, dt);
};
// "Players nearby" in the pause menu, under Settings.
const { pause } = app.menus, renderPause = pause.render?.bind(pause);
pause.render = () => {
  renderPause?.();
  const b = document.createElement('button');
  b.className = 'btn';
  b.type = 'button';
  b.dataset.nav = '';
  b.textContent = PLAYERS_NEARBY;
  b.addEventListener('click', () => greeting.open());
  const settings = [...pause.el.querySelectorAll('button')].find((x) => x.textContent === 'Settings');
  settings?.after(b);
};
// ------------------------------------------------------------------------------

const panel = document.getElementById('greet')!;
panel.style.display = 'flex';
const button = (text: () => string, press: () => void) => {
  const b = document.createElement('button');
  b.textContent = text();
  b.onclick = () => {
    press();
    b.textContent = text();
  };
  panel.append(b);
};
const HUBS: readonly [string, Trouble | null][] = [
  ['yes', null], ['no network', 'offline'], ['no answer', 'silent'], ['too often', { code: 'rate_limited', status: 429, retryAt: 0 }], ['muted', { code: 'muted' }],
  ['has left', { code: 'not_found', status: 404 }], ['maintenance', { code: 'maintenance', status: 503 }],
];
let answer = 0;
/** What the hub answers from now on. */
const says = (trouble: Trouble | null) => (hub.trouble = typeof trouble === 'object' && trouble?.retryAt === 0 ? { ...trouble, retryAt: Date.now() + 12 * 60_000 } : trouble);
button(() => 'Waves at you', () => pretended.wave(0));
button(() => 'Behind you', () => pretended.wave(2));
button(() => 'All wave', () => CAST.forEach((_, i) => pretended.wave(i)));
button(() => `People: ${pretended.count}`, () => (pretended.count = pretended.count === 5 ? 14 : pretended.count === 14 ? 0 : 5));
button(() => `Hub says: ${HUBS[answer][0]}`, () => says(HUBS[(answer = (answer + 1) % HUBS.length)][1]));
button(() => (guest ? 'Guest' : 'Account'), () => (guest = !guest));
button(() => 'Visit over', () => (hub.session = 'ended'));
button(() => 'Here', face);

(window as unknown as { __greet: object }).__greet = { room, view, greeting, hub, calls, pretended, cast: CAST, face, says, idOf, waved: () => waved };
