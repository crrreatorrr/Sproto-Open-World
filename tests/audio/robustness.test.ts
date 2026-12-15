/**
 * Audio robustness (docs/audio/SOUND_ARCHITECTURE.md §3.16–3.17, AUDIO_SPEC §9): the real
 * AudioManager and sound runtime over a fake Howler and a fake Web Audio context, with every file
 * missing. A whole session plays without a throw and without console noise; every public method
 * survives a runtime that throws; the context recovers from suspended, interrupted and closed; mute
 * reaches the mixer; `?audiolog=1` keeps its log; and gameplay never reads the audio clock.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioFrame, GunAudioEvent, HitEvent } from '../../src/audio/api';
import type { DungeonEvent } from '../../src/sim/dungeon/DungeonDirector';
import type { Entity, EntityId } from '../../src/sim/entity';
import type { SimEvent } from '../../src/sim/events';
import type { ReadonlySimView } from '../../src/sim/view';
import { DEFAULT_SETTINGS, type Settings } from '../../src/ui/settings';
import { FakeContext, FakeNode, FakeParam, flush } from './fakeAudio';
import { World, bossEntity, type FakeEntity } from './musicFakes';

// ---------------------------------------------------------------- fakes: Howler, the network
const H = vi.hoisted(() => {
  interface HowlOpts { src: string[]; onloaderror?: (id: number | null, err: unknown) => void }
  class FakeHowl {
    static all: FakeHowl[] = [];
    plays = 0;
    unloaded = false;
    /** The volume each play was given. */
    volumes: number[] = [];
    constructor(readonly o: HowlOpts) {
      FakeHowl.all.push(this);
      if (!Howler.ctx) Howler.setup();
      if (Howler.ctx && Howler.autoUnlock) Howler._unlockAudio();
      if (H.missingLegacy) queueMicrotask(() => o.onloaderror?.(null, 'missing'));
    }
    play(): number {
      this.plays++;
      return this.plays;
    }
    rate(): this {
      return this;
    }
    volume(v?: number): this {
      if (typeof v === 'number') this.volumes.push(v);
      return this;
    }
    unload(): void {
      this.unloaded = true;
    }
  }
  const Howler = {
    ctx: null as unknown,
    masterGain: null as unknown,
    usingWebAudio: true,
    autoSuspend: true,
    /** Off by default; a test turns it on to have Howler's 44.1 kHz context swap, as the browser does. */
    autoUnlock: false,
    _volume: 1,
    /** Howler 2.2.4's unlock: once, a context not at 44.1 kHz is closed and another built. */
    _unlockAudio(): void {
      this.autoUnlock = false;
      const c = this.ctx as { sampleRate?: number; close?: () => unknown } | null;
      if (c && c.sampleRate !== 44100) {
        c.close?.();
        this.ctx = null;
        this.setup();
      }
    },
    makeCtx: null as null | (() => { createGain(): { connect(n: unknown): unknown }; destination: unknown }),
    setup(): void {
      const ctx = this.makeCtx?.() ?? null;
      this.ctx = ctx;
      if (ctx) {
        const g = ctx.createGain();
        g.connect(ctx.destination);
        this.masterGain = g;
      }
    },
    volume(v?: number): unknown {
      if (!this.ctx) this.setup();
      if (v === undefined) return this._volume;
      this._volume = v;
      return this;
    },
  };
  return { FakeHowl, Howler, missingLegacy: false };
});
vi.mock('howler', () => ({ Howl: H.FakeHowl, Howler: H.Howler }));
// Every file is missing: each fetch fails (both formats), so every non-legacy id falls back.
vi.mock('../../src/audio/engine/loader', async (orig) => ({
  ...(await orig<typeof import('../../src/audio/engine/loader')>()),
  lowFetch: (url: string) => Promise.reject(new Error(`404 ${url}`)),
}));

const { AudioManager, audioLogOn, setAudioLog } = await import('../../src/audio/AudioManager');
type Manager = InstanceType<typeof AudioManager>;

