import type {
  BusId, EngineStats, Mixer, PlayOptions, Scope, SfxGroup, SoundDef, SoundEngine, StreamHandle, Vec3Like, VoiceHandle,
} from '../api';
import { BUSES, SFX_GROUPS } from '../api';
import { SOUND_DEFAULTS, SOUND_DEFS, type SoundTableEntry } from '../generated/soundTable';
import { extOf, hasFiles, loopOf, urlsOf, type Formats } from './format';
import { Loader } from './loader';
import { dbToGain, ramp } from './Mixer';
import { CULL, countHrtf, distance, makePanner, maxOf, modelOf, place, rebalanceHrtf } from './spatial';
import { Stream, type MediaLike } from './stream';

/**
 * The sound engine (docs/audio/SOUND_ARCHITECTURE.md §3.5, AUDIO_SPEC §9): manifest lookup, play with
 * round-robin variants and pitch and gain jitter, voice limits with priority stealing, spatial voices,
 * streamed loops, scopes and the loader.
 *
 * - A `dir: 'legacy'` one-shot plays through AudioManager (Howler), as it always has. A legacy loop
 *   (`musicBattle`) is decoded and played here, on its bus, with its gainDb.
 * - An id without files yet (status planned, pending or synth), a file that failed to load, or any
 *   one-shot while the mixer has no graph (no context yet, or no Web Audio) plays its
 *   `fallback.legacy` through Howler, or nothing; either way it is accepted. A loop with no file is
 *   silent, unless its fallback says `loop`: then the legacy file loops here instead. Nothing throws
 *   or logs an error for a missing file.
 * - A one-shot whose file is still loading plays its fallback now (it has one) or waits up to 250 ms.
 *   A loop waits until its file is decoded and the graph exists.
 * - Voices (§9): one-shots of an id closer than `minGapMs` (default 25) are dropped; `admit` picks its
 *   victims (per id, per sfx group, per bus, then the global cap of 32) and stops them, with a 15 ms
 *   fade, only once the new voice is accepted. Victims are the lowest priority (≤ the new one's), then
 *   the oldest; music is never stolen for the global cap. Counters per bus, group and id: no per-play
 *   filtering, and the per-frame loops walk backwards without copying.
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
  /** The global voice cap (default VOICE_CAP). */
  maxVoices?: number;
}

/** The repeat gap a def without its own `minGapMs` gets (AUDIO_SPEC §9). One-shots only. */
export const MIN_GAP_MS = 25;

/** A table entry with the engine's defaults filled in. */
export const soundDef = (e: SoundTableEntry): SoundDef => ({ ...SOUND_DEFAULTS, minGapMs: MIN_GAP_MS, ...e });

/** The scopes a def loads with: its own and any further ones it lists (a track shared by regions). */
export const scopesOf = (d: Pick<SoundDef, 'scope' | 'scopes'>): readonly Scope[] => (d.scopes?.length ? [d.scope, ...d.scopes] : [d.scope]);

/** Played by Howler (AudioManager): a legacy one-shot. */
const howled = (d: SoundDef): boolean => d.dir === 'legacy' && !d.loop;

export const BUS_CAP: Record<BusId, number> = { music: 6, ambience: 14, sfx: 40, ui: 6, voice: 2 };
export const GROUP_CAP: Record<SfxGroup, number> = { player: 12, enemy: 14, boss: 8, world: 10 };
/** Voices at once, all buses (AUDIO_SPEC §9: 32 on desktop). Streams are not counted. */
export const VOICE_CAP = 32;
/** A one-shot waits this long for its file before it is dropped (§3.3). */
export const QUEUE_MS = 250;
/** Priorities at or above this are never rejected (player and boss hits, §3.5). */
export const NEVER_REJECT = 80;
/** A stolen voice fades out over this (AUDIO_SPEC §9). */
export const STEAL_FADE = 0.015;
/** Spare gain nodes kept for reuse. */
const POOL = 32;

/** Run a caller's callback; its error stays its own (audio is optional). */
function call(fn: () => void): void {
  try {
    fn();
  } catch {
    // Audio is optional.
  }
}

const noop = (): void => {};

/** A fire-and-forget or dropped voice: accepted, but there is nothing left to control. */
export function deadVoice(id: string, at: number): VoiceHandle {
  return { id, alive: false, startedAt: at, position: () => 0, stop: noop, setGain: noop, setRate: noop, setPosition: noop, onEnded: call };
}

