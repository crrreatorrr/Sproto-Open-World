import type { BusId, DuckTarget, Mixer, SfxGroup, Vec3Like } from '../api';
import { BUSES, SFX_GROUPS } from '../api';
import { poseListener } from './spatial';

/**
 * The mixer (docs/audio/SOUND_ARCHITECTURE.md §3.1, §3.4, §3.17; AUDIO_SPEC §9): five buses and four
 * sfx groups, each with a user gain and a duck gain, a low-pass stack on music, then master → mute →
 * visibility → limiter → destination. It lives in Howler's context and is built ("attached") only
 * once that context exists: never before a gesture or Play (§3.16). Until then, and wherever Web
 * Audio is missing, it records the sliders, mute and holds and ignores the rest.
 *
 * Howler's master gain is rerouted into the sfx bus's duck stage: the legacy Howls and the gun synth
 * apply their own volumes (AudioManager's `sfx`), then pass through the ducks, master, mute and the
 * limiter. Howler's own volume stays 1 once attached. Music (music/MusicDirector), stingers and beds
 * play through the engine, so they are on their own buses.
 *
 * Ducks are keyed requests per stage; the deepest active one wins (never multiplied, never
 * overwritten). Each request has its own attack (used when it deepens the stage) and release (used
 * when it ends and the stage comes back up). Ramps are setTargetAtTime with τ = time / 3. Who ducks
 * what, with AUDIO_SPEC §9's values where it has one:
 * - `impact` (engine, a def's `ducksMusic`): music by its dB, 30 ms attack, 250 ms hold, 300 ms release.
 * - `voice` (engine, any voice-bus line): music −6 dB held while it plays, 30 ms / 300 ms.
 * - Stinger: music −8 dB, 50 ms attack, held for the stinger, 500 ms release (§9).
 * - Final blow: music and ambience −30 dB, non-player sfx −12 dB; 10 ms attack, 220 ms hold, 300 ms
 *   release (§9). `all-but-player` covers music, ambience, voice and the enemy, boss and world groups.
 * - Pause: music −8 dB with a 900 Hz low-pass, ambience −10 dB (§9).
 * - Low health: a 1.2 kHz music low-pass; its heartbeat loop plays at −8 dB (§9).
 * Transient ducks (duck()) with the same key extend and deepen each other; the default key is the
 * attack/release pair, so ducks with different envelopes are separate requests and each ends with
 * its own release.
 */

/** Bus trims in dB (§3.4: tuned by ear). */
export const BUS_TRIM_DB: Record<BusId, number> = { music: -4, ambience: -2, sfx: 0, ui: -3, voice: 0 };
/** The master limiter, last before the destination (AUDIO_SPEC §9). */
export const LIMITER = { threshold: -6, knee: 0, ratio: 8, attack: 0.003, release: 0.25 } as const;
/** Tab hidden: fade out this long, then suspend; shown: resume, then fade in (AUDIO_SPEC §9). */
export const HIDE_FADE = 0.05;
export const SHOW_FADE = 0.15;
/** The mute toggle's ramp (s): short, but never a click. */
const MUTE_RAMP = 0.02;
const OPEN_HZ = 22000;

export const dbToGain = (db: number): number => Math.pow(10, db / 20);

/**
 * Move a param the Firefox-safe way (§3.4): cancel, pin the current value, then a linear ramp (or,
 * with `exp`, a setTargetAtTime with τ = time / 3). `time` ≤ 0 jumps.
 */
export function ramp(p: AudioParam, goal: number, t: number, time: number, exp = false): void {
  p.cancelScheduledValues(t);
  p.setValueAtTime(p.value, t);
  if (time <= 0) p.setValueAtTime(goal, t);
  else if (exp) p.setTargetAtTime(goal, t, time / 3);
  else p.linearRampToValueAtTime(goal, t + time);
}

/** What the mixer needs from the page; tests pass fakes. */
export interface MixerDeps {
  /** Howler's context, or undefined while there is none (or no Web Audio). */
  ctx(): AudioContext | undefined;
  /** Howler's master gain (legacy Howls and gun synth), rerouted into the sfx bus. */
  howlerMaster(): AudioNode | undefined;
  /** Once the graph exists: Howler.autoSuspend = false, Howler.volume(1). */
  onAttach?(ctx: AudioContext): void;
  /** The document, for visibility (null in tests that don't care). */
  doc?: { readonly hidden: boolean; addEventListener(type: 'visibilitychange', fn: () => void): void } | null;
  /** setTimeout, for the suspend after the hide fade. */
  later?(fn: () => void, ms: number): void;
}

