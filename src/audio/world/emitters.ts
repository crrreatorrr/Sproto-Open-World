/**
 * World emitters (docs/audio/SOUND_ARCHITECTURE.md §3.11): positional loops at the props that make
 * a sound of their own (waterfalls, rapids, the mill wheel, fountains, fires, shrines, the market),
 * from the prop placements of the loaded cells plus a few fixed content points. Every 0.25 s the
 * candidates of one key within `cluster` m merge at their centroid, the nearest 8 within reach play
 * (10% hysteresis on the distance), and the rest fade out over 1 s. An emitter whose file is still
 * pending is silent; it starts with no code change once its manifest entry turns `new`.
 */
import { CELL_SIZE, type CellData } from '../../content/world/format';
import type { Entity } from '../../sim/entity';
import type { ReadonlySimView } from '../../sim/view';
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
  fountain: em('amb_em_fountain', 3, 25),
  zen_koi: em('amb_em_fountain', 3, 18, 10),
  frost_beacon: em('amb_em_campfire', 2, 20, 0, (f) => (f['beacon.lit'] ?? 0) !== 0),
  bld_signal_fire: em('amb_em_campfire', 2, 20),
  mistwatch_fire_ring: em('amb_em_campfire', 2, 20, 6),
  pacha_ember_vent: em('amb_em_ember_vent', 3, 25, 8),
  market_stall: em('amb_crowd_market', 8, 35, 15),
  town_market_stall: em('amb_crowd_market', 8, 35, 15),
  bld_singing_ice: em('sfx_singing_ice', 6, 50),
  zen_lantern: em('amb_em_wind_chimes', 3, 18, 10),
};

/** Fixed content points with a sound (not cell props): Tarnhollow's and Mistwatch's fires and crowds, the temple. */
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
const EVERY = 0.25;
const FADE_OUT = 1;
const FADE_IN = 1;
/** A playing emitter stays until it is this much further than its `max`. */
export const KEEP = 1.1;
/** A new pick within this distance (m) of a playing emitter of the same sound is that emitter. */
const SAME = 4;

export interface Candidate {
  key: string;
  def: EmitterDef;
  x: number;
  y: number;
  z: number;
}

/** Merge same-key candidates within the key's cluster distance into one at their centroid (greedy, in order). */
export function cluster(cands: readonly Candidate[]): Candidate[] {
  const out: (Candidate & { n: number })[] = [];
  for (const c of cands) {
    const r = c.def.cluster;
    const into = r > 0 ? out.find((o) => o.key === c.key && Math.hypot(o.x - c.x, o.z - c.z) <= r) : undefined;
    if (into) {
      into.x = (into.x * into.n + c.x) / (into.n + 1);
      into.y = (into.y * into.n + c.y) / (into.n + 1);
      into.z = (into.z * into.n + c.z) / (into.n + 1);
      into.n++;
    } else {
      out.push({ ...c, n: 1 });
    }
  }
  return out.map(({ n: _n, ...c }) => c);
}

/**
 * The candidates to play: within `max` of the listener (or `max × KEEP` for one already playing:
 * `playing(c)` says so), nearest first, at most `limit`.
 */
export function selectEmitters(cands: readonly Candidate[], listener: Vec3Like, playing: (c: Candidate) => boolean, limit = MAX_EMITTERS): Candidate[] {
  return cands
    .map((c) => ({ c, d: Math.hypot(c.x - listener.x, c.y - listener.y, c.z - listener.z) }))
    .filter(({ c, d }) => d <= c.def.max * (playing(c) ? KEEP : 1))
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map(({ c }) => c);
}

/** The emitter candidates of the loaded cells around a point (cells within the longest reach). */
export function cellCandidates(cells: (cx: number, cz: number) => CellData | null, at: Vec3Like, flags: Readonly<Record<string, number>>, reach = 2): Candidate[] {
  const out: Candidate[] = [];
  const cx0 = Math.floor(at.x / CELL_SIZE), cz0 = Math.floor(at.z / CELL_SIZE);
  for (let dz = -reach; dz <= reach; dz++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const c = cells(cx0 + dx, cz0 + dz);
      if (!c) continue;
      for (const key in c.props) {
        const def = EMITTERS[key];
        if (!def || (def.when && !def.when(flags))) continue;
        const a = c.props[key];
        for (let i = 0; i + 4 < a.length; i += 5) out.push({ key, def, x: a[i], y: a[i + 1], z: a[i + 2] });
      }
    }
  }
  return out;
}

interface Playing {
  key: string;
  sound: string;
  x: number;
  y: number;
  z: number;
  voice: VoiceHandle | null;
}

export type PlaySound = (id: string, o?: PlayOptions) => VoiceHandle | null;

/** The emitters around the listener, re-chosen every 0.25 s, and the clock tower's bell. */
export class Emitters {
  private playing: Playing[] = [];
  private clock = EVERY;
  private bellIn = BELL_EVERY[0];

  constructor(private readonly play: PlaySound, private readonly hasFile: (id: string) => boolean) {}

  /** The sounds playing now (tests and the QA log). */
  get active(): readonly { key: string; sound: string }[] {
    return this.playing;
  }

  frame(dt: number, listener: Vec3Like, cells: ((cx: number, cz: number) => CellData | null) | null, view: ReadonlySimView): void {
    this.bell(dt, listener, cells, view.world.flags);
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = EVERY;
    const flags = view.world.flags;
    const cands: Candidate[] = cells ? cellCandidates(cells, listener, flags) : [];
    for (const f of FIXED_EMITTERS) cands.push({ key: f.key, def: f.def, x: f.pos[0], y: f.pos[1], z: f.pos[2] });
    for (const e of view.entities) if (isShrine(e)) cands.push({ key: 'shrine', def: SHRINE_HUM, x: e.tf.pos.x, y: e.tf.pos.y, z: e.tf.pos.z });
    this.choose(cluster(cands.filter((c) => this.hasFile(c.def.sound))), listener);
  }

  /** Keep the chosen candidates playing (moving a kept one to its new centroid), fade out the rest. */
  choose(cands: readonly Candidate[], listener: Vec3Like): void {
    const match = (c: Candidate) => this.playing.find((p) => p.sound === c.def.sound && Math.hypot(p.x - c.x, p.z - c.z) <= SAME);
    const picked = selectEmitters(cands, listener, (c) => match(c) !== undefined);
    const next: Playing[] = [];
    for (const c of picked) {
      const p = match(c);
      if (p && !next.includes(p)) {
        if (p.x !== c.x || p.y !== c.y || p.z !== c.z) p.voice?.setPosition({ x: c.x, y: c.y, z: c.z });
        p.x = c.x;
        p.y = c.y;
        p.z = c.z;
        next.push(p);
        continue;
      }
      const voice = this.play(c.def.sound, { loop: true, pos: { x: c.x, y: c.y, z: c.z }, offset: Math.random() * 6, fadeIn: FADE_IN });
      next.push({ key: c.key, sound: c.def.sound, x: c.x, y: c.y, z: c.z, voice });
    }
    for (const p of this.playing) if (!next.includes(p)) p.voice?.stop(FADE_OUT);
    this.playing = next;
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