class Voice implements VoiceHandle {
  alive = true;
  startedAt = NaN;
  src: AudioBufferSourceNode | null = null;
  gain: GainNode | null = null;
  panner: PannerNode | null = null;
  hrtf = false;
  loopPts: { start: number; end: number } | null = null;
  /** The pitch jitter (× a loop fallback's rate): the playback rate is jit × the asked rate. */
  jit = 1;
  rate = 1;
  /** gainDb with its jitter (× a fallback's gain): the level is baseGain × userGain (setGain's scale). */
  baseGain = 1;
  userGain = 1;
  /** Buffer position `p0` (s) at ctx time `t0`: position() runs on from there at `rate`. */
  t0 = 0;
  p0 = 0;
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
    readonly opts: PlayOptions,
    public pos: Vec3Like | null,
  ) {}

  get id(): string {
    return this.def.id;
  }

  /**
   * Seconds into the sound. A music loop counts from its loop start (the encoder lead-in excluded),
   * wrapped to its loop length, so it lines up with the bar grid; other loops wrap to the buffer.
   */
  position(): number {
    if (!this.src || !this.alive) return 0;
    let p = this.p0 + Math.max(0, this.engine.now() - this.t0) * this.rate;
    const lp = this.loopPts;
    if (lp) return Math.max(0, p - lp.start) % (lp.end - lp.start);
    const d = this.src.buffer?.duration ?? 0;
    if (this.loop && d > 0) p %= d;
    return p;
  }

  stop(fade = STEAL_FADE): void {
    this.engine.stopVoice(this, fade);
  }

  /** Linear, on the same scale as PlayOptions.gain (× the def's gainDb). Keeps a fade-in not yet begun. */
  setGain(linear: number, time = 0.05): void {
    this.userGain = linear;
    if (this.gain && this.alive) this.level(time);
  }

  /**
   * Put the gain node at baseGain × userGain: before (or at) the start time, from `startedAt` with the
   * play's fade-in, if any; after it, ramped from now over `time`.
   */
  level(time: number): void {
    const g = this.gain!.gain;
    const v = this.baseGain * this.userGain;
    const now = this.engine.now();
    const at = this.startedAt;
    const fade = this.opts.fadeIn ?? 0;
    if (now > at) return ramp(g, v, now, time);
    g.cancelScheduledValues(now);
    g.setValueAtTime(fade > 0 ? 0 : v, at);
    if (fade > 0) g.linearRampToValueAtTime(v, at + fade);
  }

  setRate(rate: number, time = 0): void {
    const was = this.rate;
    this.rate = this.jit * rate;
    if (!this.src || !this.alive) return;
    const now = this.engine.now();
    // Re-anchor position() halfway through the ramp, so it is exact once the ramp is done.
    const t = Math.max(now, this.t0);
    this.p0 += (t - this.t0 + time / 2) * was;
    this.t0 = t + time / 2;
    ramp(this.src.playbackRate, this.rate, now, time);
  }

  setPosition(p: Vec3Like): void {
    this.pos = { x: p.x, y: p.y, z: p.z };
    if (this.panner && this.alive) place(this.panner, p, this.engine.now());
  }

  onEnded(fn: () => void): void {
    if (this.finished) call(fn);
    else this.ended.push(fn);
  }

  /** Mark ended once and tell whoever asked. */
  finish(): void {
    this.alive = false;
    if (this.finished) return;
    this.finished = true;
    this.ended.splice(0).forEach(call);
  }
}

/** A stream() handle: the media elements are made once the graph exists and the context runs. */
class LazyStream implements StreamHandle {
  s: Stream | null = null;
  dead = false;
  gain: number;
  constructor(readonly id: string, readonly def: SoundDef, readonly url: string, readonly o: { gain?: number; fadeIn?: number; xfade?: number; pos?: Vec3Like }) {
    this.gain = o.gain ?? 1;
  }

  get alive(): boolean {
    return !this.dead && (this.s ? this.s.alive : true);
  }

  setGain(linear: number, time?: number): void {
    this.gain = linear;
    this.s?.setGain(linear, time);
  }

  stop(fade?: number): void {
    if (this.s) this.s.stop(fade);
    else this.dead = true;
  }
}

const NONE: Voice[] = [];

