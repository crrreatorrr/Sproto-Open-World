/**
 * Fakes for the music plugin's tests (WP2): a clock, an engine that records every play with its
 * scheduled time, voices whose loop position follows the clock, a mixer that records ducks, holds
 * and low-pass requests, and a tiny sim view. The defs are the real generated table, so the tests
 * also check the music manifest; `fileArrives(id)` turns a planned entry into a generated one and
 * `fileMissing(id)` the reverse (a test that needs the fallback says so, whatever the manifest holds).
 * `decoded.set(id, s)` gives a track a decoded loop length that differs from its bars (§9).
 */
import type { AppState } from '../../src/app/App';
import type {
  AudioFrame, AudioRuntime, BusId, DuckTarget, EngineStats, Mixer, MusicState, PlayOptions, Scope, SfxGroup, SoundDef,
  SoundEngine, StreamHandle, Vec3Like, VoiceHandle,
} from '../../src/audio/api';
import { SOUND_DEFAULTS, SOUND_DEFS } from '../../src/audio/generated/soundTable';
import type { DungeonEvent } from '../../src/sim/dungeon/DungeonDirector';
import type { Entity, EntityId } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import type { ReadonlySimView } from '../../src/sim/view';
import { MusicDirector } from '../../src/audio/music/MusicDirector';

export class Clock {
  t = 10;
}

export class FakeVoice implements VoiceHandle {
  alive = true;
  readonly gains: { t: number; g: number; ramp?: number }[] = [];
  readonly rates: { t: number; r: number; ramp?: number }[] = [];
  stopped: { t: number; fade?: number } | null = null;
  private ended: (() => void)[] = [];

  constructor(
    private readonly clock: Clock,
    readonly id: string,
    readonly at: number,
    readonly offset: number,
    public rate: number,
    readonly loopLen: number,
    readonly o: PlayOptions,
  ) {}

  get startedAt(): number {
    return this.at;
  }

  position(): number {
    const now = this.clock.t;
    const p = this.offset + Math.max(0, now - this.at) * this.rate;
    return this.loopLen > 0 ? p % this.loopLen : p;
  }

  stop(fade?: number): void {
    if (this.stopped) return;
    this.stopped = { t: this.clock.t, fade };
    this.alive = false;
  }

  setGain(g: number, ramp?: number): void {
    this.gains.push({ t: this.clock.t, g, ramp });
  }

  setRate(r: number, ramp?: number): void {
    this.rates.push({ t: this.clock.t, r, ramp });
    this.rate = r;
  }

  setPosition(_p: Vec3Like): void {}

  onEnded(fn: () => void): void {
    this.ended.push(fn);
  }

  /** The sound finished (one-shots). */
  end(): void {
    this.alive = false;
    for (const fn of this.ended) fn();
  }

  get lastGain(): number | undefined {
    return this.gains.at(-1)?.g;
  }
}

export interface PlayCall { id: string; o: PlayOptions; t: number; h: FakeVoice }

export class FakeMixer implements Mixer {
  locked = false;
  hidden = false;
  readonly ducks: { t: number; target: DuckTarget; db: number; hold: number; attack?: number; release?: number; key?: string }[] = [];
  readonly holds = new Map<string, { target: DuckTarget; db: number }>();
  readonly holdLog: { t: number; key: string; on: boolean; db?: number }[] = [];
  readonly lowpasses = new Map<string, number>();
  readonly lowpassLog: { t: number; key: string; hz: number | null; ramp?: number }[] = [];

  constructor(private readonly clock: Clock) {}

  get ctx(): AudioContext {
    return {} as AudioContext;
  }

  input(_bus: BusId, _group?: SfxGroup): AudioNode {
    return {} as AudioNode;
  }

  setVolume(): void {}

  duck(target: DuckTarget, db: number, hold: number, attack?: number, release?: number, key?: string): void {
    this.ducks.push({ t: this.clock.t, target, db, hold, attack, release, ...(key === undefined ? {} : { key }) });
  }

  hold(key: string, target: DuckTarget, db: number): () => void {
    this.holds.set(key, { target, db });
    this.holdLog.push({ t: this.clock.t, key, on: true, db });
    return () => {
      this.holds.delete(key);
      this.holdLog.push({ t: this.clock.t, key, on: false });
    };
  }

  lowpass(key: string, hz: number | null, ramp?: number): void {
    if (hz === null) this.lowpasses.delete(key);
    else this.lowpasses.set(key, hz);
    this.lowpassLog.push({ t: this.clock.t, key, hz, ramp });
  }

