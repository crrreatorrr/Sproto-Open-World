/**
 * MusicDirector v2 (docs/audio/SOUND_ARCHITECTURE.md §3.8): one state machine over the title,
 * explore, combat, boss, victory and defeat music, with bar-quantised crossfades on the track that is
 * playing. Every row of §3.8's transition table is one method here; each logs `<from>→<to>` with
 * `{ from, to, reason, at }` (the ctx time it starts at), the track and more (`rt.log('music', …)`: the
 * QA "director state log", and `?audiolog=1`'s `window.__audioLog`).
 *
 * AUDIO_SPEC §9 "Music timing": the next bar at least 0.1 s ahead, the beat when that bar is more than
 * 2.5 s away, and a 1.5 s equal-power crossfade on a track with no tempo; boss p1 → p2 on the next bar,
 * carrying the play offset modulo the p2 loop, over a 0.4 s equal-power crossfade; the decoded loop's
 * length (`engine.loopLength`) is the grid's loop length when the engine knows it.
 *
 * It sees the sim only through the frame and the events (it sends no commands), and it talks to the
 * sound engine and the mixer only through `api.ts`. Tracks resolve through chains (`tracks.ts`), so a
 * theme that is not generated yet falls back (a boss to the legacy `musicBattle`), and plays itself
 * once its manifest entry has a file.
 */
import type { AppState } from '../../app/App';
import { GEAR_LOCK_TICKS } from '../../content/progression';
import { TICK_HZ } from '../../content/tuning';
import type { DungeonEvent } from '../../sim/dungeon/DungeonDirector';
import type { Entity, EntityId } from '../../sim/entity';
import type { SimEvent } from '../../sim/events';
import type {
  AudioFrame, AudioRuntime, AudioSettings, BossFamily, DuckTarget, MusicPlugin, MusicState, PlayOptions, Scope, SoundEngine, StreamHandle,
  Vec3Like, VoiceHandle,
} from '../api';
import {
  BossTension, FINAL_PHASE, finalPhase, hpPhase, INTRO_IMPACT, isEliteBoss, LEGACY_ROAR, PHASE_HIT, planOf, playFirst,
  RISER, RISER_SEC, type BossAudioPlan,
} from './bossTension';
import { LowHealth } from './lowHealth';
import { Stingers } from './stingers';
import {
  BOSS_P2_RATE, bossTracks, combatChain, DREAM_LOWPASS, DREAM_LUCID_LOWPASS, DREAM_RATE, DREAM_TRACKS, exploreTarget, gridOf, LUCID_LOW, MENU_TRACKS, musicReady, pick,
  playable, type ExploreTarget, type Grid,
} from './tracks';
import { barAfter, dbToGain, equalPowerAt, quantise, Scheduler, T, type Clock, type Quantum } from './transitions';

type State = MusicState['state'];

/** Combat holds this long after the last targeting (5 s gear lock + 3 s), so it never flaps. */
export const COMBAT_HOLD_TICKS = GEAR_LOCK_TICKS + 3 * TICK_HZ;
/** An elite boss engages within this range of me, and lets go beyond the second. */
export const ELITE_ENGAGE_M = 40;
export const ELITE_LEAVE_M = 55;
/** A boss of a family within this range (idle) loads its scope ahead of the fight. */
export const BOSS_PRELOAD_M = 80;
/** An elite (no intro state) is in its intro this long after it engages. */
export const ELITE_INTRO_SEC = 1.5;
/** The dungeon's boss encounters (no BossDef) are fought as this family. */
export const DUNGEON_BOSS_FAMILY: BossFamily = planOf('').family;
/** The respawn sound (owned here: `respawn` is a music-owned event) and today's stand-in. */
const RESPAWN = 'sfx_player_respawn';
const RESPAWN_LEGACY = { id: 'bossRise', rate: 1.25, gain: 0.45 } as const;
/** The Edge Warden's legacy strike and burn sounds. */
const EDGE_STRIKE_LEGACY = { id: 'bossRise', rate: 0.8, gain: 0.8 } as const;
const EDGE_BURN = 'sfx_boss_edge_burn_charge';
const EDGE_DIP_DB = -8;
/**
 * The pause modifier (§9): music −8 dB under a 900 Hz low-pass, ambience −10 dB. Effects −12 dB is
 * this game's own (a deviation): loops keep running under the menu (the heartbeat, boss loops, fires).
 */
export const PAUSE = { musicDb: -8, lowpass: 900, ambienceDb: -10, sfxDb: -12, attack: 0.15, release: 0.4 } as const;
/** An equal-power curve is this many linear ramps. */
const CURVE_STEPS = 6;

/** A music voice and what the director knows about it. */
interface Track {
  id: string;
  h: VoiceHandle;
  rate: number;
  grid: Grid | null;
  /** Its own level before the director's dips (linear). */
  level: number;
  /** The region track standing in for the dream track (slowed, low-passed). */
  dreamFx: boolean;
}

/** The boss being fought. */
interface Fight {
  id: EntityId;
  def: string;
  plan: BossAudioPlan;
  family: BossFamily;
  elite: boolean;
  /** A dungeon encounter boss: no entity to watch. */
  pseudo: boolean;
  /** Where it was last seen (its cries play there); null for a dungeon encounter. */
  pos: Vec3Like | null;
}

/** What `findBoss` sees this frame. */
interface BossSeen {
  id: EntityId;
  def: string;
  elite: boolean;
  pseudo: boolean;
  fighting: boolean;
  frac: number;
  entity?: Readonly<Entity>;
}

const PSEUDO_BOSS = -1 as EntityId;

const dist2 = (a: { x: number; z: number }, b: { x: number; z: number }): number => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;

export class MusicDirector implements MusicPlugin {
  private st: State = 'off';
  private family: BossFamily | null = null;
  private readonly engine: SoundEngine;
  private readonly sched = new Scheduler();
  private readonly low: LowHealth;
  private readonly stingers: Stingers;
  private readonly tension: BossTension;

  private menu: Track | null = null;
  private explore: Track | null = null;
  private combatTrack: Track | null = null;
  private boss: Track | null = null;
  /** Where each explore track was when it stopped: it resumes there. */
  private readonly kept = new Map<string, number>();
  /** Dips on the music track (dB) by key: the deepest wins. Stingers and the intro dip live here, not on the bus. */
  private readonly dips = new Map<string, number>();

