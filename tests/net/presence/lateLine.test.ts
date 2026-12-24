import { describe, expect, it } from 'vitest';
import { ANIM } from '../../../src/net/presence/protocol';
import { chance, watch, type Frame, type Spot } from './watch';

/** How somebody looks who moves evenly, when their positions reach the room, or the room's messages reach you, late. */

/** The part of the time in which somebody who moves is shown standing, the longest way in one frame (m), how often they were not there at all, and the part of it in which they were a tenth too quick or too slow for 5.2 m/s. */
function looks(frames: Frame[], from: number, to = Infinity) {
  const some = frames.filter((f) => f.at >= from && f.at < to);
  let hop = 0, gone = 0, uneven = 0;
  for (let i = 1; i < some.length; i++) {
    const way = Math.hypot(some[i].x - some[i - 1].x, some[i].y - some[i - 1].y, some[i].z - some[i - 1].z), dt = some[i].at - some[i - 1].at;
    hop = Math.max(hop, way);
    if (dt > 0.02) gone++;
    if (Math.abs(way / dt / 5.2 - 1) > 0.1) uneven += 1 / some.length;
  }
  return { standing: some.filter((f) => f.anim === ANIM.idle).length / some.length, hop, jumps: some[some.length - 1].jumps - some[0].jumps, frames: some.length, gone, uneven };
}

const runs = (t: number): Spot => ({ x: 100 + t * 5.2, anim: ANIM.run });

describe('a line that becomes later and stays so', () => {
  it('shows somebody who runs running, a few seconds later at the most', () => {
    // At 2 s and more the room is asked for two positions a second, and Low asks for them at once.
    for (const [more, light] of [[0, false], [600, false], [900, false], [1400, false], [2000, false], [2700, false], [0, true], [900, true], [2000, true]] as const) {
      const { frames, joined } = watch({ path: runs, seconds: 40, late: (t) => (t < 10_000 ? 40 : 40 + more), light });
      const what = `${more} ms later${light ? ', on Low' : ''}`;
      expect(joined, what).toBe(true);
      expect(looks(frames, 2, 10), what).toMatchObject({ standing: 0, jumps: 0 });
      expect(looks(frames, 2).gone, what).toBe(0);
      const after = looks(frames, 14);
      expect(after, what).toMatchObject({ standing: 0, jumps: 0 });
      expect(after.frames, what).toBeGreaterThan(1500);
      // 5.2 m/s are 9 cm a frame, and a fifth more while the shown time catches up.
      expect(after.hop, what).toBeLessThan(0.11);
    }
  });

  it('nor does one with every message late by another amount', () => {
    const { frames } = watch({ path: runs, seconds: 60, late: (t) => 40 + 800 * chance(t / 200) });
    const l = looks(frames, 12);
    expect(l).toMatchObject({ jumps: 0, gone: 0 });
    expect(l.standing).toBeLessThan(0.01);
    // It waits for the latest of them all the time, and does not follow each.
    expect(l.uneven).toBeLessThan(0.1);
  });

  it('comes back to 0.4 s when the line is good again, without a jump', () => {
    // After 2.7 s it is 1 s: the room has been asked for two positions a second, and is for a minute.
    for (const [more, then] of [[900, 0.75], [2700, 1.75]]) {
      const { frames } = watch({ path: runs, seconds: 50, late: (t) => (t < 5000 || t > 15_000 ? 40 : 40 + more) });
      /** How long ago they were where they are shown (s), with 40 ms to the room and as much to you. */
      const behind = (at: number) => frames.filter((f) => f.at >= at && f.at < at + 1).reduce((most, f) => Math.max(most, f.at - (f.x - 100) / 5.2), 0);
      expect(behind(4)).toBeLessThan(0.75);
      expect(behind(14)).toBeGreaterThan(more / 1000 + 0.2);
      expect(behind(45)).toBeLessThan(then);
      const l = looks(frames, 10);
      expect(l, String(more)).toMatchObject({ standing: 0, jumps: 0, gone: 0 });
      expect(l.hop, String(more)).toBeLessThan(0.11);
    }
  });

  it('goes on where they were after the line stood still for a moment', () => {
    const { frames, joined } = watch({ path: runs, seconds: 30, late: (t) => (t > 10_000 && t < 11_800 ? 11_840 - t : 40) });
    expect(joined).toBe(true);
    // They wait, and then they run on from there: never further in one frame than somebody who runs a little faster.
    const l = looks(frames, 2);
    expect(l.hop).toBeLessThan(0.11);
    expect(l).toMatchObject({ jumps: 0, gone: 0 });
    expect(l.standing).toBeLessThan(0.07);
  });
});

