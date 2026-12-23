/**
 * World emitters (docs/audio/SOUND_ARCHITECTURE.md §3.11): positional loops at the props that make
 * a sound of their own (waterfalls, rapids, the mill wheel, fountains, fires, shrines, the market),
 * from the prop placements of the loaded cells, the shrine entities of the sim's view and a few fixed
 * content points. Every 0.25 s:
 * - the candidates of one key within its `cluster` m merge at their centroid;
 * - the 8 nearest relative to their reach (distance / max) play; one already playing counts 10%
 *   nearer (hysteresis on both the reach and the ranking); the rest fade out over 1 s;
 * - each plays with its own ref and max (PlayOptions.spatial) and fades itself out over the last
 *   quarter of its reach, since the inverse distance model never reaches silence at max;
 * - with a ground function, terrain between it and the listener takes a few dB off.
 * An emitter whose file is still pending is silent (never played, no log); it starts with no code
 * change once its manifest entry turns `new`. The selection reuses its objects: no allocation per
 * frame, and per tick only when an emitter starts.
 */
import { CELL_SIZE, type CellData } from '../../content/world/format';
import type { Entity } from '../../sim/entity';
import type { ReadonlySimView } from '../../sim/view';
import { occlusionGain, terrainOcclusion, type GroundFn } from '../engine/spatial';
import type { PlayOptions, Vec3Like, VoiceHandle } from '../api';

export interface EmitterDef {
  /** The loop's manifest id. */
  sound: string;
  /** Spatial reference and cut-off distance (m). */
  ref: number;
  max: number;
  /** Same-key candidates within this many metres merge into one (0: never). */
  cluster: number;
  /** It sounds only while this holds (the world's flags). */
  when?: (flags: Readonly<Record<string, number>>) => boolean;
}

const em = (sound: string, ref: number, max: number, cluster = 0, when?: EmitterDef['when']): EmitterDef => ({ sound, ref, max, cluster, when });

/** Emitters by cell prop key (the prop's path stem: every key below is its own stem). */
export const EMITTERS: Readonly<Record<string, EmitterDef>> = {
  river_mill_wheel: em('amb_em_mill_wheel', 5, 45, 0, (f) => (f['mill.running'] ?? 0) !== 0),
  wf_fall_tall: em('amb_em_waterfall', 12, 110, 20),
  wf_fall_mid: em('amb_em_waterfall', 6, 60, 12),
  wf_cascade_steps: em('amb_em_waterfall', 6, 60, 12),
  river_foam_ring: em('amb_em_river', 4, 30, 12),
  pacha_fountain: em('amb_em_fountain', 3, 25),
  rootdeep_fountain: em('amb_em_fountain', 3, 22),
  bellmere_fountain: em('amb_em_fountain', 3, 25),
  fountain: em('amb_em_fountain', 3, 25),
  wf_oculus_fountain: em('amb_em_fountain', 3, 23),
  zen_fountain: em('amb_em_fountain', 3, 19),
  zen_koi: em('amb_em_fountain', 3, 18, 10),
  mountains_fountain: em('amb_em_fountain', 3, 21),
  frost_beacon: em('amb_em_campfire', 2, 20, 0, (f) => (f['beacon.lit'] ?? 0) !== 0),
  bld_signal_fire: em('amb_em_campfire', 2, 20),
  mistwatch_fire_ring: em('amb_em_campfire', 2, 20, 6),
  pacha_ember_vent: em('amb_em_ember_vent', 3, 25, 8),
  market_stall: em('amb_crowd_market', 8, 35, 15),
  bellmere_bazaar: em('amb_crowd_market', 8, 35, 15),
  town_market_stall: em('amb_crowd_market', 8, 35, 15),
  bld_singing_ice: em('sfx_singing_ice', 6, 50),
  zen_lantern: em('amb_em_wind_chimes', 3, 18, 10),
};

/** Fixed content points with a sound (not cell props): Tarnhollow's and Mistwatch's fires and crowds, the temple. World coordinates: only with streamed cells. */
export const FIXED_EMITTERS: readonly { key: string; pos: readonly [number, number, number]; def: EmitterDef }[] = [
  { key: 'tarnhollow_fire', pos: [380, 55, 1942], def: em('amb_em_campfire', 2, 20) },
  { key: 'mistwatch_fire', pos: [1364, 60, 1601.5], def: em('amb_em_campfire', 2, 20) },
  { key: 'mistwatch_camp', pos: [1357, 60, 1600], def: em('amb_crowd_camp', 6, 30) },
  { key: 'maple_temple', pos: [246, 30, 1010], def: em('amb_crowd_temple', 8, 40) },
];

/** Every shrine hums a little (shrine entities of the sim's view). */
export const SHRINE_HUM = em('amb_em_shrine_hum', 2, 14);