/** FakeContext plus what the synths need (oscillators, noise buffers) and the states iOS reports. */
class Ctx extends FakeContext {
  sampleRate = 48000;
  /** Gains know their context, as real nodes do (the gun synth finds it through Howler's master). */
  createGain() {
    const g = super.createGain();
    Object.defineProperty(g, 'context', { value: this });
    return g;
  }
  oscillators(): number {
    return this.nodes.filter((n) => n.kind === 'osc').length;
  }
  createOscillator() {
    const n = new FakeNode(this, 'osc') as FakeNode & Record<string, unknown>;
    Object.assign(n, { type: 'sine', frequency: new FakeParam(440), detune: new FakeParam(0), start() {}, stop() {}, onended: null });
    return n;
  }
  createBuffer(_ch: number, len: number, rate: number) {
    const data = new Float32Array(len);
    return { duration: len / rate, length: len, sampleRate: rate, numberOfChannels: 1, getChannelData: () => data };
  }
  /** Any state, as a browser reports it ('interrupted' on iOS). */
  force(s: string): void {
    (this as unknown as { state: string }).state = s;
  }
  close(): Promise<void> {
    this.force('closed');
    return Promise.resolve();
  }
}

// ---------------------------------------------------------------- the world and its events
const ME = 1 as EntityId;
const GRUNT = 2 as EntityId;
const BOSS = 3 as EntityId;
const SHOT = 4 as EntityId;
const at = (x: number, z: number) => ({ x, y: 0, z });
const P = at(103, 100);

function enemy(id: number, def: string, x: number, extra: Partial<Entity> = {}): FakeEntity {
  return {
    id: id as EntityId,
    tf: { pos: at(x, 100) } as Entity['tf'],
    vitals: { hp: 100, hpMax: 100 } as Entity['vitals'],
    body: { height: 1.6 } as Entity['body'],
    brain: { def, state: 'engage', target: ME } as unknown as Entity['brain'],
    view: { model: def } as Entity['view'],
    ...extra,
  };
}

function world(): World {
  const w = new World();
  Object.assign(w.player.tf!, { vel: { x: 0, y: 0, z: 0 } });
  Object.assign(w.player, { loco: { grounded: true } });
  w.add(enemy(GRUNT, 'grunt', 104));
  w.add(bossEntity(BOSS, 'scrapjaw', 'fight'));
  w.add({ id: SHOT, tf: { pos: at(102, 100) } as Entity['tf'], projectile: { kind: 'coin', owner: GRUNT } as unknown as Entity['projectile'] });
  return w;
}

const views = new WeakMap<World, ReadonlySimView>();
/** The world's view, with the world flags the emitters and the storm read. One per world, as in App. */
function viewOf(w: World): ReadonlySimView {
  let v = views.get(w);
  if (!v) {
    v = w.view();
    Object.defineProperty(v, 'world', { value: { flags: {} } });
    views.set(w, v);
  }
  return v;
}

function frameOf(w: World, mode: AudioFrame['mode'] = 'world'): Omit<AudioFrame, 'app'> {
  return {
    view: viewOf(w), me: ME, player: w.player as Entity, playerView: null, dt: 1 / 60, mode,
    camera: { pos: at(100, 100), fwd: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } }, cells: null, region: 'sproutvale',
  };
}

const hitOn = (target: EntityId, attacker: EntityId, extra: Partial<HitEvent> = {}): HitEvent => ({
  type: 'hit', attacker, target, move: 'light1', damage: 5, kind: 'physical', affinity: 'normal', crit: false, heavy: false, pos: P, hitstop: 0, ...extra,
} as HitEvent);

