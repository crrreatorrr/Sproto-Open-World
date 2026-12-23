import { MOUNT } from '../../content/mounts';
import type { ReadonlySimView } from '../../sim/view';
import type { RippleField } from './RippleField';
import { G } from './hydraulics';
import type { Stream } from './modelWater';
import { inSheet, meetsJet, type Gaps } from './sheet';
import type { FallFoot, Spray } from './Spray';
import { dryFeet, wading } from './wading';
import type { WaterMap, WaterPoint } from './WaterMap';

/**
 * Everyone who walks in the water: the player, the bull, villagers, enemies. A body pushes a wave ahead of
 * it and trails a wake; each step puts a foot through the surface where that foot comes down; a jump in
 * makes a crown; and whoever climbs out drips for a while. A waterfall opens round whoever walks through
 * it. Only for show: the sim's walk is as it was.
 */

type View = Pick<ReadonlySimView, 'now' | 'entities'>;
type Body = View['entities'][number];

/** What is remembered of someone who has been in the water. */
interface Trail {
  /** Metres walked since the last step, and the side it was on. */
  gone: number;
  side: number;
  /** How far up they are wet (m), when they were last in the water, and when the next drop falls (s). */
  wet: number;
  out: number;
  next: number;
  /** When the waterfall next throws spray off them (s). */
  mist: number;
  /** The height their feet were drawn at, the height the sim had them at, and in which frame. */
  foot: number;
  high: number;
  seen: number;
}

/** Someone wet drips for this long (s). */
const DRIPS = 4;
/** Trails kept at once. */
const MOST = 40;

export class Waders {
  private readonly trails = new Map<number, Trail>();
  private readonly point: WaterPoint = { depth: 0, u: 0, w: 0, y: 0 };
  private luck = 11;
  private frames = 0;
  /** A circle round every jet: most people are nowhere near one. */
  private readonly jetting = { of: null as readonly Stream[] | null, x: 0, z: 0, r: -1 };

  constructor(private readonly map: WaterMap, private readonly spray: Spray, private readonly gaps: Gaps) {}

