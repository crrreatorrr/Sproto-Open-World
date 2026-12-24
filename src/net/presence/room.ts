import type { ClassId } from '../../content/classes';
import { newMoment, RoomClock, Track, type Moment } from './buffer';
import {
  ANIM, classNumber, FORMAT_VERSION, HIDE, JOIN_RPC, OP, readGreeted, readHello, readMoves, readNear, readOut, retryAfterError, retryAfterOut, retryDelay,
  type Entry, type Pose, type Retry, type Settings,
} from './protocol';

/**
 * The other players near you: joins the hub's Open World room, tells it where you are, and keeps
 * everybody it shows you, a little behind the room so that they walk smoothly
 * (render/views/OtherPlayers.ts draws them).
 *
 * It only looks at the game. What comes from here is a picture: it never reaches the sim, a command or
 * the save. And it never says that something went wrong: without a room the game is as it is alone.
 */

/** The parts of the hub SDK's `HubRealtime` and `MatchHandle` (its `/realtime` entry) used here. */
export interface PresenceLine {
  joinViaRpc(id: string, body: object, metadata: Record<string, string>): Promise<PresenceMatch>;
  onState(cb: (state: string) => void): () => void;
  disconnect(): void;
}
export interface PresenceMatch {
  send(opCode: number, data: string | object): boolean;
  onMessage(cb: (msg: { opCode: number; json(): unknown }) => void): () => void;
  onRejoin(cb: () => void): () => void;
  onClose(cb: (reason: string) => void): () => void;
}

/** The setting "Other players": friends also means that only friends see you. */
export type Company = 'everyone' | 'friends' | 'off';

/**
 * What being somewhere means here: you see and are seen; you are hidden and see nobody; nothing is
 * sent and everybody stays where they are; or you are not in the room at all.
 */
export type Place = 'here' | 'away' | 'paused' | 'out';

/** Where the player is, from App: its mode and state, and what covers the open world. */
export interface Whereabouts {
  mode: 'world' | 'dungeon' | 'yard' | 'waves';
  state: 'title' | 'loading' | 'playing' | 'paused' | 'error';
  company: Company;
  /** The dream is another layer of the same place, and the Infinite Blue a room with a place of its own. */
  dreaming: boolean;
  blue: boolean;
  /** Waiting for the ground to load. */
  waiting: boolean;
  /** The page is in a hidden tab. */
  hidden: boolean;
}

export function placeOf(w: Whereabouts): Place {
  if (w.company === 'off' || w.mode !== 'world' || w.state === 'title' || w.state === 'error') return 'out';
  if (w.dreaming || w.blue) return 'away';
  return w.state !== 'playing' || w.waiting || w.hidden ? 'paused' : 'here';
}

/** Somebody the room shows you. The same object for as long as it is the same person. */
export interface Person {
  slot: number;
  /** The user id, for hiding, blocking and reporting. Never shown, never logged. */
  readonly u: string;
  /** Class number and, for a friend, the name (./protocol.ts `classAt`, `labelOf`). */
  c: number;
  name?: string;
  /** Where they are in this frame. False until their first position is due. */
  here: boolean;
  readonly now: Moment;
}
interface Known extends Person { readonly track: Track }

export interface RoomFrame {
  place: Place;
  /** The player's pose (./protocol.ts `poseOf`), or null when there is none to tell. */
  pose: Pose | null;
  class: ClassId;
  company: Company;
  /** Low graphics or the browser's data saver: two positions a second are enough. */
  light: boolean;
}

export interface RoomOptions {
  /** A new line to the hub with the player's session, or null without one. */
  connect(): PresenceLine | null;
  /** Somebody you see waves, at you or at another. */
  onGreet?(from: Person, atMe: boolean): void;
  /** Milliseconds, and a number from 0 to 1. Tests pass their own. */
  now?(): number;
  random?(): number;
}

