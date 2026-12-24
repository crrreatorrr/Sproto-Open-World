import { CLASSES, CLASS_IDS, type ClassId } from '../../content/classes';

/**
 * What the game and the Open World room say to each other, format version 1 (the hub's
 * `docs/realtime.md`): the numbers of the messages, how a position is written, and a reader for every
 * message the room sends. A reader answers null for a message it cannot use, leaves out a single wrong
 * row or entry, and never throws: nothing that arrives may disturb the game.
 */
export const FORMAT_VERSION = 1;
export const JOIN_RPC = 'openworld.join';

/** Message numbers: 1–4 from the game to the room, 11–15 from the room to the game. */
export const OP = { POSE: 1, SETTINGS: 2, GREET: 3, REFRESH: 4, HELLO: 11, NEAR: 12, MOVES: 13, GREETED: 14, OUT: 15 } as const;

/** The body of a `POSE` that means "hide me". Text: the SDK's `send` takes no bare number. */
export const HIDE = '0';

/** A slot stands for one connection in one room: 0 to 119. */
const SLOTS = 120;
/** The box a position lies in, in whole centimetres. One for every place of the open world. */
const BOX = { x: [-1000, 589800], y: [-5000, 30000], z: [-1000, 257000] } as const;

export const ANIM = { idle: 0, walk: 1, run: 2, jump: 3, ride: 4, fly: 5 } as const;
/** Below this somebody stands, and below this they walk (m/s). */
const STAND_SPEED = 0.3;
const WALK_SPEED = 2.6;

/** `[x, y, z, yaw, anim]`: centimetres of the feet (riding: of the ground under the bull), 256 steps a turn, an `ANIM`. */
export type Pose = [x: number, y: number, z: number, yaw: number, anim: number];

