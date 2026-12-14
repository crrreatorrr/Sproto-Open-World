/**
 * BossTension (docs/audio/SOUND_ARCHITECTURE.md §3.9): how each boss fight sounds around its music.
 * `BOSS_AUDIO` covers every `BossDef` boss and the elite bosses (no `BossDef`: detected by def id,
 * phased by health). The sfx it names (`sfx_boss_intro_impact`, the riser, the phase hit, each
 * boss's intro cry and death) belong to the music manifest, because they are timed with the music.
 * Each boss's own attack sounds belong to the combat plugin (WP3).
 *
 * The `BossTension` class plays the per-boss specials from events the combat plugin owns (it only
 * observes them): a wind-up that closes the music in, a slam that ducks it, a burrowing boss heard
 * through earth, a flashbang's ringing (softer with "Screen flashes" reduced or off), the Drake's
 * reflected-fireball `crack`.
 */
import { TICK_HZ } from '../../content/tuning';
import type { AudioSettings, BossFamily, Mixer, PlayOptions, SoundEngine, VoiceHandle } from '../api';
import type { SimEvent } from '../../sim/events';
import type { Entity, EntityId } from '../../sim/entity';
import { playable } from './tracks';
import type { Scheduler } from './transitions';

export type TensionSpecial =
  /** Low-pass the music for the move's wind-up (released at its swing). */
  | { on: 'telegraph'; move: string; do: 'lowpass'; hz: number }
  /** The riser, timed to end as the wind-up ends. */
  | { on: 'telegraph'; move: string; do: 'riser'; endsWithWindup: true }
  /** Duck the music for the wind-up. */
  | { on: 'telegraph'; move: string; do: 'duck'; db: number }
  /** A short duck as the wind-up ends: the impact. */
  | { on: 'telegraph'; move: string; do: 'hitDuck'; db: number }
  /** The music speeds up through the wind-up, drops at the hit, then settles (Bitcoin Obama's pump and dump). */
  | { on: 'telegraph'; move: string; do: 'rate'; up: number; hit: number }
  | { on: 'bossImpact' | 'rockLand'; do: 'duck'; db: number; minGap: number }
  /** A combat `cue` on the boss (the Drake's `crack`: a reflected fireball breaks its stance). */
  | { on: 'cue'; cue: CueName; do: 'duck'; db: number; minGap: number }
  /** While `boss.under` (burrowed). */
  | { on: 'under'; do: 'lowpass'; hz: number }
  /** The move hits me: everything but the player rings down, the music closes in, `sfx_tinnitus`. */
  | { on: 'hitMe'; move: string; do: 'tinnitus' };

export interface BossAudioPlan {
  family: BossFamily;
  /** Elites without a BossDef: phase thresholds by HP fraction, the last is the final phase. */
  hpPhases?: readonly number[];
  /** The intro dip (dB): default −18, elites −12. */
  introDipDb?: number;
  specials?: readonly TensionSpecial[];
  /** The boss's own intro cry (played on the music-owned `bossIntro`). */
  intro?: string;
  /** Its death, after the final blow's near-silence. */
  death?: string;
  /** Played instead of returning to explore after the victory stinger (the Unsung: the epilogue). */
  epilogue?: string;
}

type CueName = Extract<SimEvent, { type: 'cue' }>['cue'];

export const RISER = 'sfx_boss_phase_riser';
/**
 * The riser's length (s): it is scheduled to end on a bar (or with a wind-up, started part-way in when
 * the wind-up is shorter). 4.0 s: the shared generic pack's `sfx_boss_riser`, copied in as this id.
 */
export const RISER_SEC = 4.0;
export const PHASE_HIT = 'sfx_boss_phase_hit';
export const INTRO_IMPACT = 'sfx_boss_intro_impact';
export const TINNITUS = 'sfx_tinnitus';
/** The legacy roar a boss intro played before the overhaul (the cry's last resort). */
export const LEGACY_ROAR = 'bossRoar';
/** The BossDef final phase. */
export const FINAL_PHASE = 3;
const ELITE_PHASES = [0.66, 0.33] as const;

const rocks = (db = -4): TensionSpecial[] => [{ on: 'rockLand', do: 'duck', db, minGap: 0.5 }];
/** A Pacha Warden: an arcane elite; its big wave (if it has one) closes the music in for the wind-up. */
const warden = (wave?: string): BossAudioPlan => ({
  family: 'arcane', hpPhases: ELITE_PHASES, introDipDb: -12, intro: 'sfx_boss_warden_intro', death: 'sfx_boss_warden_death',
  specials: wave ? [{ on: 'telegraph', move: wave, do: 'lowpass', hz: 1500 }] : [],
});

