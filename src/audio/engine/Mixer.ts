import type { BusId, DuckTarget, Mixer, SfxGroup, Vec3Like } from '../api';
import { BUSES, SFX_GROUPS } from '../api';

/**
 * The mixer (docs/audio/SOUND_ARCHITECTURE.md §3.1, §3.4, §3.17): five buses and four sfx groups,
 * each with a user gain and a duck gain, a low-pass stack on music, then master → visibility gain →
 * limiter → destination. It lives in Howler's context and is built ("attached") only once that
 * context exists: never before a gesture or Play (§3.16). Until then, and wherever Web Audio is
 * missing, it records the sliders and ignores the rest, so the sound runtime plays as step 0 did.
 *
 * Howler's master gain is rerouted into the sfx bus behind the sfx slider: the legacy Howls, the gun
 * synth, the old MusicDirector and Ambience apply their own bus volume (as they always have), and now
 * pass through ducks, master and the limiter. Howler's own volume stays 1 once attached.
 */

/** Bus trims in dB (§3.4: tuned by ear). */
export const BUS_TRIM_DB: Record<BusId, number> = { music: -4, ambience: -2, sfx: 0, ui: -3, voice: 0 };
/** The limiter, last before the destination (§3.4). */
export const LIMITER = { threshold: -6, knee: 0, ratio: 8, attack: 0.003, release: 0.25 } as const;
const OPEN_HZ = 22000;

export const dbToGain = (db: number): number => Math.pow(10, db / 20);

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

interface DuckReq { db: number; attack: number; release: number; until: number }
interface DuckStage { gain: GainNode; reqs: Map<string, DuckReq>; goal: number }

type StageKey = BusId | `sfx.${SfxGroup}`;

/** Apply a ramp the Firefox-safe way (§3.4): cancel, pin the current value, then a target. */
function rampTo(p: AudioParam, goal: number, t: number, time: number): void {
  p.cancelScheduledValues(t);
  p.setValueAtTime(p.value, t);
  if (time <= 0) p.setValueAtTime(goal, t);
  else p.setTargetAtTime(goal, t, time / 3);
}

