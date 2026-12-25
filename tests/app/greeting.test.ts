import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Greeting, type PlayFrame } from '../../src/app/greeting';
import { TOTEM_HOLD_TICKS } from '../../src/content/relics';
import { STARWELL } from '../../src/content/world/starwell';
import { SocialCalls } from '../../src/hub/social';
import { GUN_PAD, KEYS, PAD } from '../../src/input/bindings';
import type { Input } from '../../src/input/Input';
import { ANIM, OP } from '../../src/net/presence/protocol';
import { PresenceRoom, type Person } from '../../src/net/presence/room';
import { BTN, idleInput } from '../../src/sim/commands';
import type { Entity } from '../../src/sim/entity';
import { equipTotem, grantKeepsake } from '../../src/sim/systems/relics';
import type { SimWorld } from '../../src/sim/SimWorld';
import { MenuNav, type Screen } from '../../src/ui/MenuNav';
import { settle, SocialHub } from '../hub/socialHub';
import { PretendRoom, userId } from '../net/presence/pretendRoom';
import { stand, village } from '../sim/m3Helpers';
import { el, type El } from '../ui/pretendPage';

/**
 * Waving and "Players nearby" as App gets them (src/app/greeting.ts): games in one pretended room that
 * wave at each other, and the Interact button in the real sim, where a shrine, the well and a totem want
 * it as well.
 */

const TICK = 1000 / 60;
let now = 0;

/** One game with its own `PresenceRoom`, standing somewhere (m) and looking somewhere. */
class Game {
  readonly room: PresenceRoom;
  readonly greeting: Greeting;
  readonly nav = new MenuNav({ pad: { device: 'gamepad' } } as unknown as Input);
  readonly hud = el('div');
  readonly menus = el('div');
  readonly calls = new SocialHub();
  readonly lines: string[] = [];
  readonly told: string[] = [];
  readonly drawn = new Map<Person, THREE.Vector3>();
  waved = 0;
  /** Whom the view does not draw. */
  undrawn = new Set<string>();
  word: string | null = null;
  taken = false;
  private readonly camera = new THREE.PerspectiveCamera(70, 1.6, 0.1, 600);
  /** Where the player is, for the prompt. A test in the real sim has its own. */
  player: PlayFrame['player'] | null = null;
  /** Interact is the pad's, with these other buttons held. Else it is a key. */
  pad: (readonly string[])[] | null = null;
  gun = false;
  /** The finger's hold has ended without the finger. */
  cut = false;
  private down = false;

  constructor(readonly hub: PretendRoom, readonly n: number, public at: { x: number; y: number; z: number }, public yaw: number, readonly guest = false) {
    const spotOf = (who: Person) => (this.undrawn.has(who.u) ? null : { at: new THREE.Vector3(who.now.x, who.now.y + 1.9, who.now.z), inView: true });
    this.room = new PresenceRoom({ connect: () => hub.line(userId(n)), onGreet: (from, atMe) => void (spotOf(from) && this.greeting.greeted(from, atMe)), now: () => now, random: () => 0 });
    this.greeting = new Greeting({
      room: this.room, view: { spotOf }, calls: new SocialCalls(this.calls, () => guest), account: userId(n), nav: this.nav,
      menus: this.menus as unknown as HTMLElement, hud: this.hud as unknown as HTMLElement, line: (text) => this.lines.push(text), tell: (text) => this.told.push(text), waved: () => this.waved++,
    });
  }

  /** One frame of play; `down`: Interact is held. */
  frame(down = false): void {
    const { at, yaw, camera } = this;
    this.room.update({ place: 'here', pose: [Math.round(at.x * 100), Math.round(at.y * 100), Math.round(at.z * 100), 0, ANIM.idle], class: 'wizard', company: 'everyone', light: false });
    camera.position.set(at.x - Math.sin(yaw) * 4, at.y + 2, at.z - Math.cos(yaw) * 4);
    camera.lookAt(at.x, at.y + 1.6, at.z);
    camera.updateMatrixWorld(true);
    this.greeting.frame({ me: at, camera, screen: { width: 1280, height: 720 } });
    const { pad } = this, pressed = down && !this.down;
    this.word = this.greeting.prompt({
      player: this.player ?? { tf: { pos: at, yaw, prevPos: at, prevYaw: yaw, vel: { x: 0, y: 0, z: 0 } } }, taken: this.taken, gun: this.gun,
      input: {
        wasPressed: (a) => !pad && a === KEYS.interact && pressed, isDown: (a) => !pad && a === KEYS.interact && down,
        pad: { wasPressed: (a) => !!pad && a === PAD.interact && pressed, isDown: (a) => !!pad && ((a === PAD.interact && down) || pad.includes(a)) },
        touch: { takeCut: (a) => a === KEYS.interact && this.cut && !(this.cut = false) },
      },
    });
    this.down = down;
  }
  get bubble(): string | null {
    const b = this.hud.children[0];
    return b.classList.contains('active') ? b.textContent : null;
  }
}