/** The town clock tower: the true bell, struck now and then once the Bell quest is done. */
export const CLOCK_TOWER = 'town_clock_tower';
const BELL_FLAG = 'bellmere.bell_rung_true';
const BELL_EVERY: readonly [number, number] = [60, 120];
const BELL_RANGE = 220;

/** At most this many emitters play, re-chosen this often (s); a dropped one fades out over `FADE_OUT` s. */
export const MAX_EMITTERS = 8;
export const EVERY = 0.25;
const FADE_OUT = 1;
const FADE_IN = 1;
/** A playing emitter stays until it is this much further than its `max`, and ranks as if this much nearer. */
export const KEEP = 1.1;
/** An emitter is at full level out to this share of its `max`, then fades to nothing at `max × KEEP`. */
export const EDGE = 0.75;
/** A new pick within this distance (m, or the key's cluster distance if larger) of a playing emitter of the same sound is that emitter. */
const SAME = 4;
/** A playing emitter's gain is re-set only when it moves by more than this (linear). */
const GAIN_STEP = 0.02;

export interface Candidate {
  key: string;
  def: EmitterDef;
  x: number;
  y: number;
  z: number;
}

/** A pooled candidate with its merge weight and its ranking key. */
interface Slot extends Candidate {
  w: number;
  e: number;
}

interface Playing {
  key: string;
  sound: string;
  def: EmitterDef;
  x: number;
  y: number;
  z: number;
  voice: VoiceHandle | null;
  /** Seconds since it started (its gain is left to the fade-in until FADE_IN). */
  age: number;
  /** The gain last asked for (edge fade × occlusion). */
  gain: number;
  /** The tick that claimed it (a playing emitter is matched to one candidate per tick). */
  tick: number;
}

export type PlaySound = (id: string, o?: PlayOptions) => VoiceHandle | null;

/** Full level to `EDGE × max`, then a smoothstep down to nothing at `max × KEEP`. */
export function edgeGain(dist: number, max: number): number {
  const x = dist / max;
  if (x <= EDGE) return 1;
  if (x >= KEEP) return 0;
  const t = (KEEP - x) / (KEEP - EDGE);
  return t * t * (3 - 2 * t);
}

/** Merge a[0..n)'s same-key candidates within the key's cluster distance into one at their centroid (greedy, in order). Returns the new count. */
function clusterInPlace(a: Slot[], n: number): number {
  let m = 0;
  for (let i = 0; i < n; i++) {
    const c = a[i];
    const r = c.def.cluster;
    let into: Slot | null = null;
    if (r > 0) {
      for (let j = 0; j < m; j++) {
        const o = a[j];
        if (o.key === c.key && Math.hypot(o.x - c.x, o.z - c.z) <= r) {
          into = o;
          break;
        }
      }
    }
    if (into) {
      const w = into.w;
      into.x = (into.x * w + c.x) / (w + 1);
      into.y = (into.y * w + c.y) / (w + 1);
      into.z = (into.z * w + c.z) / (w + 1);
      into.w = w + 1;
    } else {
      // Compact: swap the pooled objects, never copy into a new one.
      a[i] = a[m];
      a[m] = c;
      c.w = 1;
      m++;
    }
  }
  return m;
}

/**
 * Pick from a[0..n) into `out` (best first, at most `limit`): those within `max` of the listener
 * (`max × KEEP` for one already playing, `isPlaying`), ranked by distance / max, a playing one
 * counted `KEEP` times nearer. Returns how many.
 */
function selectInto(a: readonly Slot[], n: number, listener: Vec3Like, isPlaying: (s: Slot) => boolean, out: Slot[], limit: number): number {
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = a[i];
    const d = Math.hypot(s.x - listener.x, s.y - listener.y, s.z - listener.z);
    const e = d / (s.def.max * (isPlaying(s) ? KEEP : 1));
    if (!(e <= 1)) continue;
    s.e = e;
    let j = k < limit ? k : limit;
    while (j > 0 && e < out[j - 1].e) {
      if (j < limit) out[j] = out[j - 1];
      j--;
    }
    if (j < limit) {
      out[j] = s;
      if (k < limit) k++;
    }
  }
  return k;
}

const slotOf = (c: Candidate): Slot => ({ key: c.key, def: c.def, x: c.x, y: c.y, z: c.z, w: 1, e: 0 });

/** Merge same-key candidates within the key's cluster distance into one at their centroid (greedy, in order). */
export function cluster(cands: readonly Candidate[]): Candidate[] {
  const a = cands.map(slotOf);
  const m = clusterInPlace(a, a.length);
  return a.slice(0, m).map(({ key, def, x, y, z }) => ({ key, def, x, y, z }));
}

