import { ANIM, animShown, yawOf, type Pose } from './protocol';

/**
 * From positions that arrive five times a second, some late, to somebody who walks smoothly: the
 * room's clock, how late the line is, and one person's positions in time. All times are milliseconds:
 * `t` on the room's own clock, `now` on this page's.
 */

/** Others are shown this far behind the room, normally and with two positions a second. */
const DELAY = { normal: 400, slow: 1000 } as const;
/**
 * A line that is later than that allows for: this far behind the latest message of the last `RECENT`,
 * which is the longest way from one message to the next and a little. Then the next one is always there
 * in time, and whoever walks is seen walking.
 */
const BEHIND_LATEST = { normal: 250, slow: 650 } as const;
const RECENT = 10_000;
/** After a longer gap between two positions the person stood still, and only walked the last step's time. */
const GAP = { normal: 600, slow: 1200 } as const;
const STEP = { normal: 200, slow: 400 } as const;
export type Pace = 'normal' | 'slow';

/** Lateness is measured against the best moment of this long. */
const WINDOW = 60_000;
/** Three messages in a row this late ask for fewer positions, or give the line up; nothing over `LATE_FINE` for a window is a good line again. */
const LATE_SLOW = 1500;
const LATE_LEAVE = 3000;
const LATE_FINE = 500;
const IN_A_ROW = 3;

/** The shown time runs this much faster or slower to get where it should be, and jumps ahead when it is further behind than any line can be. */
const EASE = 0.2;
const FAR_OFF = 4000;

/**
 * Faster than this is not walking or riding but being somewhere else (m/s). In flight it is twice as
 * much: the bull flies at up to 30, and when its rider's line varies, three of their positions are one step here.
 */
export const jumpSpeed = (anim: number): number => (anim === ANIM.fly ? 90 : 45);
/** Positions kept for one person: ten seconds and more, for a page that slept. */
const KEEP = 60;
/** When the next position is late, the legs go on for this long before they stand. */
const LEGS = 300;
/**
 * Somebody in the air of whom nothing newer has come for this long hangs there: they paused, or lost their line.
 * Whoever holds one place with a jetpack is heard of every second (./room.ts `HOVER_MS`), a step of the direction
 * to and fro, so a line that stops for up to 0.9 s lets nobody down.
 */
const HANGS = 2000;

/** What the last message says about the line: ask for fewer positions, go away for a while, or nothing new. */
export type LineNews = 'slow' | 'fine' | 'leave' | null;

/** The room's clock as this page sees it, and how late its messages come. */
export class RoomClock {
  /** Candidates for the smallest (arrival − t) of the window: rising, the first is the smallest. */
  private readonly best: { at: number; offset: number }[] = [];
  /** And for the largest of the last `RECENT`: falling. It stays until the next message, so a page that slept still knows it. */
  private readonly latest: { at: number; offset: number }[] = [];
  /** The room's time of the newest message. */
  private newest = -Infinity;
  private pace: Pace = 'normal';
  private late = 0;
  private veryLate = 0;
  /** Since when nothing came late (this page's clock). */
  private fineSince: number | null = null;
  /** Nothing is measured before this moment: right after a pause every message seems late. */
  private quietUntil = -Infinity;
  /** The room's time that is shown now, or null before the first message. */
  shown: number | null = null;

  /** The page slept or a frame took very long: what comes now says nothing about the line. */
  excuse(until: number): void {
    this.quietUntil = Math.max(this.quietUntil, until);
    this.late = this.veryLate = 0;
    this.fineSince = null;
  }

  /** A message with the room's time `t` came. */
  arrived(t: number, now: number): LineNews {
    const offset = now - t, { best, latest, newest } = this;
    this.newest = Math.max(newest, t);
    // The very first one is taken all the same: without it nobody would show.
    if (now < this.quietUntil && best.length) return null;
    // A new best: what came before it stays as late as it was then. Else a step of one of the two clocks (a
    // computer that slept) would make all of it seconds late.
    if (best.length && offset < best[0].offset) for (const l of latest) l.offset -= best[0].offset - offset;
    while (best.length && best[best.length - 1].offset >= offset) best.pop();
    best.push({ at: now, offset });
    while (best[0].at < now - WINDOW) best.shift();
    while (latest.length && latest[latest.length - 1].offset <= offset) latest.pop();
    latest.push({ at: now, offset });
    while (latest[0].at < now - RECENT) latest.shift();
    // Nothing newer than `newest` was known until now, so everybody has stood still since: nobody sees
    // the shown time go back that far, and they walk on from where they stood.
    const goal = this.goal(now);
    if (this.shown !== null && goal < this.shown) this.shown = Math.max(goal, Math.min(this.shown, newest));
    const late = offset - best[0].offset;
    this.late = late > LATE_SLOW ? this.late + 1 : 0;
    this.veryLate = late > LATE_LEAVE ? this.veryLate + 1 : 0;
    if (late > LATE_FINE) this.fineSince = null;
    else this.fineSince ??= now;
    if (this.veryLate >= IN_A_ROW) return 'leave';
    if (this.late >= IN_A_ROW) return 'slow';
    return this.fineSince !== null && now - this.fineSince >= WINDOW ? 'fine' : null;
  }

  /** Move the shown time on by `dt`. It eases into another pace, so nobody hurries or stops for it. */
  advance(now: number, dt: number, pace: Pace): number | null {
    this.pace = pace;
    if (!this.best.length) return this.shown;
    const goal = this.goal(now), off = this.shown === null ? Infinity : goal - (this.shown + dt);
    if (this.shown === null || off > FAR_OFF) this.shown = goal;
    else this.shown += dt + Math.max(-EASE * dt, Math.min(EASE * dt, off));
    return this.shown;
  }