/** Frames of all these games together, with the room answering in between. */
async function play(ms: number, games: Game[], hold: Game[] = []): Promise<void> {
  for (const end = now + ms; now < end; ) {
    for (let i = 0; i < 12 && now < end; i++) {
      now += TICK;
      for (const g of games) g.frame(hold.includes(g));
    }
    await games[0].hub.tick();
  }
}
const tap = async (g: Game, games: Game[]) => {
  await play(100, games, [g]);
  await play(TICK, games);
};

beforeEach(() => {
  now = 50_000;
  vi.stubGlobal('document', { createElement: el });
  const performance = { now: () => now };
  vi.stubGlobal('performance', performance);
  // The physics take their clock from the window when there is one.
  vi.stubGlobal('window', { addEventListener() {}, performance });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Two who stand face to face, 3 m from each other. */
async function meet(): Promise<{ hub: PretendRoom; a: Game; b: Game; both: Game[] }> {
  const hub = new PretendRoom(true), a = new Game(hub, 1, { x: 256, y: 13.5, z: 58 }, 0), b = new Game(hub, 2, { x: 256, y: 13.5, z: 61 }, Math.PI), both = [a, b];
  await play(3000, both);
  expect([a.room.people.length, b.room.people.length]).toEqual([1, 1]);
  return { hub, a, b, both };
}

describe('two games', () => {
  it('wave, see it, wave back, and have no reason to go on for ever', async () => {
    const { a, b, both } = await meet();
    expect([a.word, b.word]).toEqual(['Wave', 'Wave']);
    await tap(a, both);
    await play(600, both);
    expect(a.waved).toBe(1);
    expect(b.bubble).toBe('Wizard Sproto waves at you');
    expect([a.word, b.word]).toEqual([null, 'Wave back']);
    expect([a.bubble, a.lines, b.lines]).toEqual([null, [], []]);
    await tap(b, both);
    await play(600, both);
    expect(a.bubble).toBe('Wizard Sproto waves at you');
    await play(11_000, both);
    expect([a.word, b.word]).toEqual(['Wave', 'Wave']);
    expect([a.bubble, b.bubble]).toEqual([null, null]);
  });

  it('say nothing of a wave that did not go out', async () => {
    const { hub, a, both } = await meet();
    const greet = vi.spyOn(a.room, 'greet').mockReturnValue(false);
    await tap(a, both);
    await play(600, both);
    expect(greet).toHaveBeenCalledOnce();
    expect([a.waved, a.word]).toEqual([0, 'Wave']);
    expect(hub.take(userId(1), OP.GREET)).toEqual([]);
  });

  it('a flood of waves is one bubble', async () => {
    const { hub, a, b, both } = await meet();
    hub.take(userId(1));
    const slot = (g: Game) => hub.members.get(userId(g.n))!.slot;
    const shown = new Set<number>();
    for (let i = 0; i < 40; i++) {
      hub.say(userId(1), OP.GREETED, { from: slot(b), to: slot(a) });
      await play(200, both);
      if (a.bubble) shown.add(i);
    }
    // Eight seconds of it: up once, for three and a half.
    expect(Math.min(...shown)).toBeLessThan(3);
    expect(shown.size).toBeLessThan(20);
    expect(Math.max(...shown) - Math.min(...shown) + 1).toBe(shown.size);
    expect(a.hud.children).toHaveLength(1);
    expect(a.lines).toEqual([]);
  });

  it('nobody hears of a wave at somebody else, or from somebody who is not drawn', async () => {
    const { hub, a, b, both } = await meet();
    const from = hub.members.get(userId(2))!.slot;
    hub.say(userId(1), OP.GREETED, { from });
    await play(400, both);
    expect([a.bubble, a.lines, a.word]).toEqual([null, [], 'Wave']);
    a.undrawn.add(userId(2));
    hub.say(userId(1), OP.GREETED, { from, to: hub.members.get(userId(1))!.slot });
    await play(400, both);
    expect([a.bubble, a.lines, a.word]).toEqual([null, [], null]);
    expect(b.word).toBe('Wave');
  });

  it('a block takes the bubble, the prompt and the person away at once, before the hub answers', async () => {
    const { hub, a, b, both } = await meet();
    await tap(b, both);
    await play(400, both);
    expect(a.bubble).not.toBeNull();
    a.calls.slow = true;
    a.calls.trouble = 'silent';
    hub.take(userId(1));
    const done = a.greeting.people.block(a.greeting.people.list()[0]);
    now += TICK;
    a.frame();
    expect([a.bubble, a.word, a.room.people.length]).toEqual([null, null, 0]);
    a.calls.answer();
    expect((await done)!.ok).toBe(false);
    await play(400, both);
    expect(a.room.people).toEqual([]);
    a.calls.trouble = null;
    a.calls.slow = false;
    hub.take(userId(1));
    await a.greeting.people.block(a.greeting.people.list()[0]);
    await settle();
    await hub.tick();
    expect(hub.take(userId(1), OP.REFRESH)).toHaveLength(1);
  });

  it('a menu over the game lets the prompt settle again before a press counts', async () => {
    const { a, both } = await meet();
    a.nav.push({ el: el('section') as unknown as HTMLElement } as Screen);
    now += TICK;
    a.greeting.frame({ me: a.at, camera: new THREE.PerspectiveCamera(), screen: { width: 1, height: 1 } });
    a.nav.reset(null);
    await play(150, both);
    await play(60, both, [a]);
    await play(400, both);
    expect(a.waved).toBe(0);
    await tap(a, both);
    expect(a.waved).toBe(1);
  });

  it('a spell of the pad is no wave, and neither is a hold that the screen ended', async () => {
    const { a, both } = await meet();
    a.pad = [PAD.spellModifier];
    await tap(a, both);
    a.pad = [GUN_PAD.spellModifier];
    a.gun = true;
    await tap(a, both);
    expect(a.waved).toBe(0);
    a.pad = null;
    await play(50, both, [a]);
    a.cut = true;
    await play(500, both);
    expect(a.waved).toBe(0);
    a.pad = [];
    await tap(a, both);
    expect(a.waved).toBe(1);
  });

  it('time away from the prompt lets it settle again', async () => {
    const { a, b, both } = await meet();
    // In the Infinite Blue nobody asks for the prompt.
    await play(700, [b]);
    await play(100, both);
    await tap(a, both);
    expect(a.waved).toBe(0);
    await play(400, both);
    await tap(a, both);
    expect(a.waved).toBe(1);
  });

  it('the end of the session takes the bubble and the screens away, and an open list only once it is left', async () => {
    const { a, b, both } = await meet(), { greeting, menus, nav } = a;
    await tap(b, both);
    await play(400, both);
    expect(a.bubble).toBe('Wizard Sproto waves at you');
    greeting.open();
    nav.pop();
    expect(menus.children).toHaveLength(3);
    greeting.open();
    nav.confirm();
    expect(nav.depth).toBe(1);
    now += 500;
    nav.confirm();
    expect(nav.depth).toBe(2);
    a.calls.session = 'ended';
    greeting.cleared();
    greeting.closed();
    expect([a.hud.children.length, menus.children.length, nav.depth]).toEqual([0, 3, 2]);
    nav.pop();
    expect((nav.top!.el as unknown as El).textContent).toContain('Your visit from the hub is over.');
    expect(menus.children).toHaveLength(3);
    nav.pop();
    expect([nav.depth, menus.children.length]).toEqual([0, 0]);
    greeting.open();
    expect(nav.depth).toBe(0);
  });

  it('an open list says at once that the session is over', async () => {
    const { a } = await meet();
    a.greeting.open();
    const said = () => (a.nav.top!.el as unknown as El).textContent;
    expect(said()).toContain('The last players you saw here.');
    a.calls.session = 'ended';
    a.greeting.closed();
    expect(said()).toContain('Your visit from the hub is over.');
  });

  it('the open list hears of who comes', async () => {
    const { hub, a, b, both } = await meet();
    a.greeting.open();
    const rows = () => (a.nav.top!.el as unknown as El).textContent;
    expect(rows().match(/Wizard Sproto/g)).toHaveLength(1);
    const c = new Game(hub, 3, { x: 258, y: 13.5, z: 62 }, Math.PI);
    await play(4000, [...both, c]);
    expect(rows().match(/Wizard Sproto/g)).toHaveLength(2);
    expect(b.told).toEqual([]);
  });
});

/** The player in the real sim with Interact held for some ticks, and somebody right in front. */
async function alone(w: SimWorld, p: Entity) {
  const hub = new PretendRoom(true);
  const at = p.tf.pos, me = new Game(hub, 1, at, p.tf.yaw), you = new Game(hub, 2, { x: at.x + Math.sin(p.tf.yaw) * 3, y: at.y, z: at.z + Math.cos(p.tf.yaw) * 3 }, 0);
  me.player = p;
  await play(3000, [me, you]);
  const hold = async (ticks: number) => {
    for (let i = 0; i <= ticks; i++) {
      const c = idleInput(p.tf.yaw), down = i < ticks;
      if (down) c.held = BTN.interact;
      if (i === 0 && down) c.pressed = BTN.interact;
      w.tick(new Map([[0, c]]));
      now += TICK;
      me.at = { ...p.tf.pos };
      me.yaw = p.tf.yaw;
      me.taken = w.view().interactTarget(0) !== null;
      you.frame();
      me.frame(down);
    }
  };
  await hold(0);
  await play(600, [me, you]);
  return { me, hold };
}

describe('Interact in the game', () => {
  it('waves when tapped and plants the totem when held, and never both', async () => {
    for (const ticks of [1, 4, 10, 14, 15, 16, 17, 18, 19, 30]) {
      const { w, p } = await village({ populate: false });
      grantKeepsake({ now: w.now, entities: w.entities, events: [] }, p, 'totem_elders_hearth');
      p.progress!.relics!.totem = null;
      equipTotem({ now: w.now, entities: w.entities, events: [] }, p, 'totem_elders_hearth');
      const { me, hold } = await alone(w, p);
      expect(me.word).toBe('Wave');
      await hold(ticks);
      const planted = !!p.placedTotem;
      expect(planted, `${ticks} ticks`).toBe(ticks >= TOTEM_HOLD_TICKS);
      expect(me.waved, `${ticks} ticks`).toBe(ticks <= 14 ? 1 : 0);
      w.dispose();
    }
  });

  it('is not free in the saddle, or for the dead', async () => {
    const { w, p } = await village({ populate: false });
    const { me } = await alone(w, p);
    expect(me.word).toBe('Wave');
    me.player = { ...p, riding: { state: 'riding' } as Entity['riding'] };
    me.frame();
    expect(me.word).toBeNull();
    me.player = { ...p, combat: { ...p.combat!, action: { kind: 'dead' } as NonNullable<Entity['combat']>['action'] } };
    me.frame();
    expect(me.word).toBeNull();
    me.player = p;
    me.frame();
    expect(me.word).toBe('Wave');
    w.dispose();
  });

  it('opens the shrine beside somebody, and does not wave', async () => {
    const { w, p } = await village();
    const shrine = w.locate('shrine_first_light')!;
    stand(w, shrine.x, shrine.z - 1.6, shrine);
    for (let i = 0; i < 5; i++) w.tick(new Map([[0, idleInput(p.tf.yaw)]]));
    expect(w.view().interactTarget(0)?.kind).toBe('shrine');
    const { me, hold } = await alone(w, p);
    me.taken = true;
    expect(me.word).toBeNull();
    await hold(5);
    expect(p.progress!.atShrine).toBe('shrine_first_light');
    expect(me.waved).toBe(0);
    w.dispose();
  });

  it('starts the hoist at the well, which says nothing itself, and does not wave', async () => {
    const { w, p } = await village({ populate: false });
    stand(w, STARWELL.x + 1.8, STARWELL.z - 2.55, STARWELL);
    for (let i = 0; i < 30; i++) w.tick(new Map([[0, idleInput(p.tf.yaw)]]));
    expect(w.view().interactTarget(0)).toBeNull();
    const { me, hold } = await alone(w, p);
    expect(p.wellStart).toBeUndefined();
    await hold(5);
    expect(p.wellStart).toBeDefined();
    expect(me.waved).toBe(0);
    w.dispose();
  });
});
