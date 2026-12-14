import { describe, expect, it } from 'vitest';
import { BUS_TRIM_DB, WebMixer, dbToGain } from '../../src/audio/engine/Mixer';
import { FakeCompressor, FakeContext, FakeFilter, FakeGain, FakeNode, flush } from './fakeAudio';

/** The mixer (docs/audio/SOUND_ARCHITECTURE.md §3.1, §3.4, §3.17) on a fake graph. */
function setup(o: { hidden?: boolean; noCtx?: boolean } = {}) {
  const ctx = new FakeContext();
  const howlerMaster = new FakeGain(ctx);
  howlerMaster.connect(ctx.destination);
  const doc = { hidden: !!o.hidden, fns: [] as (() => void)[], addEventListener(_t: string, fn: () => void) { this.fns.push(fn); } };
  const show = (hidden: boolean) => {
    doc.hidden = hidden;
    for (const fn of doc.fns) fn();
  };
  let have = !o.noCtx;
  const timers: (() => void)[] = [];
  let attached = 0;
  const mixer = new WebMixer({
    ctx: () => (have ? (ctx as unknown as AudioContext) : undefined),
    howlerMaster: () => howlerMaster as unknown as AudioNode,
    onAttach: () => attached++,
    doc,
    later: (fn) => timers.push(fn),
  });
  return { ctx, mixer, howlerMaster, show, timers, give: () => (have = true), attachedCount: () => attached };
}

/** Follow single outputs from a node to the destination. */
function path(from: FakeNode, ctx: FakeContext): string[] {
  const out: string[] = [];
  let n: FakeNode | undefined = from;
  for (let i = 0; n && i < 12; i++) {
    out.push(n === ctx.destination ? 'destination' : n.kind);
    n = n.outs[0];
  }
  return out;
}