export class Engine implements SoundEngine {
  private readonly defs = new Map<string, SoundDef>();
  /** Playing voices, oldest first. */
  private readonly voices: Voice[] = [];
  private readonly queued: Voice[] = [];
  private readonly streams: LazyStream[] = [];
  private readonly lastAt = new Map<string, number>();
  private readonly bags = new Map<string, { bag: number[]; last: number }>();
  private readonly scopeIds = new Map<Scope, string[]>();
  private readonly loaded = new Map<Scope, number | null>();
  private readonly urlId = new Map<string, string>();
  private readonly noted = new Set<string>();
  /** Playing voices per bus, per sfx group and per id. */
  private readonly perBus = Object.fromEntries(BUSES.map((b) => [b, 0])) as Record<BusId, number>;
  private readonly perGroup = Object.fromEntries(SFX_GROUPS.map((g) => [g, 0])) as Record<SfxGroup, number>;
  private readonly perId = new Map<string, number>();
  /** admit()'s picks, stopped once the new voice has started. */
  private readonly victims: Voice[] = [];
  private readonly gains: GainNode[] = [];
  private readonly loader: Loader;
  private readonly random: () => number;
  private readonly wall: () => number;
  private readonly maxVoices: number;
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
    this.maxVoices = deps.maxVoices ?? VOICE_CAP;
    this.loader = new Loader({ fetch: deps.fetch, ctx: () => (mixer.attached ? mixer.ctx : undefined) });
    // A buffer a voice plays or waits for is never evicted.
    const uses = (l: Voice[], url: string): boolean => l.some((v) => v.url === url || v.alt === url);
    this.loader.pinned = (url) => uses(this.voices, url) || uses(this.queued, url);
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

  /**
   * The files a def plays, preferred format first: its own variant `i`, or (no files yet) the legacy
   * file of a fallback marked `loop`. Null when it has neither.
   */
  private files(d: SoundDef, i: number): [string, string] | null {
    const { base, formats } = this.deps;
    if (hasFiles(d)) return urlsOf(base, d, i, formats);
    const f = d.fallback;
    return f?.loop ? urlsOf(base, { id: f.legacy, variants: 1, dir: 'legacy' }, 1, formats) : null;
  }

  /** How many files a def loads (its variants, or the one loop fallback). */
  private count(d: SoundDef): number {
    return hasFiles(d) ? Math.max(1, d.variants) : 1;
  }