  /** `ticks` of the sim have passed. `field` is null when no water is in reach. */
  frame(view: View, field: RippleField | null, falls: readonly FallFoot[], streams: readonly Stream[], ticks: number, now: number, density: number): void {
    dryFeet();
    this.frames++;
    if (this.jetting.of !== streams) this.ring(streams);
    for (const e of view.entities) {
      const p = e.tf.pos, q = e.tf.prevPos, stands = e.loco?.grounded ?? true;
      const tall = wades(e);
      if (tall === 0) continue;
      // Not `vel`: a ridden bull and a strolling villager are moved without it.
      const vx = (p.x - q.x) * 60, vz = (p.z - q.z) * 60, sink = (q.y - p.y) * 60, speed = Math.hypot(vx, vz);
      if (speed > 40) continue;
      const r = Math.max(0.3, girth(e));
      for (const f of falls) if (inSheet(f, p.x, p.y + tall * 0.75, p.z, r) >= 0) this.shower(e, f, tall, r, vx, vz, now, density);
      const sunk = this.map.sink(p.x, p.y, p.z, stands), foot = p.y - sunk;
      if (e.progress) wading.sunk = sunk;
      // The two go down together, or the rider would be in its back. While one climbs on, each stands where it stands.
      if (e.mount || e.riding?.state === 'riding') wading.bull = sunk;
      else if (e.riding?.state === 'mounting') {
        const bull = view.entities.find((o) => o.id === e.riding!.mount)?.tf.pos;
        if (bull) wading.bull = this.map.sink(bull.x, bull.y, bull.z, true);
      }
      if (Math.hypot(p.x - this.jetting.x, p.z - this.jetting.z) < this.jetting.r + r) this.jets(e, streams, foot, tall, r, vx, vz, now, density);
      const at = this.point;
      if (!field || !field.covers(p.x, p.z) || !this.map.at(p.x, p.z, at)) {
        this.drip(e, r, null, now);
        continue;
      }
      const deep = at.y - foot, t = this.trail(e.id, now);
      // Where the feet were a frame ago, which may be several ticks: a jump into the shallows is over in one.
      // The fall is the sim's own: over a fountain's rim the feet are only drawn lower, and nobody fell.
      const last = t.seen === this.frames - 1, was = last ? t.foot : q.y - this.map.sink(q.x, q.y, q.z, stands), fell = last ? ((t.high - p.y) * 60) / ticks : sink;
      t.foot = foot;
      t.high = p.y;
      t.seen = this.frames;
      const into = deep > 0 && was >= at.y && fell > 1.5;
      if (deep < 0.03 && !into) {
        this.drip(e, r, deep > -tall ? field : null, now);
        continue;
      }
      t.wet = Math.max(t.wet, Math.min(deep, tall));
      t.out = now;
      if (e.progress) wading.depth = deep;
      // Walking along the bed, all of them under.
      if (deep > tall + 0.5) continue;
      field.move(p.x, p.z, r, Math.min(deep, tall * 0.6), vx, vz, ticks / 60);
      if (into) {
        const size = Math.min(1, (fell * r) / 3.5);
        field.press(p.x, p.z, r * 1.7, 0.05 + 0.12 * size, 0.7);
        this.spray.splash(p.x, at.y, p.z, size, vx, vz, density, now);
        t.gone = 0;
        continue;
      }
      if (sink < -2.5 && was < at.y - 0.05 && t.gone > 0.1) {
        // Off the bottom in a jump: water comes up with the legs.
        this.spray.splash(p.x, at.y, p.z, Math.min(0.45, 0.15 + deep * 0.4), vx, vz, density, now);
        field.press(p.x, p.z, r * 1.2, -0.03 - 0.03 * Math.min(1, deep), 0.35);
        t.gone = 0;
        continue;
      }
      t.gone += (speed * ticks) / 60;
      if (speed > 0.3 && t.gone >= stride(speed, tall)) this.step(field, t, p.x, at.y, p.z, r, deep, tall, vx, vz, speed, now, density);
    }
    if (this.trails.size > MOST) for (const [id, t] of this.trails) if (now - t.out > DRIPS + 2) this.trails.delete(id);
  }

  /** A foot comes down, left and right in turn, ahead of the body and to its side. */
  private step(field: RippleField, t: Trail, x: number, y: number, z: number, r: number, deep: number, tall: number, vx: number, vz: number, speed: number, now: number, density: number): void {
    t.gone = 0;
    t.side = -t.side;
    const fx = vx / speed, fz = vz / speed, off = t.side * r * 0.55, on = 0.12 + 0.03 * speed;
    const sx = x + fx * on + fz * off, sz = z + fz * on - fx * off;
    // Up to the thigh a foot breaks the surface; deeper, it is the body's swirl.
    const breaks = 1 - Math.min(1, Math.max(0, (deep - tall * 0.3) / (tall * 0.25)));
    const hard = Math.min(1, speed / 9) * Math.min(1, r / 0.35);
    field.press(sx, sz, Math.max(0.42, r * 1.1), (0.03 + 0.085 * hard) * (0.6 + 0.4 * breaks), 0.1 + 0.6 * hard);
    // To the chest in it, the water still breaks against the body when it runs.
    this.spray.splash(sx, y, sz, Math.min(0.6, (0.04 + 0.55 * hard) * breaks + 0.3 * hard * (1 - breaks)), vx, vz, density, now);
  }

  /** Standing in a waterfall: it opens round them, and bounces off their head and shoulders. */
  private shower(e: Body, f: FallFoot, tall: number, r: number, vx: number, vz: number, now: number, density: number): void {
    const p = e.tf.pos, t = this.trail(e.id, now);
    this.gaps.hold(e.id, p.x, p.y + tall * 0.7, p.z, r, f);
    t.wet = tall;
    t.out = now;
    if (now < t.mist) return;
    t.mist = now + 0.08;
    this.spray.splash(p.x, p.y + tall * 0.95, p.z, 0.22, vx + (this.random() - 0.5) * 3, vz + (this.random() - 0.5) * 3, density, now);
  }