/**
 * The candidates to play: within `max` of the listener (or `max × KEEP` for one already playing:
 * `playing(c)` says so), nearest relative to their reach first, at most `limit`.
 */
export function selectEmitters(cands: readonly Candidate[], listener: Vec3Like, playing: (c: Candidate) => boolean, limit = MAX_EMITTERS): Candidate[] {
  const a = cands.map(slotOf);
  const out: Slot[] = [];
  const k = selectInto(a, a.length, listener, (s) => playing(cands[a.indexOf(s)]), out, limit);
  return out.slice(0, k).map((s) => cands[a.indexOf(s)]);
}

/** The emitter candidates of the loaded cells around a point (cells within the longest reach). */
export function cellCandidates(cells: (cx: number, cz: number) => CellData | null, at: Vec3Like, flags: Readonly<Record<string, number>>, reach = 2): Candidate[] {
  const out: Candidate[] = [];
  eachCellCandidate(cells, at, flags, reach, (key, def, x, y, z) => out.push({ key, def, x, y, z }));
  return out;
}

type Sink = (key: string, def: EmitterDef, x: number, y: number, z: number) => void;

function eachCellCandidate(cells: (cx: number, cz: number) => CellData | null, at: Vec3Like, flags: Readonly<Record<string, number>>, reach: number, sink: Sink): void {
  const cx0 = Math.floor(at.x / CELL_SIZE), cz0 = Math.floor(at.z / CELL_SIZE);
  for (let dz = -reach; dz <= reach; dz++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const c = cells(cx0 + dx, cz0 + dz);
      if (!c) continue;
      for (const key in c.props) {
        const def = EMITTERS[key];
        if (!def || (def.when && !def.when(flags))) continue;
        const a = c.props[key];
        for (let i = 0; i + 4 < a.length; i += 5) sink(key, def, a[i], a[i + 1], a[i + 2]);
      }
    }
  }
}

/** The emitters around the listener, re-chosen every 0.25 s, and the clock tower's bell. */
export class Emitters {
  private playing: Playing[] = [];
  private spare: Playing[] = [];
  private pool: Slot[] = [];
  private n = 0;
  private picked: Slot[] = [];
  private tickNo = 0;
  private clock = EVERY;
  private bellIn = BELL_EVERY[0];
  private readonly at: Vec3Like = { x: 0, y: 0, z: 0 };
  private readonly sink: Sink = (key, def, x, y, z) => this.add(key, def, x, y, z);
  private readonly isPlaying = (s: Slot): boolean => this.claim(s) !== null;

  constructor(private readonly play: PlaySound, private readonly hasFile: (id: string) => boolean) {}

  /** The sounds playing now (tests and the QA log). */
  get active(): readonly { key: string; sound: string }[] {
    return this.playing;
  }

