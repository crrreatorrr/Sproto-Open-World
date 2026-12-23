import * as THREE from 'three';
import type { PlayOptions } from '../../audio/api';
import { QUALITY, type QualityLevel } from '../../render/quality';
import type { ReadonlySimView } from '../../sim/view';
import { waterClock } from '../Water';
import { FarRipples } from './FarRipples';
import { len } from './hydraulics';
import { STEP, type RippleField } from './RippleField';
import { fromSheet } from './sheet';
import { Solids } from './solids';
import { ThrownView } from './ThrownView';
import { MOST, RUNS, Thrown, foresee, type Hit, type Stirs, type Surroundings } from './thrown';
import { THROWABLES, throwVelocity } from './throwables';
import { girth, wades } from './Waders';
import type { WaterEngine, WaterHost } from './WaterEngine';
import { ABOVE, WaterMap, acrossBasin, type WaterPoint } from './WaterMap';
import { swellAt } from './WaterSurface';

/**
 * Things to throw into the water. Hold the button to aim, let go to throw; another button picks the next
 * thing. This ties the button to the flight (thrown.ts), the flight to the water (the ripple grids, the
 * spray, the gaps in the falls), and both to the screen (ThrownView.ts). Only for show: it changes nothing
 * in the sim, no enemy and no save. It comes in one download with the water engine.
 */

interface Place {
  x: number;
  y: number;
  z: number;
}

/** The throw button this frame, from the app. */
export interface Hand {
  /** The hands are free: no menu, no swing, no roll. When this goes false, a throw being aimed is called off. */
  free: boolean;
  down: boolean;
  /** Pressed in play. Leave out a press that a menu took. */
  pressed: boolean;
  next: boolean;
  /** The line through the middle of the screen: a point on it, and its way (a unit vector). */
  from: Readonly<Place>;
  dir: Readonly<Place>;
}

/** What throwing needs from the app: the player's arm, sound, a line on the screen, the pad's rumble. */
export interface Stage {
  arm(pose: 'back' | 'throw' | 'down', yaw: number): void;
  /** The throwing hand's place in the world, now or as it lets go (`ahead`). */
  hand(out: THREE.Vector3, ahead: boolean): boolean;
  sound(id: string, options: PlayOptions): void;
  say(name: string): void;
  thump(strong: number): void;
}

type View = Pick<ReadonlySimView, 'now' | 'entities'>;

/** Seconds from letting go of the button to the thing leaving the hand: the arm has to swing. */
const SWING = 0.2;
/** The last of a river's way to the edge it falls over (m), and how deep it runs there (m). */
const BRINK = 5;
const SHALLOW = 0.3;
/** How far the water at a fall's foot runs out into a still pool (m). */
const OUTRUN = 6;
/** Things further than this (m) are gone: the ground there may not be loaded. */
const GONE = 90;
/** Share of the thrower's own speed that goes into the throw. */
const RUN_UP = 0.6;

/** It is also what the thrown things find round them (`Surroundings`). */
export class Throwing implements Surroundings {
  readonly view = new ThrownView();
  readonly thrown: Thrown;
  readonly far: FarRipples;
  private readonly solids: Solids;
  /** One look-out a slot, and one for the aim: each looks round its own thing. */
  private readonly maps: { map: WaterMap; x: number; y: number; z: number }[];
  private readonly probe: WaterPoint = { depth: 0, u: 0, w: 0, y: 0 };
  private readonly edge: WaterPoint = { depth: 0, u: 0, w: 0, y: 0 };
  private readonly path = new Float32Array(ThrownView.DOTS * 3);
  private readonly from = new THREE.Vector3();
  private readonly wall: Hit = { t: 0, nx: 0, ny: 0, nz: 0, deep: 0 };
  private readonly dir: Place = { x: 0, y: 0, z: 1 };
  private readonly run: Place = { x: 0, y: 0, z: 0 };
  private pick = 0;
  /** What is in the hand, or was when the swing began: picking the next thing meanwhile does not swap it. */
  private kind = THROWABLES[0];
  /** The button went down and has not been answered yet: the arm was still swinging, or the player rolling. */
  private asked = false;
  /** Seconds the button has been held (-1: not), and seconds left of the swing (-1: none). */
  private held = -1;
  private swing = -1;
  private charge = 0;
  private density = 1;
  /** Seconds the far ripples are behind. */
  private owed = 0;
  private now = 0;
  private seen = -1;
  private cells = -1;
  private lead = 0;
  /** How far off the throw being aimed comes down (m). */
  private range = 12;
  private readonly palm = new THREE.Vector3();
  /** The player has been told what is in their hand. */
  private told = false;

