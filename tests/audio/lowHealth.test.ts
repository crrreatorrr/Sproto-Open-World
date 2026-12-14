import { describe, expect, it } from 'vitest';
import type { EntityId } from '../../src/sim/entity';
import { HEARTBEAT, HEARTBEAT_DB, heartbeatGain, heartbeatRate, LowHealth, LOW_ENTER, LOW_EXIT, LOW_LOWPASS } from '../../src/audio/music/lowHealth';
import { Clock, FakeEngine, FakeMixer, harness } from './musicFakes';

/** Low health (docs/audio/SOUND_ARCHITECTURE.md §3.10): enter below 0.25, exit above 0.30, the heartbeat's curves. */

function rig() {
  const clock = new Clock();
  const mixer = new FakeMixer(clock);
  const engine = new FakeEngine(clock, mixer);
  const low = new LowHealth(engine, mixer);
  return { clock, mixer, engine, low, playing: { app: 'playing' as const } };
}

describe('the heartbeat curves', () => {
  it('§9: enter below 25 %, exit above 30 %, a 1.2 kHz low-pass, the heartbeat at −8 dB as it comes in', () => {
    expect([LOW_ENTER, LOW_EXIT, LOW_LOWPASS, HEARTBEAT_DB]).toEqual([0.25, 0.3, 1200, -8]);
    expect(20 * Math.log10(heartbeatGain(0.25))).toBeCloseTo(-8, 9);
  });

  it('gain −8 dB → 0 dB and rate 0.95 → 1.25 as health goes from a quarter to nothing', () => {
    const entry = 10 ** (-8 / 20);
    expect(heartbeatGain(0.25)).toBeCloseTo(entry, 9);
    expect(heartbeatGain(0.125)).toBeCloseTo((entry + 1) / 2, 9);
    expect(heartbeatGain(0)).toBeCloseTo(1, 9);
    expect(heartbeatRate(0.25)).toBeCloseTo(0.95, 9);
    expect(heartbeatRate(0)).toBeCloseTo(1.25, 9);
    // Inside the hysteresis band it stays at the threshold values.
    expect(heartbeatGain(0.28)).toBeCloseTo(entry, 9);
    expect(heartbeatRate(0.28)).toBeCloseTo(0.95, 9);
  });

  it('the heartbeat is a generated, looping player sound', () => {
    const r = rig();
    expect(r.engine.def(HEARTBEAT)).toMatchObject({ status: 'new', bus: 'sfx', group: 'player', loop: true });
  });
});

describe('enter and exit', () => {
  it('enters below 0.25 with the low-pass and the looping heartbeat; holds to 0.30; exits above it', () => {
    const r = rig();
    r.low.frame(0.26, true, r.playing);
    expect(r.low.active).toBe(false);
    r.low.frame(0.2, true, r.playing);
    expect(r.low.active).toBe(true);
    expect(r.mixer.lowpassLog.at(-1)).toMatchObject({ key: 'lowHealth', hz: LOW_LOWPASS, ramp: 0.4 });
    const hb = r.engine.last(HEARTBEAT)!;
    expect(hb.o).toMatchObject({ loop: true, fadeIn: 0.5 });
    expect(hb.o.gain).toBeCloseTo(heartbeatGain(0.2), 9);
    expect(hb.o.rate).toBeCloseTo(heartbeatRate(0.2), 9);
    // Lower: louder and faster.
    r.low.frame(0.05, true, r.playing);
    expect(hb.h.lastGain).toBeCloseTo(heartbeatGain(0.05), 9);
    expect(hb.h.rates.at(-1)!.r).toBeCloseTo(heartbeatRate(0.05), 9);
    // Hysteresis.
    r.low.frame(0.29, true, r.playing);
    expect(r.low.active).toBe(true);
    r.low.frame(0.31, true, r.playing);
    expect(r.low.active).toBe(false);
    expect(r.mixer.lowpasses.has('lowHealth')).toBe(false);
    expect(hb.h.stopped?.fade).toBe(0.8);
  });

  it('death clears it, and the dead never enter', () => {
    const r = rig();
    r.low.frame(0.1, true, r.playing);
    r.low.frame(0, false, r.playing);
    expect(r.low.active).toBe(false);
    r.low.frame(0, false, r.playing);
    expect(r.low.active).toBe(false);
    expect(r.engine.played(HEARTBEAT)).toHaveLength(1);
  });

  it('never at the title; under a menu it drops a further 12 dB', () => {
    const r = rig();
    r.low.frame(0.1, true, { app: 'title' });
    expect(r.low.active).toBe(false);
    r.low.frame(0.1, true, r.playing);
    const hb = r.engine.last(HEARTBEAT)!.h;
    r.low.mix('paused');
    expect(hb.lastGain).toBeCloseTo(heartbeatGain(0.1) * 10 ** (-12 / 20), 9);
    r.low.mix('playing');
    expect(hb.lastGain).toBeCloseTo(heartbeatGain(0.1), 9);
  });
});

describe('through the director', () => {
  it('low health shows in the music state; my death and my respawn clear it', () => {
    const h = harness();
    h.run(1);
    h.world.player.vitals!.hp = 20;
    h.run(1 / 60);
    expect(h.dir.lowHealth).toBe(true);
    expect(h.mixer.lowpasses.get('lowHealth')).toBe(LOW_LOWPASS);
    h.world.player.vitals!.hp = 0;
    h.event({ type: 'death', entity: 1 as EntityId, killer: null });
    expect(h.dir.lowHealth).toBe(false);
    h.world.player.vitals!.hp = 20;
    h.event({ type: 'respawn', entity: 1 as EntityId });
    h.run(1 / 60);
    expect(h.dir.lowHealth).toBe(true);
    h.event({ type: 'respawn', entity: 1 as EntityId });
    expect(h.dir.lowHealth).toBe(false);
    h.dir.end();
    expect(h.mixer.lowpasses.has('lowHealth')).toBe(false);
  });
});