  /**
   * Once per frame of play. `ground` (the frame's height function, when it has one) turns on terrain
   * occlusion; without it emitters are never occluded.
   */
  frame(dt: number, listener: Vec3Like, cells: ((cx: number, cz: number) => CellData | null) | null, view: ReadonlySimView, ground?: GroundFn | null): void {
    this.bell(dt, listener, cells, view.world.flags);
    for (let i = 0; i < this.playing.length; i++) this.playing[i].age += dt;
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = EVERY;
    this.n = 0;
    if (cells) {
      eachCellCandidate(cells, listener, view.world.flags, 2, this.sink);
      // Fixed points are in world coordinates: a dungeon (no cells) must not hear them.
      for (const f of FIXED_EMITTERS) this.add(f.key, f.def, f.pos[0], f.pos[1], f.pos[2]);
    }
    const ents = view.entities;
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (isShrine(e)) this.add('shrine', SHRINE_HUM, e.tf.pos.x, e.tf.pos.y, e.tf.pos.z);
    }
    this.n = clusterInPlace(this.pool, this.n);
    this.choose(listener, ground ?? null);
  }

  /** A candidate, unless its sound has no file yet (a pending emitter is silent). */
  private add(key: string, def: EmitterDef, x: number, y: number, z: number): void {
    if (!this.hasFile(def.sound)) return;
    let s = this.pool[this.n];
    if (!s) {
      s = { key, def, x, y, z, w: 1, e: 0 };
      this.pool.push(s);
    } else {
      s.key = key;
      s.def = def;
      s.x = x;
      s.y = y;
      s.z = z;
      s.w = 1;
      s.e = 0;
    }
    this.n++;
  }

  /** The playing emitter a candidate is (same sound, close enough, not yet claimed this tick), or null. */
  private claim(s: Slot): Playing | null {
    const r = Math.max(SAME, s.def.cluster);
    for (let i = 0; i < this.playing.length; i++) {
      const p = this.playing[i];
      if (p.tick !== this.tickNo && p.sound === s.def.sound && Math.hypot(p.x - s.x, p.z - s.z) <= r) return p;
    }
    return null;
  }

  /** Keep the chosen candidates playing (moving a kept one to its new centroid), start the new ones, fade out the rest. */
  private choose(listener: Vec3Like, ground: GroundFn | null): void {
    this.tickNo++;
    const k = selectInto(this.pool, this.n, listener, this.isPlaying, this.picked, MAX_EMITTERS);
    const next = this.spare;
    next.length = 0;
    for (let i = 0; i < k; i++) {
      const c = this.picked[i];
      const g = this.gainOf(c, listener, ground);
      const p = this.claim(c);
      if (p) {
        p.tick = this.tickNo;
        if (p.x !== c.x || p.y !== c.y || p.z !== c.z) {
          p.x = c.x;
          p.y = c.y;
          p.z = c.z;
          this.at.x = c.x;
          this.at.y = c.y;
          this.at.z = c.z;
          p.voice?.setPosition(this.at);
        }
        p.def = c.def;
        if (p.age >= FADE_IN && Math.abs(g - p.gain) > GAIN_STEP) {
          p.voice?.setGain(g, EVERY);
          p.gain = g;
        }
        next.push(p);
        continue;
      }
      const voice = this.play(c.def.sound, {
        loop: true, pos: { x: c.x, y: c.y, z: c.z }, offset: Math.random() * 6, fadeIn: FADE_IN, gain: g,
        spatial: { ref: c.def.ref, max: c.def.max },
      });
      next.push({ key: c.key, sound: c.def.sound, def: c.def, x: c.x, y: c.y, z: c.z, voice, age: 0, gain: g, tick: this.tickNo });
    }
    for (let i = 0; i < this.playing.length; i++) {
      const p = this.playing[i];
      if (p.tick !== this.tickNo) p.voice?.stop(FADE_OUT);
    }
    this.spare = this.playing;
    this.spare.length = 0;
    this.playing = next;
  }

  /** Edge fade × terrain occlusion for a candidate. */
  private gainOf(c: Slot, listener: Vec3Like, ground: GroundFn | null): number {
    const d = Math.hypot(c.x - listener.x, c.y - listener.y, c.z - listener.z);
    let g = edgeGain(d, c.def.max);
    if (ground && g > 0) {
      try {
        g *= occlusionGain(terrainOcclusion(ground, c, listener));
      } catch {
        // Audio is optional: an unreadable ground is clear ground.
      }
    }
    return g;
  }

  private bell(dt: number, listener: Vec3Like, cells: ((cx: number, cz: number) => CellData | null) | null, flags: Readonly<Record<string, number>>): void {
    this.bellIn -= dt;
    if (this.bellIn > 0) return;
    this.bellIn = BELL_EVERY[0] + Math.random() * (BELL_EVERY[1] - BELL_EVERY[0]);
    if (!cells || (flags[BELL_FLAG] ?? 0) === 0 || !this.hasFile('sfx_bell_true')) return;
    const tower = nearestProp(cells, listener, CLOCK_TOWER, 4);
    // Struck high up in the tower.
    if (tower && Math.hypot(tower.x - listener.x, tower.z - listener.z) < BELL_RANGE) this.play('sfx_bell_true', { pos: { x: tower.x, y: tower.y + 20, z: tower.z } });
  }

  /** Fade everything out (back to the title, or into a dungeon). */
  stop(fade = FADE_OUT): void {
    for (const p of this.playing) p.voice?.stop(fade);
    this.playing = [];
    this.spare = [];
    this.clock = EVERY;
  }
}

const isShrine = (e: Readonly<Entity>): boolean => e.interactable?.kind === 'shrine' && !e.offLayer;

/** The nearest placement of a prop key in the loaded cells around a point, or null. */
function nearestProp(cells: (cx: number, cz: number) => CellData | null, at: Vec3Like, key: string, reach: number): { x: number; y: number; z: number } | null {
  let best: { x: number; y: number; z: number } | null = null;
  let bestD = Infinity;
  const cx0 = Math.floor(at.x / CELL_SIZE), cz0 = Math.floor(at.z / CELL_SIZE);
  for (let dz = -reach; dz <= reach; dz++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const a = cells(cx0 + dx, cz0 + dz)?.props[key];
      if (!a) continue;
      for (let i = 0; i + 4 < a.length; i += 5) {
        const d = Math.hypot(a[i] - at.x, a[i + 2] - at.z);
        if (d < bestD) {
          bestD = d;
          best = { x: a[i], y: a[i + 1], z: a[i + 2] };
        }
      }
    }
  }
  return best;
}