  constructor(private readonly engine: WaterEngine, private readonly host: WaterHost, private readonly stage: Stage) {
    this.far = new FarRipples(engine.rivers, engine.ponds, (t) => host.upload(t));
    this.maps = Array.from({ length: MOST + 1 }, () => ({ map: new WaterMap(engine.rivers, engine.ponds), x: Infinity, y: 0, z: 0 }));
    this.solids = new Solids(
      host.obstacles ?? (() => undefined), () => engine.bowls,
      (x, z, top) => (this.water(MOST, x, z, top, this.probe) ? this.probe.y : null),
    );
    this.thrown = new Thrown(this, this.stirs());
  }

  get bowls(): Surroundings['bowls'] {
    return this.engine.bowls;
  }
  get streams(): Surroundings['streams'] {
    return this.engine.streams;
  }
  get falls(): Surroundings['falls'] {
    return this.engine.falls;
  }

  /** What to compile, and then add to the scene. */
  get objects(): readonly THREE.Object3D[] {
    return [this.view.root];
  }

  /** `live`: the sim is running. `me`: the player. Called by the engine before its own grid steps. */
  frame(view: View, hand: Hand | null, me: View['entities'][number] | null, now: number, dt: number, live: boolean, quality: QualityLevel): void {
    this.now = now;
    this.density = QUALITY[quality].particles;
    // The shapes of a cell come after its ground, when the player is near.
    const cells = this.host.cellChanges();
    if (cells !== this.cells) {
      this.cells = cells;
      this.solids.forget();
    }
    if (this.engine.gathered !== this.seen) {
      this.seen = this.engine.gathered;
      this.solids.forget();
      this.far.setBasins(this.engine.basins);
    }
    // After a break (another room, a hitch, a pause) the button may have come up unseen. The sim need not be running to see that.
    if (!hand || !me || dt > 0.5) this.drop();
    else {
      this.asked ||= hand.pressed;
      if (live) this.aim(hand, me, dt);
    }
    if (live) {
      if (this.thrown.count > 0) this.shoves(view);
      this.thrown.update(dt);
      for (const it of this.thrown.items) if (it.live && me && len(it.x - me.tf.pos.x, it.z - me.tf.pos.z) > GONE) it.left = 0;
      // At its own pace, whatever the screen's. After a hitch it runs slow for a moment, like the engine's.
      this.owed = Math.min(this.owed + dt, 2.5 * STEP);
      for (; this.owed >= STEP; this.owed -= STEP) this.far.field.step();
    }
    this.far.show();
    this.lead = live ? this.thrown.lead : 0;
  }

  /** Just before the draw, with the body where this frame shows it: the thing in the hand stays in the hand. */
  present(): void {
    const ready = this.held >= 0 || this.swing >= 0;
    if (ready && !this.stage.hand(this.palm, false)) this.palm.copy(this.from);
    this.view.update(this.thrown.items, this.lead, ready ? this.kind : null, this.palm, Math.atan2(this.dir.x, this.dir.z));
  }

  // ------------------------------------------------------------------ the hand

  private aim(hand: Hand, me: View['entities'][number], dt: number): void {
    if (hand.next && hand.free) {
      this.pick = (this.pick + 1) % THROWABLES.length;
      this.stage.say(THROWABLES[this.pick].name);
      this.told = true;
    }
    if (this.swing < 0) {
      this.kind = THROWABLES[this.pick];
      if (hand.free && this.asked && this.held < 0) {
        this.held = 0;
        this.asked = false;
        if (!this.told) this.stage.say(this.kind.name);
        this.told = true;
      }
      // Let go again before the hands were free. A tap while the arm swings is the next throw.
      if (!hand.down) this.asked = false;
    }
    if (this.held < 0 && this.swing < 0) {
      this.view.aim(this.path, 0);
      return;
    }
    if (!hand.free) return this.drop();
    this.reach(me, hand);
    const yaw = Math.atan2(this.dir.x, this.dir.z);
    if (this.held >= 0) {
      if (hand.down) {
        this.stage.arm('back', yaw);
        const v = this.velocity(this.held);
        const n = foresee(this.kind, this, this.from, v, this.path, ThrownView.DOTS), end = (n - 1) * 3;
        this.range = Math.max(3, len(this.path[end] - this.from.x, this.path[end + 2] - this.from.z));
        this.view.aim(this.path, n);
        this.held += dt;
        return;
      }
      this.charge = this.held;
      this.held = -1;
      this.swing = SWING;
      this.stage.arm('throw', yaw);
      this.view.aim(this.path, 0);
      return;
    }
    if ((this.swing -= dt) > 0) return;
    this.swing = -1;
    const v = this.velocity(this.charge), k = this.kind, { x, y, z } = this.from;
    this.thrown.throw(k, x, y, z, v.x, v.y, v.z);
    this.stage.sound('sfx_staff_swing_light', { pos: { x, y, z }, gain: 0.7, rate: k.mass > 5 ? 0.75 : 1.1 });
    this.stage.thump(0.1);
  }