  /** In the way of a fountain's jet: it breaks on them, and what it would have wet beyond them stays dry. */
  private jets(e: Body, streams: readonly Stream[], foot: number, tall: number, r: number, vx: number, vz: number, now: number, density: number): void {
    for (const s of streams) {
      const p = e.tf.pos, at = meetsJet(s, p.x, foot, p.z, r, tall);
      if (at < 0) continue;
      const y = s.y + s.vy * at - 0.5 * G * at * at, t = this.trail(e.id, now);
      this.gaps.hold(e.id, p.x, y, p.z, r * 1.1);
      t.wet = Math.max(t.wet, y - foot);
      t.out = now;
      if (now < t.mist) return;
      t.mist = now + 0.07;
      // It bounces back off them, to the side it came from.
      const jx = -0.4 * s.vx + vx, jz = -0.4 * s.vz + vz;
      this.spray.splash(p.x - 0.7 * r * Math.sign(s.vx), y, p.z - 0.7 * r * Math.sign(s.vz), 0.1 + 0.5 * s.width, jx + (this.random() - 0.5) * 2, jz + (this.random() - 0.5) * 2, density, now);
      return;
    }
  }

  /** Out of the water, and still wet: drops fall, fewer and fewer, and ring in what they fall into. */
  private drip(e: Body, r: number, field: RippleField | null, now: number): void {
    const t = this.trails.get(e.id);
    if (!t || t.wet < 0.1 || now < t.next) return;
    const dry = (now - t.out) / DRIPS;
    if (dry >= 1) {
      t.wet = 0;
      return;
    }
    t.next = now + 0.03 + 0.3 * dry * dry + 0.04 * this.random();
    const a = this.random() * Math.PI * 2, high = 0.15 + (t.wet * 0.9) * this.random();
    const x = e.tf.pos.x + Math.cos(a) * r * 0.8, z = e.tf.pos.z + Math.sin(a) * r * 0.8;
    this.spray.drip(x, e.tf.pos.y + high, z, high, now);
    if (field && this.random() < 0.3) field.press(x, z, 0.28, 0.008);
  }

  private trail(id: number, now: number): Trail {
    let t = this.trails.get(id);
    if (!t) this.trails.set(id, (t = { gone: 0.5, side: 1, wet: 0, out: now, next: 0, mist: 0, foot: 0, high: 0, seen: -1 }));
    return t;
  }

  clear(): void {
    this.trails.clear();
    dryFeet();
  }

  private ring(streams: readonly Stream[]): void {
    const c = this.jetting, n = streams.length || 1;
    c.of = streams;
    c.x = streams.reduce((sum, s) => sum + s.x, 0) / n;
    c.z = streams.reduce((sum, s) => sum + s.z, 0) / n;
    c.r = streams.reduce((r, s) => Math.max(r, Math.hypot(s.x - c.x, s.z - c.z) + Math.hypot(s.vx, s.vz) * s.time + s.width), -100);
  }

  private random(): number {
    this.luck = (Math.imul(this.luck, 1103515245) + 12345) & 0x7fffffff;
    return this.luck / 0x80000000;
  }
}

/** Metres from one footfall to the next: longer the faster, and the taller. */
function stride(speed: number, tall: number): number {
  return ((0.6 + 0.17 * speed) * tall) / 1.8;
}

/** How tall a body that can stand in water is, or 0. A bull with a rider counts as the rider; alone it has no `body`. */
export function wades(e: Body): number {
  if (e.offLayer || e.settle || e.brain?.held) return 0;
  if (e.mount) return e.mount.rider === null ? MOUNT.standHeight : 0;
  return !e.body ? 0 : e.riding ? e.body.height + 1 : e.body.height;
}

/** Its radius. */
export function girth(e: Body): number {
  return e.riding || e.mount ? MOUNT.rideRadius : e.body!.radius;
}