  private f: AudioFrame | null = null;
  private wantMenu = false;
  /** The pause low-pass is on. */
  private pauseLp = false;
  /** The explore track to start when it has decoded: at, fade, and whether on an equal-power curve (no grid). */
  private pendingIn: { at: number; fade: number; ep: boolean } | null = null;
  /** A different explore track, and since when it has been wanted (row 3's hysteresis). */
  private candidate: { id: string; since: number } | null = null;
  private place: { key: string; since: number } | null = null;
  private readonly visited = new Set<string>();
  private dreaming = false;
  private lucidLow = false;
  private dreamFxOn = false;
  /** Played after a victory instead of the explore track (the Unsung's epilogue) until the place changes. */
  private override: { id: string; place: string } | null = null;

  private fight: Fight | null = null;
  private phase = 1;
  private bossSeenAt = 0;
  private introAt = 0;
  private readonly bossScopes = new Set<BossFamily>();
  private encounter = false;
  private dungeonBoss: string | null = null;
  private defeatAt = 0;
  private releases = new Map<string, () => void>();
  /** Voices with a stop scheduled (a crossfade's old track): stopped at once if the music is cut. */
  private readonly outgoing = new Set<VoiceHandle>();

  constructor(private readonly rt: AudioRuntime) {
    this.engine = rt.engine;
    const log = (what: string, data?: Record<string, unknown>) => rt.log('music', what, data);
    this.low = new LowHealth(rt.engine, rt.mixer, log);
    this.stingers = new Stingers(rt.engine, this.sched, {
      onStart: () => this.setDip('stinger', T.stingerDipDb, T.stingerAttack),
      onIdle: () => this.setDip('stinger', null, T.stingerRelease),
      log,
    });
    this.tension = new BossTension(rt.engine, rt.mixer, this.sched, {
      themeRate: (rate, ramp) => {
        const b = this.boss;
        if (!b) return;
        b.h.setRate(rate === null ? b.rate : b.rate * rate, ramp);
      },
      log,
    });
  }

  // ------------------------------------------------------------- MusicState
  get state(): State {
    return this.st;
  }

  get bossFamily(): BossFamily | null {
    return this.family;
  }

  get lowHealth(): boolean {
    return this.low.active;
  }

  get stinger(): string | null {
    return this.stingers.current;
  }

  // ------------------------------------------------------------- plugin entries
  /** Row 1: the title is showing (its music starts once the context runs). */
  title(): void {
    if (this.st !== 'off' && this.st !== 'menu') this.end();
    this.wantMenu = true;
    this.tryMenu();
  }

  frame(f: AudioFrame): void {
    this.f = f;
    const now = this.engine.now();
    this.sched.pump(now);
    const me = f.player;
    const v = me?.vitals;
    const alive = !!v && v.hp > 0;
    this.low.frame(v ? v.hp / Math.max(1, v.hpMax) : null, alive, f);
    const seen = this.findBoss(f);
    this.tension.frame(seen?.entity);
    this.dreamMods(f);
    const target = exploreTarget(this.engine, f);
    this.trackPlace(target, now);

    switch (this.st) {
      case 'off':
      case 'menu':
        this.leaveMenu(now);
        this.playing(f, seen, target, now);
        return;
      case 'explore':
      case 'combat':
        this.playing(f, seen, target, now);
        return;
      case 'boss_intro':
      case 'boss_p1':
      case 'boss_p2':
        this.bossTick(seen, now);
        return;
      case 'defeat':
        // A respawn we did not hear about (a dungeon checkpoint): back after a while alive.
        if (alive && now - this.defeatAt > 5) this.respawned('alive');
        return;
      case 'victory':
        return;
    }
  }

  mix(app: AppState): void {
    this.sched.pump(this.engine.now());
    this.low.mix(app);
    const paused = app === 'paused';
    this.holdIf('pause.music', paused, 'music', PAUSE.musicDb);
    this.holdIf('pause.sfx', paused, 'sfx', PAUSE.sfxDb);
    this.holdIf('pause.ambience', paused, 'ambience', PAUSE.ambienceDb);
    if (paused !== this.pauseLp) {
      this.pauseLp = paused;
      this.rt.mixer.lowpass('pause', paused ? PAUSE.lowpass : null, paused ? PAUSE.attack : PAUSE.release);
    }
    this.tryMenu();
  }

  /** The tinnitus softens with "Screen flashes" reduced or off. */
  settings(s: Readonly<AudioSettings>): void {
    if (s.flash === 'full' || s.flash === 'reduced' || s.flash === 'off') this.tension.flash = s.flash;
  }

  event(e: SimEvent, f: AudioFrame): void {
    this.f ??= f;
    this.tension.event(e, f.me);
    const mine = 'entity' in e && e.entity === f.me && f.me !== null;
    switch (e.type) {
      case 'bossIntro': {
        const b = f.view.get(e.boss);
        if (b?.brain) this.bossIntro(this.fightOf(e.boss, b.brain.def, false, b), 'bossIntro');
        return;
      }
      case 'bossPhase':
        if (this.fight && this.fight.id === e.boss) {
          if (this.st === 'boss_intro') this.toP1('phase');
          this.phaseUp(e.phase);
        }
        return;
      case 'bossDefeated':
        if (!this.fight || this.fight.id === e.boss) {
          const b = f.view.get(e.boss);
          this.victory(this.fight ?? this.fightOf(e.boss, b?.brain?.def ?? '', false, b), 'bossDefeated');
        }
        return;
      case 'death':
        if (f.me !== null && e.entity === f.me) this.defeat();
        else if (this.fight?.elite && e.entity === this.fight.id) this.victory(this.fight, 'elite death');
        return;
      case 'respawn':
        if (mine) this.respawned('respawn');
        return;
      case 'levelUp':
        if (mine) this.stingers.play('stg_level_up');
        return;
      case 'questComplete':
        if (mine) this.stingers.play('stg_quest_complete');
        return;
      case 'waveClear':
        this.stingers.play('stg_quest_complete');
        return;
      // The dream's world sounds are WP4's ids, played here because music owns these moments (§3.7).
      case 'dreamStart':
        if (!mine) return;
        this.engine.play('sfx_sleep');
        this.stingers.play('stg_dream_enter');
        return;
      case 'dreamEnd':
        if (!mine) return;
        if (e.reason === 'hurt') this.engine.play('sfx_dream_break');
        else this.engine.play('sfx_wake');
        this.stingers.play('stg_dream_wake');
        return;
      case 'edgeWarden':
        this.edgeWarden(e.phase, mine);
        return;
      default:
        return;
    }
  }