describe('somebody whose own line varies', () => {
  const goes = (anim: number, speed: number) => (t: number): Spot => ({ x: 100 + t * speed, y: 30, anim });

  it('is not suddenly somewhere else when two or three of their positions come at once', () => {
    // The bull with the throttle on, and the fastest it dives (src/content/mounts.ts, src/sim/systems/riding.ts).
    for (const [anim, speed] of [[ANIM.fly, 24], [ANIM.fly, 30], [ANIM.ride, 17]]) for (const vary of [120, 200, 300]) {
      const { frames } = watch({ path: goes(anim, speed), seconds: 90, upload: (i) => 30 + vary * chance(i) });
      expect(looks(frames, 2).jumps, `${speed} m/s, 0 to ${vary} ms`).toBe(0);
    }
    // Coming down at full speed as well.
    const lands = (t: number): Spot => ({ ...goes(ANIM.fly, 30)(t), anim: t % 1 < 0.5 ? ANIM.fly : ANIM.ride });
    expect(looks(watch({ path: lands, seconds: 90, upload: (i) => 30 + 200 * chance(i) }).frames, 2).jumps).toBe(0);
  });

  it('but still is when they really are, on foot from 9 m and in flight from 18 m in one step', () => {
    for (const [anim, far, jumps] of [[ANIM.run, 8.9, 0], [ANIM.run, 9.1, 1], [ANIM.ride, 9.1, 1], [ANIM.fly, 17.9, 0], [ANIM.fly, 18.1, 1]] as const) {
      const { frames } = watch({ path: (t) => ({ x: t < 5 ? 100 : 100 + far, anim }), seconds: 10 });
      expect(looks(frames, 2).jumps, `${anim}, ${far} m`).toBe(jumps);
    }
  });
});

describe('somebody who is no longer heard of in the middle of a jump', () => {
  it('is known to hang there after two seconds, and no longer once they go on', () => {
    // They pause at the top, and play on eight seconds later.
    const { frames } = watch({ path: (t) => (t < 5 ? { x: 100 + t, anim: ANIM.walk } : t < 13 ? { x: 105, y: 1.2, anim: ANIM.jump } : { x: 105 + (t - 13), anim: ANIM.walk }), seconds: 20 });
    const hangs = frames.filter((f) => f.hangs);
    expect(hangs[0].at).toBeGreaterThan(7);
    expect(hangs[0].at).toBeLessThan(8);
    expect(hangs[0].anim).toBe(ANIM.jump);
    // Where they stood last, for whoever has to find the ground under them.
    expect(hangs[0].stood).toMatchObject({ y: 0 });
    // Until the last step before their next position, which is 0.4 s and the way behind.
    expect(hangs[hangs.length - 1].at).toBeGreaterThan(12.9);
    expect(hangs[hangs.length - 1].at).toBeLessThan(13.5);
    expect(frames.slice(frames.indexOf(hangs[0]), frames.indexOf(hangs[hangs.length - 1]) + 1).every((f) => f.hangs)).toBe(true);
    expect(frames.filter((f) => f.at > 14).some((f) => f.hangs)).toBe(false);
  });

  it('is not when they only stand, or fly', () => {
    for (const anim of [ANIM.idle, ANIM.fly]) expect(watch({ path: () => ({ x: 100, y: 9, anim }), seconds: 10 }).frames.some((f) => f.hangs), String(anim)).toBe(false);
  });
});