  setListener(): void {}

  onLockChange(): () => void {
    return () => {};
  }
}

export class FakeEngine implements SoundEngine {
  readonly plays: PlayCall[] = [];
  readonly loads: Scope[] = [];
  readonly released: { scope: Scope; grace?: number }[] = [];
  /** Ids that are not decoded yet (everything else is ready). */
  readonly notReady = new Set<string>();
  private readonly defs = new Map<string, SoundDef>();

  constructor(readonly clock: Clock, readonly mixer: FakeMixer) {
    for (const e of SOUND_DEFS) this.defs.set(e.id, { ...SOUND_DEFAULTS, ...e } as SoundDef);
  }

  def(id: string): Readonly<SoundDef> | undefined {
    return this.defs.get(id);
  }

  /** Decoded loop lengths (s) by id, as `loopLength` reports them; a voice of the id loops there. */
  readonly decoded = new Map<string, number>();

  loopLength(id: string): number {
    return this.decoded.get(id) ?? NaN;
  }

  /** The entry has no file (pending): it plays its fallback, or nothing. */
  fileMissing(id: string): void {
    const d = this.defs.get(id);
    if (!d) throw new Error(`no def ${id}`);
    this.defs.set(id, { ...d, status: 'pending' });
  }

  /** The planned entry's file is generated: it is `new` now (optionally with music meta). */
  fileArrives(id: string, music?: SoundDef['music']): void {
    const d = this.defs.get(id);
    if (!d) throw new Error(`no def ${id}`);
    this.defs.set(id, { ...d, status: 'new', ...(music ? { music } : {}) });
  }

  play(id: string, o: PlayOptions = {}): VoiceHandle | null {
    const d = this.defs.get(id);
    if (!d) return null;
    const m = d.music;
    const loopLen = this.decoded.get(id) ?? (m && m.bpm > 0 ? Math.min((m.bars * m.beatsPerBar * 60) / m.bpm, m.loopEnd ?? Infinity) : (m?.loopEnd ?? 0));
    const h = new FakeVoice(this.clock, id, o.at ?? this.clock.t, o.offset ?? 0, o.rate ?? 1, loopLen, o);
    this.plays.push({ id, o, t: this.clock.t, h });
    return h;
  }

  /** Music streamed (a low-memory device): `stream()` is used, and nothing music is ever decoded. */
  streamMusic = false;
  readonly streams: PlayCall[] = [];

  stream(id: string, o: { gain?: number; fadeIn?: number } = {}): StreamHandle | null {
    const d = this.defs.get(id);
    if (!d || d.dir === 'legacy' || !['new', 'generated'].includes(d.status)) return null;
    const h = new FakeVoice(this.clock, id, this.clock.t, 0, 1, 0, { ...o, loop: true });
    this.streams.push({ id, o: { ...o, loop: true }, t: this.clock.t, h });
    return h;
  }

  loadScope(scope: Scope): Promise<void> {
    this.loads.push(scope);
    return Promise.resolve();
  }

  releaseScope(scope: Scope, grace?: number): void {
    this.released.push({ scope, grace });
  }

  preload(): Promise<void> {
    return Promise.resolve();
  }

  ready(id: string): boolean {
    const d = this.defs.get(id);
    if (this.streamMusic && d?.bus === 'music' && d.loop && d.dir !== 'legacy') return false;
    return !this.notReady.has(id);
  }

  stopAll(): void {}

  now(): number {
    return this.clock.t;
  }

  stats(): EngineStats {
    return { voices: { music: 0, ambience: 0, sfx: 0, ui: 0, voice: 0 }, hrtf: 0, decodedMusic: [], pending: 0, dropped: 0 };
  }

  /** Every play of an id. */
  played(id: string): PlayCall[] {
    return this.plays.filter((p) => p.id === id);
  }

  last(id: string): PlayCall | undefined {
    return this.played(id).at(-1);
  }

  /** The music voices that are playing (not stopped). */
  musicPlaying(): PlayCall[] {
    return this.plays.filter((p) => this.defs.get(p.id)?.bus === 'music' && p.h.o.loop && !p.h.stopped);
  }
}

/** A sim entity, as much of it as music reads. */
export type FakeEntity = Partial<Entity> & { id: EntityId };

export class World {
  now = 0;
  dreaming = false;
  lucidity = 0;
  readonly entities: FakeEntity[] = [];
  readonly player: FakeEntity = {
    id: 1 as EntityId,
    tf: { pos: { x: 100, y: 0, z: 100 } } as Entity['tf'],
    vitals: { hp: 100, hpMax: 100 } as Entity['vitals'],
    combat: { targetedAt: -999 } as Entity['combat'],
  };