interface DuckReq { key: string; db: number; release: number; until: number }
interface Stage { gain: GainNode; reqs: Map<string, DuckReq>; goal: number }

type StageKey = BusId | `sfx.${SfxGroup}`;
const ALL_BUT_PLAYER: StageKey[] = ['music', 'ambience', 'voice', 'sfx.enemy', 'sfx.boss', 'sfx.world'];

export class WebMixer implements Mixer {
  private readonly sliders: Record<BusId | 'master', number> = { master: 1, music: 1, ambience: 1, sfx: 1, ui: 1, voice: 1 };
  private context: AudioContext | null = null;
  private readonly users = new Map<BusId | 'master', GainNode>();
  private readonly stages = new Map<StageKey, Stage>();
  private readonly inputs = new Map<string, AudioNode>();
  /** Sustained ducks by key (kept before the graph exists, applied when it does). */
  private readonly holds = new Map<string, { token: number; ks: StageKey[]; req: DuckReq; attack: number }>();
  private lp: BiquadFilterNode | null = null;
  private vis: GainNode | null = null;
  private muteGain: GainNode | null = null;
  private readonly lowpasses = new Map<string, number>();
  private readonly lockFns = new Set<(locked: boolean) => void>();
  private lastLocked = true;
  private isHidden = false;
  private isMuted = false;
  /** The context was suspended by a hide, so a show may resume it. */
  private suspendedByHide = false;
  private seq = 0;
  /** The listener's last pose (spatial culling and the HRTF radius read it). */
  readonly listener = { pos: { x: 0, y: 0, z: 0 }, fwd: { x: 0, y: 0, z: -1 } };

  constructor(private readonly deps: MixerDeps) {
    try {
      const doc = deps.doc;
      if (doc) {
        this.isHidden = doc.hidden;
        doc.addEventListener('visibilitychange', () => this.setHidden(doc.hidden));
      }
    } catch {
      // Audio is optional.
    }
  }

  /** The context: the attached one, else Howler's (undefined until Howler creates it). */
  get ctx(): AudioContext {
    return (this.context ?? this.deps.ctx()) as AudioContext;
  }

  /** The bus graph exists. */
  get attached(): boolean {
    return this.context !== null;
  }

  /**
   * Build the graph in Howler's context if it exists now (idempotent). True when attached. Called on
   * unlock and every mix; never creates the context.
   */
  attach(): boolean {
    if (this.context) return true;
    try {
      const ctx = this.deps.ctx();
      if (!ctx) return false;
      this.build(ctx);
      return true;
    } catch (err) {
      if (import.meta.env.DEV) console.warn('[audio] mixer', err);
      this.context = null;
      return false;
    }
  }

  private build(ctx: AudioContext): void {
    const gain = (to: AudioNode, v = 1): GainNode => {
      const g = ctx.createGain();
      g.gain.value = v;
      g.connect(to);
      return g;
    };
    const limiter = ctx.createDynamicsCompressor();
    for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release'] as const) limiter[k].value = LIMITER[k];
    limiter.connect(ctx.destination);
    const vis = gain(limiter, this.isHidden ? 0 : 1);
    const mute = gain(vis, this.isMuted ? 0 : 1);
    const master = gain(mute);
    this.users.set('master', master);
    for (const bus of BUSES) {
      let out: AudioNode = master;
      if (bus === 'music') {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.value = 0.7;
        lp.frequency.value = OPEN_HZ;
        lp.connect(master);
        out = this.lp = lp;
      }
      // The ui bus is never ducked.
      if (bus !== 'ui') {
        const duck = gain(out);
        this.stages.set(bus, { gain: duck, reqs: new Map(), goal: 0 });
        out = duck;
      }
      const user = gain(out);
      this.users.set(bus, user);
      this.inputs.set(bus, user);
    }
    const sfx = this.users.get('sfx')!;
    for (const g of SFX_GROUPS) {
      const st: Stage = { gain: gain(sfx), reqs: new Map(), goal: 0 };
      this.stages.set(`sfx.${g}`, st);
      this.inputs.set(`sfx.${g}`, st.gain);
    }
    // Legacy Howls and the gun synth: behind the sfx slider (they apply their own volumes).
    const hm = this.deps.howlerMaster();
    if (hm) {
      try {
        hm.disconnect();
      } catch {
        // Not connected yet.
      }
      hm.connect(this.stages.get('sfx')!.gain);
    }
    this.vis = vis;
    this.muteGain = mute;
    this.context = ctx;
    for (const k of Object.keys(this.sliders) as (BusId | 'master')[]) this.applyVolume(k);
    this.applyLowpass();
    for (const key of this.holds.keys()) this.applyHold(key);
    const fn = (): void => this.emitLock();
    if (typeof ctx.addEventListener === 'function') ctx.addEventListener('statechange', fn);
    else (ctx as { onstatechange: unknown }).onstatechange = fn;
    this.deps.onAttach?.(ctx);
    if (this.isHidden) this.setHidden(true);
    this.emitLock();
  }

