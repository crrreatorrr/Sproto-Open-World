import type {
  BusId, EngineStats, Mixer, PlayOptions, Scope, SfxGroup, SoundDef, SoundEngine, StreamHandle, Vec3Like, VoiceHandle,
} from '../api';
import { BUSES } from '../api';
import { SOUND_DEFAULTS, SOUND_DEFS, type SoundTableEntry } from '../generated/soundTable';
import { extOf, hasFiles, loopOf, urlsOf, type Formats } from './format';
import { Loader } from './loader';
import { CULL, distance, makePanner, maxOf, modelOf, place } from './spatial';
import { Stream, type MediaLike } from './stream';

/**
 * The sound engine (docs/audio/SOUND_ARCHITECTURE.md §3.5): manifest lookup, play with variants and
 * jitter, voice limits with priority stealing, spatial voices, streamed loops, scopes and the loader.
 *
 * - A `dir: 'legacy'` id plays through AudioManager (Howler), as it always has.
 * - An id without files yet (status planned, pending or synth), a file that failed to load, or any
 *   one-shot while the mixer has no graph (no context yet, or no Web Audio) plays its
 *   `fallback.legacy` through Howler, or nothing; either way it is accepted. Nothing throws or logs
 *   an error for a missing file.
 * - A one-shot whose file is still loading plays its fallback now (it has one) or waits up to 250 ms.
 *   A loop waits until its file is decoded and the graph exists.
 */

/** The legacy Howler player (AudioManager): `play` is false when the sound could not start. */
export interface LegacyPlayer {
  play(id: string, rate?: number, gain?: number, pos?: Vec3Like): boolean;
  preload(ids: readonly string[]): void;
}

/** The mixer as the engine sees it: the contract plus whether the graph exists and the listener. */
export interface EngineMixer extends Mixer {
  readonly attached: boolean;
  readonly listener: { readonly pos: Vec3Like };
}

export interface EngineDeps {
  formats: Formats;
  /** BASE_URL + 'assets/audio/'. */
  base: string;
  fetch(url: string): Promise<ArrayBuffer>;
  /** A media element for stream(); absent: stream() returns null. */
  media?(url: string): MediaLike;
  /** U(0, 1) for variants and jitter (Math.random is fine: this is not sim code). */
  random?(): number;
  /** Wall time in ms (minGapMs, the 250 ms queue, scope grace). */
  wallMs?(): number;
  /** navigator.deviceMemory ≤ 4: music loops are streamed, never decoded (§3.5). */
  lowMemory?: boolean;
}

/** A table entry with the engine's defaults filled in. */
export const soundDef = (e: SoundTableEntry): SoundDef => ({ ...SOUND_DEFAULTS, ...e });

/** The scopes a def loads with: its own and any further ones it lists (a track shared by regions). */
export const scopesOf = (d: Pick<SoundDef, 'scope' | 'scopes'>): readonly Scope[] => (d.scopes?.length ? [d.scope, ...d.scopes] : [d.scope]);

export const BUS_CAP: Record<BusId, number> = { music: 6, ambience: 14, sfx: 40, ui: 6, voice: 2 };
export const GROUP_CAP: Record<SfxGroup, number> = { player: 12, enemy: 14, boss: 8, world: 10 };
/** A one-shot waits this long for its file before it is dropped (§3.3). */
export const QUEUE_MS = 250;
/** Priorities at or above this are never rejected (player and boss hits, §3.5). */
export const NEVER_REJECT = 80;
const STEAL_FADE = 0.01;

/** A fire-and-forget or dropped voice: accepted, but there is nothing left to control. */
export function deadVoice(id: string, at: number): VoiceHandle {
  return {
    id, alive: false, startedAt: at,
    position: () => 0, stop: () => {}, setGain: () => {}, setRate: () => {}, setPosition: () => {},
    onEnded: (fn) => {
      try {
        fn();
      } catch {
        // Audio is optional.
      }
    },
  };
}

class Voice implements VoiceHandle {
  alive = true;
  startedAt = NaN;
  seq = 0;
  src: AudioBufferSourceNode | null = null;
  gain: GainNode | null = null;
  panner: PannerNode | null = null;
  hrtf = false;
  loopPts: { start: number; end: number } | null = null;
  offset = 0;
  /** A queued one-shot is dropped after this wall time. */
  deadline = Infinity;
  private readonly ended: (() => void)[] = [];
  private finished = false;

