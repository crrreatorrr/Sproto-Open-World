import { describe, expect, it } from 'vitest';
import { BUS_TRIM_DB, WebMixer, dbToGain } from '../../src/audio/engine/Mixer';
import { FakeCompressor, FakeContext, FakeFilter, FakeGain, FakeNode } from './fakeAudio';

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

  it('routes buses → master → visibility → limiter(−6 dB, 8:1) → destination', () => {
    const t = setup();
    t.mixer.attach();
    const lim = t.ctx.nodes.find((n): n is FakeCompressor => n instanceof FakeCompressor)!;
    expect([lim.threshold.value, lim.ratio.value, lim.knee.value, lim.attack.value, lim.release.value]).toEqual([-6, 8, 0, 0.003, 0.25]);
    expect(path(t.mixer.input('music') as unknown as FakeNode, t.ctx)).toEqual(['gain', 'gain', 'biquad', 'gain', 'gain', 'compressor', 'destination']);
    expect(path(t.mixer.input('ui') as unknown as FakeNode, t.ctx)).toEqual(['gain', 'gain', 'gain', 'compressor', 'destination']);
    for (const bus of ['ambience', 'sfx', 'voice'] as const) {
      expect(path(t.mixer.input(bus) as unknown as FakeNode, t.ctx)).toEqual(['gain', 'gain', 'gain', 'gain', 'compressor', 'destination']);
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
    expect(path(t.howlerMaster, t.ctx)).toEqual(['gain', 'gain', 'gain', 'gain', 'compressor', 'destination']);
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

  it('fades out and suspends when hidden, resumes and fades in when shown (OW-020)', async () => {
    const t = setup();
    t.mixer.attach();
    const vis = t.ctx.nodes.find((n) => n.outs[0] instanceof FakeCompressor) as FakeGain;
    const locks: boolean[] = [];
    t.mixer.onLockChange((l) => locks.push(l));
    t.show(true);
    expect(t.mixer.hidden).toBe(true);
    expect(vis.gain.goal).toBe(0);
    expect(t.ctx.suspends).toBe(0); // after the 50 ms fade
    for (const fn of t.timers.splice(0)) fn();
    await Promise.resolve();
    expect(t.ctx.suspends).toBe(1);
    expect(t.mixer.locked).toBe(true); // a fight that starts now stays silent
    t.show(false);
    expect(t.ctx.resumes).toBe(1);
    expect(vis.gain.goal).toBe(1);
    expect(locks).toEqual([true, false]);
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