/** A pose goes out this often while something changes, and this often to say that you are still there. */
const POSE_MS = 200;
const STILL_MS = 2000;
/**
 * And this often in the air, where a jetpack holds one place for many seconds. The room passes on only what
 * changes, and the others let somebody down of whom they hear nothing (./buffer.ts `HANGS`): so it goes out
 * turned by one step (1.4 degrees) and back in turn, which moves nothing and which they do not show.
 */
const HOVER_MS = 1000;
/** A frame longer than this was a page that slept, and lateness is not measured for a while after it. */
const SLEPT_MS = 1000;
const EXCUSE_MS = 2000;
/** After so long without a pose the room shows you to nobody, and tells you nothing. */
const SILENT_MS = 10_000;
/** The room takes one wave in this time. */
const GREET_MS = 3000;

const same = (a: Pose | null, b: Pose): boolean => !!a && a.every((v, i) => v === b[i]);
const aStepOn = ([x, y, z, yaw, anim]: Pose): Pose => [x, y, z, (yaw + 1) & 255, anim];

export class PresenceRoom {
  private readonly now: () => number;
  private readonly random: () => number;
  private line: PresenceLine | null = null;
  private match: PresenceMatch | null = null;
  private unlisten: (() => void)[] = [];

  /** Not before this moment (`minute`, `five`), not on this page (`never`), or not until the pose changes (`playing`). */
  private waitUntil = -Infinity;
  private never = false;
  private restedAt: Pose | null = null;
  private company: Company | null = null;

  /** The connection stands: after a loss, once the SDK is back in the room. */
  private open = false;
  /** `SETTINGS` and a pose are owed: after every join and rejoin nobody sees you before both. */
  private owed = true;
  private settings: Settings | null = null;
  /** The last pose told, and whether it went out turned (`HOVER_MS`). */
  private sent: Pose | null = null;
  private turned = false;
  private sentAt = -Infinity;
  private nextPose = -Infinity;
  private greetedAt = -Infinity;
  private hidden = false;

  /** False until the room has said who is near from the start (`all`): what comes sooner is old. */
  private listed = false;
  private me = -1;
  private readonly known = new Map<number, Known>();
  private readonly unseen = new Set<string>();
  private shown: Person[] = [];
  private clock = new RoomClock();
  private lineSlow = false;
  private last = -Infinity;

  constructor(private readonly options: RoomOptions) {
    this.now = options.now ?? (() => performance.now());
    this.random = options.random ?? Math.random;
  }

  /** Everybody you see now. The list is made anew every frame; the people in it stay the same objects. */
  get people(): readonly Person[] {
    return this.shown;
  }

  get joined(): boolean {
    return this.match !== null;
  }

  /** Whether the room still tells who is near. Some seconds into a pause it stops: then `people` is how it was, until play goes on. */
  get hasNews(): boolean {
    return this.last - this.sentAt < SILENT_MS;
  }

  /** Once a frame, also while the game is paused or shows its title. */
  update(f: RoomFrame): void {
    const now = this.now(), dt = now - this.last;
    if (dt > SLEPT_MS && Number.isFinite(dt)) this.clock.excuse(now + EXCUSE_MS);
    this.last = now;
    // The player changed the setting: a line given up for good may be tried again.
    if (this.company !== null && this.company !== f.company) this.never = false;
    this.company = f.company;

    if (f.place === 'out') this.close();
    else if (this.line) this.tell(f, now);
    else if (f.place === 'here' && f.pose) this.join(f.pose, now);
    this.show(now, Number.isFinite(dt) ? dt : 0);
  }

  /** Wave at somebody you see. False when it cannot be sent, or so soon after the last that the room would drop it. */
  greet(person: Person): boolean {
    const now = this.now();
    if (!this.match || !this.open || this.owed || this.hidden || this.known.get(person.slot) !== person || now < this.greetedAt + GREET_MS) return false;
    if (!this.match.send(OP.GREET, { to: person.slot })) return false;
    this.greetedAt = now;
    return true;
  }