  constructor(
    private readonly engine: Engine,
    readonly def: SoundDef,
    readonly url: string,
    readonly alt: string | null,
    readonly loop: boolean,
    readonly priority: number,
    public rate: number,
    readonly baseGain: number,
    public userGain: number,
    public pos: Vec3Like | null,
    readonly opts: PlayOptions,
  ) {}

  get id(): string {
    return this.def.id;
  }

  get started(): boolean {
    return this.src !== null;
  }

  position(): number {
    if (!this.src || !this.alive) return 0;
    const el = Math.max(0, (this.engine.now() - this.startedAt) * this.rate) + this.offset;
    const lp = this.loopPts;
    if (this.loop && lp && el > lp.end) return lp.start + ((el - lp.start) % Math.max(0.001, lp.end - lp.start));
    const d = this.src.buffer?.duration ?? 0;
    return this.loop && d > 0 ? el % d : el;
  }

  stop(fade = STEAL_FADE): void {
    this.engine.stopVoice(this, fade);
  }

  setGain(linear: number, ramp = 0.05): void {
    this.userGain = linear;
    if (!this.gain || !this.alive) return;
    const t = this.engine.now();
    const g = this.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    if (ramp > 0) g.linearRampToValueAtTime(this.baseGain * linear, t + ramp);
    else g.setValueAtTime(this.baseGain * linear, t);
  }

  setRate(rate: number, ramp = 0): void {
    const base = this.rate / Math.max(1e-6, this.opts.rate ?? 1);
    this.rate = base * rate;
    if (!this.src || !this.alive) return;
    const t = this.engine.now();
    const p = this.src.playbackRate;
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    if (ramp > 0) p.linearRampToValueAtTime(this.rate, t + ramp);
    else p.setValueAtTime(this.rate, t);
  }

  setPosition(p: Vec3Like): void {
    this.pos = { x: p.x, y: p.y, z: p.z };
    if (this.panner && this.alive) place(this.panner, p, this.engine.now());
  }

  onEnded(fn: () => void): void {
    if (this.finished) {
      try {
        fn();
      } catch {
        // Audio is optional.
      }
    } else this.ended.push(fn);
  }

  /** Mark ended once and tell whoever asked. */
  finish(): void {
    this.alive = false;
    if (this.finished) return;
    this.finished = true;
    for (const fn of this.ended.splice(0)) {
      try {
        fn();
      } catch {
        // Audio is optional.
      }
    }
  }
}

/** A stream() handle: the media elements are made once the graph exists and the context runs. */
class LazyStream implements StreamHandle {
  s: Stream | null = null;
  dead = false;
  gain = 1;
  constructor(readonly id: string, readonly def: SoundDef, readonly url: string, readonly o: { gain?: number; fadeIn?: number; xfade?: number; pos?: Vec3Like }) {
    this.gain = o.gain ?? 1;
  }

  get alive(): boolean {
    return !this.dead && (this.s ? this.s.alive : true);
  }

  setGain(linear: number, ramp?: number): void {
    this.gain = linear;
    this.s?.setGain(linear, ramp);
  }

  stop(fade?: number): void {
    if (this.s) this.s.stop(fade);
    else this.dead = true;
  }
}

export class Engine implements SoundEngine {
  private readonly defs = new Map<string, SoundDef>();
  private readonly voices: Voice[] = [];
  private readonly queued: Voice[] = [];
  private readonly streams: LazyStream[] = [];
  private readonly lastAt = new Map<string, number>();
  private readonly bags = new Map<string, { bag: number[]; last: number }>();
  private readonly scopeIds = new Map<Scope, string[]>();
  private readonly loaded = new Map<Scope, number | null>();
  private readonly urlId = new Map<string, string>();
  private readonly noted = new Set<string>();
  private readonly loader: Loader;
  private readonly random: () => number;
  private readonly wall: () => number;
  private seq = 0;
  private dropped = 0;
  private voiceHold: (() => void) | null = null;
  /** Music loops are streamed, not decoded (a low-memory device, §3.5). Set once. */
  readonly streamMusic: boolean;