  /** Row 17: dungeon encounters fight like camps, a boss encounter like a boss (family tyrant). */
  dungeon(e: DungeonEvent, f: AudioFrame): void {
    this.f ??= f;
    switch (e.type) {
      case 'encounterStarted':
        this.encounter = true;
        // The lockdown door seals (WP4's sound; music owns the moment).
        if (e.lockdownDoorId) this.engine.play('sfx_door_seal');
        if (e.boss) {
          this.dungeonBoss = e.boss;
          this.bossIntro(this.fightOf(PSEUDO_BOSS, e.boss, true), 'encounterStarted');
        }
        return;
      case 'encounterCleared':
        this.encounter = false;
        if (e.boss && this.fight?.pseudo) this.victory(this.fight, 'encounterCleared');
        this.dungeonBoss = null;
        return;
      case 'dungeonCleared':
        this.stingers.play('stg_quest_complete');
        return;
      case 'playerRespawn':
        // The encounter resets at the checkpoint.
        this.encounter = false;
        this.dungeonBoss = null;
        this.low.clear('respawn');
        if (this.st === 'defeat') this.respawned('playerRespawn');
        return;
      default:
        return;
    }
  }

  /** Row 15: quit to the title. Everything out over a second; holds and scopes released. */
  end(): void {
    const from = this.st;
    this.st = 'off';
    this.stopAll(T.endOut);
    this.stingers.clear();
    this.low.clear('end');
    this.tension.clear();
    this.sched.clear();
    for (const release of this.releases.values()) release();
    this.releases.clear();
    this.dips.clear();
    if (this.pauseLp) {
      this.pauseLp = false;
      this.rt.mixer.lowpass('pause', null, 0.5);
    }
    this.rt.mixer.lowpass('dream', null, 0.5);
    this.rt.mixer.lowpass('dreamLucid', null, 0.5);
    for (const fam of this.bossScopes) this.engine.releaseScope(`boss:${fam}`);
    this.bossScopes.clear();
    this.fight = null;
    this.family = null;
    this.kept.clear();
    this.visited.clear();
    this.candidate = this.place = this.pendingIn = this.override = null;
    this.encounter = false;
    this.dungeonBoss = null;
    this.dreaming = this.lucidLow = this.dreamFxOn = false;
    this.wantMenu = false;
    if (from !== 'off') this.log(from, 'off', { reason: 'end', at: this.engine.now() });
  }

  // ------------------------------------------------------------- explore and combat
  /** Row 2 (and a start with no title): the title track goes on the bar; the explore track follows. */
  private leaveMenu(now: number): void {
    this.wantMenu = false;
    const m = this.menu;
    const from = this.st;
    this.st = 'explore';
    if (m) {
      const q = quantise(now, this.clock(m), 'bar');
      this.goOut(m, q.at, q.gridless ? T.gridless : T.menuOut, q.gridless);
      this.menu = null;
      this.pendingIn = { at: q.at, fade: q.gridless ? T.gridless : T.exploreIn, ep: q.gridless };
    } else this.pendingIn = { at: now, fade: T.menuIn, ep: false };
    this.log(from, 'explore', { at: this.pendingIn.at, reason: 'play' });
  }

  /** Explore and combat: a boss takes over, combat comes and goes, the region track follows the player. */
  private playing(f: AudioFrame, seen: BossSeen | null, target: ExploreTarget | null, now: number): void {
    if (seen) {
      this.bossIntro(this.fightOf(seen.id, seen.def, seen.pseudo, seen.entity), 'frame');
      return;
    }
    const inCombat = this.inCombat(f, GEAR_LOCK_TICKS);
    if (this.st === 'explore') {
      if (inCombat) this.toCombat(now);
      else this.exploreTick(target, now);
    } else if (!this.inCombat(f, COMBAT_HOLD_TICKS)) this.combatToExplore(target, now);
  }

  /** Row 3 (and starting the explore track): a new region track takes over after 3 s, on the bar. */
  private exploreTick(target: ExploreTarget | null, now: number): void {
    if (this.explore && !this.explore.h.alive) this.explore = null;
    if (!target) return;
    if (this.override) {
      if (target.place === this.override.place && !target.dreamFx && this.explore?.id === this.override.id) return;
      this.override = null;
    }
    const cur = this.explore;
    if (cur && cur.id === target.id) {
      this.candidate = null;
      this.applyDreamFx(cur, target.dreamFx);
      return;
    }
    const immediate = !cur || this.dreamToggled(cur, target);
    if (!this.candidate || this.candidate.id !== target.id) this.candidate = { id: target.id, since: now };
    if (!immediate && now - this.candidate.since < T.regionStable) return;
    if (!musicReady(this.engine, target.id)) {
      this.load(target.id);
      return;
    }
    this.candidate = null;
    if (!cur) {
      const p = this.pendingIn;
      this.pendingIn = null;
      const at = Math.max(now, p?.at ?? now);
      this.explore = this.bringIn(target, at, p?.fade ?? T.menuIn, !!p?.ep);
      this.log('explore', 'explore', { track: target.id, at, reason: 'start' });
      return;
    }
    // The dream changes now over 2 s; a region change waits for the bar and crossfades over 4 s.
    const dream = this.dreamToggled(cur, target);
    const q = dream ? { at: now, q: 'now' as Quantum, gridless: false } : quantise(now, this.clock(cur), 'bar');
    const dur = dream ? T.dreamXfade : q.gridless ? T.gridless : T.regionXfade;
    const next = this.startExplore(target, q.at, 0, 0);
    this.keep(cur);
    this.equalPower(cur, next, q.at, dur);
    this.explore = next;
    this.log('explore', 'explore', { track: target.id, fromTrack: cur.id, at: q.at, q: q.q, reason: dream ? 'dream' : 'region' });
  }