  /** Calls off the throw being aimed. */
  drop(): void {
    if (this.held >= 0 || this.swing >= 0) this.stage.arm('down', 0);
    this.held = this.swing = -1;
    this.asked = false;
    this.view.aim(this.path, 0);
  }

  /**
   * Where the hand lets go (in front of the shoulder, while the body is still loading), which way, and how fast
   * the thrower goes. The camera looks past the thrower: the throw is turned to come down on the middle of the screen.
   */
  private reach(me: View['entities'][number], { from: eye, dir }: Hand): void {
    const p = me.tf.pos, q = me.tf.prevPos, l = len(dir.x, dir.z) || 1, fx = dir.x / l, fz = dir.z / l;
    if (!this.stage.hand(this.from, true)) this.from.set(p.x + fx * 0.6, p.y + 1.7, p.z + fz * 0.6);
    const aside = (eye.x - this.from.x) * fz - (eye.z - this.from.z) * fx, a = Math.atan2(aside, this.range), c = Math.cos(a), s = Math.sin(a);
    this.dir.x = (fx * c + fz * s) * l;
    this.dir.y = dir.y;
    this.dir.z = (fz * c - fx * s) * l;
    // Not through a wall they stand against.
    const hx = this.from.x - p.x, hz = this.from.z - p.z;
    if (this.solids.hit(p.x, this.from.y, p.z, hx, 0, hz, this.kind.r, this.wall)) {
      this.from.x = p.x + hx * this.wall.t;
      this.from.z = p.z + hz * this.wall.t;
    }
    // From deep water it is thrown off the surface: under it, the water would stop it at once.
    const r = this.kind.r;
    if (this.water(MOST, this.from.x, this.from.z, p.y + 4, this.probe)) this.from.y = Math.max(this.from.y, this.probe.y + r + 0.15);
    this.run.x = (p.x - q.x) * 60 * RUN_UP;
    this.run.z = (p.z - q.z) * 60 * RUN_UP;
  }

  private velocity(held: number): Place {
    const v = throwVelocity(this.kind, this.dir, held);
    v.x += this.run.x;
    v.z += this.run.z;
    return v;
  }

  /** Whoever walks into a thing kicks it along, in the water or out of it. */
  private shoves(view: View): void {
    for (const e of view.entities) {
      const tall = wades(e);
      if (tall === 0) continue;
      const p = e.tf.pos, q = e.tf.prevPos, vx = (p.x - q.x) * 60, vz = (p.z - q.z) * 60;
      if (Math.abs(vx) + Math.abs(vz) < 60) this.thrown.shove(p.x, p.y, p.z, girth(e), tall, vx, vz);
    }
  }

  // ------------------------------------------------------------------ the water

  water(slot: number, x: number, z: number, top: number, out: WaterPoint): boolean {
    const m = this.maps[slot];
    if (Math.abs(x - m.x) > 3 || Math.abs(z - m.z) > 3) {
      m.x = x;
      m.z = z;
      m.map.focus(x, top, z, 4);
    }
    m.map.level = top - ABOVE;
    if (!m.map.any || !m.map.at(x, z, out)) return this.brink(x, z, out) && out.y <= top;
    // Still water at the foot of a fall is not still: it runs off, weaker the further away.
    if (out.u === 0 && out.w === 0) for (const f of this.engine.falls) {
      const d = Math.abs(out.y - f.y) < 0.6 ? fromSheet(f, x, f.y, z) : Infinity;
      if (d < 0 || d > OUTRUN) continue;
      out.u = -f.az * RUNS * (1 - d / OUTRUN);
      out.w = f.ax * RUNS * (1 - d / OUTRUN);
    }
    return true;
  }