  constructor(
    readonly mixer: EngineMixer,
    private readonly legacy: LegacyPlayer,
    private readonly deps: EngineDeps,
    table: readonly SoundTableEntry[] = SOUND_DEFS,
  ) {
    for (const e of table) {
      const d = soundDef(e);
      this.defs.set(d.id, d);
      for (const s of scopesOf(d)) {
        const list = this.scopeIds.get(s) ?? [];
        list.push(d.id);
        this.scopeIds.set(s, list);
      }
    }
    this.random = deps.random ?? Math.random;
    this.wall = deps.wallMs ?? (() => performance.now());
    this.streamMusic = !!deps.lowMemory;
    this.loader = new Loader({ fetch: deps.fetch, ctx: () => (mixer.attached ? mixer.ctx : undefined) });
    this.loader.pinned = (url) => this.voices.some((v) => v.alive && (v.url === url || v.alt === url));
    mixer.onLockChange((locked) => {
      for (const s of this.streams) s.s?.hold(locked);
    });
  }

  def(id: string): Readonly<SoundDef> | undefined {
    return this.defs.get(id);
  }

  now(): number {
    try {
      return (this.mixer.ctx as AudioContext | undefined)?.currentTime ?? 0;
    } catch {
      return 0;
    }
  }

  /** App.startLateLoads has run (the first play frame): queued non-boot fetches may start. */
  allowLateLoads(): void {
    this.loader.allowLateLoads();
  }

  play(id: string, o: PlayOptions = {}): VoiceHandle | null {
    try {
      const d = this.defs.get(id);
      if (!d) return null;
      const wall = this.wall();
      if (d.minGapMs > 0) {
        const last = this.lastAt.get(id);
        if (last !== undefined && wall - last < d.minGapMs) return this.drop(id);
      }
      this.lastAt.set(id, wall);
      if (d.dir === 'legacy') return this.legacy.play(id, o.rate, o.gain, o.pos) ? deadVoice(id, this.now()) : null;
      const loop = o.loop ?? d.loop;
      if (!hasFiles(d)) return this.fallback(d, o, loop);
      if (!this.mixer.attached && !loop) return this.fallback(d, o, loop);
      const pos = o.pos ?? (o.follow ? o.follow() : null) ?? null;
      if (d.spatial && pos && !loop && !o.follow && distance(pos, this.mixer.listener.pos) > maxOf(d) * CULL) return this.drop(id);
      if (this.mixer.attached && this.mixer.locked && !loop) return this.drop(id);
      const variant = this.pickVariant(d, o.variant);
      const [url, alt] = urlsOf(this.deps.base, d, variant, this.deps.formats);
      this.urlId.set(url, id);
      if (this.loader.failed(url)) return this.fallback(d, o, loop);
      const v = this.makeVoice(d, o, url, alt, loop, pos);
      const buf = this.mixer.attached ? this.loader.get(url) : null;
      if (buf) return this.start(v, buf) ? v : this.reject(v);
      this.request(d, url, alt);
      if (!loop && d.fallback) return this.fallback(d, o, loop);
      if (!loop) v.deadline = wall + QUEUE_MS;
      this.queued.push(v);
      return v;
    } catch (err) {
      if (import.meta.env.DEV) console.warn('[audio] play', id, err);
      return null;
    }
  }

  private makeVoice(d: SoundDef, o: PlayOptions, url: string, alt: string | null, loop: boolean, pos: Vec3Like | null): Voice {
    const u = (): number => this.random() * 2 - 1;
    const rate = (o.rate ?? 1) * (1 + u() * d.pitchJitter);
    const gain = Math.pow(10, (d.gainDb + u() * d.gainJitterDb) / 20);
    return new Voice(this, d, url, alt, loop, o.priority ?? d.priority, rate, gain, o.gain ?? 1, pos, o);
  }

  private drop(id: string): VoiceHandle {
    this.dropped++;
    return deadVoice(id, this.now());
  }

  private reject(v: Voice): VoiceHandle | null {
    v.finish();
    if (v.priority >= NEVER_REJECT) return this.drop(v.id);
    this.dropped++;
    return null;
  }

  /** Play the def's legacy fallback (one-shots only: Howler cannot loop it here). Always accepted. */
  private fallback(d: SoundDef, o: PlayOptions, loop: boolean): VoiceHandle {
    const f = d.fallback;
    if (f && !loop) this.legacy.play(f.legacy, (f.rate ?? 1) * (o.rate ?? 1), (f.gain ?? 1) * (o.gain ?? 1), o.pos);
    else if (!f && import.meta.env.DEV && !this.noted.has(d.id)) {
      this.noted.add(d.id);
      console.debug(`[audio] ${d.id}: no file yet and no fallback`);
    }
    return deadVoice(d.id, this.now());
  }