/** A spread of SimEvents across the three owners, in a playable order. */
const EVENTS: SimEvent[] = [
  { type: 'spawn', entity: GRUNT },
  { type: 'jump', entity: ME },
  { type: 'land', entity: ME, fallSpeed: 9, pos: P },
  { type: 'swing', entity: ME, move: 'light1', heavy: false },
  { type: 'swing', entity: GRUNT, move: 'slash', heavy: true },
  { type: 'telegraph', entity: GRUNT, move: 'slash', ticks: 20, unblockable: true },
  { type: 'block', attacker: GRUNT, target: ME, damage: 0, guardBreak: false, pos: P },
  { type: 'parry', attacker: GRUNT, target: ME, projectile: false, pos: P },
  { type: 'dodge', entity: ME },
  { type: 'dodgePerfect', entity: ME, attacker: GRUNT },
  { type: 'stagger', entity: GRUNT, ticks: 20 },
  { type: 'noStamina', entity: ME },
  { type: 'fire', entity: GRUNT, projectile: SHOT },
  { type: 'lock', entity: ME, target: GRUNT },
  { type: 'castStart', entity: ME, spell: 'bolt', release: 10, woven: false },
  { type: 'cast', entity: ME, spell: 'bolt', woven: false },
  { type: 'noMana', entity: ME, spell: 'bolt' },
  { type: 'explode', entity: ME, spell: 'blast', pos: P, radius: 3 },
  { type: 'nova', entity: ME, pos: P, radius: 3 },
  { type: 'zap', entity: ME, points: [P, P], targets: [GRUNT] },
  { type: 'power', fx: 'ward', entity: ME, pos: P },
  { type: 'status', entity: GRUNT, status: 'burn', stacks: 1, affinity: 'normal' } as unknown as SimEvent,
  { type: 'statusEnd', entity: GRUNT, status: 'burn' },
  { type: 'spellFx', fx: 'starfall', entity: ME, pos: P },
  { type: 'cue', cue: 'horn', pos: P },
  { type: 'bossIntro', boss: BOSS },
  { type: 'bossSummon', boss: BOSS, count: 2 },
  { type: 'bossImpact', boss: BOSS, pos: P, pillar: true },
  { type: 'rockLand', pos: P, radius: 2 },
  { type: 'bossPhase', boss: BOSS, phase: 2 },
  { type: 'bossDefeated', boss: BOSS },
  { type: 'death', entity: GRUNT, killer: ME },
  { type: 'xp', entity: ME, amount: 10, total: 10 },
  { type: 'levelUp', entity: ME, level: 2, points: 1 },
  { type: 'pickup', entity: ME, kind: 'sprouts', amount: 3 },
  { type: 'itemGained', entity: ME, item: 'tonic', count: 1 },
  { type: 'currency', entity: ME, amount: 5, total: 5 },
  { type: 'interact', entity: ME, object: 'chest', kind: 'chest' },
  { type: 'talk', entity: ME, npc: 'elder', node: 'start' },
  { type: 'dialogueEnd', entity: ME, npc: 'elder' },
  { type: 'questStarted', entity: ME, quest: 'q' },
  { type: 'questStep', entity: ME, quest: 'q', step: 1 },
  { type: 'questComplete', entity: ME, quest: 'q' },
  { type: 'shrineRest', entity: ME, shrine: 's' },
  { type: 'dreamStart', entity: ME, shrine: 's' },
  { type: 'dreamEnd', entity: ME, reason: 'wake', shrine: 's' },
  { type: 'death', entity: ME, killer: GRUNT },
  { type: 'respawn', entity: ME },
];

const DUNGEON: DungeonEvent[] = [
  { type: 'encounterStarted', encounterId: 'e', enemies: [] },
  { type: 'doorStateChanged', doorId: 'd', sealed: true },
  { type: 'hazardDamage', mechanismId: 'm', dps: 2 },
  { type: 'encounterCleared', encounterId: 'e' },
  { type: 'checkpointActivated', checkpointId: 'c', pos: [0, 0, 0] },
];

const GUN: GunAudioEvent = { entity: ME, gunType: 'handgun', fired: true, hit: true, crit: true, reloadStarted: true, reloadCompleted: false, dryFire: true, muzzle: P } as GunAudioEvent;