describe('mixer', () => {
  it('builds nothing until Howler has a context, then attaches once', () => {
    const t = setup({ noCtx: true });
    expect(t.mixer.attach()).toBe(false);
    expect(t.mixer.attached).toBe(false);
    expect(t.mixer.locked).toBe(true);
    t.mixer.setVolume('music', 0.5); // kept for the graph
    t.give();
    expect(t.mixer.attach()).toBe(true);
    expect(t.mixer.attach()).toBe(true);
    expect(t.attachedCount()).toBe(1);
    const music = t.mixer.input('music') as unknown as FakeGain;
    expect(music.gain.goal).toBeCloseTo(0.25 * dbToGain(BUS_TRIM_DB.music));
  });

  it('routes buses → master → mute → visibility → limiter(−6 dB, 8:1) → destination', () => {
    const t = setup();
    t.mixer.attach();
    const lim = t.ctx.nodes.find((n): n is FakeCompressor => n instanceof FakeCompressor)!;
    expect([lim.threshold.value, lim.ratio.value, lim.knee.value, lim.attack.value, lim.release.value]).toEqual([-6, 8, 0, 0.003, 0.25]);
    expect(path(t.mixer.input('music') as unknown as FakeNode, t.ctx)).toEqual(['gain', 'gain', 'biquad', 'gain', 'gain', 'gain', 'compressor', 'destination']);
    expect(path(t.mixer.input('ui') as unknown as FakeNode, t.ctx)).toEqual(['gain', 'gain', 'gain', 'gain', 'compressor', 'destination']);
    for (const bus of ['ambience', 'sfx', 'voice'] as const) {
      expect(path(t.mixer.input(bus) as unknown as FakeNode, t.ctx)).toEqual(['gain', 'gain', 'gain', 'gain', 'gain', 'compressor', 'destination']);
    }
    // A group feeds the sfx bus's user gain.
    const enemy = t.mixer.input('sfx', 'enemy') as unknown as FakeNode;
    expect(enemy.outs[0]).toBe(t.mixer.input('sfx'));
  });

  it('reroutes Howler.masterGain into the sfx bus, behind its slider', () => {
    const t = setup();
    t.mixer.attach();
    expect(t.howlerMaster.outs).toHaveLength(1);
    expect(t.howlerMaster.outs[0]).not.toBe(t.ctx.destination);
    // sfx user → sfx duck: Howler joins at the duck stage, so legacy volumes aren't applied twice.
    const sfxUser = t.mixer.input('sfx') as unknown as FakeNode;
    expect(t.howlerMaster.outs[0]).toBe(sfxUser.outs[0]);
    expect(path(t.howlerMaster, t.ctx)).toEqual(['gain', 'gain', 'gain', 'gain', 'gain', 'compressor', 'destination']);
  });

  it('turns sliders into v² × the bus trim', () => {
    const t = setup();
    t.mixer.attach();
    t.mixer.setVolume('sfx', 0.5);
    t.mixer.setVolume('ui', 1);
    t.mixer.setVolume('master', 0.8);
    expect((t.mixer.input('sfx') as unknown as FakeGain).gain.goal).toBeCloseTo(0.25);
    expect((t.mixer.input('ui') as unknown as FakeGain).gain.goal).toBeCloseTo(dbToGain(-3));
    expect(WebMixer.gainOf('master', 0.8)).toBeCloseTo(0.64);
    expect(t.mixer.slider('master')).toBe(0.8);
  });

  it('lets the deepest duck win, and extends a transient duck instead of stacking it', () => {
    const t = setup();
    t.mixer.attach();
    const release = t.mixer.hold('stinger', 'music', -9, 0.08, 0.8);
    t.mixer.duck('music', -4, 0.25);
    expect(t.mixer.duckDb('music')).toBe(-9);
    release();
    expect(t.mixer.duckDb('music')).toBe(-4);
    // A second duck while the first runs: extended, still −4 (not −8).
    t.ctx.currentTime = 0.2;
    t.mixer.duck('music', -4, 0.25);
    expect(t.mixer.duckDb('music')).toBe(-4);
    t.ctx.currentTime = 0.4; // the first would have ended at 0.28
    t.mixer.update();
    expect(t.mixer.duckDb('music')).toBe(-4);
    t.ctx.currentTime = 0.5;
    t.mixer.update();
    expect(t.mixer.duckDb('music')).toBe(0);
  });

  it("ducks every bus but the player's sounds and the menus for 'all-but-player'", () => {
    const t = setup();
    t.mixer.attach();
    t.mixer.hold('final', 'all-but-player', -12);
    expect(t.mixer.duckDb('music')).toBe(-12);
    expect(t.mixer.duckDb('sfx.enemy')).toBe(-12);
    expect(t.mixer.duckDb('sfx.player')).toBe(0);
    expect(t.mixer.duckDb('ui')).toBe(0);
  });

  it('re-using a hold key replaces it; a stale release does nothing', () => {
    const t = setup();
    t.mixer.attach();
    const first = t.mixer.hold('pause', 'music', -6);
    t.mixer.hold('pause', 'ambience', -3);
    expect(t.mixer.duckDb('music')).toBe(0);
    expect(t.mixer.duckDb('ambience')).toBe(-3);
    first();
    expect(t.mixer.duckDb('ambience')).toBe(-3);
  });

  it('applies holds asked for before the graph existed', () => {
    const t = setup({ noCtx: true });
    t.mixer.hold('pause', 'music', -10);
    t.give();
    t.mixer.attach();
    expect(t.mixer.duckDb('music')).toBe(-10);
  });

  it('keeps the lowest low-pass request', () => {
    const t = setup();
    t.mixer.attach();
    const lp = t.ctx.nodes.find((n): n is FakeFilter => n instanceof FakeFilter)!;
    expect(lp.frequency.goal).toBe(22000);
    t.mixer.lowpass('dream', 2200);
    t.mixer.lowpass('lowHealth', 1200);
    expect(lp.frequency.goal).toBe(1200);
    t.mixer.lowpass('lowHealth', null);
    expect(lp.frequency.goal).toBe(2200);
    t.mixer.lowpass('dream', null);
    expect(lp.frequency.goal).toBe(22000);
  });

  it('hidden: fades out over 50 ms, then suspends; shown: resumes, then fades in over 150 ms (§9, OW-020)', async () => {
    const t = setup();
    t.mixer.attach();
    const vis = t.ctx.nodes.find((n) => n.outs[0] instanceof FakeCompressor) as FakeGain;
    const locks: boolean[] = [];
    t.mixer.onLockChange((l) => locks.push(l));
    t.ctx.currentTime = 10;
    t.show(true);
    expect(t.mixer.hidden).toBe(true);
    expect(vis.gain.goal).toBe(0);
    expect(vis.gain.events.at(-1)).toEqual({ fn: 'ramp', v: 0, t: 10.05 });
    expect(t.ctx.suspends).toBe(0); // after the 50 ms fade
    for (const fn of t.timers.splice(0)) fn();
    await Promise.resolve();
    expect(t.ctx.suspends).toBe(1);
    expect(t.mixer.locked).toBe(true); // a fight that starts now stays silent
    t.show(false);
    expect(t.ctx.resumes).toBe(1);
    await flush();
    expect(vis.gain.goal).toBe(1);
    expect(vis.gain.events.at(-1)).toEqual({ fn: 'ramp', v: 1, t: 10.15 });
    expect(locks).toEqual([true, false]);
  });

  it('fades in at once (no suspend, no resume) when shown again before the suspend', () => {
    const t = setup();
    t.mixer.attach();
    const vis = t.ctx.nodes.find((n) => n.outs[0] instanceof FakeCompressor) as FakeGain;
    t.show(true);
    t.show(false);
    for (const fn of t.timers.splice(0)) fn(); // the suspend finds the page shown
    expect(t.ctx.suspends).toBe(0);
    expect(t.ctx.resumes).toBe(0);
    expect(vis.gain.goal).toBe(1);
  });

  it('mutes with its own gain after master, kept before the graph and separate from the sliders', () => {
    const t = setup({ noCtx: true });
    t.mixer.setVolume('master', 0.5);
    t.mixer.setMuted(true);
    expect(t.mixer.muted).toBe(true);
    t.give();
    t.mixer.attach();
    const master = t.ctx.nodes.find((n) => n.kind === 'gain' && (n as FakeGain).gain.goal === 0.25) as FakeGain;
    const mute = master.outs[0] as FakeGain;
    expect(mute.gain.value).toBe(0);
    expect(mute.outs[0].outs[0]).toBeInstanceOf(FakeCompressor); // mute → visibility → limiter
    t.mixer.setMuted(false);
    expect(mute.gain.goal).toBe(1);
    expect(master.gain.goal).toBe(0.25); // the master slider is untouched
    expect(t.mixer.slider('master')).toBe(0.5);
    t.mixer.setMuted(true);
    expect(mute.gain.goal).toBe(0);
  });

  it('keys transient ducks: the deepest wins (never multiplied), each ends with its own release', () => {
    const t = setup();
    t.mixer.attach();
    const stage = (t.mixer.input('music') as unknown as FakeNode).outs[0] as FakeGain;
    // A stinger-like duck (−8 dB, 50 ms / 500 ms) and an impact (−8 dB, 30 ms / 300 ms): −8, not −16.
    t.mixer.duck('music', -8, 1, 0.05, 0.5);
    t.mixer.duck('music', -8, 0.1, 0.03, 0.3, 'impact');
    expect(t.mixer.duckDb('music')).toBe(-8);
    expect(stage.gain.goal).toBeCloseTo(dbToGain(-8));
    t.mixer.duck('music', -12, 0.1, 0.01, 0.3, 'impact');
    expect(t.mixer.duckDb('music')).toBe(-12);
    expect(stage.gain.events.at(-1)).toMatchObject({ fn: 'target', tau: 0.01 / 3 }); // its own attack
    t.ctx.currentTime = 0.2; // the impact is over: back to the stinger's −8
    t.mixer.update();
    expect(t.mixer.duckDb('music')).toBe(-8);
    expect(stage.gain.events.at(-1)).toMatchObject({ fn: 'target', tau: 0.3 / 3 });
    t.ctx.currentTime = 1.1;
    t.mixer.update();
    expect(t.mixer.duckDb('music')).toBe(0);
    expect(stage.gain.events.at(-1)).toMatchObject({ fn: 'target', tau: 0.5 / 3 }); // the stinger's release
  });

  it('a hold and a duck on the same stage: the deeper one wins, the hold releases with its own time', () => {
    const t = setup();
    t.mixer.attach();
    const stage = (t.mixer.input('ambience') as unknown as FakeNode).outs[0] as FakeGain;
    const up = t.mixer.hold('pause', 'ambience', -10, 0.15, 0.4);
    t.mixer.duck('ambience', -6, 0.2);
    expect(t.mixer.duckDb('ambience')).toBe(-10);
    up();
    expect(t.mixer.duckDb('ambience')).toBe(-6);
    expect(stage.gain.events.at(-1)).toMatchObject({ fn: 'target', tau: 0.4 / 3 });
  });

  it('never resumes a context it did not suspend (a page shown before any gesture)', () => {
    const t = setup({ hidden: true });
    t.ctx.state = 'suspended';
    t.mixer.attach();
    t.show(false);
    expect(t.ctx.resumes).toBe(0);
  });

  it('sets the listener from the camera', () => {
    const t = setup();
    t.mixer.attach();
    t.mixer.setListener({ x: 1, y: 2, z: 3 }, { x: 0, y: 0, z: 1 }, { x: 0, y: 1, z: 0 });
    expect([t.ctx.listener.positionX.value, t.ctx.listener.positionY.value, t.ctx.listener.positionZ.value]).toEqual([1, 2, 3]);
    expect(t.ctx.listener.forwardZ.value).toBe(1);
    expect(t.mixer.listener.pos).toEqual({ x: 1, y: 2, z: 3 });
  });
});
