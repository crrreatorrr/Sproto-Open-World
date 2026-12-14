import { describe, expect, it } from 'vitest';
import type { SoundDef, VoiceHandle } from '../../src/audio/api';
import { WebMixer } from '../../src/audio/engine/Mixer';
import { BUS_CAP, Engine } from '../../src/audio/engine/SoundEngine';
import type { MediaLike } from '../../src/audio/engine/stream';
import type { SoundTableEntry } from '../../src/audio/generated/soundTable';
import { FakeContext, FakeGain, FakePanner, FakeSource, flush } from './fakeAudio';

/** The engine (docs/audio/SOUND_ARCHITECTURE.md §3.5) on a fake graph, a fake fetch and a fake clock. */
type Entry = SoundTableEntry & Partial<SoundDef>;
const sfx = (id: string, o: Partial<SoundDef> = {}): Entry => ({ id, status: 'new', bus: 'sfx', dir: 'sfx', scope: 'play', ...o });

function setup(table: Entry[], o: { attach?: boolean; running?: boolean; missing?: string[]; late?: boolean } = {}) {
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
    const t = setup([sfx('sfx_hi', { priority: 70, maxInstances: 99 }), sfx('sfx_lo', { priority: 10 }), sfx('sfx_hit', { priority: 80 })]);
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
    for (let i = 0; i < BUS_CAP.sfx; i++) t.engine.play('sfx_boss');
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
    const t = setup([sfx('sfx_o'), { id: 'amb_x', status: 'new', bus: 'ambience', dir: 'ambience', scope: 'play', loop: true }], { running: false });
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
    expect(loop.startedAt).toBeNaN(); // bytes in, no context to decode in yet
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
});
