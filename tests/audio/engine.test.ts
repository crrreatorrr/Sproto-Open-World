import { describe, expect, it } from 'vitest';
import type { SoundDef, VoiceHandle } from '../../src/audio/api';
import { WebMixer, dbToGain } from '../../src/audio/engine/Mixer';
import { BUS_CAP, Engine, VOICE_CAP } from '../../src/audio/engine/SoundEngine';
import type { MediaLike } from '../../src/audio/engine/stream';
import type { SoundTableEntry } from '../../src/audio/generated/soundTable';
import { FakeContext, FakeGain, FakePanner, FakeSource, flush } from './fakeAudio';

/** The engine (docs/audio/SOUND_ARCHITECTURE.md §3.5) on a fake graph, a fake fetch and a fake clock. */
type Entry = SoundTableEntry & Partial<SoundDef>;
/** An sfx entry; minGapMs 0 unless given, so a test can play an id twice in one instant. */
const sfx = (id: string, o: Partial<SoundDef> = {}): Entry => ({ id, status: 'new', bus: 'sfx', dir: 'sfx', scope: 'play', minGapMs: 0, ...o });

function setup(table: Entry[], o: { attach?: boolean; running?: boolean; missing?: string[]; late?: boolean; maxVoices?: number } = {}) {
  const ctx = new FakeContext();
  if (o.running === false) ctx.state = 'suspended';
  let have = o.attach !== false;
  const mixer = new WebMixer({ ctx: () => (have ? (ctx as unknown as AudioContext) : undefined), howlerMaster: () => undefined, doc: null });
  if (have) mixer.attach();
  const legacy: { id: string; rate?: number; gain?: number }[] = [];
  const fetched: string[] = [];
  let wall = 0;
  let seed = 7;
  const media: FakeMedia[] = [];
  const missing = new Set(o.missing ?? []);
  const engine = new Engine(mixer, {
    play: (id, rate, gain) => {
      legacy.push({ id, rate, gain });
      return true;
    },
    preload: () => {},
  }, {
    formats: { ogg: true, webm: true },
    base: 'a/',
    fetch: (url) => {
      fetched.push(url);
      return missing.has(url) ? Promise.reject(new Error('404')) : Promise.resolve(new ArrayBuffer(8));
    },
    random: () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    },
    wallMs: () => wall,
    maxVoices: o.maxVoices,
    media: (url) => {
      const m = new FakeMedia(url);
      media.push(m);
      return m;
    },
  }, table);
  if (o.late !== false) engine.allowLateLoads();
  const sources = (): FakeSource[] => ctx.sources();
  const playing = (): FakeSource[] => sources().filter((s) => s.startedAt && s.stoppedAt === null);
  /** Load an id's files, decode them, and run a frame. */
  const ready = async (ids: string[]) => {
    await engine.preload(ids);
    await flush();
    engine.update();
  };
  return {
    ctx, mixer, engine, legacy, fetched, media, sources, playing, ready,
    attach: () => {
      have = true;
      mixer.attach();
    },
    tick: (ms: number) => {
      wall += ms;
      engine.update();
    },
  };
}

class FakeMedia implements MediaLike {
  loop = false;
  preload = '';
  currentTime = 0;
  duration = 10;
  paused = true;
  plays = 0;
  constructor(public src: string) {}
  play(): void {
    this.paused = false;
    this.plays++;
  }
  pause(): void {
    this.paused = true;
  }
}

const gainOf = (s: FakeSource): FakeGain => s.outs[0] as FakeGain;