  private emitLock(): void {
    const l = this.locked;
    if (l === this.lastLocked) return;
    this.lastLocked = l;
    for (const fn of this.lockFns) {
      try {
        fn(l);
      } catch {
        // A listener's error stays its own.
      }
    }
  }

  input(bus: BusId, group?: SfxGroup): AudioNode {
    // No graph (no context, or no Web Audio): Howler's master, as step 0 did.
    if (!this.attach()) return this.deps.howlerMaster() ?? this.ctx.destination;
    return this.inputs.get(bus === 'sfx' && group ? `sfx.${group}` : bus)!;
  }

  setVolume(bus: BusId | 'master', slider: number): void {
    this.sliders[bus] = Math.min(1, Math.max(0, Number.isFinite(slider) ? slider : 1));
    this.applyVolume(bus);
  }

  /** A slider as last set. */
  slider(bus: BusId | 'master'): number {
    return this.sliders[bus];
  }

  /** The linear gain a slider gives: v² × the bus trim. */
  static gainOf(bus: BusId | 'master', slider: number): number {
    return slider * slider * (bus === 'master' ? 1 : dbToGain(BUS_TRIM_DB[bus]));
  }

  private applyVolume(bus: BusId | 'master'): void {
    const g = this.users.get(bus);
    if (g && this.context) ramp(g.gain, WebMixer.gainOf(bus, this.sliders[bus]), this.context.currentTime, 0.05, true);
  }

  /**
   * Mute everything without touching the sliders (AUDIO_SPEC §9: separate from master): its own gain
   * after master. Kept before the graph exists and applied when it does.
   */
  setMuted(muted: boolean): void {
    this.isMuted = !!muted;
    if (this.muteGain && this.context) ramp(this.muteGain.gain, muted ? 0 : 1, this.context.currentTime, MUTE_RAMP);
  }

  get muted(): boolean {
    return this.isMuted;
  }

  private targets(t: DuckTarget): StageKey[] {
    return t === 'all-but-player' ? ALL_BUT_PLAYER : t === 'ui' ? [] : [t];
  }