// ---------------------------------------------------------------- harness
let ctxs: Ctx[] = [];
let spies: { warn: ReturnType<typeof vi.spyOn>; error: ReturnType<typeof vi.spyOn>; debug: ReturnType<typeof vi.spyOn>; log: ReturnType<typeof vi.spyOn> };

beforeEach(() => {
  ctxs = [];
  H.FakeHowl.all = [];
  H.missingLegacy = false;
  Object.assign(H.Howler, { ctx: null, masterGain: null, usingWebAudio: true, autoUnlock: false, _volume: 1 });
  H.Howler.makeCtx = () => {
    const c = new Ctx();
    c.state = 'suspended';
    ctxs.push(c);
    return c as never;
  };
  spies = {
    warn: vi.spyOn(console, 'warn').mockImplementation(() => {}),
    error: vi.spyOn(console, 'error').mockImplementation(() => {}),
    debug: vi.spyOn(console, 'debug').mockImplementation(() => {}),
    log: vi.spyOn(console, 'log').mockImplementation(() => {}),
  };
});

afterEach(() => {
  vi.restoreAllMocks();
  setAudioLog(false);
});

const settings = (o: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...o });
const legacyPlays = (name: string): number => H.FakeHowl.all.filter((h) => h.o.src[0].includes(`/${name}.`)).reduce((n, h) => n + h.plays, 0);

/** Boot as App does: settings, the title, the runtime's chunk, a gesture. */
async function boot(): Promise<Manager> {
  const m = new AudioManager();
  m.applySettings(settings());
  m.title();
  m.mix('title');
  await m.load();
  m.unlock();
  await flush();
  m.mix('title');
  return m;
}

/** A session: play frames with events, hits, guns, menus, a dungeon, a pause, the title again. */
function session(m: Manager): { hits: boolean[] } {
  const w = world();
  const hits: boolean[] = [];
  m.ui('confirm');
  for (let i = 0; i < 30; i++) {
    w.now++;
    m.frame(frameOf(w));
    m.mix('playing');
  }
  w.target();
  for (const e of EVENTS) {
    w.now++;
    m.frame(frameOf(w));
    m.event(viewOf(w), e, ME);
    if (e.type === 'swing') {
      hits.push(m.hit(viewOf(w), hitOn(GRUNT, ME), ME));
      hits.push(m.hit(viewOf(w), hitOn(ME, GRUNT, { heavy: true }), ME));
    }
    m.gun(viewOf(w), GUN, ME);
    m.mix('playing');
  }
  m.flyover({ x: 100, y: 45, z: 100 });
  m.flyover(null);
  for (const kind of ['move', 'tab', 'adjust', 'back', 'error', 'pauseOpen', 'toast'] as const) m.ui(kind);
  for (let i = 0; i < 20; i++) m.mix('paused');
  for (const e of DUNGEON) {
    w.now++;
    m.frame(frameOf(w, 'dungeon'));
    m.dungeon(viewOf(w), e);
    m.mix('playing');
  }
  m.cue('sfx_does_not_exist');
  m.cue('ui_map_open');
  m.end();
  m.title();
  m.mix('title');
  return { hits };
}