/** Every BossDef boss and elite boss, by enemy def id (§3.9's table). */
export const BOSS_AUDIO: Readonly<Record<string, BossAudioPlan>> = {
  scrapjaw: {
    family: 'beast', intro: 'sfx_boss_scrapjaw_intro', death: 'sfx_boss_scrapjaw_death',
    specials: [
      { on: 'telegraph', move: 'slam', do: 'lowpass', hz: 1800 },
      ...rocks(),
      { on: 'bossImpact', do: 'duck', db: -4, minGap: 0.5 },
    ],
  },
  burrowmother: {
    family: 'beast', intro: 'sfx_boss_burrow_intro', death: 'sfx_boss_burrow_death',
    specials: [
      { on: 'under', do: 'lowpass', hz: 900 },
      { on: 'telegraph', move: 'burrow_rise', do: 'riser', endsWithWindup: true },
      { on: 'telegraph', move: 'burrow_rise', do: 'hitDuck', db: -4 },
    ],
  },
  skyfire_drake: {
    family: 'sky', intro: 'sfx_boss_drake_intro', death: 'sfx_boss_drake_death',
    specials: [
      { on: 'telegraph', move: 'dive', do: 'riser', endsWithWindup: true },
      { on: 'telegraph', move: 'dive', do: 'duck', db: -3 },
      { on: 'cue', cue: 'crack', do: 'duck', db: -4, minGap: 0.5 },
    ],
  },
  mega_tinubu: {
    family: 'tyrant', intro: 'sfx_boss_tinubu_intro', death: 'sfx_boss_tinubu_death',
    specials: [
      { on: 'telegraph', move: 'inferno_stomp', do: 'hitDuck', db: -4 },
      { on: 'telegraph', move: 'caldera_rush', do: 'duck', db: -3 },
    ],
  },
  hex_sahil: {
    family: 'arcane', intro: 'sfx_boss_hex_intro', death: 'sfx_boss_hex_death',
    specials: [
      { on: 'telegraph', move: 'void_sigil_storm', do: 'lowpass', hz: 1500 },
      { on: 'telegraph', move: 'arcane_nova', do: 'lowpass', hz: 1500 },
    ],
  },
  duel_obama: {
    family: 'tyrant', intro: 'sfx_boss_obama_intro', death: 'sfx_boss_obama_death',
    specials: [
      { on: 'telegraph', move: 'pump_and_dump', do: 'rate', up: 1.06, hit: 0.9 },
      { on: 'telegraph', move: 'liquidation', do: 'hitDuck', db: -4 },
    ],
  },
  broccoli_head: {
    family: 'tyrant', intro: 'sfx_boss_broccoli_intro', death: 'sfx_boss_broccoli_death',
    specials: [
      { on: 'telegraph', move: 'big_exhale', do: 'lowpass', hz: 2000 },
      { on: 'telegraph', move: 'hotbox', do: 'duck', db: -3 },
    ],
  },
  glowie: {
    family: 'tyrant', intro: 'sfx_boss_glowie_intro', death: 'sfx_boss_glowie_death',
    specials: [
      { on: 'hitMe', move: 'flashbang', do: 'tinnitus' },
      { on: 'telegraph', move: 'full_auto', do: 'duck', db: -3 },
    ],
  },
  blue_monster: {
    family: 'beast', death: 'sfx_boss_beast_death',
    specials: [...rocks(), { on: 'telegraph', move: 'monster_wave', do: 'lowpass', hz: 1800 }],
  },
  sproto_beast: {
    family: 'beast', death: 'sfx_boss_beast_death',
    specials: [...rocks(), { on: 'telegraph', move: 'beast_slam', do: 'lowpass', hz: 1800 }],
  },
  // The Pacha Wardens and the dream's Great Fadeling: elites, phased by health.
  thrice_burnt: warden('flame_wave'),
  old_winterbloom: warden('ring_freeze'),
  stormherd: warden(),
  unwritten: warden(),
  great_fadeling: {
    family: 'arcane', hpPhases: ELITE_PHASES, introDipDb: -12,
    specials: [{ on: 'telegraph', move: 'fog', do: 'lowpass', hz: 1200 }],
  },
  // The final boss (an elite, no BossDef).
  unsung: {
    family: 'unsung', hpPhases: ELITE_PHASES, introDipDb: -18, intro: 'sfx_boss_unsung_intro', death: 'sfx_boss_unsung_death',
    epilogue: 'mus_old_song',
    specials: [{ on: 'telegraph', move: 'shadow_hands', do: 'duck', db: -3 }],
  },
};