  /** A river stops short of the edge it falls over: from there its water runs thin over the bare rock. */
  private brink(x: number, z: number, out: WaterPoint): boolean {
    for (const f of this.engine.falls) {
      const crest = f.y + f.drop, d = fromSheet(f, x, crest, z);
      if (Math.abs(d) > BRINK) continue;
      const over = (this.host.ground(x, z) ?? -Infinity) - crest;
      if (over > 1 || over < (d > 0 ? -0.3 : -1.5)) continue;
      out.y = crest + Math.max(0, over + 0.05);
      out.depth = SHALLOW;
      out.u = -f.az * RUNS;
      out.w = f.ax * RUNS;
      return true;
    }
    return false;
  }

  solid(x: number, y: number, z: number, dx: number, dy: number, dz: number, r: number, out: Hit): boolean {
    return this.solids.hit(x, y, z, dx, dy, dz, r, out);
  }

  ground(x: number, z: number): number | null {
    const land = this.host.ground(x, z);
    return land !== null && this.brink(x, z, this.edge) ? Math.min(land, this.edge.y - SHALLOW) : land;
  }

  /** The grid over (x, y, z): the player's own, or the far one. */
  private grid(x: number, y: number, z: number, splash: boolean): RippleField | null {
    return this.engine.near(x, y, z) ?? this.far.at(x, y, z, splash);
  }

  /** The slow swell of the surface, and the ripples on it. */
  waves(x: number, y: number, z: number, out: { h: number; sx: number; sz: number }): void {
    const bowl = this.engine.bowls.some((b) => Math.abs(b.y - y) < 0.05 && acrossBasin(b, x, z) < 1);
    out.h = bowl ? 0 : swellAt(x, z, 0.8, waterClock.value);
    out.sx = out.sz = 0;
    const f = this.engine.near(x, y, z) ?? (this.far.covers(x, y, z) ? this.far.field : null);
    if (!f || !f.awake) return;
    const e = 0.25, a = f.smoothAt(x - e, z), b = f.smoothAt(x + e, z), c = f.smoothAt(x, z - e), d = f.smoothAt(x, z + e);
    out.h += (a + b + c + d) / 4;
    out.sx = (b - a) / (2 * e);
    out.sz = (d - c) / (2 * e);
  }

  private stirs(): Stirs {
    const { spray, gaps } = this.engine, stage = this.stage;
    return {
      dent: (x, y, z, r, depth, foam) => {
        this.grid(x, y, z, Math.abs(depth) > 0.02)?.press(x, z, r, depth, foam);
      },
      wake: (x, y, z, r, draft, vx, vz, dt) => {
        this.grid(x, y, z, false)?.move(x, z, r, draft, vx, vz, dt);
      },
      splash: (x, y, z, size, vx, vz) => spray.splash(x, y, z, size, vx, vz, this.density, this.now),
      column: (x, y, z, up, size) => spray.column(x, y, z, up, size, this.density, this.now),
      // Bodies have numbers from 0 up: things take the ones below.
      part: (slot, ...way) => gaps.hold(-1 - slot, ...way),
      sound: (what, x, y, z, loud) => {
        const pos = { x, y, z };
        if (what === 'bounce') stage.sound('sfx_player_land_light', { pos, gain: 0.7 * loud, rate: 1.2 });
        else if (what === 'skip') stage.sound('sfx_fs_water', { pos, gain: loud, rate: 1.6 });
        else if (what === 'plop') stage.sound('sfx_fs_water', { pos, gain: 0.5 + loud, rate: 1.05 });
        else {
          stage.sound('sfx_fs_water', { pos, gain: 1.8 * loud, rate: 0.55 });
          if (what === 'burst') stage.sound('sfx_geyser_boost', { pos, gain: 0.9 });
          stage.thump(what === 'burst' ? 0.5 : 0.25);
        }
      },
    };
  }

  /** High in the air: nothing is out, and nothing can be thrown. */
  calm(): void {
    this.drop();
    this.thrown.clear();
    this.far.calm();
  }

  dispose(): void {
    this.drop();
    this.thrown.clear();
    this.view.dispose();
    this.far.dispose();
  }
}