export class WebMixer implements Mixer {
  private readonly sliders: Record<BusId | 'master', number> = { master: 1, music: 1, ambience: 1, sfx: 1, ui: 1, voice: 1 };
  private context: AudioContext | null = null;
  private readonly users = new Map<BusId | 'master', GainNode>();
  private readonly stages = new Map<StageKey, DuckStage>();
  private readonly inputs = new Map<string, AudioNode>();
  private lp: BiquadFilterNode | null = null;
  private vis: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private readonly lowpasses = new Map<string, { hz: number; ramp: number }>();
  private readonly lockFns = new Set<(locked: boolean) => void>();
  private lastLocked = true;
  private isHidden = false;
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
    let ctx: AudioContext | undefined;
    try {
      ctx = this.deps.ctx();
    } catch {
      ctx = undefined;
    }
    if (!ctx) return false;
    try {
      this.build(ctx);
    } catch (err) {
      if (import.meta.env.DEV) console.warn('[audio] mixer', err);
      this.context = null;
      return false;
    }
    return true;
  }

  private build(ctx: AudioContext): void {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = LIMITER.threshold;
    limiter.knee.value = LIMITER.knee;
    limiter.ratio.value = LIMITER.ratio;
    limiter.attack.value = LIMITER.attack;
    limiter.release.value = LIMITER.release;
    limiter.connect(ctx.destination);
    const vis = ctx.createGain();
    vis.gain.value = this.isHidden ? 0 : 1;
    vis.connect(limiter);
    const master = ctx.createGain();
    master.connect(vis);
    this.users.set('master', master);
    for (const bus of BUSES) {
      const user = ctx.createGain();
      this.users.set(bus, user);
      this.inputs.set(bus, user);
      if (bus === 'ui') {
        user.connect(master); // never ducked
        continue;
      }
      const duck = ctx.createGain();
      this.stages.set(bus, { gain: duck, reqs: new Map(), goal: 0 });
      user.connect(duck);
      if (bus === 'music') {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.value = 0.7;
        lp.frequency.value = OPEN_HZ;
        duck.connect(lp).connect(master);
        this.lp = lp;
      } else duck.connect(master);
    }
    const sfx = this.users.get('sfx')!;
    for (const g of SFX_GROUPS) {
      const gain = ctx.createGain();
      gain.connect(sfx);
      this.stages.set(`sfx.${g}`, { gain, reqs: new Map(), goal: 0 });
      this.inputs.set(`sfx.${g}`, gain);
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
    this.limiter = limiter;
    this.context = ctx;
    for (const k of Object.keys(this.sliders) as (BusId | 'master')[]) this.applyVolume(k);
    this.applyLowpass();
    for (const key of this.holds.keys()) this.applyHold(key);
    this.watchState(ctx);
    this.deps.onAttach?.(ctx);
    if (this.isHidden) this.setHidden(true);
    this.emitLock();
  }

  private watchState(ctx: AudioContext): void {
    const fn = (): void => this.emitLock();
    if (typeof ctx.addEventListener === 'function') ctx.addEventListener('statechange', fn);
    else (ctx as { onstatechange: unknown }).onstatechange = fn;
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
    if (!this.attach()) {
      // No graph (no context, or no Web Audio): Howler's master, as step 0 did.
      const hm = this.deps.howlerMaster();
      if (hm) return hm;
      return this.ctx.destination;
    }
    return (bus === 'sfx' && group ? this.inputs.get(`sfx.${group}`) : this.inputs.get(bus))!;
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
    if (!g || !this.context) return;
    rampTo(g.gain, WebMixer.gainOf(bus, this.sliders[bus]), this.context.currentTime, 0.05);
  }

  private targets(t: DuckTarget): StageKey[] {
    if (t === 'all-but-player') return ['music', 'ambience', 'voice', 'sfx.enemy', 'sfx.boss', 'sfx.world'];
    if (t === 'ui') return [];
    return [t];
  }

  duck(target: DuckTarget, db: number, hold: number, attack = 0.03, release = 0.3): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    for (const k of this.targets(target)) {
      const st = this.stages.get(k);
      if (!st) continue;
      // One transient duck per stage: a new one extends it (and deepens it), never stacks.
      const cur = st.reqs.get('~duck');
      const until = now + attack + hold;
      if (cur && cur.until > now) st.reqs.set('~duck', { db: Math.min(cur.db, db), attack, release, until: Math.max(cur.until, until) });
      else st.reqs.set('~duck', { db, attack, release, until });
      this.evaluate(st, attack);
    }
  }

  hold(key: string, target: DuckTarget, db: number, attack = 0.03, release = 0.3): () => void {
    const token = ++this.seq;
    const ks = this.targets(target);
    // Re-using a key replaces it, on every stage it was on.
    this.dropHold(key, attack);
    this.holds.set(key, { token, ks, req: { db, attack, release, until: Infinity } });
    this.applyHold(key);
    return () => {
      if (this.holds.get(key)?.token !== token) return; // replaced since
      this.dropHold(key, release);
    };
  }

  private applyHold(key: string): void {
    const h = this.holds.get(key);
    if (!h || !this.context) return;
    for (const k of h.ks) {
      const st = this.stages.get(k);
      if (!st) continue;
      st.reqs.set(key, h.req);
      this.evaluate(st, h.req.attack);
    }
  }

  private dropHold(key: string, time: number): void {
    if (!this.holds.delete(key)) return;
    for (const st of this.stages.values()) if (st.reqs.delete(key)) this.evaluate(st, time);
  }

  /** Sustained ducks by key (kept before the graph exists, applied when it does). */
  private readonly holds = new Map<string, { token: number; ks: StageKey[]; req: DuckReq }>();

  /** The deepest active request (dB, ≤ 0) on a stage; 0 when none. */
  duckDb(target: StageKey): number {
    const st = this.stages.get(target);
    return st ? st.goal : 0;
  }

  private evaluate(st: DuckStage, time: number): void {
    if (!this.context) return;
    let goal = 0;
    for (const r of st.reqs.values()) goal = Math.min(goal, r.db);
    if (goal === st.goal) return;
    st.goal = goal;
    rampTo(st.gain.gain, dbToGain(goal), this.context.currentTime, time);
  }

  /** Once per rendered frame: transient ducks that ran out release. */
  update(): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    for (const st of this.stages.values()) {
      const d = st.reqs.get('~duck');
      if (d && d.until <= now) {
        st.reqs.delete('~duck');
        this.evaluate(st, d.release);
      }
    }
    this.emitLock();
  }

  lowpass(key: string, hz: number | null, ramp = 0.3): void {
    if (hz === null || !Number.isFinite(hz)) this.lowpasses.delete(key);
    else this.lowpasses.set(key, { hz: Math.max(20, Math.min(OPEN_HZ, hz)), ramp });
    this.applyLowpass(ramp);
  }

  /** The cutoff the music bus is heading to (Hz). */
  get cutoff(): number {
    let hz = OPEN_HZ;
    for (const r of this.lowpasses.values()) hz = Math.min(hz, r.hz);
    return hz;
  }

  private applyLowpass(ramp = 0): void {
    if (!this.lp || !this.context) return;
    rampTo(this.lp.frequency, this.cutoff, this.context.currentTime, ramp);
  }

  setListener(pos: Vec3Like, fwd: Vec3Like, up: Vec3Like): void {
    this.listener.pos = { x: pos.x, y: pos.y, z: pos.z };
    this.listener.fwd = { x: fwd.x, y: fwd.y, z: fwd.z };
    const ctx = this.context;
    if (!ctx) return;
    const l = ctx.listener;
    if (l.positionX) {
      l.positionX.value = pos.x;
      l.positionY.value = pos.y;
      l.positionZ.value = pos.z;
      l.forwardX.value = fwd.x;
      l.forwardY.value = fwd.y;
      l.forwardZ.value = fwd.z;
      l.upX.value = up.x;
      l.upY.value = up.y;
      l.upZ.value = up.z;
    } else {
      l.setPosition(pos.x, pos.y, pos.z);
      l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
    }
  }

  get hidden(): boolean {
    return this.isHidden;
  }

  get locked(): boolean {
    try {
      const ctx = this.context ?? this.deps.ctx();
      return !ctx || ctx.state !== 'running';
    } catch {
      return true;
    }
  }

  onLockChange(fn: (locked: boolean) => void): () => void {
    this.lockFns.add(fn);
    return () => this.lockFns.delete(fn);
  }

  /**
   * §3.17: hidden → visGain to 0 over 0.05 s, then suspend; visible → resume, then visGain to 1 over
   * 0.15 s. Sources keep their place, so music resumes where it was.
   */
  setHidden(hidden: boolean): void {
    this.isHidden = hidden;
    const ctx = this.context;
    if (!ctx || !this.vis) return;
    const t = ctx.currentTime;
    const g = this.vis.gain;
    try {
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      if (hidden) {
        g.linearRampToValueAtTime(0, t + 0.05);
        if (ctx.state !== 'running') return;
        const suspend = (): void => {
          if (!this.isHidden || ctx.state !== 'running') return;
          this.suspendedByHide = true;
          void ctx.suspend().then(() => this.emitLock(), () => {});
        };
        const later = this.deps.later ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
        later(suspend, 60);
      } else {
        g.linearRampToValueAtTime(1, t + 0.15);
        if (this.suspendedByHide && ctx.state === 'suspended') {
          this.suspendedByHide = false;
          void ctx.resume().then(() => this.emitLock(), () => {});
        }
      }
    } catch {
      // Audio is optional.
    }
  }

  /** The limiter node (tests). */
  get limiterNode(): DynamicsCompressorNode | null {
    return this.limiter;
  }
}

export const createMixer = (deps: MixerDeps): WebMixer => new WebMixer(deps);
