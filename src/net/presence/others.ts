import { classOf } from '../../content/classes';
import type { OthersFrame, OtherPlayers } from '../../render/views/OtherPlayers';
import type { Entity } from '../../sim/entity';
import { poseOf } from './protocol';
import { placeOf, PresenceRoom, type Person, type Place, type PresenceLine, type Whereabouts } from './room';

/** The draw calls a frame may take (tests/e2e/camps.mjs). */
const DRAW_CALLS = 200;
/** Further than this from one frame to the next is another place (m): a shrine, the Rootdeep, a new start. */
const ELSEWHERE = 30;

/** This page's hub session, as the others need it (src/hub/link.ts `HubLink`). */
export interface OthersSession {
  /** It is live, and its hub has the room. */
  readonly seesOthers: boolean;
  readonly playerId: string | null;
}

/** The frame that is about to be shown. */
export interface OthersPicture {
  me: { x: number; y: number; z: number };
  /** With its matrices for this frame. */
  camera: OthersFrame['camera'];
  screen: { width: number; height: number };
}

/**
 * What is done with the people beyond drawing them: waving back, the list of who was near. Every part of it is
 * optional, and it is told, never asked. A new one is made for every player (`Greets`).
 */
export interface OthersPart {
  /** Somebody who is drawn waves, at you or at another. Their body does already. */
  greeted?(from: Person, atMe: boolean): void;
  /** Once a frame while they can be there, also in a pause: they are where this frame draws them, and so is the camera. */
  frame?(f: OthersPicture): void;
  /** Nobody is here any more: a dream, a room, the title, the setting, or the end of the session. */
  cleared?(): void;
  /** The end of it: this player's session is over, or another player has signed in. */
  closed?(): void;
}
/** `others` has the new player's `room` and `people` by now, and their own session. */
export type Greets = (others: Others) => OthersPart;

export interface OthersDrawing extends Omit<OthersFrame, 'spare'> {
  /** The player fell asleep in this very frame. */
  dreaming: boolean;
  /** The draw calls of the last frame, and the painted crowd's part of them. */
  calls: number;
  crowd: number;
}

/**
 * The other players in the running game (App loads this with render/views/OtherPlayers.ts, once play has begun):
 * tells their room where you are, gives the view the people the room knows, and ends both with the session.
 */
export class Others {
  /** What greets them, for the player who is here now. */
  part: OthersPart = {};
  private present: PresenceRoom;
  private who: string | null = null;
  private place: Place = 'out';
  private at: { x: number; y: number; z: number } | null = null;
  private camera: OthersFrame['camera'] | null = null;

  constructor(
    /** The player's own session: also whose name and friends these are. */
    readonly session: OthersSession,
    private readonly connect: () => PresenceLine | null,
    readonly view: OtherPlayers,
    private readonly greets: Greets = () => ({}),
  ) {
    this.present = this.enter();
  }

  /** The room, for a wave, for hiding somebody and after a block. Another player has another one: do not keep it. */
  get room(): PresenceRoom {
    return this.present;
  }
  /** Everybody you see now. */
  get people(): readonly Person[] {
    return this.present.people;
  }

  /** Once a frame, before anything of it is played, and also while nothing is: at the title, in a pause, under a panel. */
  frame(w: Whereabouts, player: Readonly<Entity> | undefined, light: boolean): void {
    const who = this.session.seesOthers ? this.session.playerId : null;
    if (who !== this.who) {
      this.clear();
      this.part.closed?.();
      // What was hidden, given up or waited for was the last player's.
      this.present.close();
      this.present = this.enter();
      this.who = who;
      this.part = who === null ? {} : this.greets(this);
    }
    this.place = who === null ? 'out' : placeOf(w);
    if (this.place === 'away' || this.place === 'out') this.clear();
    this.present.update({ place: this.place, pose: player ? poseOf(player) : null, class: classOf(player?.progress?.class).id, company: w.company, light });
  }

  /** Right after the entities are drawn. Answers how many draw calls that leaves to the painted crowd. */
  draw(dt: number, { dreaming, calls, crowd, ...f }: OthersDrawing): number {
    if (dreaming || this.place === 'away' || this.place === 'out') {
      this.clear();
      return Infinity;
    }
    const { at, view } = this;
    if (at && Math.hypot(f.at.x - at.x, f.at.z - at.z) > ELSEWHERE) view.clear();
    this.at = { ...f.at };
    this.camera = f.camera;
    // What the last frame took without them is what they have to leave.
    const spare = DRAW_CALLS - (calls - view.stats().draws);
    view.update(dt, this.people, { ...f, spare });
    return view.wanted ? Math.max(0, spare + crowd - view.wanted) : Infinity;
  }

  /** Once a frame when the camera is where it draws from, in play and in a pause. */
  late(screen: OthersPicture['screen']): void {
    const { at: me, camera } = this;
    if (!me || !camera) return;
    // A pause draws nobody anew. But whoever is hidden or blocked in its menu, or not shown any more, is not left standing there.
    if (this.place === 'paused') this.view.keep(this.people);
    this.part.frame?.({ me, camera, screen });
  }

  qa(): object {
    return { place: this.place, joined: this.present.joined, people: this.people.length, ...this.view.stats() };
  }

  private enter(): PresenceRoom {
    return new PresenceRoom({ connect: this.connect, onGreet: (from, atMe) => void (this.view.wave(from) && this.part.greeted?.(from, atMe)) });
  }

  private clear(): void {
    if (!this.at) return;
    this.at = null;
    this.view.clear();
    this.part.cleared?.();
  }
}