  /** The dream starts or ends between the playing track and the wanted one (row 16, not row 3). */
  private dreamToggled(cur: Track, target: ExploreTarget): boolean {
    return DREAM_TRACKS.includes(cur.id) !== DREAM_TRACKS.includes(target.id) || cur.dreamFx !== target.dreamFx;
  }

  /** Row 4: on the beat, explore drops to silence (it keeps running) and combat comes in from bar 1. */
  private toCombat(now: number): void {
    const lead = this.explore ?? this.menu;
    const q = quantise(now, lead ? this.clock(lead) : null, 'beat');
    const ex = this.explore;
    const id = pick(this.engine, combatChain(this.f), true);
    if (q.gridless) {
      // No tempo: an equal-power crossfade, now, over 1.5 s (explore keeps running, silent).
      if (ex) this.curve(ex, q.at, T.gridless, 0, 'explore');
      this.combatTrack = id ? this.startTrack(id, { at: q.at, level: 0 }) : null;
      if (this.combatTrack) this.curve(this.combatTrack, q.at, T.gridless, 1, 'combat');
    } else {
      if (ex) this.sched.at(q.at, () => this.setLevel(ex, 0, T.exploreToSilence), 'explore');
      this.combatTrack = id ? this.startTrack(id, { at: q.at, fadeIn: T.combatIn, level: 1 }) : null;
    }
    this.st = 'combat';
    this.log('explore', 'combat', { track: id, at: q.at, q: q.q, reason: 'targeted' });
  }

  /** Row 5: 8 s after the last targeting, on combat's bar: combat out over 3 s, explore back over 2.5 s. */
  private combatToExplore(target: ExploreTarget | null, now: number): void {
    const c = this.combatTrack;
    const q = quantise(now, c ? this.clock(c) : null, 'bar');
    this.sched.cancel('combat');
    if (c) this.goOut(c, q.at, q.gridless ? T.gridless : T.combatOut, q.gridless);
    this.combatTrack = null;
    this.st = 'explore';
    this.exploreBack(target, q.at, q.gridless ? T.gridless : T.exploreBack, q.gridless);
    this.log('combat', 'explore', { track: this.explore?.id ?? target?.id ?? null, at: q.at, q: q.q, reason: 'calm' });
  }

  /**
   * Bring the explore track back at `at` over `fade` (`ep`: on an equal-power curve, the no-tempo
   * crossfade): the same voice if it still runs, else from its kept place.
   */
  private exploreBack(target: ExploreTarget | null, at: number, fade: number, ep = false): void {
    const ex = this.explore;
    if (ex && ex.h.alive && (!target || ex.id === target.id)) {
      if (ep) this.curve(ex, at, fade, 1, 'explore');
      else this.sched.at(at, () => this.setLevel(ex, 1, fade), 'explore');
      return;
    }
    if (ex) {
      this.keep(ex);
      ex.h.stop(0.1);
      this.explore = null;
    }
    if (!target) return;
    if (musicReady(this.engine, target.id)) this.explore = this.bringIn(target, at, fade, ep);
    else {
      this.load(target.id);
      this.pendingIn = { at, fade, ep };
    }
  }

  // ------------------------------------------------------------- bosses
  /** Row 6: the intro. The track dips, the intro sting plays, the boss's scope loads. */
  private bossIntro(fight: Fight, reason: string): void {
    if (this.st === 'boss_intro' || this.st === 'boss_p1' || this.st === 'boss_p2') return;
    if (this.st === 'victory' || this.st === 'defeat') return;
    const from = this.st;
    const now = this.engine.now();
    if (from === 'off' || from === 'menu') this.leaveMenu(now);
    this.fight = fight;
    this.family = fight.family;
    this.phase = 1;
    this.bossSeenAt = now;
    this.introAt = now;
    this.loadBoss(fight.family);
    this.tension.begin(fight.id, fight.plan);
    this.setDip('intro', fight.plan.introDipDb ?? (fight.elite || fight.pseudo ? -12 : -18), T.introDipRamp);
    this.stingers.play('stg_boss_intro', fight.family);
    // The boss's own cry: a BossDef boss keeps today's roar until its cry is generated.
    // At the boss (spatial once the cry is generated; the legacy roar through Howler stays centred).
    playFirst(this.engine, [fight.plan.intro, fight.elite || fight.pseudo ? undefined : LEGACY_ROAR], this.cryAt(fight), !fight.elite && !fight.pseudo);
    this.holdIf('boss.ambience', true, 'ambience', -7);
    this.st = 'boss_intro';
    this.log(from, 'boss_intro', { boss: fight.def, family: fight.family, at: now, reason });
  }

  /** Row 7: the fight starts. The old track goes, the theme starts at bar 1 with the intro impact. */
  private toP1(reason: string): void {
    const fight = this.fight;
    if (!fight || this.st !== 'boss_intro') return;
    const now = this.engine.now();
    const at = now + T.themeLead;
    for (const t of [this.explore, this.combatTrack, this.menu]) {
      if (!t) continue;
      if (t === this.explore) this.keep(t);
      t.h.stop(T.oldOut);
    }
    this.explore = this.combatTrack = this.menu = null;
    this.pendingIn = null;
    this.dips.delete('intro');
    const id = pick(this.engine, bossTracks(fight.family).base, true);
    this.boss = id ? this.startTrack(id, { at, level: 1 }) : null;
    playFirst(this.engine, [INTRO_IMPACT], { at });
    this.st = 'boss_p1';
    this.log('boss_intro', 'boss_p1', { track: id, at, reason });
  }