  /**
   * A transient duck under `key`: down by `db` in `attack` s, held `hold` s, up in `release` s. A duck
   * with the same key while one runs extends it and keeps the deeper dB; other keys stay their own.
   */
  duck(target: DuckTarget, db: number, hold: number, attack = 0.03, release = 0.3, key = `~${attack}/${release}`): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    const until = now + attack + hold;
    for (const k of this.targets(target)) {
      const st = this.stages.get(k);
      if (!st) continue;
      const cur = st.reqs.get(key);
      const live = cur && cur.until > now;
      st.reqs.set(key, { key, db: live ? Math.min(cur.db, db) : db, release, until: live ? Math.max(cur.until, until) : until });
      this.evaluate(st, attack);
    }
  }

  hold(key: string, target: DuckTarget, db: number, attack = 0.03, release = 0.3): () => void {
    const token = ++this.seq;
    // Re-using a key replaces it, on every stage it was on.
    this.dropHold(key, attack);
    this.holds.set(key, { token, ks: this.targets(target), req: { key, db, release, until: Infinity }, attack });
    this.applyHold(key);
    return () => {
      if (this.holds.get(key)?.token === token) this.dropHold(key, release); // else replaced since
    };
  }

  private applyHold(key: string): void {
    const h = this.holds.get(key);
    if (!h || !this.context) return;
    for (const k of h.ks) {
      const st = this.stages.get(k);
      if (!st) continue;
      st.reqs.set(key, h.req);
      this.evaluate(st, h.attack);
    }
  }

  private dropHold(key: string, time: number): void {
    if (!this.holds.delete(key)) return;
    for (const st of this.stages.values()) if (st.reqs.delete(key)) this.evaluate(st, time);
  }

  /** The deepest active request (dB, ≤ 0) on a stage; 0 when none. */
  duckDb(target: StageKey): number {
    return this.stages.get(target)?.goal ?? 0;
  }

  private evaluate(st: Stage, time: number): void {
    if (!this.context) return;
    let goal = 0;
    for (const r of st.reqs.values()) goal = Math.min(goal, r.db);
    if (goal === st.goal) return;
    st.goal = goal;
    ramp(st.gain.gain, dbToGain(goal), this.context.currentTime, time, true);
  }

  /** Once per rendered frame: transient ducks that ran out release (each with its own release). */
  update(): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    for (const st of this.stages.values()) {
      let release = -1;
      for (const r of st.reqs.values()) {
        if (r.until > now) continue;
        st.reqs.delete(r.key);
        release = Math.max(release, r.release);
      }
      if (release >= 0) this.evaluate(st, release);
    }
    this.emitLock();
  }

  lowpass(key: string, hz: number | null, time = 0.3): void {
    if (hz === null || !Number.isFinite(hz)) this.lowpasses.delete(key);
    else this.lowpasses.set(key, Math.max(20, Math.min(OPEN_HZ, hz)));
    this.applyLowpass(time);
  }

  /** The cutoff the music bus is heading to (Hz): the lowest request. */
  get cutoff(): number {
    return Math.min(OPEN_HZ, ...this.lowpasses.values());
  }

  private applyLowpass(time = 0): void {
    if (this.lp && this.context) ramp(this.lp.frequency, this.cutoff, this.context.currentTime, time, true);
  }

  /** The camera's pose: into `listener` (its objects written in place) and the AudioListener, without allocating. */
  setListener(pos: Vec3Like, fwd: Vec3Like, up: Vec3Like): void {
    poseListener(this.context?.listener ?? null, this.listener, pos, fwd, up);
  }

  get hidden(): boolean {
    return this.isHidden;
  }

  get locked(): boolean {
    try {
      return this.ctx?.state !== 'running';
    } catch {
      return true;
    }
  }

  onLockChange(fn: (locked: boolean) => void): () => void {
    this.lockFns.add(fn);
    return () => this.lockFns.delete(fn);
  }

  /**
   * §3.17, AUDIO_SPEC §9: hidden → the visibility gain to 0 over 50 ms, then suspend. Shown → resume
   * (only a context this suspended), then the visibility gain to 1 over 150 ms once it runs. Sources
   * keep their place, so music carries on where it was.
   */
  setHidden(hidden: boolean): void {
    this.isHidden = hidden;
    const ctx = this.context;
    const vis = this.vis;
    if (!ctx || !vis) return;
    try {
      if (hidden) {
        ramp(vis.gain, 0, ctx.currentTime, HIDE_FADE);
        if (ctx.state !== 'running') return;
        (this.deps.later ?? setTimeout)(() => {
          if (!this.isHidden || ctx.state !== 'running') return;
          this.suspendedByHide = true;
          void ctx.suspend().then(() => this.emitLock(), () => {});
        }, HIDE_FADE * 1000 + 10);
      } else {
        const fadeIn = (): void => {
          if (!this.isHidden) ramp(vis.gain, 1, ctx.currentTime, SHOW_FADE);
          this.emitLock();
        };
        if (this.suspendedByHide && ctx.state !== 'running') {
          this.suspendedByHide = false;
          void ctx.resume().then(fadeIn, fadeIn);
        } else fadeIn();
      }
    } catch {
      // Audio is optional.
    }
  }
}

export const createMixer = (deps: MixerDeps): WebMixer => new WebMixer(deps);