  /** Shuffle-bag variants (1-based) with no immediate repeat; a fixed index or a `sets` key narrows it. */
  private pickVariant(d: SoundDef, want: number | string | undefined): number {
    const n = Math.max(1, d.variants);
    if (typeof want === 'number') return Math.min(n, Math.max(1, Math.round(want)));
    const set = typeof want === 'string' ? d.sets?.[want] : undefined;
    const choices = set?.length ? set.filter((i) => i >= 1 && i <= n) : null;
    const pool = choices?.length ? choices : Array.from({ length: n }, (_, i) => i + 1);
    if (pool.length === 1) return pool[0];
    const key = choices?.length ? `${d.id}:${want}` : d.id;
    let b = this.bags.get(key);
    if (!b) {
      b = { bag: [], last: 0 };
      this.bags.set(key, b);
    }
    if (!b.bag.length) {
      b.bag = [...pool];
      for (let i = b.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [b.bag[i], b.bag[j]] = [b.bag[j], b.bag[i]];
      }
      // The bag is drawn from its end: never start a bag with the last one drawn.
      if (b.bag[b.bag.length - 1] === b.last) [b.bag[0], b.bag[b.bag.length - 1]] = [b.bag[b.bag.length - 1], b.bag[0]];
    }
    const pick = b.bag.pop()!;
    b.last = pick;
    return pick;
  }

  /** Room for a voice: steal per id, then per group and bus (oldest with priority ≤ its own). */
  private admit(d: SoundDef, priority: number): boolean {
    const same = this.voices.filter((v) => v.def.id === d.id);
    if (same.length >= d.maxInstances) this.steal(same[0]);
    if (d.bus === 'sfx' && d.group) {
      const g = this.voices.filter((v) => v.def.bus === 'sfx' && v.def.group === d.group);
      if (g.length >= GROUP_CAP[d.group] && !this.stealFrom(g, priority)) return false;
    }
    const b = this.voices.filter((v) => v.def.bus === d.bus);
    if (b.length >= BUS_CAP[d.bus] && !this.stealFrom(b, priority)) return false;
    return true;
  }

  private stealFrom(list: Voice[], priority: number): boolean {
    const victim = list.find((v) => v.priority <= priority);
    if (!victim) return false;
    this.steal(victim);
    return true;
  }

  private steal(v: Voice): void {
    this.dropped++;
    this.stopVoice(v, STEAL_FADE);
  }

  /** Start a voice on its buffer; false when the limits rejected it. */
  private start(v: Voice, buf: AudioBuffer): boolean {
    const d = v.def;
    if (!this.admit(d, v.priority)) return false;
    const ctx = this.mixer.ctx;
    const t = ctx.currentTime;
    const o = v.opts;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = v.loop;
    const lp = v.loop ? loopOf(d, extOf(v.url)) : null;
    if (lp && lp.end > lp.start) {
      src.loopStart = lp.start;
      src.loopEnd = Math.min(lp.end, buf.duration);
      v.loopPts = { start: lp.start, end: Math.min(lp.end, buf.duration) };
    }
    src.playbackRate.value = v.rate;
    const g = ctx.createGain();
    const at = Math.max(t, o.at ?? t);
    const level = v.baseGain * v.userGain;
    if (o.fadeIn && o.fadeIn > 0) {
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(level, at + o.fadeIn);
    } else g.gain.value = level;
    src.connect(g);
    let tail: AudioNode = g;
    if (d.spatial && v.pos) {
      const hrtfs = this.voices.filter((x) => x.hrtf).length;
      const model = modelOf(d, distance(v.pos, this.mixer.listener.pos), hrtfs);
      v.panner = makePanner(ctx, d, v.pos, model);
      v.hrtf = model === 'HRTF';
      g.connect(v.panner);
      tail = v.panner;
    }
    tail.connect(this.mixer.input(d.bus, d.group));
    src.onended = () => this.ended(v);
    v.offset = o.offset ?? v.loopPts?.start ?? 0;
    src.start(at, v.offset);
    v.src = src;
    v.gain = g;
    v.startedAt = at;
    v.seq = ++this.seq;
    this.voices.push(v);
    if (d.ducksMusic !== undefined) this.mixer.duck('music', d.ducksMusic, 0.25, 0.03, 0.3);
    if (d.bus === 'voice') this.syncVoiceHold();
    return true;
  }