  /** Do not show this person on this page any more, whatever the hub says. */
  hide(u: string): void {
    this.unseen.add(u);
    this.shown = this.shown.filter((p) => p.u !== u);
  }

  /** Show them again, if the room still does. */
  unhide(u: string): void {
    this.unseen.delete(u);
  }

  /** Blocks or friends have changed: the room reads them again at once. */
  refresh(): void {
    this.match?.send(OP.REFRESH, {});
  }

  /** Leave the room and forget everybody. */
  close(): void {
    if (!this.line) return;
    for (const off of this.unlisten.splice(0)) off();
    const line = this.line;
    this.line = this.match = null;
    this.forget();
    line.disconnect();
  }

  private join(pose: Pose, now: number): void {
    if (this.never || now < this.waitUntil || same(this.restedAt, pose)) return;
    this.restedAt = null;
    const line = this.options.connect();
    if (!line) {
      this.never = true;
      return;
    }
    this.line = line;
    this.renew();
    this.settings = null;
    this.unlisten.push(line.onState((state) => {
      // The line is gone: so is everybody, at once. The SDK looks for the same room again by itself.
      if (this.line === line && state !== 'open' && this.match) this.renew();
    }));
    line.joinViaRpc(JOIN_RPC, { v: FORMAT_VERSION }, { v: String(FORMAT_VERSION) }).then(
      (match) => {
        // Left again while it was joining: `close` has already hung up.
        if (this.line !== line) return;
        this.match = match;
        this.open = true;
        this.unlisten.push(
          match.onMessage((m) => this.line === line && this.hear(m)),
          match.onRejoin(() => void (this.open = this.line === line)),
          match.onClose(() => this.line === line && this.leave('minute')),
        );
      },
      (err: unknown) => {
        if (this.line !== line) return;
        const code = (err as { code?: unknown } | null)?.code;
        this.leave(retryAfterError(typeof code === 'string' ? code : ''));
      },
    );
  }

  /** A connection begins or is lost: nobody is here, and the room knows nothing about you. */
  private renew(): void {
    this.forget();
    this.open = false;
    this.owed = true;
    this.hidden = false;
    this.sent = null;
    this.me = -1;
    this.clock = new RoomClock();
  }

  private forget(): void {
    this.known.clear();
    this.shown = [];
    this.listed = false;
  }

  private leave(retry: Retry): void {
    this.close();
    if (retry === 'never') this.never = true;
    else if (retry === 'playing') this.restedAt = this.sent;
    else this.waitUntil = this.now() + retryDelay(retry, this.random());
  }

  /** What the room should know about this frame. */
  private tell(f: RoomFrame, now: number): void {
    const match = this.match;
    if (!match || !this.open) return;
    if (f.place === 'away') {
      if (this.hidden || this.owed) return;
      // Hidden, and nobody to be seen: what still comes was sent before the room knew.
      this.hidden = match.send(OP.POSE, HIDE);
      this.forget();
      return;
    }
    const settings: Settings = { class: classNumber(f.class), show: f.company === 'friends' ? 1 : 0, slow: f.light || this.lineSlow ? 1 : 0 };
    const old = this.settings;
    if (f.place === 'paused') {
      // The setting is changed in a menu, and who sees you goes by it from then on. The class is told by play alone.
      if (old && !this.owed) this.set(match, { ...settings, class: old.class });
      return;
    }
    if (!f.pose) return;
    if (old && old.class !== settings.class && !this.owed) {
      // The room takes the class once for each connection: somebody else is playing now.
      this.close();
      return;
    }
    if (!this.set(match, settings)) return;
    const first = this.owed || this.hidden, still = !first && same(this.sent, f.pose), hovers = still && f.pose[4] === ANIM.jump;
    if (!first && now < (still ? this.sentAt + (hovers ? HOVER_MS : STILL_MS) : this.nextPose)) return;
    const turned = hovers && !this.turned;
    if (!match.send(OP.POSE, turned ? aStepOn(f.pose) : f.pose)) return;
    this.turned = turned;
    this.owed = this.hidden = false;
    this.sent = f.pose;
    this.sentAt = now;
    // Kept on a beat, so that the frames do not stretch five a second to four and a half.
    this.nextPose = (now - this.nextPose < POSE_MS / 2 ? this.nextPose : now) + POSE_MS;
  }