  /** Rows 8 and 9: a phase. The riser ends on a bar with the hit; the final phase changes the theme there. */
  private phaseUp(phase: number): void {
    const fight = this.fight;
    if (!fight || phase <= this.phase) return;
    this.phase = phase;
    const now = this.engine.now();
    const b = this.boss;
    // A generated riser is timed to end on the bar (the first one a whole riser ahead); the legacy
    // rise plays at once, as it always did, and the change goes on the next bar (§9).
    const riser = playable(this.engine.def(RISER));
    const at = barAfter(now, b ? this.clock(b) : null, riser ? RISER_SEC + T.minLead : T.minLead);
    if (riser) this.engine.play(RISER, { at: at - RISER_SEC });
    else playFirst(this.engine, [RISER]);
    playFirst(this.engine, [PHASE_HIT], { at });
    const final = phase >= (fight.elite || fight.pseudo ? finalPhase(fight.plan) : FINAL_PHASE);
    if (!final) {
      if (b) {
        // The lift is the theme's level from now (so a p2 that follows takes it); heard from the bar.
        b.level *= dbToGain(T.phaseLiftDb);
        this.sched.at(at, () => b.h.setGain(b.level * this.dipGain(), 0.1), 'boss');
      }
      this.log(this.st, this.st, { track: b?.id ?? null, at, phase, reason: 'phase' });
      return;
    }
    const p2 = pick(this.engine, bossTracks(fight.family).p2, true);
    const next = p2 ? this.startTrack(p2, { at, level: 0, offset: b ? this.carry(b, at, p2) : 0 }) : null;
    if (next) {
      // §9: on the bar, p2 carries p1's place (modulo its own loop), over a 0.4 s equal-power crossfade.
      const level = b?.level ?? 1;
      if (b) this.equalPower(b, next, at, T.phaseXfade, 'boss', level);
      else this.curve(next, at, T.phaseXfade, level, 'boss');
      this.boss = next;
    } else if (b) {
      // No `_p2` file: the base theme quickens (the legacy behaviour).
      this.sched.at(at, () => {
        b.rate *= BOSS_P2_RATE;
        b.h.setRate(b.rate, T.baseOut);
      }, 'boss');
    }
    const from = this.st;
    this.st = 'boss_p2';
    this.log(from, 'boss_p2', { track: p2 ?? b?.id ?? null, at, phase, reason: p2 ? 'phase' : 'phase (rate)' });
  }

  /** Each frame in a fight: the intro ends, an elite's health crosses a phase, the boss is gone. */
  private bossTick(seen: BossSeen | null, now: number): void {
    const fight = this.fight;
    if (!fight) return;
    if (!seen || seen.id !== fight.id) {
      if (now - this.bossSeenAt >= T.bossGone) this.bossGone(now);
      return;
    }
    this.bossSeenAt = now;
    const p = seen.entity?.tf?.pos;
    if (p) fight.pos = { x: p.x, y: p.y, z: p.z };
    if (this.st === 'boss_intro') {
      const ready = fight.elite || fight.pseudo ? now - this.introAt >= ELITE_INTRO_SEC : seen.fighting;
      if (ready) this.toP1(fight.elite || fight.pseudo ? 'engaged' : 'fight');
      return;
    }
    if (fight.elite) this.phaseUp(hpPhase(fight.plan, seen.frac));
  }

  /** Row 10: the final blow. Near-silence for 220 ms, then the death and the victory stinger. */
  private victory(fight: Fight, reason: string): void {
    if (this.st === 'victory' || this.st === 'defeat' || this.st === 'off' || this.st === 'menu') return;
    const from = this.st;
    const now = this.engine.now();
    this.finalBlow();
    this.stopAll(T.themeOut);
    this.sched.cancel('boss');
    this.tension.clear();
    this.dips.delete('intro');
    this.release('boss.ambience');
    this.unloadBoss(fight.family);
    this.fight = null;
    this.st = 'victory';
    const at = now + T.finalBlowHold;
    const plan = fight.plan;
    const cry = this.cryAt(fight);
    this.sched.at(at, () => {
      playFirst(this.engine, [plan.death], cry);
      this.stingers.play('stg_victory', fight.family, () => {
        this.sched.at(this.engine.now() + T.afterStinger, () => this.leaveVictory(plan), 'victory');
      });
    }, 'victory');
    // The explore track decodes again while the stinger plays.
    const target = this.f ? exploreTarget(this.engine, this.f) : null;
    if (target) this.load(target.id);
    this.log(from, 'victory', { boss: fight.def, at, reason });
  }

  /** Row 11: back to explore (or combat) over 3 s; the Unsung's epilogue instead, when it exists. */
  private leaveVictory(plan: BossAudioPlan): void {
    if (this.st !== 'victory') return;
    const now = this.engine.now();
    this.family = null;
    const f = this.f;
    const target = f ? exploreTarget(this.engine, f) : null;
    if (plan.epilogue && playable(this.engine.def(plan.epilogue)) && target) {
      this.explore = this.startTrack(plan.epilogue, { at: now, fadeIn: T.victoryIn, level: 1 });
      this.override = { id: plan.epilogue, place: target.place };
      this.st = 'explore';
      this.log('victory', 'explore', { track: plan.epilogue, at: now, reason: 'epilogue' });
      return;
    }
    if (f && this.inCombat(f, GEAR_LOCK_TICKS)) {
      const id = pick(this.engine, combatChain(f), true);
      this.combatTrack = id ? this.startTrack(id, { at: now, fadeIn: T.victoryIn, level: 1 }) : null;
      this.st = 'combat';
      this.log('victory', 'combat', { track: id, at: now, reason: 'stinger end' });
      return;
    }
    this.st = 'explore';
    this.exploreBack(target, now, T.victoryIn);
    this.log('victory', 'explore', { track: target?.id ?? null, at: now, reason: 'stinger end' });
  }

  /** Row 14: no boss in intro or fight for 1 s, and no `bossDefeated` (it fled, or the fight reset). */
  private bossGone(now: number): void {
    const fight = this.fight;
    if (!fight) return;
    const from = this.st;
    const b = this.boss;
    const q = quantise(now, b ? this.clock(b) : null, 'bar');
    const fade = q.gridless ? T.gridless : T.bossOut;
    if (b) this.goOut(b, q.at, fade, q.gridless);
    this.boss = null;
    this.sched.cancel('boss');
    this.tension.clear();
    this.setDip('intro', null, T.introDipRamp);
    this.release('boss.ambience');
    this.unloadBoss(fight.family);
    this.fight = null;
    this.family = null;
    this.dungeonBoss = null;
    const f = this.f;
    if (this.combatTrack) this.st = 'combat';
    else {
      this.st = 'explore';
      this.exploreBack(f ? exploreTarget(this.engine, f) : null, q.at, fade, q.gridless);
    }
    this.log(from, this.st, { track: this.combatTrack?.id ?? this.explore?.id ?? null, at: q.at, reason: 'boss gone' });
  }