  /** Stop a voice: fade (never a click), then stop; it frees its slot at once. */
  stopVoice(v: Voice, fade: number): void {
    if (!v.alive) return;
    const qi = this.queued.indexOf(v);
    if (qi >= 0) this.queued.splice(qi, 1);
    const i = this.voices.indexOf(v);
    if (i >= 0) this.voices.splice(i, 1);
    if (v.src && v.gain) {
      try {
        const t = this.now();
        const f = Math.max(0.005, fade);
        const g = v.gain.gain;
        g.cancelScheduledValues(t);
        g.setValueAtTime(g.value, t);
        g.linearRampToValueAtTime(0, t + f);
        v.src.stop(t + f + 0.005);
      } catch {
        // Already stopped.
      }
    }
    v.finish();
    if (v.def.bus === 'voice') this.syncVoiceHold();
  }

  private ended(v: Voice): void {
    const i = this.voices.indexOf(v);
    if (i >= 0) this.voices.splice(i, 1);
    try {
      v.src?.disconnect();
      v.gain?.disconnect();
      v.panner?.disconnect();
    } catch {
      // Audio is optional.
    }
    v.finish();
    if (v.def.bus === 'voice') this.syncVoiceHold();
  }

  /** §3.4: music ducks 6 dB while any voice-bus line plays. */
  private syncVoiceHold(): void {
    const any = this.voices.some((v) => v.def.bus === 'voice');
    if (any && !this.voiceHold) this.voiceHold = this.mixer.hold('voice', 'music', -6);
    else if (!any && this.voiceHold) {
      this.voiceHold();
      this.voiceHold = null;
    }
  }

  stream(id: string, o: { gain?: number; fadeIn?: number; xfade?: number; pos?: Vec3Like } = {}): StreamHandle | null {
    try {
      const d = this.defs.get(id);
      if (!d || d.dir === 'legacy' || !hasFiles(d) || !this.deps.media) return null;
      const [url] = urlsOf(this.deps.base, d, 1, this.deps.formats);
      const h = new LazyStream(id, d, url, o);
      this.streams.push(h);
      this.tickStream(h);
      return h;
    } catch {
      return null;
    }
  }

  private tickStream(h: LazyStream): void {
    if (h.dead) return;
    if (!h.s) {
      if (!this.mixer.attached || this.mixer.locked) return;
      const ctx = this.mixer.ctx;
      const d = h.def;
      let out = this.mixer.input(d.bus, d.group);
      if (h.o.pos && d.spatial) {
        const p = makePanner(ctx, d, h.o.pos, 'equalpower');
        p.connect(out);
        out = p;
      }
      const base = Math.pow(10, d.gainDb / 20);
      h.s = new Stream(h.id, { ctx, media: this.deps.media!, out }, h.url, base, h.o.xfade ?? 2, h.o.fadeIn ?? 0);
      if (h.gain !== 1) h.s.setGain(h.gain, 0);
      h.s.start();
    }
    h.s.tick();
  }

  /**
   * Once per rendered frame (SoundRuntime): queued voices start or drop, moving voices follow, streams
   * crossfade, released scopes drop their buffers, and decodes start once there is a context.
   */
  update(): void {
    this.loader.pump();
    const wall = this.wall();
    for (const v of [...this.queued]) {
      if (!v.alive) continue;
      if (this.loader.failed(v.url)) {
        this.queued.splice(this.queued.indexOf(v), 1);
        if (!v.loop && v.def.fallback) this.fallback(v.def, v.opts, false);
        v.finish();
        continue;
      }
      const buf = this.mixer.attached ? this.loader.get(v.url) : null;
      if (buf && (v.loop || !this.mixer.locked)) {
        this.queued.splice(this.queued.indexOf(v), 1);
        if (v.opts.follow) {
          const p = v.opts.follow();
          if (!p) {
            v.finish();
            continue;
          }
          v.pos = p;
        }
        if (!this.start(v, buf)) {
          this.dropped++;
          v.finish();
        }
      } else if (wall > v.deadline) {
        this.queued.splice(this.queued.indexOf(v), 1);
        this.dropped++;
        v.finish();
      }
    }
    const t = this.now();
    for (const v of [...this.voices]) {
      const f = v.opts.follow;
      if (!f || !v.panner) continue;
      try {
        const p = f();
        if (!p) v.stop(0.05);
        else {
          v.pos = p;
          place(v.panner, p, t);
        }
      } catch {
        v.stop(0.05);
      }
    }
    for (const s of [...this.streams]) {
      this.tickStream(s);
      if (!s.alive) this.streams.splice(this.streams.indexOf(s), 1);
    }
    for (const [scope, at] of [...this.loaded]) {
      if (at === null || wall < at) continue;
      this.loaded.delete(scope);
      this.unload(scope);
    }
  }