  /** Tell the settings, when they are owed or have changed. False when they cannot be sent now. */
  private set(match: PresenceMatch, settings: Settings): boolean {
    const old = this.settings;
    if (!this.owed && old && old.show === settings.show && old.slow === settings.slow) return true;
    if (!match.send(OP.SETTINGS, settings)) return false;
    this.settings = settings;
    return true;
  }

  private hear(m: { opCode: number; json(): unknown }): void {
    let body: unknown;
    try {
      body = m.json();
    } catch {
      return;
    }
    switch (m.opCode) {
      case OP.HELLO: {
        const hello = readHello(body);
        if (!hello) return;
        if (hello.v !== FORMAT_VERSION) return this.leave('never');
        this.me = hello.you;
        return;
      }
      case OP.OUT: {
        const reason = readOut(body);
        if (reason !== null) this.leave(retryAfterOut(reason));
        return;
      }
      case OP.NEAR: {
        const near = readNear(body);
        if (!near || !this.onTime(near.t)) return;
        // Hidden, or before the room has seen you: only what answers your pose counts.
        if (this.hidden || this.owed || !(this.listed ||= near.all)) return;
        const before = near.all ? new Map([...this.known.values()].map((p) => [p.u, p])) : null;
        if (near.all) this.known.clear();
        for (const slot of near.del) this.known.delete(slot);
        for (const e of near.add) this.meet(e, near.t, before);
        return;
      }
      case OP.MOVES: {
        const moves = readMoves(body);
        if (!moves || !this.onTime(moves.t) || !this.listed) return;
        for (const { slot, pose } of moves.rows) this.known.get(slot)?.track.push(moves.t, pose);
        return;
      }
      case OP.GREETED: {
        const greeted = readGreeted(body);
        const from = greeted && this.listed ? this.known.get(greeted.from) : undefined;
        if (from && !this.unseen.has(from.u)) this.options.onGreet?.(from, greeted!.to !== undefined && greeted!.to === this.me);
        return;
      }
    }
  }

  /** Measure how late a message is. False when the line is given up for it. */
  private onTime(t: number): boolean {
    const now = this.now();
    // No frame for a while: the page sleeps, and what waited for it comes in one go.
    if (now - this.last > SLEPT_MS) this.clock.excuse(now + EXCUSE_MS);
    const news = this.clock.arrived(t, now);
    if (news === 'leave') {
      this.leave('minute');
      return false;
    }
    if (news) this.lineSlow = news === 'slow';
    return true;
  }

  private meet(e: Entry, t: number, before: Map<string, Known> | null): void {
    if (e.slot === this.me) return;
    const old = this.known.get(e.slot);
    // The same person again, with another name perhaps, stays the same and does not blink.
    let p = old?.u === e.u ? old : before?.get(e.u);
    if (!p) p = { slot: e.slot, u: e.u, c: e.c, here: false, now: newMoment(), track: new Track() };
    p.slot = e.slot;
    p.c = e.c;
    p.name = e.name;
    p.track.push(t, e.pose);
    this.known.set(e.slot, p);
  }

  /** Put everybody where they are now. */
  private show(now: number, dt: number): void {
    if (!this.known.size) {
      if (this.shown.length) this.shown = [];
      this.clock.advance(now, dt, this.pace);
      return;
    }
    const t = this.clock.advance(now, dt, this.pace);
    this.shown = [];
    for (const p of this.known.values()) {
      p.here = t !== null && p.track.at(t, this.pace, p.now);
      if (p.here && !this.unseen.has(p.u)) this.shown.push(p);
    }
  }

  private get pace(): 'normal' | 'slow' {
    return this.settings?.slow ? 'slow' : 'normal';
  }
}