  // ------------------------------------------------------------- defeat and respawn
  /** Row 12: my death. The music goes in 0.4 s, the defeat stinger plays, low health clears. */
  private defeat(): void {
    if (this.st === 'defeat' || this.st === 'off') return;
    const from = this.st;
    const now = this.engine.now();
    this.stopAll(T.defeatOut);
    this.pendingIn = null;
    this.sched.cancel('boss');
    this.sched.cancel('explore');
    this.sched.cancel('victory');
    this.low.clear('death');
    if (this.fight) {
      this.tension.clear();
      this.unloadBoss(this.fight.family);
      this.fight = null;
    }
    this.family = null;
    this.dips.delete('intro');
    this.release('boss.ambience');
    this.stingers.play('stg_defeat');
    this.st = 'defeat';
    this.defeatAt = now;
    this.log(from, 'defeat', { at: now, reason: 'death' });
  }

  /** Row 13: my respawn. Explore again a second later, in over 2.5 s. */
  private respawned(reason: string): void {
    this.low.clear('respawn');
    if (reason === 'respawn') {
      if (!playFirst(this.engine, [RESPAWN], undefined, false)) {
        this.engine.play(RESPAWN_LEGACY.id, { rate: RESPAWN_LEGACY.rate, gain: RESPAWN_LEGACY.gain });
      }
    }
    if (this.st !== 'defeat') return;
    const at = this.engine.now() + T.respawnDelay;
    this.st = 'explore';
    const target = this.f ? exploreTarget(this.engine, this.f) : null;
    this.exploreBack(target, at, T.respawnIn);
    this.log('defeat', 'explore', { track: target?.id ?? null, at, reason });
  }

  // ------------------------------------------------------------- the Edge Warden
  private edgeWarden(phase: 'appear' | 'strike' | 'burn' | 'leave', mine: boolean): void {
    switch (phase) {
      case 'appear':
        if (!mine) return;
        this.stingers.play('stg_edge_warning');
        this.setDip('edge', EDGE_DIP_DB, 0.5);
        return;
      case 'strike':
        this.engine.play(EDGE_STRIKE_LEGACY.id, { rate: EDGE_STRIKE_LEGACY.rate, gain: EDGE_STRIKE_LEGACY.gain });
        return;
      case 'burn':
        playFirst(this.engine, [EDGE_BURN]);
        return;
      case 'leave':
        this.setDip('edge', null, 1.5);
        return;
    }
  }

  // ------------------------------------------------------------- inputs
  /** Combat by the Gear tab's rule (targeted within `ticks`), or a dungeon encounter running. */
  private inCombat(f: AudioFrame, ticks: number): boolean {
    if (this.encounter) return true;
    const c = f.player?.combat;
    return !!c && f.view.now - c.targetedAt < ticks;
  }

  /** The boss fight on screen (a BossDef boss in intro or fight, an elite boss on me, a dungeon boss). Also loads scopes ahead. */
  private findBoss(f: AudioFrame): BossSeen | null {
    if (this.dungeonBoss !== null) return { id: PSEUDO_BOSS, def: this.dungeonBoss, elite: false, pseudo: true, fighting: true, frac: 1 };
    const me = f.player;
    const pos = me?.tf.pos;
    let found: BossSeen | null = null;
    const near = new Set<BossFamily>();
    for (const e of f.view.entities) {
      const brain = e.brain;
      if (!brain) continue;
      const b = e.boss;
      if (b) {
        if (b.state === 'intro' || b.state === 'fight') {
          found ??= { id: e.id, def: brain.def, elite: false, pseudo: false, fighting: b.state === 'fight', frac: frac(e), entity: e };
          near.add(planOf(brain.def).family);
        } else if (b.state === 'idle' && pos && dist2(e.tf.pos, pos) <= BOSS_PRELOAD_M ** 2) near.add(planOf(brain.def).family);
        continue;
      }
      if (!isEliteBoss(brain.def) || !pos) continue;
      const alive = (e.vitals?.hp ?? 0) > 0;
      if (!alive) continue;
      const d2 = dist2(e.tf.pos, pos);
      if (d2 <= BOSS_PRELOAD_M ** 2) near.add(planOf(brain.def).family);
      const range = this.fight?.id === e.id ? ELITE_LEAVE_M : ELITE_ENGAGE_M;
      if (!found && brain.target === me?.id && brain.state === 'engage' && d2 <= range ** 2) {
        found = { id: e.id, def: brain.def, elite: true, pseudo: false, fighting: true, frac: frac(e), entity: e };
      }
    }
    if (this.fight) near.add(this.fight.family);
    for (const fam of near) this.loadBoss(fam);
    for (const fam of this.bossScopes) if (!near.has(fam)) this.unloadBoss(fam);
    return found;
  }

  private fightOf(id: EntityId, def: string, pseudo: boolean, e?: Readonly<Entity>): Fight {
    // A dungeon boss with no row of its own is a tyrant (planOf's default).
    const plan = planOf(def);
    const p = pseudo ? undefined : e?.tf?.pos;
    return { id, def, plan, family: plan.family, elite: !pseudo && isEliteBoss(def), pseudo, pos: p ? { x: p.x, y: p.y, z: p.z } : null };
  }

  /**
   * Where a boss's cry plays: at the boss, following it while it lives and staying where it was last
   * seen after (its death plays 220 ms after the final blow). Undefined (centred) with no position.
   */
  private cryAt(fight: Fight): PlayOptions | undefined {
    if (fight.pseudo) return undefined;
    const id = fight.id;
    const read = (): Vec3Like | null => {
      const p = this.f?.view.get(id)?.tf?.pos;
      return p ? { x: p.x, y: p.y, z: p.z } : null;
    };
    let last = read() ?? fight.pos;
    if (!last) return undefined;
    return { pos: last, follow: () => (last = read() ?? last) };
  }

  /** Row 10's near-silence (§9): music and ambience −30 dB, every other sound but mine −12 dB; 10 / 220 / 300 ms. */
  private finalBlow(): void {
    const duck = (target: DuckTarget, db: number) => this.rt.mixer.duck(target, db, T.finalBlowHold, T.finalBlowAttack, T.finalBlowRelease, 'finalBlow');
    duck('music', T.finalBlowDb);
    duck('ambience', T.finalBlowDb);
    for (const g of ['enemy', 'boss', 'world'] as const) duck(`sfx.${g}`, T.finalBlowSfxDb);
    duck('voice', T.finalBlowSfxDb);
  }