  private request(d: SoundDef, url: string, alt: string | null): Promise<AudioBuffer | null> {
    const urgent = scopesOf(d).includes('boot');
    return this.loader.request(url, alt, { urgent, music: d.bus === 'music' && d.loop });
  }

  /** Load every variant of an id (legacy ids warm Howler). Never rejects. */
  private loadId(id: string): Promise<void> {
    const d = this.defs.get(id);
    if (!d) return Promise.resolve();
    if (d.dir === 'legacy') {
      this.legacy.preload([id]);
      return Promise.resolve();
    }
    if (!hasFiles(d)) return Promise.resolve();
    // Streamed music is never decoded.
    if (this.streamMusic && d.bus === 'music' && d.loop) return Promise.resolve();
    const all: Promise<unknown>[] = [];
    for (let i = 1; i <= Math.max(1, d.variants); i++) {
      const [url, alt] = urlsOf(this.deps.base, d, i, this.deps.formats);
      this.urlId.set(url, id);
      all.push(this.request(d, url, alt));
    }
    return Promise.all(all).then(() => {});
  }

  loadScope(scope: Scope): Promise<void> {
    try {
      this.loaded.set(scope, null);
      const ids = (this.scopeIds.get(scope) ?? []).filter((id) => this.defs.get(id)?.dir !== 'legacy');
      return Promise.all(ids.map((id) => this.loadId(id))).then(() => {}, () => {});
    } catch {
      return Promise.resolve();
    }
  }

  releaseScope(scope: Scope, grace = 30): void {
    if (!this.loaded.has(scope)) return;
    this.loaded.set(scope, this.wall() + Math.max(0, grace) * 1000);
  }

  /** The scopes loaded now (a release still in its grace counts). */
  loadedScopes(): Scope[] {
    return [...this.loaded.keys()];
  }

  private unload(scope: Scope): void {
    for (const id of this.scopeIds.get(scope) ?? []) {
      const d = this.defs.get(id);
      if (!d || d.dir === 'legacy') continue;
      if (scopesOf(d).some((s) => this.loaded.has(s))) continue;
      if (this.voices.some((v) => v.def.id === id) || this.queued.some((v) => v.def.id === id)) continue;
      for (let i = 1; i <= Math.max(1, d.variants); i++) this.loader.drop(urlsOf(this.deps.base, d, i, this.deps.formats)[0]);
    }
  }

  preload(ids: readonly string[]): Promise<void> {
    try {
      return Promise.all(ids.map((id) => this.loadId(id))).then(() => {}, () => {});
    } catch {
      return Promise.resolve();
    }
  }

  ready(id: string): boolean {
    const d = this.defs.get(id);
    if (!d) return false;
    if (d.dir === 'legacy') return true;
    if (!hasFiles(d) || !this.mixer.attached) return false;
    for (let i = 1; i <= Math.max(1, d.variants); i++) if (!this.loader.get(urlsOf(this.deps.base, d, i, this.deps.formats)[0])) return false;
    return true;
  }

  stopAll(filter: { bus?: BusId; group?: SfxGroup } = {}, fade = 0.05): void {
    const hit = (d: SoundDef): boolean => (!filter.bus || d.bus === filter.bus) && (!filter.group || d.group === filter.group);
    for (const v of [...this.voices, ...this.queued]) if (hit(v.def)) this.stopVoice(v, fade);
    for (const s of this.streams) if (hit(s.def)) s.stop(fade);
  }

  stats(): EngineStats {
    const voices = Object.fromEntries(BUSES.map((b) => [b, 0])) as Record<BusId, number>;
    for (const v of this.voices) voices[v.def.bus]++;
    for (const s of this.streams) if (s.alive) voices[s.def.bus]++;
    const music = this.loader.decodedMusic().map((u) => this.urlId.get(u) ?? u);
    return { voices, hrtf: this.voices.filter((v) => v.hrtf).length, decodedMusic: music, pending: this.loader.pending + this.queued.length, dropped: this.dropped };
  }
}