  constructor() {
    this.entities.push(this.player);
  }

  view(): ReadonlySimView {
    return viewOf(this);
  }

  /** An enemy targeting me puts me in combat (the Gear tab's rule). */
  target(): void {
    this.player.combat!.targetedAt = this.now;
  }

  add(e: FakeEntity): FakeEntity {
    this.entities.push(e);
    return e;
  }

  remove(id: EntityId): void {
    const i = this.entities.findIndex((e) => e.id === id);
    if (i >= 0) this.entities.splice(i, 1);
  }
}

/** The sim view music reads, live on the world's fields. */
function viewOf(w: World): ReadonlySimView {
  return {
    get now() {
      return w.now;
    },
    get entities() {
      return w.entities;
    },
    events: [],
    get: (id: EntityId) => w.entities.find((e) => e.id === id),
    get dreaming() {
      return w.dreaming;
    },
    get lucidity() {
      return w.lucidity;
    },
  } as unknown as ReadonlySimView;
}

/** A boss or an elite near the player. */
export function bossEntity(id: number, def: string, state: 'idle' | 'intro' | 'fight' | 'dead' | null, me: EntityId = 1 as EntityId): FakeEntity {
  return {
    id: id as EntityId,
    tf: { pos: { x: 110, y: 0, z: 100 } } as Entity['tf'],
    vitals: { hp: 1000, hpMax: 1000 } as Entity['vitals'],
    brain: { def, state: 'engage', target: me } as Entity['brain'],
    ...(state ? { boss: { state, t: 0, phase: 1, rocksUntil: 0, nextRock: 0, summoned: false } } : {}),
  };
}

export interface Harness {
  clock: Clock;
  engine: FakeEngine;
  mixer: FakeMixer;
  world: World;
  dir: MusicDirector;
  logs: { what: string; data?: Record<string, unknown> }[];
  frameOpts: { app: AppState; region: AudioFrame['region']; mode: AudioFrame['mode'] };
  frame(): AudioFrame;
  /** Run `sec` seconds of play frames at 60 Hz (a tick each). */
  run(sec: number): void;
  /** One app state's frames without play (title, pause): only `mix`. */
  idle(sec: number, app: AppState): void;
  event(e: SimEvent): void;
  dungeon(e: DungeonEvent): void;
  /** The `<from>→<to>` transitions logged so far. */
  transitions(): string[];
  state(): MusicState['state'];
}

export function harness(): Harness {
  const clock = new Clock();
  const mixer = new FakeMixer(clock);
  const engine = new FakeEngine(clock, mixer);
  const world = new World();
  const logs: Harness['logs'] = [];
  const view = world.view();
  const rt = {
    engine, mixer, frame: null,
    log: (_kind: 'music' | 'audio', what: string, data?: Record<string, unknown>) => logs.push({ what, data }),
    get music() {
      return h.dir;
    },
  } as unknown as AudioRuntime;
  const dir = new MusicDirector(rt);
  const h: Harness = {
    clock, engine, mixer, world, dir, logs,
    frameOpts: { app: 'playing', region: 'sproutvale', mode: 'world' },
    frame: () => ({
      view, me: world.player.id, player: world.player as Entity, playerView: null, dt: 1 / 60, app: h.frameOpts.app, mode: h.frameOpts.mode,
      camera: { pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } }, cells: null, region: h.frameOpts.region,
    }),
    run(sec) {
      const n = Math.round(sec * 60);
      for (let i = 0; i < n; i++) {
        clock.t += 1 / 60;
        world.now += 1;
        dir.frame(h.frame());
        dir.mix(h.frameOpts.app);
      }
    },
    idle(sec, app) {
      const n = Math.round(sec * 60);
      for (let i = 0; i < n; i++) {
        clock.t += 1 / 60;
        dir.mix(app);
      }
    },
    event: (e) => dir.event(e, h.frame()),
    dungeon: (e) => dir.dungeon(e, h.frame()),
    transitions: () => logs.filter((l) => l.what.includes('→')).map((l) => l.what),
    state: () => dir.state,
  };
  return h;
}

/** Seconds into a bar at ctx time `t` for a voice (its own clock). */
export function barPhase(v: FakeVoice, t: number, barLen: number): number {
  const p = v.offset + (t - v.at) * v.rate;
  const r = ((p % barLen) + barLen) % barLen;
  return Math.min(r, barLen - r);
}