  /** Row 16's modifiers: lucidity darkens the dream; the stand-in region track is low-passed. */
  private dreamMods(f: AudioFrame): void {
    this.dreaming = !!f.view.dreaming;
    const lucidLow = this.dreaming && f.view.lucidity < LUCID_LOW;
    if (lucidLow !== this.lucidLow) {
      this.lucidLow = lucidLow;
      this.rt.mixer.lowpass('dreamLucid', lucidLow ? DREAM_LUCID_LOWPASS : null, 1);
    }
  }

  /** The explore track as the dream's stand-in: slowed and low-passed while dreaming. */
  private applyDreamFx(t: Track, on: boolean): void {
    if (t.dreamFx !== on) {
      t.dreamFx = on;
      t.rate = on ? DREAM_RATE : 1;
      t.h.setRate(t.rate, T.dreamXfade);
    }
    if (on !== this.dreamFxOn) {
      this.dreamFxOn = on;
      this.rt.mixer.lowpass('dream', on ? DREAM_LOWPASS : null, T.dreamXfade);
    }
  }

  /** The discovery stinger: the first arrival in a place this session (never the starting place). */
  private trackPlace(target: ExploreTarget | null, now: number): void {
    if (!target || (this.st !== 'explore' && this.st !== 'combat')) return;
    if (this.place?.key !== target.place) this.place = { key: target.place, since: now };
    if (now - this.place.since < T.regionStable || this.visited.has(target.place)) return;
    const first = this.visited.size === 0;
    this.visited.add(target.place);
    if (!first) this.stingers.play('stg_region_discover');
  }

  // ------------------------------------------------------------- the menu
  /** Row 1: the title track, once the context runs and it has decoded. */
  private tryMenu(): void {
    if (!this.wantMenu || this.st !== 'off' || this.rt.mixer.locked) return;
    const id = pick(this.engine, MENU_TRACKS);
    if (!id) {
      this.wantMenu = false;
      return;
    }
    if (!musicReady(this.engine, id)) {
      this.load(id);
      return;
    }
    this.wantMenu = false;
    const now = this.engine.now();
    this.menu = this.startTrack(id, { at: now, fadeIn: T.menuIn, level: 1 });
    this.st = 'menu';
    this.log('off', 'menu', { track: id, at: now, reason: 'title' });
  }

  // ------------------------------------------------------------- voices
  private startTrack(id: string, o: { at: number; fadeIn?: number; level: number; offset?: number; rate?: number; dreamFx?: boolean }): Track | null {
    const rate = o.rate ?? 1;
    const gain = o.level * this.dipGain();
    // A low-memory device streams music (never decoded): it starts now, from the top, with no grid
    // (every transition on it is `now` with 1.5 s equal-power crossfades) and no rate change. Bar
    // quantisation would need a stream position and a scheduled start, which media elements do not give.
    // The start level is honoured, so a 0-level start rises on the director's curve.
    if (this.engine.streamMusic && this.engine.def(id)?.dir !== 'legacy') {
      const s = this.engine.stream(id, { gain, fadeIn: o.fadeIn });
      if (s) return { id, h: streamVoice(s, this.engine.now()), rate: 1, grid: null, level: o.level, dreamFx: !!o.dreamFx };
    }
    const h = this.engine.play(id, { at: o.at, offset: o.offset ?? 0, fadeIn: o.fadeIn, loop: true, gain, rate });
    if (!h) return null;
    return { id, h, rate, grid: gridOf(this.engine.def(id)), level: o.level, dreamFx: !!o.dreamFx };
  }

  /** An explore track from its kept place (rounded down to its bar), slowed if it stands in for the dream. */
  private startExplore(target: ExploreTarget, at: number, fadeIn: number, level: number): Track | null {
    const grid = this.decodedGrid(target.id, gridOf(this.engine.def(target.id)));
    const kept = this.kept.get(target.id) ?? 0;
    const offset = grid ? Math.floor(kept / grid.barLen + 1e-9) * grid.barLen : kept;
    const t = this.startTrack(target.id, { at, fadeIn: fadeIn > 0 ? fadeIn : undefined, level, offset, rate: target.dreamFx ? DREAM_RATE : 1, dreamFx: target.dreamFx });
    if (target.dreamFx !== this.dreamFxOn) {
      this.dreamFxOn = target.dreamFx;
      this.rt.mixer.lowpass('dream', target.dreamFx ? DREAM_LOWPASS : null, T.dreamXfade);
    }
    return t;
  }

  /** An equal-power crossfade from `a` (stopped at the end) to `b` (up to `to`), starting at `at`. */
  private equalPower(a: Track, b: Track | null, at: number, dur: number, tag = 'explore', to = 1): void {
    this.curve(a, at, dur, 0);
    if (b) this.curve(b, at, dur, to, tag);
    this.stopAt(a, at + dur, 0.05);
  }

  /**
   * Move a track's level to `to` over `dur` from `at` on the equal-power curve (a rise on sin, a fall
   * on cos), in `CURVE_STEPS` steps the engine ramps between. Its start level is read when it starts.
   */
  private curve(t: Track, at: number, dur: number, to: number, tag?: string): void {
    const step = dur / CURVE_STEPS;
    let from = NaN;
    for (let i = 1; i <= CURVE_STEPS; i++) {
      this.sched.at(at + (i - 1) * step, () => {
        if (Number.isNaN(from)) from = t.level;
        t.level = equalPowerAt(from, to, i / CURVE_STEPS);
        t.h.setGain(t.level * this.dipGain(), step);
      }, tag);
    }
  }

  /** A track out at `at` over `fade`, then stopped: the engine's fade, or (`ep`, no tempo) the equal-power curve. */
  private goOut(t: Track, at: number, fade: number, ep: boolean): void {
    if (!ep) {
      this.stopAt(t, at, fade);
      return;
    }
    this.curve(t, at, fade, 0);
    this.stopAt(t, at + fade, 0.05);
  }