/** A BossDef boss with no plan yet still gets boss music. */
const DEFAULT_PLAN: BossAudioPlan = { family: 'tyrant' };

/** The plan for a boss's def id (a BossDef boss without a row falls back to a plain tyrant). */
export const planOf = (def: string): BossAudioPlan => BOSS_AUDIO[def] ?? DEFAULT_PLAN;
/** Elite bosses: no BossDef, engaged by presentation (their plan has `hpPhases`). */
export const isEliteBoss = (def: string): boolean => !!BOSS_AUDIO[def]?.hpPhases;
/** The family of a boss def. */
export const BOSS_FAMILY = (def: string): BossFamily => planOf(def).family;

/** An elite's phase (1-based) at health fraction `frac`. */
export function hpPhase(plan: BossAudioPlan, frac: number): number {
  let phase = 1;
  for (const t of plan.hpPhases ?? []) if (frac < t) phase++;
  return phase;
}
/** An elite's final phase. */
export const finalPhase = (plan: BossAudioPlan): number => (plan.hpPhases ? plan.hpPhases.length + 1 : FINAL_PHASE);

/**
 * Play the first id of `chain` with a file; with `fallbackOk`, else the first with a manifest
 * fallback (the engine plays it). Null when nothing plays.
 */
export function playFirst(engine: SoundEngine, chain: readonly (string | undefined)[], o?: PlayOptions, fallbackOk = true): VoiceHandle | null {
  const ids = chain.filter((id): id is string => !!id);
  for (const id of ids) if (playable(engine.def(id))) return engine.play(id, o);
  if (fallbackOk) for (const id of ids) if (engine.def(id)?.fallback) return engine.play(id, o);
  return null;
}

/**
 * The flashbang's ringing by the "Screen flashes" setting (AudioSettings.flash): the full ring,
 * a shorter shallower one, or (off) only a short dip with no ring and no low-pass.
 */
export const TINNITUS_BY_FLASH: Readonly<Record<AudioSettings['flash'], { db: number; hold: number; lowpass: number | null; ring: number }>> = {
  full: { db: -14, hold: 1.6, lowpass: 700, ring: 1 },
  reduced: { db: -8, hold: 0.8, lowpass: 1400, ring: 0.5 },
  off: { db: -4, hold: 0.4, lowpass: null, ring: 0 },
};

/** What BossTension needs of the director. */
export interface TensionHost {
  /** Set the boss theme's playback rate (ramp s); null restores it. */
  themeRate(rate: number | null, ramp: number): void;
  log(what: string, data?: Record<string, unknown>): void;
}

/** One boss fight's specials. `begin` when the fight starts, `clear` when it ends. */
export class BossTension {
  private boss: EntityId | null = null;
  private plan: BossAudioPlan | null = null;
  private under = false;
  private readonly lastDuck = new Map<string, number>();
  private releases = new Map<string, () => void>();
  /** The "Screen flashes" setting: the tinnitus softens when it is reduced or off. */
  flash: AudioSettings['flash'] = 'full';

  constructor(
    private readonly engine: SoundEngine,
    private readonly mixer: Mixer,
    private readonly sched: Scheduler,
    private readonly host: TensionHost,
  ) {}

  get active(): EntityId | null {
    return this.boss;
  }

  begin(boss: EntityId, plan: BossAudioPlan): void {
    if (this.boss === boss) return;
    this.clear();
    this.boss = boss;
    this.plan = plan;
  }

  /** Each frame: the burrowing boss. */
  frame(boss: Readonly<Entity> | undefined): void {
    const sp = this.special('under');
    if (!sp || sp.do !== 'lowpass') return;
    const under = !!boss?.boss?.under;
    if (under === this.under) return;
    this.under = under;
    this.mixer.lowpass('tension.under', under ? sp.hz : null, 0.3);
    this.host.log('tension', { special: 'under', on: under });
  }