// ---------------------------------------------------------------- tests
describe('audio robustness', () => {
  it('?audiolog=1 is off by default', () => {
    expect(audioLogOn()).toBe(false);
    expect((globalThis as { __audioLog?: unknown }).__audioLog).toBeUndefined();
  });

  it('every non-legacy file missing: a whole session plays without a throw or console noise', async () => {
    const m = await boot();
    expect(m.runtime).not.toBeNull();
    expect(m.locked).toBe(false);
    const first = session(m);
    expect(first.hits.length).toBeGreaterThan(0);
    expect(first.hits.every((h) => h === true)).toBe(true);
    // Fallbacks went to the legacy Howls (the flyover's is bossSlam).
    expect(legacyPlays('bossSlam')).toBeGreaterThan(0);
    await flush(20);
    const debugs = spies.debug.mock.calls.length;
    // A second session: nothing new is logged (a missing file is noted once, never per play).
    session(m);
    await flush(20);
    expect(spies.debug.mock.calls.length).toBe(debugs);
    const keys = spies.debug.mock.calls.map((c: unknown[]) => String(c[0]));
    expect(new Set(keys).size).toBe(keys.length);
    expect(spies.warn).not.toHaveBeenCalled();
    expect(spies.error).not.toHaveBeenCalled();
  });

  it('before the runtime loads, hit() is synchronous and true, and menus and guns still sound', () => {
    const m = new AudioManager();
    m.applySettings(settings());
    const w = world();
    expect(m.hit(viewOf(w), hitOn(GRUNT, ME), ME)).toBe(true);
    expect(m.hit(viewOf(w), hitOn(ME, GRUNT), ME)).toBe(true);
    m.ui('move');
    m.flyover({ x: 0, y: 45, z: 0 });
    expect(legacyPlays('clash') + legacyPlays('hurt')).toBe(2);
    expect(legacyPlays('uiHover')).toBe(1);
    expect(legacyPlays('bossSlam')).toBe(1);
    expect(spies.warn).not.toHaveBeenCalled();
  });

  it('a runtime that throws everywhere: every public method still returns, with a safe value', async () => {
    const m = await boot();
    const boom = new Proxy({}, { get: () => () => { throw new Error('boom'); } });
    (m as unknown as { rt: unknown }).rt = boom;
    const w = world();
    const view = viewOf(w);
    expect(() => {
      expect(m.hit(view, hitOn(GRUNT, ME), ME)).toBe(false);
      expect(m.cue('sfx_anything')).toBe(false);
      m.gun(view, GUN, ME);
      m.event(view, EVENTS[0], ME);
      m.dungeon(view, DUNGEON[0]);
      m.frame(frameOf(w));
      m.mix('playing');
      m.ui('move');
      m.flyover(P);
      m.title();
      m.end();
      m.applySettings(settings({ masterVolume: 0.5 }));
      m.unlock();
      m.resume('visible');
      void m.locked;
    }).not.toThrow();
    expect(m.play('clash')).toBe(true);
    await expect(m.load()).resolves.toBeUndefined();
    // Each place is shown once (dev), however often it fails.
    const before = spies.warn.mock.calls.length;
    for (let i = 0; i < 5; i++) {
      m.hit(view, hitOn(GRUNT, ME), ME);
      m.mix('playing');
    }
    expect(spies.warn.mock.calls.length).toBe(before);
  });

  it('the first play frame loads play, then late once play has loaded; quit releases both', async () => {
    const m = await boot();
    const engine = m.runtime!.engine;
    const loads: string[] = [];
    const released: string[] = [];
    // Play's own load settles when the stub says so; late must wait for it.
    let playLoaded = (): void => {};
    vi.spyOn(engine, 'loadScope').mockImplementation((s) => {
      loads.push(s);
      return s === 'play' ? new Promise<void>((r) => (playLoaded = r)) : Promise.resolve();
    });
    vi.spyOn(engine, 'releaseScope').mockImplementation((s) => void released.push(s));
    const w = world();
    m.ui('confirm');
    for (let i = 0; i < 3; i++) {
      w.now++;
      m.frame(frameOf(w));
      m.mix('playing');
    }
    expect(loads).toContain('play');
    expect(loads).not.toContain('late');
    await flush(20);
    expect(loads).not.toContain('late');
    playLoaded();
    await flush(5);
    expect(loads.filter((s) => s === 'late')).toEqual(['late']);
    m.end();
    expect(released).toEqual(expect.arrayContaining(['play', 'late']));
  });

  it('a legacy file that fails to load is noted once and skipped after, never retried per play', async () => {
    H.missingLegacy = true;
    const m = new AudioManager();
    expect(m.play('clash')).toBe(true);
    await flush();
    for (let i = 0; i < 10; i++) expect(m.play('clash')).toBe(false);
    expect(legacyPlays('clash')).toBe(1);
    expect(spies.warn.mock.calls.filter((c: unknown[]) => String(c[0]).includes('clash')).length).toBeLessThanOrEqual(1);
  });

  it('creates no context before a gesture, even with a quiet master or mute saved', async () => {
    const m = new AudioManager();
    m.applySettings(settings({ masterVolume: 0.4, muted: true }));
    m.title();
    await m.load();
    m.mix('title');
    m.resume('visible');
    m.resume('pageshow');
    expect(ctxs.length).toBe(0);
    expect(m.locked).toBe(true);
    m.unlock();
    expect(ctxs.length).toBe(1);
    expect(H.Howler.autoSuspend).toBe(false);
  });

  it("Howler's own 48 kHz context swap happens before the mixer attaches, so the mixer plays on the live context", async () => {
    H.Howler.autoUnlock = true;
    const m = await boot();
    // A Howl made after the gesture (a legacy sound) would run Howler's unlock; it has already run.
    m.ui('confirm');
    m.mix('title');
    const live = H.Howler.ctx as Ctx;
    expect((live as unknown as { state: string }).state).not.toBe('closed');
    expect((m.runtime!.mixer as unknown as { context: unknown }).context).toBe(live);
    expect(H.Howler.autoUnlock).toBe(false);
  });

  it('a gesture resumes a suspended or interrupted context; visibility resumes only one that has run', async () => {
    const m = new AudioManager();
    m.unlock();
    const ctx = ctxs[0];
    expect(ctx.resumes).toBe(1);
    expect(m.locked).toBe(false);
    // iOS: a call interrupts it. Seeing that asks for a resume (WebKit finishes it after the call).
    ctx.force('interrupted');
    expect(m.locked).toBe(true);
    expect(ctx.resumes).toBe(2);
    ctx.force('interrupted');
    m.unlock();
    expect(ctx.resumes).toBe(3);
    expect(m.locked).toBe(false);
    // Suspended behind our back (bfcache, the OS): a visible tab or pageshow resumes it.
    ctx.force('suspended');
    m.resume('pageshow');
    expect(ctx.resumes).toBe(4);
    // Never while hidden.
    ctx.force('suspended');
    vi.stubGlobal('document', { hidden: true });
    m.resume('visible');
    m.unlock();
    expect(ctx.resumes).toBe(4);
    vi.unstubAllGlobals();
  });

  it('a context that never ran waits for a gesture (no autoplay warning from a visibility resume)', () => {
    const m = new AudioManager();
    m.unlock();
    const ctx = ctxs[0];
    ctx.resume = () => {
      ctx.resumes++;
      return Promise.resolve(); // the browser refuses: it stays suspended
    };
    void m.locked;
    m.resume('visible');
    expect(ctx.resumes).toBe(1); // the gesture's only
  });

  it('tab hide and show: the mixer fades and suspends, then resumes and fades in', async () => {
    const m = await boot();
    const ctx = ctxs[0];
    const mixer = m.runtime!.mixer as unknown as { setHidden(h: boolean): void };
    const suspends = ctx.suspends;
    vi.useFakeTimers();
    mixer.setHidden(true);
    vi.advanceTimersByTime(100);
    vi.useRealTimers();
    expect(ctx.suspends).toBe(suspends + 1);
    expect(m.locked).toBe(true);
    // Hidden: a stray unlock (Play from a script) does not resume.
    vi.stubGlobal('document', { hidden: true });
    m.unlock();
    expect(ctx.state).toBe('suspended');
    vi.unstubAllGlobals();
    mixer.setHidden(false);
    m.resume('visible');
    expect(ctx.state).toBe('running');
    expect(m.locked).toBe(false);
  });

  it('a context closed under us (the hub): silent without a throw, rebuilt by the next gesture', async () => {
    const m = await boot();
    const old = ctxs[0];
    const oldRt = m.runtime;
    const w = world();
    m.play('clash');
    old.force('closed');
    expect(m.locked).toBe(true);
    // Silent, never thrown: frames, events, hits, a resume outside a gesture (which does nothing).
    expect(() => session(m)).not.toThrow();
    m.resume('visible');
    expect(ctxs.length).toBe(1);
    // The next gesture builds a new context and a new runtime in it.
    m.unlock();
    expect(ctxs.length).toBe(2);
    expect(H.FakeHowl.all.filter((h) => h.o.src[0].includes('/clash.')).every((h) => h.unloaded)).toBe(true);
    await m.load();
    await flush();
    m.mix('playing');
    m.unlock();
    expect(m.runtime).not.toBeNull();
    expect(m.runtime).not.toBe(oldRt);
    expect(m.runtime!.mixer.ctx).toBe(ctxs[1]);
    expect(m.locked).toBe(false);
    expect(m.hit(viewOf(w), hitOn(GRUNT, ME), ME)).toBe(true);
    expect(spies.warn).not.toHaveBeenCalled();
  });

  it('mute reaches the mixer: its own switch when it has one, else master at 0; before it, the effects go to 0', async () => {
    const m = await boot();
    const mixer = m.runtime!.mixer as unknown as { setVolume(b: string, v: number): void; setMuted?: (b: boolean) => void };
    const volumes: [string, number][] = [];
    const setVolume = mixer.setVolume.bind(mixer);
    mixer.setVolume = (b, v) => {
      volumes.push([b, v]);
      setVolume(b, v);
    };
    const muted: boolean[] = [];
    mixer.setMuted = (b) => muted.push(b);
    m.applySettings(settings({ muted: true, masterVolume: 0.8 }));
    expect(muted).toEqual([true]);
    expect(volumes.find(([b]) => b === 'master')).toEqual(['master', 0.8]);
    mixer.setMuted = undefined;
    volumes.length = 0;
    m.applySettings(settings({ muted: true, masterVolume: 0.8 }));
    expect(volumes.find(([b]) => b === 'master')).toEqual(['master', 0]);
    volumes.length = 0;
    m.applySettings(settings({ muted: false, masterVolume: 0.8 }));
    expect(volumes.find(([b]) => b === 'master')).toEqual(['master', 0.8]);

    const early = new AudioManager();
    early.applySettings(settings({ muted: true }));
    expect(early.sfx).toBe(0);
    early.applySettings(settings({ muted: false, sfxVolume: 0.6 }));
    expect(early.sfx).toBe(0.6);
  });

  it('muted: no path makes a sound (legacy Howls, the gun synth, Howler master, the mixer); unmuting restores the volumes', async () => {
    const w = world();
    // Before the runtime: Howler's master and the effects volume carry mute.
    const m = new AudioManager();
    m.applySettings(settings({ muted: true, masterVolume: 0.7, sfxVolume: 0.9 }));
    m.unlock();
    expect(H.Howler._volume).toBe(0);
    expect(m.sfx).toBe(0);
    m.hit(viewOf(w), hitOn(GRUNT, ME), ME);
    m.ui('confirm');
    m.play('bossSlam');
    const vols = H.FakeHowl.all.flatMap((h) => h.volumes);
    expect(vols.length).toBe(3);
    expect(vols.every((v) => v === 0)).toBe(true);
    // The gun synth plays at sfx × volume: 0, so it builds nothing.
    await new Promise((r) => setTimeout(r, 60)); // past the synth's 50 ms throttle, so only mute can stop it
    const quiet = ctxs[0].nodes.length;
    m.gunshot('handgun' as never);
    m.gun(viewOf(w), GUN, ME);
    expect(ctxs[0].nodes.length).toBe(quiet);
    // Unmuted: the old volumes come back.
    m.applySettings(settings({ muted: false, masterVolume: 0.7, sfxVolume: 0.9 }));
    expect(H.Howler._volume).toBe(0.7);
    expect(m.sfx).toBe(0.9);
    m.play('bossSlam');
    expect(H.FakeHowl.all.flatMap((h) => h.volumes).at(-1)).toBeGreaterThan(0);
    const before = ctxs[0].nodes.length;
    await new Promise((r) => setTimeout(r, 60)); // past the synth's 50 ms throttle from earlier tests' shots
    m.gunshot('handgun' as never);
    expect(ctxs[0].nodes.length).toBeGreaterThan(before);

    // With the runtime and its mixer: the mixer is muted (its switch, or master 0), and Howler's own
    // master stays 1 (it feeds the mixer's sfx bus).
    await m.load();
    m.mix('title');
    const mixer = m.runtime!.mixer as unknown as { setVolume(b: string, v: number): void; setMuted?: (b: boolean) => void };
    const masters: number[] = [];
    const setVolume = mixer.setVolume.bind(mixer);
    mixer.setVolume = (b, v) => {
      if (b === 'master') masters.push(v);
      setVolume(b, v);
    };
    const own = typeof mixer.setMuted === 'function';
    const switched: boolean[] = [];
    if (own) {
      const setMuted = mixer.setMuted!.bind(mixer);
      mixer.setMuted = (b) => {
        switched.push(b);
        setMuted(b);
      };
    }
    m.applySettings(settings({ muted: true, masterVolume: 0.7, sfxVolume: 0.9 }));
    expect(H.Howler._volume).toBe(1);
    expect(m.sfx).toBe(0);
    if (own) expect(switched.at(-1)).toBe(true);
    else expect(masters.at(-1)).toBe(0);
    m.applySettings(settings({ muted: false, masterVolume: 0.7, sfxVolume: 0.9 }));
    if (own) expect(switched.at(-1)).toBe(false);
    expect(masters.at(-1)).toBe(0.7);
    expect(m.sfx).toBe(0.9);
  });

  it('?audiolog=1 keeps { t, from, to, reason } entries in window.__audioLog', async () => {
    setAudioLog(true);
    const g = globalThis as { __audioLog?: { t: number; from: string; to: string; reason: string }[] };
    g.__audioLog = [];
    const m = await boot();
    m.runtime!.log('music', 'menu→explore', { reason: 'play', at: 1 });
    m.runtime!.log('audio', 'stinger dropped', { reason: 'queue full' });
    const log = g.__audioLog!;
    expect(log.some((e) => e.from === 'ctx:none' && e.to.startsWith('ctx:'))).toBe(true);
    expect(log.some((e) => e.to === 'resume' && e.reason === 'gesture')).toBe(true);
    expect(log).toContainEqual(expect.objectContaining({ from: 'menu', to: 'explore', reason: 'play' }));
    expect(log).toContainEqual(expect.objectContaining({ from: 'audio', to: 'stinger dropped', reason: 'queue full' }));
    for (const e of log) expect(typeof e.t).toBe('number');
    delete g.__audioLog;
  });
});

// ---------------------------------------------------------------- source rules
function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...files(p));
    else if (/\.(ts|tsx|js|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

describe('audio source rules', () => {
  const src = join(__dirname, '../../src');
  const all = files(src);

  it('gameplay never reads the audio clock (nothing outside src/audio reads currentTime, Howler.ctx or audioTime)', () => {
    const hits: string[] = [];
    for (const f of all) {
      if (f.startsWith(join(src, 'audio'))) continue;
      const text = readFileSync(f, 'utf8');
      for (const re of [/\bcurrentTime\b/, /Howler\s*\.\s*ctx\b/, /\baudioTime\b/, /\.runtime\s*\??\.\s*engine\b/]) if (re.test(text)) hits.push(`${f}: ${re}`);
    }
    expect(hits).toEqual([]);
  });

  it('never sets navigator.audioSession (iOS keeps its silent switch)', () => {
    const hits = all.filter((f) => /audioSession\s*\.\s*type\s*=/.test(readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
});