describe('sound engine', () => {
  it('plays a decoded sound into its bus or group, with its loop points for music', async () => {
    const t = setup([
      sfx('sfx_a', { group: 'enemy' }),
      { id: 'mus_x', status: 'new', bus: 'music', dir: 'music', scope: 'play', loop: true, pitchJitter: 0, gainJitterDb: 0, music: { bpm: 120, beatsPerBar: 4, bars: 1, lead: { ogg: 0.01 } } },
    ]);
    await t.ready(['sfx_a', 'mus_x']);
    expect(t.fetched).toEqual(['a/sfx/sfx_a.ogg', 'a/music/mus_x.ogg']);
    const h = t.engine.play('sfx_a');
    expect(h?.alive).toBe(true);
    expect(gainOf(t.sources()[0]).outs[0]).toBe(t.mixer.input('sfx', 'enemy'));
    t.engine.play('mus_x');
    const m = t.sources()[1];
    expect(m.loop).toBe(true);
    expect([m.loopStart, m.loopEnd]).toEqual([0.01, 2]); // 2.01 s, held to the 2 s buffer
    expect(m.startedAt).toEqual([0, 0.01]);
    expect(t.engine.stats().voices).toMatchObject({ sfx: 1, music: 1 });
  });

  it('steals the oldest voice of an id at its maxInstances, with a fade (never a click)', async () => {
    const t = setup([sfx('sfx_a', { maxInstances: 2 })]);
    await t.ready(['sfx_a']);
    const a = t.engine.play('sfx_a')!;
    t.engine.play('sfx_a');
    t.engine.play('sfx_a');
    expect(a.alive).toBe(false);
    const first = t.sources()[0];
    expect(gainOf(first).gain.goal).toBe(0);
    expect(gainOf(first).gain.events.some((e) => e.fn === 'ramp' && e.v === 0 && e.t > 0)).toBe(true);
    expect(first.stoppedAt).toBeGreaterThan(0.005);
    expect(t.engine.stats().voices.sfx).toBe(2);
  });

  it('at a bus cap, steals a lower-or-equal priority voice, else rejects (null) below 80', async () => {
    const t = setup([sfx('sfx_hi', { priority: 70, maxInstances: 99 }), sfx('sfx_lo', { priority: 10 }), sfx('sfx_hit', { priority: 80 })], { maxVoices: 99 });
    await t.ready(['sfx_hi', 'sfx_lo', 'sfx_hit']);
    const hi: VoiceHandle[] = [];
    for (let i = 0; i < BUS_CAP.sfx; i++) hi.push(t.engine.play('sfx_hi')!);
    expect(t.engine.play('sfx_lo')).toBeNull();
    const again = t.engine.play('sfx_hi');
    expect(again?.alive).toBe(true);
    expect(hi[0].alive).toBe(false);
    // A player hit (80) is never rejected (§3.5): it steals, or is accepted even when it cannot.
    expect(t.engine.play('sfx_hit')?.alive).toBe(true);
    expect(t.engine.stats().voices.sfx).toBe(BUS_CAP.sfx);
  });

  it('accepts a priority ≥ 80 sound even when nothing can be stolen', async () => {
    const t = setup([sfx('sfx_boss', { priority: 95, maxInstances: 99 }), sfx('sfx_hit', { priority: 80 })]);
    await t.ready(['sfx_boss', 'sfx_hit']);
    for (let i = 0; i < VOICE_CAP; i++) t.engine.play('sfx_boss');
    const h = t.engine.play('sfx_hit');
    expect(h).not.toBeNull();
    expect(h!.alive).toBe(false);
  });

  it('loads every variant of an id, <id>_01 … <id>_NN', async () => {
    const t = setup([sfx('sfx_v', { variants: 4, maxInstances: 99 })]);
    await t.ready(['sfx_v']);
    expect(t.fetched).toEqual([1, 2, 3, 4].map((i) => `a/sfx/sfx_v_0${i}.ogg`));
    expect(t.engine.ready('sfx_v')).toBe(true);
  });

  it('never picks the same variant twice in a row, and uses each once per bag', () => {
    const t = setup([sfx('sfx_v', { variants: 3, status: 'pending', fallback: { legacy: 'clash' } })]);
    const pick = (t.engine as unknown as { pickVariant(d: SoundDef, w?: number | string): number }).pickVariant.bind(t.engine);
    const d = t.engine.def('sfx_v') as SoundDef;
    const seq = Array.from({ length: 30 }, () => pick(d));
    for (let i = 1; i < seq.length; i++) expect(seq[i]).not.toBe(seq[i - 1]);
    for (let i = 0; i < seq.length; i += 3) expect(new Set(seq.slice(i, i + 3)).size).toBe(3);
    expect(pick(d, 2)).toBe(2);
  });

  it('keeps rate and gain jitter within the def bounds', async () => {
    const t = setup([sfx('sfx_j', { pitchJitter: 0.06, gainJitterDb: 1.5, gainDb: -6, maxInstances: 999 })]);
    await t.ready(['sfx_j']);
    for (let i = 0; i < 200; i++) {
      if (i % 30 === 0) t.engine.stopAll();
      t.engine.play('sfx_j', { rate: 2, gain: 0.5 });
      const s = t.sources()[t.sources().length - 1];
      expect(s.playbackRate.value).toBeGreaterThanOrEqual(2 * 0.94 - 1e-9);
      expect(s.playbackRate.value).toBeLessThanOrEqual(2 * 1.06 + 1e-9);
      const g = gainOf(s).gain.value / 0.5;
      expect(g).toBeGreaterThanOrEqual(Math.pow(10, -7.5 / 20) - 1e-9);
      expect(g).toBeLessThanOrEqual(Math.pow(10, -4.5 / 20) + 1e-9);
    }
  });

  it('drops a repeat inside minGapMs and still counts it as accepted', async () => {
    const t = setup([sfx('sfx_g', { minGapMs: 30, maxInstances: 9 })]);
    await t.ready(['sfx_g']);
    t.engine.play('sfx_g');
    const second = t.engine.play('sfx_g');
    expect(second).not.toBeNull();
    expect(second!.alive).toBe(false);
    expect(t.sources()).toHaveLength(1);
    t.tick(31);
    t.engine.play('sfx_g');
    expect(t.sources()).toHaveLength(2);
  });

  it('returns a live handle while loading and plays once decoded; a one-shot waits only 250 ms', async () => {
    const t = setup([sfx('sfx_l'), sfx('sfx_slow')], { late: false });
    const h = t.engine.play('sfx_l');
    expect(h?.alive).toBe(true);
    expect(h!.startedAt).toBeNaN();
    t.engine.allowLateLoads();
    await flush();
    t.engine.update();
    expect(h!.alive).toBe(true);
    expect(h!.startedAt).toBe(0);
    expect(t.sources()).toHaveLength(1);
    // Never fetched within 250 ms (late loads gated off in a fresh engine): dropped.
    const u = setup([sfx('sfx_slow')], { late: false });
    const slow = u.engine.play('sfx_slow')!;
    u.tick(251);
    expect(slow.alive).toBe(false);
    expect(u.sources()).toHaveLength(0);
  });

  it('plays the fallback for a one-shot still loading, and starts loading it', () => {
    const t = setup([sfx('sfx_f', { fallback: { legacy: 'clash', rate: 0.8 } })]);
    const h = t.engine.play('sfx_f', { rate: 1.5 });
    expect(h).not.toBeNull();
    expect(t.legacy).toEqual([{ id: 'clash', rate: 1.5 * 0.8, gain: 1 }]);
    expect(t.fetched).toEqual(['a/sfx/sfx_f.ogg']);
  });

  it('while locked: a one-shot is dropped (accepted), a loop is created and waits for the context', async () => {
    const t = setup([sfx('sfx_o'), { id: 'amb_x', status: 'new', bus: 'ambience', dir: 'ambience', scope: 'play', loop: true, spatial: {} }], { running: false });
    await t.ready(['sfx_o', 'amb_x']);
    const one = t.engine.play('sfx_o');
    expect(one).not.toBeNull();
    expect(one!.alive).toBe(false);
    const loop = t.engine.play('amb_x');
    expect(loop?.alive).toBe(true);
    expect(t.sources()).toHaveLength(1);
    expect(t.sources()[0].loop).toBe(true);
  });

  it('before the context exists, one-shots use their fallback and loops wait for the graph', async () => {
    const t = setup([sfx('sfx_p', { fallback: { legacy: 'hurt' } }), { id: 'mus_t', status: 'new', bus: 'music', dir: 'music', scope: 'boot', loop: true, music: { bpm: 0, beatsPerBar: 4, bars: 0 } }], { attach: false });
    expect(t.engine.play('sfx_p')).not.toBeNull();
    expect(t.legacy.map((c) => c.id)).toEqual(['hurt']);
    const loop = t.engine.play('mus_t')!;
    await flush();
    t.engine.update();
    expect(loop.startedAt).toBeNaN();
    // Nothing is fetched before the context exists: the title's download budget has no room for it.
    expect(t.fetched).toEqual([]);
    t.attach();
    t.engine.update();
    await flush();
    t.engine.update();
    expect(loop.startedAt).toBe(0);
  });

  it('a missing file (both formats) plays the fallback; pending ids play theirs; no fallback is a silent no-op', async () => {
    const t = setup([
      sfx('sfx_m', { fallback: { legacy: 'pillarHit' } }),
      sfx('sfx_pend', { status: 'pending', fallback: { legacy: 'boltHit', gain: 0.5 } }),
      sfx('sfx_none', { status: 'planned' }),
    ], { missing: ['a/sfx/sfx_m.ogg', 'a/sfx/sfx_m.m4a'] });
    await t.ready(['sfx_m']);
    expect(t.fetched).toEqual(['a/sfx/sfx_m.ogg', 'a/sfx/sfx_m.m4a']);
    expect(t.engine.play('sfx_m')).not.toBeNull();
    expect(t.engine.play('sfx_pend', { gain: 0.5 })).not.toBeNull();
    expect(t.engine.play('sfx_none')).not.toBeNull();
    expect(t.legacy).toEqual([{ id: 'pillarHit', rate: 1, gain: 1 }, { id: 'boltHit', rate: 1, gain: 0.25 }]);
    expect(t.sources()).toHaveLength(0);
    expect(t.engine.play('sfx_unknown')).toBeNull();
  });

  it('retries a failed decode in the other format', async () => {
    const t = setup([sfx('sfx_r')]);
    t.ctx.failDecode.add(8);
    await t.engine.preload(['sfx_r']);
    await flush(10);
    expect(t.fetched).toEqual(['a/sfx/sfx_r.ogg', 'a/sfx/sfx_r.m4a']);
    expect(t.ctx.decodes).toHaveLength(2);
  });

  it('plays legacy ids through AudioManager (Howler)', () => {
    const t = setup([{ id: 'clash', status: 'existing', bus: 'sfx', dir: 'legacy', scope: 'play' }]);
    expect(t.engine.play('clash', { rate: 1.2 })).not.toBeNull();
    expect(t.legacy).toEqual([{ id: 'clash', rate: 1.2, gain: undefined }]);
    expect(t.engine.ready('clash')).toBe(true);
  });

  it('culls a spatial one-shot beyond max × 1.1, and pans the rest (HRTF for bosses)', async () => {
    const t = setup([sfx('sfx_e', { group: 'enemy', spatial: {} }), sfx('sfx_b', { group: 'boss', spatial: { ref: 8 } })]);
    await t.ready(['sfx_e', 'sfx_b']);
    t.mixer.setListener({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 });
    const far = t.engine.play('sfx_e', { pos: { x: 50, y: 0, z: 0 } }); // enemy max 45 → cull past 49.5
    expect(far).not.toBeNull();
    expect(far!.alive).toBe(false);
    expect(t.sources()).toHaveLength(0);
    t.engine.play('sfx_e', { pos: { x: 30, y: 0, z: 0 } });
    t.engine.play('sfx_b', { pos: { x: 100, y: 0, z: 0 } });
    const panners = t.ctx.nodes.filter((n): n is FakePanner => n instanceof FakePanner);
    expect(panners.map((p) => p.panningModel)).toEqual(['equalpower', 'HRTF']);
    expect(panners[0].maxDistance).toBe(45);
    expect(panners[1].refDistance).toBe(8);
    expect(panners[0].outs[0]).toBe(t.mixer.input('sfx', 'enemy'));
    expect(t.engine.stats().hrtf).toBe(1);
  });

  it('moves a following voice each frame, and stops it when the source is gone', async () => {
    const t = setup([sfx('sfx_f', { spatial: {}, loop: true })]);
    await t.ready(['sfx_f']);
    let at: { x: number; y: number; z: number } | null = { x: 1, y: 0, z: 0 };
    const h = t.engine.play('sfx_f', { follow: () => at })!;
    const p = t.ctx.nodes.find((n): n is FakePanner => n instanceof FakePanner)!;
    at = { x: 5, y: 0, z: 2 };
    t.engine.update();
    expect(p.positionX.goal).toBe(5);
    at = null;
    t.engine.update();
    expect(h.alive).toBe(false);
  });

  it('ducks music for a heavy impact, and while a voice line plays', async () => {
    const t = setup([sfx('sfx_slam', { ducksMusic: -4 }), { id: 'vo_x', status: 'new', bus: 'voice', dir: 'voice', scope: 'play' }]);
    await t.ready(['sfx_slam', 'vo_x']);
    t.engine.play('sfx_slam');
    expect(t.mixer.duckDb('music')).toBe(-4);
    const line = t.engine.play('vo_x')!;
    expect(t.mixer.duckDb('music')).toBe(-6);
    line.stop();
    expect(t.mixer.duckDb('music')).toBe(-4);
  });

  it('releases a scope after its grace, keeping buffers another loaded scope still lists', async () => {
    const t = setup([
      { id: 'mus_shared', status: 'new', bus: 'music', dir: 'music', scope: 'region:river', scopes: ['region:waterfalls'], loop: true, music: { bpm: 0, beatsPerBar: 4, bars: 0 } },
      sfx('sfx_river', { scope: 'region:river' }),
    ]);
    await t.engine.loadScope('region:river');
    await t.engine.loadScope('region:waterfalls');
    await flush();
    t.engine.update();
    expect(t.engine.ready('mus_shared')).toBe(true);
    t.engine.releaseScope('region:river', 30);
    t.tick(29_000);
    expect(t.engine.ready('sfx_river')).toBe(true);
    t.tick(2_000);
    expect(t.engine.ready('sfx_river')).toBe(false);
    expect(t.engine.ready('mus_shared')).toBe(true); // waterfalls still lists it
    t.engine.releaseScope('region:waterfalls', 0);
    t.tick(1);
    expect(t.engine.ready('mus_shared')).toBe(false);
  });

  it('re-entering a scope within its grace cancels the release', async () => {
    const t = setup([sfx('sfx_r', { scope: 'region:zen' })]);
    await t.engine.loadScope('region:zen');
    await flush();
    t.engine.releaseScope('region:zen', 30);
    t.tick(10_000);
    await t.engine.loadScope('region:zen');
    t.tick(60_000);
    expect(t.engine.ready('sfx_r')).toBe(true);
  });

  it('keeps at most 3 decoded music tracks, least recently used first, never a playing one', async () => {
    const mus = (id: string): Entry => ({ id, status: 'new', bus: 'music', dir: 'music', scope: 'play', loop: true, music: { bpm: 0, beatsPerBar: 4, bars: 0 } });
    const t = setup(['mus_a', 'mus_b', 'mus_c', 'mus_d', 'mus_e'].map(mus));
    await t.ready(['mus_a']);
    t.engine.play('mus_a'); // pinned
    await t.ready(['mus_b']);
    await t.ready(['mus_c']);
    await t.ready(['mus_d']);
    expect(t.engine.stats().decodedMusic.sort()).toEqual(['mus_a', 'mus_c', 'mus_d']);
    await t.ready(['mus_e']);
    expect(t.engine.stats().decodedMusic.sort()).toEqual(['mus_a', 'mus_d', 'mus_e']);
  });

  it('stopAll by bus or group', async () => {
    const t = setup([sfx('sfx_a', { group: 'enemy' }), sfx('sfx_b', { group: 'player' })]);
    await t.ready(['sfx_a', 'sfx_b']);
    const a = t.engine.play('sfx_a')!;
    const b = t.engine.play('sfx_b')!;
    t.engine.stopAll({ group: 'enemy' });
    expect([a.alive, b.alive]).toEqual([false, true]);
    let ended = false;
    b.onEnded(() => (ended = true));
    t.sources()[1].end();
    expect(ended).toBe(true);
    expect(b.alive).toBe(false);
  });

  it('streams a bed through two media elements that crossfade at the seam', () => {
    const t = setup([{ id: 'amb_bed', status: 'new', bus: 'ambience', dir: 'ambience', scope: 'play', loop: true }, sfx('sfx_p', { status: 'pending' })]);
    expect(t.engine.stream('sfx_p')).toBeNull();
    const s = t.engine.stream('amb_bed', { xfade: 2 })!;
    expect(s.alive).toBe(true);
    expect(t.media.map((m) => m.src)).toEqual(['a/ambience/amb_bed.ogg', 'a/ambience/amb_bed.ogg']);
    expect(t.media[0].plays).toBe(1);
    t.media[0].currentTime = 8.5;
    t.engine.update();
    expect(t.media[1].plays).toBe(1);
    t.media[0].currentTime = 0.4; // looped round
    t.engine.update();
    expect(t.media[0].paused).toBe(true);
    expect(t.engine.stats().voices.ambience).toBe(1);
    s.stop(0.5);
    t.ctx.currentTime = 1;
    t.engine.update();
    expect(s.alive).toBe(false);
  });

  it('pauses streams while the context is locked, and resumes them after', () => {
    const t = setup([{ id: 'amb_bed', status: 'new', bus: 'ambience', dir: 'ambience', scope: 'play', loop: true }]);
    t.engine.stream('amb_bed');
    t.ctx.setState('suspended');
    t.mixer.update();
    expect(t.media[0].paused).toBe(true);
    t.ctx.setState('running');
    t.mixer.update();
    expect(t.media[0].paused).toBe(false);
  });

  it('never throws, even on a broken context', () => {
    const t = setup([sfx('sfx_a')]);
    (t.ctx as unknown as { createBufferSource: unknown }).createBufferSource = () => {
      throw new Error('boom');
    };
    expect(() => t.engine.play('sfx_a')).not.toThrow();
    expect(() => t.engine.stopAll()).not.toThrow();
    expect(() => t.engine.update()).not.toThrow();
  });

  // ------------------------------------------------------------ architecture pass (AUDIO_SPEC §9)
  it('gives one-shots a 25 ms minGapMs by default; loops are exempt and a def keeps its own value', async () => {
    const t = setup([
      { id: 'sfx_d', status: 'new', bus: 'sfx', dir: 'sfx', scope: 'play', maxInstances: 9 },
      { id: 'amb_l', status: 'new', bus: 'ambience', dir: 'ambience', scope: 'play', loop: true, maxInstances: 9 },
      sfx('sfx_own', { minGapMs: 60, maxInstances: 9 }),
    ]);
    expect(t.engine.def('sfx_d')?.minGapMs).toBe(25);
    expect(t.engine.def('sfx_own')?.minGapMs).toBe(60);
    await t.ready(['sfx_d', 'amb_l', 'sfx_own']);
    t.engine.play('sfx_d');
    expect(t.engine.play('sfx_d')?.alive).toBe(false);
    t.tick(24);
    expect(t.engine.play('sfx_d')?.alive).toBe(false); // 24 ms after the first that played
    t.tick(2);
    expect(t.engine.play('sfx_d')?.alive).toBe(true);
    expect([t.engine.play('amb_l')?.alive, t.engine.play('amb_l')?.alive]).toEqual([true, true]);
    t.engine.play('sfx_own');
    t.tick(40);
    expect(t.engine.play('sfx_own')?.alive).toBe(false);
  });

  it('caps all voices at 32: steals the lowest priority, oldest first, across buses; never music', async () => {
    const t = setup([
      sfx('sfx_w', { priority: 40, maxInstances: 99, group: 'world' }),
      sfx('sfx_e', { priority: 60, maxInstances: 99 }),
      { id: 'amb_a', status: 'new', bus: 'ambience', dir: 'ambience', scope: 'play', priority: 30, maxInstances: 99, minGapMs: 0 },
      { id: 'mus_a', status: 'new', bus: 'music', dir: 'music', scope: 'play', loop: true, priority: 20, maxInstances: 9 },
      sfx('sfx_lo', { priority: 10 }),
    ]);
    await t.ready(['sfx_w', 'sfx_e', 'amb_a', 'mus_a', 'sfx_lo']);
    const mus = t.engine.play('mus_a')!; // priority 20, the lowest: still never stolen for the cap
    const amb = [t.engine.play('amb_a')!, t.engine.play('amb_a')!];
    const w = [t.engine.play('sfx_w')!, t.engine.play('sfx_w')!];
    for (let i = 0; i < VOICE_CAP - 5; i++) t.engine.play('sfx_e');
    const n = (): number => Object.values(t.engine.stats().voices).reduce((a, b) => a + b, 0);
    expect(n()).toBe(VOICE_CAP);
    expect(t.engine.play('sfx_lo')).toBeNull(); // 10 < everything stealable
    expect(amb.every((v) => v.alive)).toBe(true);
    t.engine.play('sfx_e');
    expect([amb[0].alive, amb[1].alive]).toEqual([false, true]); // ambience 30: lowest, oldest first
    t.engine.play('sfx_e');
    t.engine.play('sfx_e');
    expect(amb[1].alive).toBe(false);
    expect([w[0].alive, w[1].alive]).toEqual([false, true]);
    expect(mus.alive).toBe(true);
    expect(n()).toBe(VOICE_CAP);
    expect(t.engine.stats().voices).toMatchObject({ music: 1, ambience: 0 });
  });

  it('stops its victims only once the new voice has started', async () => {
    const t = setup([sfx('sfx_one', { maxInstances: 1 })]);
    await t.ready(['sfx_one']);
    const first = t.engine.play('sfx_one')!;
    (t.ctx as unknown as { createBufferSource: unknown }).createBufferSource = () => {
      throw new Error('boom');
    };
    t.engine.play('sfx_one');
    expect(first.alive).toBe(true);
    expect(t.sources()[0].stoppedAt).toBeNull();
    expect(t.engine.stats().voices.sfx).toBe(1);
  });

  it('fades a stolen voice over 15 ms', async () => {
    const t = setup([sfx('sfx_a', { maxInstances: 1 })]);
    await t.ready(['sfx_a']);
    t.ctx.currentTime = 1;
    t.engine.play('sfx_a');
    t.engine.play('sfx_a');
    const g = gainOf(t.sources()[0]).gain;
    expect(g.events.at(-1)).toEqual({ fn: 'ramp', v: 0, t: 1.015 });
    expect(t.sources()[0].stoppedAt).toBeCloseTo(1.02);
  });

  it('round-robins variants (each once per bag, a set narrows them) with pitch and gain jitter that varies', async () => {
    const t = setup([sfx('sfx_fs', { variants: 6, maxInstances: 99, pitchJitter: 0.06, gainJitterDb: 1.5, sets: { grass: [1, 2, 3], stone: [4, 5, 6] } })]);
    await t.ready(['sfx_fs']);
    const urls: string[] = [];
    const rates = new Set<number>();
    const gains = new Set<number>();
    for (let i = 0; i < 12; i++) {
      const h = t.engine.play('sfx_fs', { variant: 'grass' }) as unknown as { url: string };
      urls.push(h.url);
      const s = t.sources().at(-1)!;
      rates.add(s.playbackRate.value);
      gains.add(gainOf(s).gain.value);
    }
    const idx = urls.map((u) => Number(u.slice(-5, -4)));
    expect(idx.every((i) => i >= 1 && i <= 3)).toBe(true);
    for (let i = 0; i < 12; i += 3) expect(new Set(idx.slice(i, i + 3)).size).toBe(3);
    for (let i = 1; i < idx.length; i++) expect(idx[i]).not.toBe(idx[i - 1]);
    expect(rates.size).toBeGreaterThan(6);
    expect(gains.size).toBeGreaterThan(6);
    const all = Array.from({ length: 6 }, () => Number(((t.engine.play('sfx_fs') as unknown as { url: string }).url).slice(-5, -4)));
    expect(new Set(all).size).toBe(6);
  });

  it('loops music to the shortest of its bars, its loopEnd and the decoded buffer; position() is loop time', async () => {
    const mus = (id: string, music: NonNullable<SoundDef['music']>): Entry => ({ id, status: 'new', bus: 'music', dir: 'music', scope: 'play', loop: true, pitchJitter: 0, gainJitterDb: 0, music });
    const t = setup([
      mus('mus_bars', { bpm: 120, beatsPerBar: 4, bars: 4, loopEnd: 7.94, lead: { ogg: 0.05 } }), // bars: 8.05 > loopEnd
      mus('mus_short', { bpm: 120, beatsPerBar: 4, bars: 8 }), // bars: 16 s > the 10 s buffer
      mus('mus_none', { bpm: 0, beatsPerBar: 4, bars: 0 }),
    ]);
    t.ctx.decodeDuration = 10;
    await t.ready(['mus_bars', 'mus_short', 'mus_none']);
    const h = t.engine.play('mus_bars')!;
    const s = t.sources()[0];
    expect([s.loopStart, s.loopEnd]).toEqual([0.05, 7.94]);
    expect(t.engine.loopLength?.('mus_bars')).toBeCloseTo(7.89);
    expect(s.startedAt).toEqual([0, 0.05]); // the lead-in is skipped
    expect(h.position()).toBe(0); // counted from the loop start, not the buffer
    t.ctx.currentTime = 3;
    expect(h.position()).toBeCloseTo(3);
    t.ctx.currentTime = 9;
    expect(h.position()).toBeCloseTo(9 - 7.89);
    t.engine.play('mus_short');
    expect(t.sources()[1].loopEnd).toBe(10);
    expect(t.engine.loopLength?.('mus_short')).toBe(10);
    expect(t.engine.loopLength?.('mus_none')).toBe(10);
    expect(t.engine.loopLength?.('mus_nope')).toBeNaN();
  });

  it('takes a music offset in loop time, modulo the loop (boss p1 → p2), and keeps position() through a rate change', async () => {
    const t = setup([{ id: 'mus_p2', status: 'new', bus: 'music', dir: 'music', scope: 'play', loop: true, pitchJitter: 0, music: { bpm: 120, beatsPerBar: 4, bars: 2, lead: { ogg: 0.1 } } }]);
    t.ctx.decodeDuration = 10;
    await t.ready(['mus_p2']);
    const h = t.engine.play('mus_p2', { offset: 5 })!; // the loop is 4 s: 5 → 1 into it
    expect(t.sources()[0].startedAt?.[1]).toBeCloseTo(1.1);
    expect(h.position()).toBeCloseTo(1);
    t.ctx.currentTime = 1;
    h.setRate(0.5);
    expect(h.position()).toBeCloseTo(2);
    t.ctx.currentTime = 3;
    expect(h.position()).toBeCloseTo(3);
  });

  it('starts a fade-in at `at`, and setGain (the PlayOptions.gain scale) before then keeps the fade', async () => {
    const t = setup([sfx('sfx_f', { gainDb: -6, gainJitterDb: 0, loop: true })]);
    await t.ready(['sfx_f']);
    const h = t.engine.play('sfx_f', { at: 2, fadeIn: 0.5, gain: 0.5 })!;
    const g = gainOf(t.sources()[0]).gain;
    const lvl = (x: number): number => dbToGain(-6) * x;
    expect(t.sources()[0].startedAt?.[0]).toBe(2);
    expect(g.events.filter((e) => e.fn !== 'cancel')).toEqual([{ fn: 'set', v: 0, t: 2 }, { fn: 'ramp', v: lvl(0.5), t: 2.5 }]);
    t.ctx.currentTime = 1;
    h.setGain(0.8);
    expect(g.events.filter((e) => e.fn !== 'cancel').slice(-2)).toEqual([{ fn: 'set', v: 0, t: 2 }, { fn: 'ramp', v: lvl(0.8), t: 2.5 }]);
    t.ctx.currentTime = 3;
    h.setGain(0.25, 0.1);
    expect(g.events.at(-1)).toEqual({ fn: 'ramp', v: lvl(0.25), t: 3.1 });
    // The same scale as PlayOptions.gain: a play at gain 0.25 starts where setGain(0.25) ends.
    const u = setup([sfx('sfx_f', { gainDb: -6, gainJitterDb: 0 })]);
    await u.ready(['sfx_f']);
    u.engine.play('sfx_f', { gain: 0.25 });
    expect(gainOf(u.sources()[0]).gain.value).toBeCloseTo(lvl(0.25));
  });

  it('decodes and loops a legacy music loop (musicBattle) on the music bus, with its gainDb', async () => {
    const t = setup([{ id: 'musicBattle', status: 'existing', bus: 'music', dir: 'legacy', scope: 'play', loop: true, gainDb: 7.7, gainJitterDb: 0, music: { bpm: 0, beatsPerBar: 4, bars: 0, loopEnd: 1.5 } }]);
    expect(t.engine.ready('musicBattle')).toBe(false);
    await t.engine.loadScope('play');
    await flush();
    t.engine.update();
    expect(t.fetched).toEqual(['a/musicBattle.webm']);
    expect(t.engine.ready('musicBattle')).toBe(true);
    const h = t.engine.play('musicBattle', { loop: true })!;
    expect(h.alive).toBe(true);
    expect(t.legacy).toEqual([]);
    const s = t.sources()[0];
    expect([s.loop, s.loopEnd]).toEqual([true, 1.5]);
    expect(gainOf(s).gain.value).toBeCloseTo(dbToGain(7.7));
    expect(gainOf(s).outs[0]).toBe(t.mixer.input('music'));
  });

  it('loops a legacy fallback only where the fallback says loop; otherwise a pending loop stays silent', async () => {
    const t = setup([
      sfx('sfx_charge', { status: 'pending', loop: true, pitchJitter: 0, gainJitterDb: 0, fallback: { legacy: 'shieldUp', rate: 1.1, gain: 0.6, loop: true } }),
      sfx('sfx_quiet', { status: 'pending', loop: true, fallback: { legacy: 'blastExplode' } }),
    ]);
    await t.ready(['sfx_charge']);
    expect(t.fetched).toEqual(['a/shieldUp.webm']);
    const h = t.engine.play('sfx_charge')!;
    expect(h.alive).toBe(true);
    const s = t.sources()[0];
    expect(s.loop).toBe(true);
    expect(s.playbackRate.value).toBeCloseTo(1.1);
    expect(gainOf(s).gain.value).toBeCloseTo(0.6);
    expect(gainOf(s).outs[0]).toBe(t.mixer.input('sfx'));
    expect(t.engine.play('sfx_quiet')?.alive).toBe(false);
    expect(t.legacy).toEqual([]); // Howler never loops it
    expect(t.sources()).toHaveLength(1);
  });

  it('reuses the gain node of a voice that ended', async () => {
    const t = setup([sfx('sfx_a')]);
    await t.ready(['sfx_a']);
    t.engine.play('sfx_a');
    const g = gainOf(t.sources()[0]);
    t.sources()[0].end();
    const gains = t.ctx.nodes.filter((n) => n instanceof FakeGain).length;
    t.engine.play('sfx_a');
    expect(gainOf(t.sources()[1])).toBe(g);
    expect(t.ctx.nodes.filter((n) => n instanceof FakeGain).length).toBe(gains);
  });

  it('never evicts a music buffer a queued loop waits for', async () => {
    const mus = (id: string): Entry => ({ id, status: 'new', bus: 'music', dir: 'music', scope: 'play', loop: true, music: { bpm: 0, beatsPerBar: 4, bars: 0 } });
    const t = setup(['mus_a', 'mus_b', 'mus_c', 'mus_d'].map(mus), { running: false });
    const h = t.engine.play('mus_a')!; // queued: not decoded yet
    await flush();
    await t.ready(['mus_b']);
    await t.ready(['mus_c']);
    await t.ready(['mus_d']);
    expect(h.alive).toBe(true);
    expect(t.engine.stats().decodedMusic).toContain('mus_a');
  });

  it('never decodes an ambience bed (it is streamed), but decodes spatial ambience emitters', async () => {
    const t = setup([
      { id: 'amb_bed', status: 'new', bus: 'ambience', dir: 'ambience', scope: 'region:sproutvale', loop: true },
      { id: 'amb_em_fire', status: 'new', bus: 'ambience', dir: 'ambience', scope: 'region:sproutvale', loop: true, spatial: {} },
    ]);
    await t.engine.loadScope('region:sproutvale');
    await flush();
    t.engine.update();
    expect(t.fetched).toEqual(['a/ambience/amb_em_fire.ogg']);
    expect(t.engine.ready('amb_em_fire')).toBe(true);
    expect(t.engine.stats().decodedMusic).toEqual([]);
    expect(t.engine.stream('amb_bed')?.alive).toBe(true);
    expect(t.media.map((m) => m.src)).toEqual(['a/ambience/amb_bed.ogg', 'a/ambience/amb_bed.ogg']);
  });
});