  play(id: string, o: PlayOptions = {}): VoiceHandle | null {
    try {
      const d = this.defs.get(id);
      if (!d) return null;
      const loop = o.loop ?? d.loop;
      if (!loop) {
        const wall = this.wall();
        const last = this.lastAt.get(id);
        if (last !== undefined && wall - last < d.minGapMs) return this.drop(id);
        this.lastAt.set(id, wall);
        if (d.dir === 'legacy') return this.legacy.play(id, o.rate, o.gain, o.pos) ? deadVoice(id, this.now()) : null;
        // One-shots need the graph and a running context (the fallback plays through Howler).
        if (!this.mixer.attached) return this.fallback(d, o, loop);
      }
      const own = hasFiles(d);
      if (!own && !(loop && d.fallback?.loop)) return this.fallback(d, o, loop);
      const pos = o.pos ?? o.follow?.() ?? null;
      if (d.spatial && pos && !loop && !o.follow && distance(pos, this.mixer.listener.pos) > maxOf(d, o.spatial) * CULL) return this.drop(id);
      if (!loop && this.mixer.locked) return this.drop(id);
      const [url, alt] = this.files(d, own ? this.pickVariant(d, o.variant) : 1)!;
      if (this.loader.failed(url)) return this.fallback(d, o, loop);
      const f = own ? undefined : d.fallback;
      const u = (): number => this.random() * 2 - 1;
      const v = new Voice(this, d, url, alt, loop, o.priority ?? d.priority, o, pos);
      v.jit = (1 + u() * d.pitchJitter) * (f?.rate ?? 1);
      v.rate = v.jit * (o.rate ?? 1);
      v.baseGain = dbToGain(d.gainDb + u() * d.gainJitterDb) * (f?.gain ?? 1);
      v.userGain = o.gain ?? 1;
      const buf = this.mixer.attached ? this.loader.get(url) : null;
      if (buf) return this.start(v, buf) ? v : this.reject(v);
      this.request(d, url, alt);
      if (!loop && d.fallback) return this.fallback(d, o, loop);
      if (!loop) v.deadline = this.wall() + QUEUE_MS;
      this.queued.push(v);
      return v;
    } catch (err) {
      if (import.meta.env.DEV) console.warn('[audio] play', id, err);
      return null;
    }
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

  /**
   * Round-robin variants (1-based) from a shuffle bag: each variant once per bag, never the same one
   * twice in a row (across bags too). A fixed index or a `sets` key (a surface) narrows it.
   */
  private pickVariant(d: SoundDef, want: number | string | undefined): number {
    const n = Math.max(1, d.variants);
    if (typeof want === 'number') return Math.min(n, Math.max(1, Math.round(want)));
    const set = typeof want === 'string' ? d.sets?.[want]?.filter((i) => i >= 1 && i <= n) : undefined;
    const pool = set?.length ? set : Array.from({ length: n }, (_, i) => i + 1);
    if (pool.length === 1) return pool[0];
    const key = set?.length ? `${d.id}:${want}` : d.id;
    let b = this.bags.get(key);
    if (!b) this.bags.set(key, (b = { bag: [], last: 0 }));
    if (!b.bag.length) {
      const bag = (b.bag = pool);
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      // The bag is drawn from its end: never start a bag with the last one drawn.
      if (bag[bag.length - 1] === b.last) [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    }
    return (b.last = b.bag.pop()!);
  }

  /** Is `v` in scope `k` of def `d`: 0 its id, 1 its sfx group, 2 its bus, 3 all (music is never a global victim). */
  private static within(v: Voice, k: number, d: SoundDef): boolean {
    const x = v.def;
    return k === 0 ? x.id === d.id : k === 1 ? x.bus === 'sfx' && x.group === d.group : k === 2 ? x.bus === d.bus : x.bus !== 'music';
  }

  /**
   * Room in scope `k` holding `n` voices against `cap`: true when there is room once the victims picked
   * so far go, or when one more victim (priority ≤ `pri`, lowest first, then oldest) was picked.
   */
  private room(k: number, n: number, cap: number, d: SoundDef, pri: number): boolean {
    const vs = this.victims;
    for (const x of vs) if (k === 3 || Engine.within(x, k, d)) n--;
    if (n < cap) return true;
    let best: Voice | null = null;
    for (const v of this.voices) if (v.priority <= pri && (!best || v.priority < best.priority) && Engine.within(v, k, d) && !vs.includes(v)) best = v;
    if (best) vs.push(best);
    return !!best;
  }

  /** Room for a voice: per id (any priority), per sfx group, per bus, then the global cap. Picks only. */
  private admit(d: SoundDef, pri: number): boolean {
    this.victims.length = 0;
    const g = d.bus === 'sfx' ? d.group : undefined;
    return this.room(0, this.perId.get(d.id) ?? 0, d.maxInstances, d, Infinity)
      && (!g || this.room(1, this.perGroup[g], GROUP_CAP[g], d, pri))
      && this.room(2, this.perBus[d.bus], BUS_CAP[d.bus], d, pri)
      && this.room(3, this.voices.length, this.maxVoices, d, pri);
  }

  /** Count a voice in (1) or out (-1) of the per-bus, per-group and per-id counters. */
  private tally(v: Voice, n: 1 | -1): void {
    const d = v.def;
    this.perBus[d.bus] += n;
    if (d.bus === 'sfx' && d.group) this.perGroup[d.group] += n;
    this.perId.set(d.id, (this.perId.get(d.id) ?? 0) + n);
    if (d.bus === 'voice') this.syncVoiceHold();
  }

  /** Take a voice off the playing list (once). */
  private unlist(v: Voice): void {
    const i = this.voices.indexOf(v);
    if (i < 0) return;
    this.voices.splice(i, 1);
    this.tally(v, -1);
  }

  /** Start a voice on its buffer; false when the limits rejected it. */
  private start(v: Voice, buf: AudioBuffer): boolean {
    const d = v.def;
    if (!this.admit(d, v.priority)) return false;
    const victims = this.victims.length ? this.victims.splice(0) : NONE;
    const ctx = this.mixer.ctx;
    const t = ctx.currentTime;
    const o = v.opts;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = v.loop;
    const lp = v.loop ? loopOf(d, extOf(this.loader.actual(v.url)), buf.duration) : null;
    if (lp) {
      src.loopStart = lp.start;
      src.loopEnd = lp.end;
      v.loopPts = lp;
    }
    src.playbackRate.value = v.rate;
    let g = this.gains.pop();
    if (g?.context !== ctx) g = ctx.createGain();
    v.gain = g;
    v.startedAt = v.t0 = Math.max(t, o.at ?? t);
    v.level(0);
    src.connect(g);
    let tail: AudioNode = g;
    if (d.spatial && v.pos) {
      const model = modelOf(d, distance(v.pos, this.mixer.listener.pos), countHrtf(this.voices));
      tail = v.panner = makePanner(ctx, d, v.pos, model, o.spatial);
      v.hrtf = model === 'HRTF';
      g.connect(tail);
    }
    tail.connect(this.mixer.input(d.bus, d.group));
    src.onended = () => this.ended(v);
    // An offset into a music loop counts from its loop start, modulo its length (§9: boss p1 → p2).
    const off = o.offset ?? 0;
    v.p0 = lp ? lp.start + (off % (lp.end - lp.start)) : off;
    src.start(v.t0, v.p0);
    v.src = src;
    // Accepted: only now do the victims go.
    for (const x of victims) {
      this.dropped++;
      this.stopVoice(x, STEAL_FADE);
    }
    this.voices.push(v);
    this.tally(v, 1);
    if (d.ducksMusic !== undefined) this.mixer.duck('music', d.ducksMusic, 0.25, 0.03, 0.3, 'impact');
    return true;
  }

  /** Stop a voice: fade (never a click), then stop; it frees its slot at once. */
  stopVoice(v: Voice, fade: number): void {
    if (!v.alive) return;
    const qi = this.queued.indexOf(v);
    if (qi >= 0) this.queued.splice(qi, 1);
    this.unlist(v);
    if (v.src && v.gain) {
      try {
        const t = this.now();
        const f = Math.max(0.005, fade);
        ramp(v.gain.gain, 0, t, f);
        v.src.stop(t + f + 0.005);
      } catch {
        // Already stopped.
      }
    }
    v.finish();
  }

  /** The source played out (or its stop came): free the nodes and keep the gain for reuse. */
  private ended(v: Voice): void {
    this.unlist(v);
    try {
      v.src?.disconnect();
      v.panner?.disconnect();
      const g = v.gain;
      if (g) {
        g.disconnect();
        if (this.gains.length < POOL) this.gains.push(g);
      }
    } catch {
      // Audio is optional.
    }
    v.src = v.gain = v.panner = null;
    v.finish();
  }

  /** §3.4: music ducks 6 dB while any voice-bus line plays. */
  private syncVoiceHold(): void {
    const any = this.perBus.voice > 0;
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
      const h = new LazyStream(id, d, this.files(d, 1)![0], o);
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
      h.s = new Stream(h.id, { ctx, media: this.deps.media!, out }, h.url, dbToGain(d.gainDb), h.o.xfade ?? 2, h.o.fadeIn ?? 0);
      if (h.gain !== 1) h.s.setGain(h.gain, 0);
      h.s.start();
    }
    h.s.tick();
  }

  /**
   * Once per rendered frame (SoundRuntime): queued voices start or drop, moving voices follow, HRTF
   * slots are re-dealt, streams crossfade, released scopes drop their buffers, and decodes start once
   * there is a context. Every list is walked backwards in place (a voice may leave it on the way).
   */
  update(): void {
    this.loader.pump();
    const wall = this.wall();
    const q = this.queued;
    for (let i = q.length; i-- > 0;) {
      const v = q[i];
      if (!v) continue;
      const failed = this.loader.failed(v.url);
      const buf = !failed && this.mixer.attached ? this.loader.get(v.url) : null;
      const go = !!buf && (v.loop || !this.mixer.locked);
      if (!go && !failed && wall <= v.deadline) continue;
      q.splice(q.indexOf(v), 1);
      if (go && buf) {
        const p = v.opts.follow?.();
        if (p !== null) {
          if (p) v.pos = p;
          if (this.start(v, buf)) continue;
          this.dropped++;
        }
      } else if (failed) {
        if (!v.loop && v.def.fallback) this.fallback(v.def, v.opts, false);
      } else this.dropped++;
      v.finish();
    }
    const t = this.now();
    for (let i = this.voices.length; i-- > 0;) {
      const v = this.voices[i];
      const f = v?.opts.follow;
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
    if (this.voices.length) rebalanceHrtf(this.voices, this.mixer.listener.pos);
    for (let i = this.streams.length; i-- > 0;) {
      const s = this.streams[i];
      this.tickStream(s);
      if (!s.alive) this.streams.splice(i, 1);
    }
    for (const [scope, at] of this.loaded) {
      if (at === null || wall < at) continue;
      this.loaded.delete(scope);
      this.unload(scope);
    }
  }

  private request(d: SoundDef, url: string, alt: string | null): Promise<AudioBuffer | null> {
    this.urlId.set(url, d.id);
    return this.loader.request(url, alt, { urgent: scopesOf(d).includes('boot'), music: d.bus === 'music' && d.loop });
  }

  /** Load every file of an id (legacy one-shots warm Howler). Never rejects. */
  private loadId(id: string): Promise<void> {
    const d = this.defs.get(id);
    if (!d) return Promise.resolve();
    if (howled(d)) {
      this.legacy.preload([id]);
      return Promise.resolve();
    }
    // Streamed music is never decoded (the legacy loop always is), nor are beds: a non-spatial
    // ambience loop is always stream()ed (§3.5: ~20 MB each decoded). Spatial emitters still decode.
    if ((this.streamMusic && d.bus === 'music' && d.loop && d.dir !== 'legacy') || (d.bus === 'ambience' && d.loop && !d.spatial)) return Promise.resolve();
    const all: Promise<unknown>[] = [];
    for (let i = 1; i <= this.count(d); i++) {
      const f = this.files(d, i);
      if (f) all.push(this.request(d, f[0], f[1]));
    }
    return Promise.all(all).then(() => {});
  }

  loadScope(scope: Scope): Promise<void> {
    try {
      this.loaded.set(scope, null);
      return Promise.all((this.scopeIds.get(scope) ?? []).map((id) => this.loadId(id))).then(() => {}, () => {});
    } catch {
      return Promise.resolve();
    }
  }

  releaseScope(scope: Scope, grace = 30): void {
    if (!this.loaded.has(scope)) return;
    this.loaded.set(scope, this.wall() + Math.max(0, grace) * 1000);
  }

  /** Drop the buffers of a released scope's ids that no loaded scope lists and nothing plays or waits for. */
  private unload(scope: Scope): void {
    for (const id of this.scopeIds.get(scope) ?? []) {
      const d = this.defs.get(id);
      if (!d || howled(d) || scopesOf(d).some((s) => this.loaded.has(s))) continue;
      if (this.perId.get(id) || this.queued.some((v) => v.def.id === id)) continue;
      for (let i = 1; i <= this.count(d); i++) {
        const f = this.files(d, i);
        if (f) this.loader.drop(f[0]);
      }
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
    if (howled(d)) return true;
    if (!this.mixer.attached) return false;
    for (let i = 1; i <= this.count(d); i++) {
      const f = this.files(d, i);
      if (!f || !this.loader.get(f[0])) return false;
    }
    return true;
  }

  /**
   * One loop of a decoded music id as it plays (AUDIO_SPEC §9: the bar grid's truth): loop end − loop
   * start, held to the decoded buffer. NaN when it is not decoded or has no loop points.
   */
  loopLength(id: string): number {
    const d = this.defs.get(id);
    const f = d ? this.files(d, 1) : null;
    const buf = f ? this.loader.get(f[0]) : null;
    const lp = buf ? loopOf(d!, extOf(this.loader.actual(f![0])), buf.duration) : null;
    return lp ? lp.end - lp.start : NaN;
  }

  stopAll(filter: { bus?: BusId; group?: SfxGroup } = {}, fade = 0.05): void {
    const hit = (d: SoundDef): boolean => (!filter.bus || d.bus === filter.bus) && (!filter.group || d.group === filter.group);
    for (const l of [this.voices, this.queued]) for (let i = l.length; i-- > 0;) if (l[i] && hit(l[i].def)) this.stopVoice(l[i], fade);
    for (const s of this.streams) if (hit(s.def)) s.stop(fade);
  }

  stats(): EngineStats {
    const voices = { ...this.perBus };
    for (const s of this.streams) if (s.alive) voices[s.def.bus]++;
    const music = this.loader.decodedMusic().map((u) => this.urlId.get(u) ?? u);
    return { voices, hrtf: countHrtf(this.voices), decodedMusic: music, pending: this.loader.pending + this.queued.length, dropped: this.dropped };
  }
}
