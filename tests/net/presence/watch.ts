import { newMoment, type Moment } from '../../../src/net/presence/buffer';
import { OP, type Pose } from '../../../src/net/presence/protocol';
import { PresenceRoom, type PresenceLine } from '../../../src/net/presence/room';
import { userId } from './pretendRoom';

/**
 * One other person as a page sees them, frame by frame, when their positions reach the room, or the
 * room's messages reach the page, later than they should. Its clock is its own: a minute takes some
 * milliseconds.
 */

export interface Spot { x: number; y?: number; z?: number; anim: number }
export interface Story {
  /** Where they are at a time (s). */
  path(t: number): Spot;
  seconds: number;
  /** How late a message of the room is that was sent at this time (ms). */
  late?(t: number): number;
  /** How long a position is on its way to the room (ms). */
  upload?(i: number): number;
  light?: boolean;
}
export type Frame = Moment & { at: number };

const MINE = 4, THEIRS = 17, STEP = 200, FRAME = 1000 / 60;

/** Every frame of a page that sees this person, from the first one they are in. The room sends as the real one does: only what changed, and less often with `slow`. */
export function watch({ path, seconds, late = () => 40, upload = () => 30, light = false }: Story): { frames: Frame[]; slow: boolean; joined: boolean } {
  let now = 0, hear: (m: { opCode: number; json(): unknown }) => void = () => {}, slow = false, listed = false;
  const line: PresenceLine = {
    joinViaRpc: () => ({
      // Answers at once: what a real promise would do between two frames.
      then: (ok: (m: unknown) => void) => ok({
        send: (op: number, body: { slow?: number }) => {
          if (op === OP.SETTINGS) slow = body.slow === 1;
          return true;
        },
        onMessage: (cb: typeof hear) => ((hear = cb), () => {}), onRejoin: () => () => {}, onClose: () => () => {},
      }),
    }) as unknown as ReturnType<PresenceLine['joinViaRpc']>,
    onState: () => () => {}, disconnect: () => {},
  };
  const room = new PresenceRoom({ connect: () => line, now: () => now, random: () => 0 });
  const way: { due: number; op: number; body: object }[] = [], up: { due: number; pose: Pose }[] = [];
  const say = (op: number, body: { t: number }) => way.push({ due: Math.max(way[way.length - 1]?.due ?? 0, now + late(body.t)), op, body });
  let sends = 0, ticks = 0, pose: Pose | null = null, told = '';
  const frames: Frame[] = [];
  for (; now < seconds * 1000; now += FRAME) {
    for (; sends * STEP + 70 <= now; sends++) {
      const t = sends * STEP + 70, { x, y = 0, z = 0, anim } = path(t / 1000);
      up.push({ due: Math.max(up[up.length - 1]?.due ?? 0, t + upload(sends)), pose: [Math.round(x * 100), Math.round(y * 100), Math.round(z * 100), 0, anim] });
    }
    for (; ticks * STEP <= now; ticks++) {
      const t = ticks * STEP;
      while (up.length && up[0].due <= t) pose = up.shift()!.pose;
      if (!pose) continue;
      const text = JSON.stringify(pose);
      if (!listed) say(OP.NEAR, { t, all: 1, add: [{ s: THEIRS, u: userId(2), c: 1, p: pose }] } as { t: number });
      else if (text !== told && (!slow || ticks % 5 === 0 || ticks % 5 === 2)) say(OP.MOVES, { t, p: [[THEIRS, ...pose]] } as { t: number });
      else continue;
      listed = true;
      told = text;
    }
    while (way.length && way[0].due <= now) {
      const { op, body } = way.shift()!;
      hear({ opCode: op, json: () => body });
    }
    room.update({ place: 'here', pose: [0, 0, 0, MINE, 0], class: 'wizard', company: 'everyone', light });
    const [p] = room.people;
    if (p) frames.push({ ...newMoment(), ...p.now, at: now / 1000 });
  }
  return { frames, slow, joined: room.joined };
}

/** The same numbers every time, from 0 to 1. */
export const chance = (i: number) => (Math.sin(i * 127.1) * 43758.5453) % 1 / 2 + 0.5;