  /** An explore track in at `at` over `fade`: the engine's fade, or (`ep`, no tempo) the equal-power curve from silence. */
  private bringIn(target: ExploreTarget, at: number, fade: number, ep: boolean): Track | null {
    if (!ep) return this.startExplore(target, at, fade, 1);
    const t = this.startExplore(target, at, 0, 0);
    if (t) this.curve(t, at, fade, 1, 'explore');
    return t;
  }

  /** Stop a voice at a future time (it is cut at once if the music stops first). */
  private stopAt(t: Track, at: number, fade: number): void {
    this.outgoing.add(t.h);
    this.sched.at(at, () => {
      this.outgoing.delete(t.h);
      t.h.stop(fade);
    });
  }

  /** Every music voice out over `fade` (the explore track keeps its place). */
  private stopAll(fade: number): void {
    if (this.explore) this.keep(this.explore);
    for (const t of [this.menu, this.explore, this.combatTrack, this.boss]) t?.h.stop(fade);
    for (const h of this.outgoing) h.stop(fade);
    this.outgoing.clear();
    this.menu = this.explore = this.combatTrack = this.boss = null;
  }

  private setLevel(t: Track, level: number, ramp: number): void {
    t.level = level;
    t.h.setGain(level * this.dipGain(), ramp);
  }

  /** Remember an explore track's place, so it resumes there. */
  private keep(t: Track): void {
    const p = t.h.position();
    if (Number.isFinite(p)) this.kept.set(t.id, p);
  }

  /** Where a track is (`position()` is loop time, the encoder lead excluded), on its decoded grid. */
  private clock(t: Track): Clock {
    const p = t.h.position();
    return { grid: this.decodedGrid(t.id, t.grid), pos: Number.isFinite(p) ? p : 0, rate: t.rate };
  }

  /**
   * §9: the decoded loop is the bar grid's truth. With the engine's `loopLength`, a bar is that length
   * over the manifest's bars (and a beat its share of the bar); else the manifest's grid as it is.
   */
  private decodedGrid(id: string, g: Grid | null): Grid | null {
    if (!g) return null;
    const L = this.decodedLoop(id);
    const bars = this.engine.def(id)?.music?.bars;
    if (!(L > 0) || !bars || !(bars > 0)) return g;
    const barLen = L / bars;
    return { barLen, beatLen: (barLen * g.beatLen) / g.barLen, loopLen: L };
  }

  /** The engine's decoded loop length for an id, or NaN. */
  private decodedLoop(id: string): number {
    const L = this.engine.loopLength?.(id);
    return typeof L === 'number' && Number.isFinite(L) && L > 0 ? L : NaN;
  }

  /** An id's loop length: decoded, else the manifest's grid, else its `loopEnd`; NaN when unknown. */
  private loopLen(id: string): number {
    const real = this.decodedLoop(id);
    if (real > 0) return real;
    const d = this.engine.def(id);
    const g = gridOf(d);
    if (g) return g.loopLen;
    const end = d?.music?.loopEnd;
    return end && end > 0 ? end : NaN;
  }

  /** Where `t` will be at ctx time `at`, modulo `id`'s loop (p2 carries p1's place, §9); 0 when unknown. */
  private carry(t: Track, at: number, id: string): number {
    const c = this.clock(t);
    if (!Number.isFinite(t.h.position())) return 0;
    let p = c.pos + Math.max(0, at - this.engine.now()) * c.rate;
    const L1 = this.loopLen(t.id);
    if (L1 > 0) p %= L1;
    const L2 = this.loopLen(id);
    return L2 > 0 ? p % L2 : 0;
  }

  // ------------------------------------------------------------- dips, holds and scopes
  private dipGain(): number {
    let db = 0;
    for (const d of this.dips.values()) db = Math.min(db, d);
    return dbToGain(db);
  }

  /** A dip on the playing track(s) under `key` (null lifts it). */
  private setDip(key: string, db: number | null, ramp: number): void {
    if (db === null) {
      if (!this.dips.delete(key)) return;
    } else this.dips.set(key, db);
    for (const t of [this.menu, this.explore, this.combatTrack, this.boss]) if (t && t.level > 0) t.h.setGain(t.level * this.dipGain(), ramp);
  }

  /** A mixer hold that is on while `on`. */
  private holdIf(key: string, on: boolean, target: 'music' | 'sfx' | 'ambience', db: number): void {
    if (on === this.releases.has(key)) return;
    if (on) this.releases.set(key, this.rt.mixer.hold(key, target, db, 0.15, 0.4));
    else this.release(key);
  }

  private release(key: string): void {
    const r = this.releases.get(key);
    if (!r) return;
    this.releases.delete(key);
    r();
  }

  private load(id: string): void {
    const scope = this.engine.def(id)?.scope;
    if (scope) void this.engine.loadScope(scope).catch(() => {});
  }

  private loadBoss(f: BossFamily): void {
    if (this.bossScopes.has(f)) return;
    this.bossScopes.add(f);
    void this.engine.loadScope(`boss:${f}` as Scope).catch(() => {});
  }

  /** A boss scope stays 60 s after its fight (or after its boss is out of range). */
  private unloadBoss(f: BossFamily): void {
    if (!this.bossScopes.delete(f)) return;
    this.engine.releaseScope(`boss:${f}` as Scope, 60);
  }

  /** A transition, `<from>→<to>`, with `{ from, to, reason, at }` (§9 `?audiolog=1`) and the rest of `data`. */
  private log(from: State, to: State, data: Record<string, unknown>): void {
    const at = typeof data.at === 'number' ? Math.round(data.at * 1000) / 1000 : data.at;
    this.rt.log('music', `${from}→${to}`, { ...data, from, to, reason: data.reason ?? 'unknown', at });
  }
}

/** A streamed track as a voice: no position (so no grid and no kept place) and no rate. */
function streamVoice(s: StreamHandle, at: number): VoiceHandle {
  return {
    id: s.id,
    get alive() {
      return s.alive;
    },
    startedAt: at,
    position: () => NaN,
    stop: (fade) => s.stop(fade),
    setGain: (g, ramp) => s.setGain(g, ramp),
    setRate: () => {},
    setPosition: () => {},
    onEnded: () => {},
  };
}

const frac = (e: Readonly<Entity>): number => (e.vitals ? e.vitals.hp / Math.max(1, e.vitals.hpMax) : 1);