  /** Events the combat plugin owns, observed. */
  event(e: SimEvent, me: EntityId | null): void {
    if (this.boss === null || !this.plan) return;
    const now = this.engine.now();
    switch (e.type) {
      case 'telegraph':
        if (e.entity === this.boss) this.telegraph(e.move, e.ticks / TICK_HZ, now);
        return;
      case 'bossImpact':
        if (e.boss === this.boss) this.impact('bossImpact', now);
        return;
      case 'rockLand':
        this.impact('rockLand', now);
        return;
      case 'cue':
        if (e.entity === this.boss) this.impact('cue', now, e.cue);
        return;
      case 'hit':
        if (e.target === me && e.attacker === this.boss) {
          for (const sp of this.plan.specials ?? []) if (sp.on === 'hitMe' && sp.move === e.move) this.tinnitus(now);
        }
        return;
      default:
        return;
    }
  }

  /** The fight is over: every special is released. */
  clear(): void {
    for (const release of this.releases.values()) release();
    this.releases.clear();
    this.sched.cancel('tension');
    this.mixer.lowpass('tension', null, 0.3);
    if (this.under) this.mixer.lowpass('tension.under', null, 0.3);
    this.mixer.lowpass('tinnitus', null, 0.3);
    if (this.boss !== null) this.host.themeRate(null, 0.5);
    this.under = false;
    this.boss = null;
    this.plan = null;
    this.lastDuck.clear();
  }

  private special(on: TensionSpecial['on']): TensionSpecial | undefined {
    return this.plan?.specials?.find((s) => s.on === on);
  }

  private telegraph(move: string, windup: number, now: number): void {
    const end = now + windup;
    for (const sp of this.plan?.specials ?? []) {
      if (sp.on !== 'telegraph' || sp.move !== move) continue;
      switch (sp.do) {
        case 'lowpass':
          this.mixer.lowpass('tension', sp.hz, 0.15);
          this.sched.at(end, () => this.mixer.lowpass('tension', null, 0.3), 'tension');
          break;
        case 'riser': {
          // Only a generated riser: the legacy rise on every wind-up would be noise. A wind-up shorter
          // than the riser starts it part-way in, so it still ends with the wind-up.
          if (playable(this.engine.def(RISER))) this.engine.play(RISER, { at: Math.max(now, end - RISER_SEC), offset: Math.max(0, RISER_SEC - windup) });
          break;
        }
        case 'duck': {
          const release = this.mixer.hold('tension.duck', 'music', sp.db, 0.1, 0.4);
          this.releases.set('tension.duck', release);
          this.sched.at(end, () => {
            release();
            this.releases.delete('tension.duck');
          }, 'tension');
          break;
        }
        case 'hitDuck':
          this.sched.at(end, () => this.mixer.duck('music', sp.db, 0.25, 0.03, 0.3, 'tension.hit'), 'tension');
          break;
        case 'rate':
          this.host.themeRate(sp.up, windup);
          this.sched.at(end, () => {
            this.host.themeRate(sp.hit, 0.05);
            this.sched.at(end + 0.1, () => this.host.themeRate(null, 1), 'tension');
          }, 'tension');
          break;
      }
      this.host.log('tension', { special: sp.do, move, windup: Math.round(windup * 100) / 100 });
    }
  }

  private impact(on: 'bossImpact' | 'rockLand' | 'cue', now: number, cue?: CueName): void {
    for (const sp of this.plan?.specials ?? []) {
      if (sp.on !== on || sp.do !== 'duck' || (sp.on === 'cue' && sp.cue !== cue)) continue;
      const key = sp.on === 'cue' ? `cue:${sp.cue}` : on;
      const last = this.lastDuck.get(key) ?? -Infinity;
      if (now - last < sp.minGap) continue;
      this.lastDuck.set(key, now);
      this.mixer.duck('music', sp.db, 0.25, 0.03, 0.3, `tension.${key}`);
      if (sp.on === 'cue') this.host.log('tension', { special: 'duck', cue: sp.cue });
    }
  }

  private tinnitus(now: number): void {
    const t = TINNITUS_BY_FLASH[this.flash] ?? TINNITUS_BY_FLASH.full;
    this.mixer.duck('all-but-player', t.db, t.hold, 0.02, 0.8, 'tinnitus');
    if (t.lowpass !== null) {
      this.mixer.lowpass('tinnitus', t.lowpass, 0.05);
      this.sched.at(now + t.hold, () => this.mixer.lowpass('tinnitus', null, 0.8), 'tension');
    }
    if (t.ring > 0) playFirst(this.engine, [TINNITUS], { gain: t.ring }, false);
    this.host.log('tension', { special: 'tinnitus', flash: this.flash });
  }
}