  /** The room's time to show now. A single message later than any line may be does not count in full. */
  private goal(now: number): number {
    const best = this.best[0].offset, late = Math.min(this.latest[0].offset - best, LATE_LEAVE);
    return now - best - Math.max(DELAY[this.pace], late + BEHIND_LATEST[this.pace]);
  }
}

/** Somebody at one moment. Metres, radians, metres a second. */
export interface Moment {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** What the legs do (`ANIM`), and how fast over the ground. */
  anim: number;
  speed: number;
  /** Speed upwards. */
  rise: number;
  /** Turning, left is positive (rad/s). */
  turn: number;
  /** Goes up by one whenever they are suddenly somewhere else. */
  jumps: number;
  /** The two known places this moment lies between, and how far from the first to the second (0 to 1). */
  from: Readonly<Place>;
  to: Readonly<Place>;
  k: number;
  /** In the air, and nothing newer has come for a while (`HANGS`): whoever draws them lets them come down. */
  hangs: boolean;
  /** Where they last had ground under them, as far as anybody knows. */
  stood: Readonly<Place> | null;
}
interface Place { x: number; y: number; z: number }
interface Row extends Place { t: number; yaw: number; anim: number }

const NOWHERE: Place = { x: 0, y: 0, z: 0 };
export const newMoment = (): Moment => ({ x: 0, y: 0, z: 0, yaw: 0, anim: 0, speed: 0, rise: 0, turn: 0, jumps: 0, from: NOWHERE, to: NOWHERE, k: 0, hangs: false, stood: null });

/** The shortest way from one direction to another. */
const turnTo = (from: number, to: number): number => {
  const d = (to - from) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
};
/** The time in which somebody went from one row to the next, at its end: the rest of a long gap they stood. */
const stepOf = (a: Row, b: Row, pace: Pace): number => (b.t - a.t > GAP[pace] ? STEP[pace] : b.t - a.t);
const isJump = (a: Row, b: Row, pace: Pace): boolean => {
  const most = Math.max(jumpSpeed(a.anim), jumpSpeed(b.anim));
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > (most * stepOf(a, b, pace)) / 1000;
};

const isSame = (a: Row, b: Row): boolean => a.anim === b.anim && a.x === b.x && a.y === b.y && a.z === b.z;

/** One person's positions, in the order of the room's clock. */
export class Track {
  private readonly rows: Row[] = [];
  private jumps = 0;
  /** How fast they last moved (m/s). */
  private speed = 0;
  private stood: Place | null = null;

  push(t: number, [x, y, z, yaw, anim]: Pose): void {
    const last = this.rows[this.rows.length - 1];
    if (last && t < last.t) return;
    const row: Row = { t, x: x / 100, y: y / 100, z: z / 100, yaw: yawOf(yaw), anim };
    // They hover: that step only says that they still play.
    if (last && anim === ANIM.jump && isSame(last, row) && Math.abs(turnTo(last.yaw, row.yaw)) < yawOf(1.5)) row.yaw = last.yaw;
    // Two at the same moment (coming near and moving in one tick): the later one counts.
    if (last && t === last.t) this.rows[this.rows.length - 1] = row;
    else this.rows.push(row);
    if (this.rows.length > KEEP) this.rows.shift();
  }

  /** Where they are at the room's time `t`. False before their first position: they are not there yet. */
  at(t: number, pace: Pace, out: Moment): boolean {
    const rows = this.rows;
    while (rows.length > 1 && rows[1].t <= t) {
      if (isJump(rows[0], rows[1], pace)) this.jumps++;
      rows.shift();
    }
    const a = rows[0];
    if (!a || t < a.t) return false;
    if (a.anim !== ANIM.jump && a.anim !== ANIM.fly) this.stood = a;
    const b = rows[1];
    const step = b ? stepOf(a, b, pace) : 0;
    // Not on the way yet, or nothing newer has come, or a jump: they wait where they were.
    const k = b && !isJump(a, b, pace) ? Math.max(0, 1 - (b.t - t) / step) : 0;
    out.jumps = this.jumps;
    out.from = a;
    out.to = b && k > 0 ? b : a;
    out.k = k;
    out.stood = this.stood;
    out.hangs = a.anim === ANIM.jump && k <= 0 && t - a.t > HANGS;
    if (!b || k <= 0) {
      out.x = a.x; out.y = a.y; out.z = a.z; out.yaw = a.yaw;
      out.rise = out.turn = 0;
      out.anim = animShown(a.anim, 0);
      out.speed = out.anim !== ANIM.idle && t - a.t < LEGS ? this.speed : 0;
      // Walking gets somebody somewhere. Without a next position they stand, or walk against a wall.
      if (!out.speed && walks(out.anim)) out.anim = ANIM.idle;
      return true;
    }
    const sec = step / 1000, turn = turnTo(a.yaw, b.yaw);
    out.x = a.x + (b.x - a.x) * k;
    out.y = a.y + (b.y - a.y) * k;
    out.z = a.z + (b.z - a.z) * k;
    out.yaw = a.yaw + turn * k;
    out.speed = this.speed = Math.hypot(b.x - a.x, b.z - a.z) / sec;
    out.rise = (b.y - a.y) / sec;
    out.turn = turn / sec;
    out.anim = between(animShown(a.anim, out.speed), animShown(b.anim, out.speed), k, out.speed);
    return true;
  }
}

const walks = (anim: number): boolean => anim === ANIM.walk || anim === ANIM.run;

/** Halfway from one position to the next the legs change over. Setting off and stopping, they walk all the way. */
function between(a: number, b: number, k: number, speed: number): number {
  const anim = k < 0.5 ? a : b, other = k < 0.5 ? b : a;
  return anim === ANIM.idle && speed > 0.3 && walks(other) ? other : anim;
}