const TURN = Math.PI * 2;
const whole = (v: unknown, from: number, to: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= from && v <= to;
const isSlot = (v: unknown): v is number => whole(v, 0, SLOTS - 1);
const isTime = (v: unknown): v is number => whole(v, 0, Number.MAX_SAFE_INTEGER);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A direction (radians, 0 looks to +Z, a quarter turn to +X) as one of 256 steps, and back. */
export const yawByte = (yaw: number): number => Math.round((((yaw % TURN) + TURN) % TURN) / TURN * 256) & 255;
export const yawOf = (byte: number): number => (byte / 256) * TURN;

/** The parts of the player's entity a pose is made of. */
export interface PoseSource {
  tf: { pos: { x: number; y: number; z: number }; yaw: number };
  loco?: { grounded: boolean; speed: number };
  riding?: { state: string; flight?: unknown };
}

/** What the player's legs do, as the others see it. Attacks, rolls and lying defeated are not told. */
export function animOf(e: Pick<PoseSource, 'loco' | 'riding'>): number {
  if (e.riding?.state === 'riding') return e.riding.flight ? ANIM.fly : ANIM.ride;
  if (e.loco && !e.loco.grounded) return ANIM.jump;
  const speed = e.loco?.speed ?? 0;
  return speed < STAND_SPEED ? ANIM.idle : speed < WALK_SPEED ? ANIM.walk : ANIM.run;
}

/** The player's pose, or null outside the box every place lies in: that one is not sent. */
export function poseOf(e: PoseSource): Pose | null {
  const { x, y, z } = e.tf.pos;
  return readPose([Math.round(x * 100), Math.round(y * 100), Math.round(z * 100), yawByte(e.tf.yaw), animOf(e)]);
}

/** A pose from the room. An animation this build does not know is let through: `animShown` finds something for it. */
function readPose(v: unknown): Pose | null {
  if (!Array.isArray(v) || v.length !== 5) return null;
  const [x, y, z, yaw, anim] = v as unknown[];
  if (!whole(x, ...BOX.x) || !whole(y, ...BOX.y) || !whole(z, ...BOX.z)) return null;
  // `+ 0` turns −0 into 0: both are the same place, and only one of them equals itself in a comparison by text.
  return whole(yaw, 0, 255) && whole(anim, 0, Number.MAX_SAFE_INTEGER) ? [x + 0, y + 0, z + 0, yaw, anim] : null;
}

/** What to show for an animation: one from a newer game stands, or runs when the person moves (m/s). */
export const animShown = (anim: number, speed: number): number => (anim <= ANIM.fly ? anim : speed > STAND_SPEED ? ANIM.run : ANIM.idle);

/** The body for a class number, and what stands over the head of somebody without a name. */
export const classAt = (c: number): ClassId => CLASS_IDS[c] ?? CLASS_IDS[0];
export const classNumber = (id: ClassId): number => CLASS_IDS.indexOf(id);
export const labelOf = (c: number, name?: string): string => name ?? (c < CLASS_IDS.length ? CLASSES[classAt(c)].name : 'Sproto');

export interface Settings {
  class: number;
  /** 1: only friends see you, and you see only them. */
  show: 0 | 1;
  /** 1: positions twice a second instead of five times. */
  slow: 0 | 1;
}

/** Somebody the room has put in your list. */
export interface Entry {
  slot: number;
  /** The user id, for hiding, blocking and reporting. Never shown. */
  u: string;
  c: number;
  pose: Pose;
  /** Only friends have one. */
  name?: string;
}
export interface Near { t: number; all: boolean; del: number[]; add: Entry[] }
export interface Moves { t: number; rows: { slot: number; pose: Pose }[] }

const USER_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const NAME = /^[A-Za-z0-9 _.-]{1,24}$/;

function readEntry(v: unknown): Entry | null {
  if (!isObject(v) || !isSlot(v.s) || typeof v.u !== 'string' || !USER_ID.test(v.u) || !whole(v.c, 0, Number.MAX_SAFE_INTEGER)) return null;
  const pose = readPose(v.p);
  if (!pose) return null;
  // A name that is not one is left out, like any field this build cannot read: the class is shown.
  return { slot: v.s, u: v.u, c: v.c, pose, ...(typeof v.n === 'string' && NAME.test(v.n) && v.n.trim() ? { name: v.n } : {}) };
}

export function readHello(v: unknown): { v: number; you: number } | null {
  if (!isObject(v) || !whole(v.v, 0, Number.MAX_SAFE_INTEGER)) return null;
  // Another version may write the rest in another way, and only its number matters.
  if (v.v !== FORMAT_VERSION) return { v: v.v, you: -1 };
  return isSlot(v.you) ? { v: v.v, you: v.you } : null;
}

export function readNear(v: unknown): Near | null {
  if (!isObject(v) || !isTime(v.t)) return null;
  const { add = [], del = [] } = v;
  if (!Array.isArray(add) || !Array.isArray(del)) return null;
  return { t: v.t, all: v.all === 1, del: del.filter(isSlot), add: add.map(readEntry).filter((e) => e !== null) };
}

export function readMoves(v: unknown): Moves | null {
  if (!isObject(v) || !isTime(v.t) || !Array.isArray(v.p)) return null;
  const rows: Moves['rows'] = [];
  for (const row of v.p as unknown[]) {
    if (!Array.isArray(row) || !isSlot(row[0])) continue;
    const pose = readPose(row.slice(1));
    if (pose) rows.push({ slot: row[0], pose });
  }
  return { t: v.t, rows };
}

export function readGreeted(v: unknown): { from: number; to?: number } | null {
  if (!isObject(v) || !isSlot(v.from)) return null;
  if (v.to === undefined) return { from: v.from };
  return isSlot(v.to) ? { from: v.from, to: v.to } : null;
}

export function readOut(v: unknown): string | null {
  return isObject(v) && typeof v.reason === 'string' ? v.reason : null;
}

/**
 * When the game may ask for the room again: after a minute, after five, once the player plays on, or
 * not before the page loads again or the setting "Other players" changes.
 */
export type Retry = 'minute' | 'five' | 'playing' | 'never';

/** Refused by the rpc, and by the room itself. */
const REFUSED = ['unauthorized', 'wrong_scope', 'session_closed', 'wrong_game', 'version_mismatch'];
const NEVER = new Set(['bad_json', 'no_session', ...REFUSED, ...REFUSED.map((r) => `match_rejected:${r}`)]);
const MINUTE = new Set([
  'rate_limited', 'rooms_full', 'rpc_failed', 'timeout', 'rt_timeout', 'rt_connect_failed', 'rt_disconnected', 'rt_closed', 'match_not_found',
  'match_rejected:full', 'match_rejected:try_later',
]);

/** After a join that failed with this code (`HubSdkError.code`). */
export function retryAfterError(code: string): Retry {
  return NEVER.has(code) ? 'never' : MINUTE.has(code) ? 'minute' : 'five';
}

/** After an `OUT` with this reason. One this build does not know counts as a short trouble. */
export function retryAfterOut(reason: string): Retry {
  if (reason === 'replaced' || reason === 'session_closed') return 'never';
  if (reason === 'idle') return 'playing';
  return reason === 'off' ? 'five' : 'minute';
}

/** The wait in milliseconds, spread so that everybody a stopped room sent away does not come back at once. */
export const retryDelay = (retry: 'minute' | 'five', random: number): number => (retry === 'minute' ? 60_000 + random * 30_000 : 300_000 + random * 60_000);
