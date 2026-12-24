import { describe, expect, it } from 'vitest';
import { newMoment, RoomClock, Track, type Pace } from '../../../src/net/presence/buffer';
import { ANIM, type Pose } from '../../../src/net/presence/protocol';

const at = (x: number, anim: number = ANIM.run, yaw = 0, y = 0): Pose => [Math.round(x * 100), Math.round(y * 100), 0, yaw, anim];
/** Where a track puts somebody at a time. */
function look(track: Track, t: number, pace: Pace = 'normal') {
  const m = newMoment();
  return track.at(t, pace, m) ? m : null;
}

describe('one person between two positions', () => {
  it('slides from one to the next, and turns the short way', () => {
    const track = new Track();
    track.push(1000, at(10, ANIM.run, 250));
    track.push(1200, at(11, ANIM.run, 6));
    const m = look(track, 1100)!;
    expect(m.x).toBeCloseTo(10.5);
    expect(m.speed).toBeCloseTo(5);
    expect(m.anim).toBe(ANIM.run);
    // From 250 over 256 to 6: 12 steps, not 244 back.
    expect((((m.yaw / (Math.PI * 2)) * 256) % 256 + 256) % 256).toBeCloseTo(0, 1);
    expect(m.turn).toBeGreaterThan(0);
  });

  it('is nowhere before their first position', () => {
    const track = new Track();
    expect(look(track, 5000)).toBeNull();
    track.push(1000, at(10));
    expect(look(track, 999)).toBeNull();
    expect(look(track, 1000)!.x).toBe(10);
  });

  it('waits where they are when the next position is late, and stands after a moment', () => {
    const track = new Track();
    track.push(1000, at(10));
    track.push(1200, at(11));
    look(track, 1190);
    const late = look(track, 1350)!;
    expect(late.x).toBe(11);
    expect(late.anim).toBe(ANIM.run);
    expect(late.speed).toBeCloseTo(5);
    const later = look(track, 1501)!;
    expect(later.x).toBe(11);
    expect(later.anim).toBe(ANIM.idle);
    expect(later.speed).toBe(0);
  });

  it('goes on over a lost position without stopping', () => {
    const track = new Track();
    track.push(1000, at(10));
    track.push(1400, at(12));
    expect(look(track, 1200)!.x).toBeCloseTo(11);
    expect(look(track, 1200)!.speed).toBeCloseTo(5);
  });

  it('stood still through a long gap, and only then took the step', () => {
    const track = new Track();
    track.push(1000, at(10, ANIM.idle));
    track.push(9000, at(11));
    expect(look(track, 5000)!.x).toBe(10);
    expect(look(track, 8790)!.x).toBe(10);
    expect(look(track, 8900)!.x).toBeCloseTo(10.5);
    expect(look(track, 8900)!.speed).toBeCloseTo(5);
    // Exactly the longest gap is still one step, and one more is not.
    const edge = new Track();
    edge.push(0, at(0));
    edge.push(600, at(3));
    expect(look(edge, 300)!.x).toBeCloseTo(1.5);
    const over = new Track();
    over.push(0, at(0));
    over.push(601, at(1));
    expect(look(over, 300)!.x).toBe(0);
  });

  it('allows twice the gap when positions come twice a second', () => {
    const track = new Track();
    track.push(0, at(0));
    track.push(1200, at(6));
    expect(look(track, 600, 'slow')!.x).toBeCloseTo(3);
    const over = new Track();
    over.push(0, at(0));
    over.push(1201, at(2));
    expect(look(over, 600, 'slow')!.x).toBe(0);
    expect(look(over, 1001, 'slow')!.x).toBeCloseTo(1);
  });

  it('counts a jump instead of racing there', () => {
    const track = new Track();
    track.push(1000, at(10));
    // 45 m/s is 9 m in a fifth of a second.
    track.push(1200, at(18.9));
    track.push(1400, at(28.1));
    expect(look(track, 1100)!.x).toBeCloseTo(14.45);
    expect(look(track, 1390)).toMatchObject({ x: 18.9, jumps: 0 });
    expect(look(track, 1400)).toMatchObject({ x: 28.1, jumps: 1 });
    expect(look(track, 1450)).toMatchObject({ x: 28.1, jumps: 1 });
  });

  it('keeps the order: an older position changes nothing, and the last of one moment counts', () => {
    const track = new Track();
    track.push(1000, at(10));
    track.push(1200, at(11));
    track.push(1100, at(99));
    track.push(1200, at(12));
    expect(look(track, 1150)!.x).toBeCloseTo(11.5);
    expect(look(track, 1200)!.x).toBe(12);
  });

  it('walks all the way when somebody sets off or stops, and jumps from halfway', () => {
    const track = new Track();
    track.push(0, at(0, ANIM.idle));
    track.push(200, at(1, ANIM.run));
    track.push(400, at(2, ANIM.idle));
    track.push(600, at(3, ANIM.jump, 0, 1));
    expect(look(track, 50)!.anim).toBe(ANIM.run);
    expect(look(track, 350)!.anim).toBe(ANIM.run);
    expect(look(track, 450)!.anim).toBe(ANIM.idle);
    expect(look(track, 550)!.anim).toBe(ANIM.jump);
    expect(look(track, 550)!.rise).toBeCloseTo(5);
  });

  it('forgets the oldest when nobody looks for a long time', () => {
    const track = new Track();
    for (let i = 0; i < 1000; i++) track.push(i * 200, at(i));
    expect(look(track, 100)).toBeNull();
    expect(look(track, 999 * 200)!.x).toBe(999);
  });
});

describe("the room's clock", () => {
  /** Messages every 200 ms, each `delay(i)` ms on the way. */
  function run(clock: RoomClock, from: number, to: number, delay: (now: number) => number, start = 0) {
    const news: (string | null)[] = [];
    for (let t = from; t < to; t += 200) news.push(clock.arrived(t - start, t + delay(t)));
    return news;
  }

  it('shows the room 0.4 s late, and 1 s late with two positions a second', () => {
    const clock = new RoomClock();
    clock.arrived(50_000, 1080);
    clock.arrived(50_200, 1260);
    clock.arrived(50_400, 1500);
    // The quickest message took 60 on this scale: now is 50_200 + 40.
    expect(clock.advance(1300, 0, 'normal')).toBeCloseTo(50_240 - 400);
    for (let now = 1316; now < 9000; now += 16) clock.advance(now, 16, 'slow');
    expect(clock.shown).toBeCloseTo(50_240 + (8996 - 1300) - 1000, 0);
  });

  it('eases from one to the other, and never runs back', () => {
    const clock = new RoomClock();
    clock.arrived(0, 0);
    let last = clock.advance(10, 0, 'normal')!;
    for (let now = 26; now < 5000; now += 16) {
      const shown = clock.advance(now, 16, now < 2500 ? 'slow' : 'normal')!;
      expect(shown - last).toBeGreaterThan(16 * 0.79);
      expect(shown - last).toBeLessThan(16 * 1.21);
      last = shown;
    }
  });

  it('jumps when it is far off', () => {
    const clock = new RoomClock();
    clock.arrived(0, 0);
    clock.advance(10, 0, 'normal');
    expect(clock.advance(60_010, 16, 'normal')).toBe(60_010 - 400);
  });

  it('asks for fewer positions after three messages in a row over 1.5 s late', () => {
    const clock = new RoomClock();
    expect(run(clock, 0, 4000, () => 50).every((n) => n === null)).toBe(true);
    expect(run(clock, 4000, 4400, () => 1560)).toEqual([null, null]);
    expect(run(clock, 4400, 4600, () => 50)).toEqual([null]);
    expect(run(clock, 6000, 6600, () => 1540)).toEqual([null, null, null]);
    expect(run(clock, 6600, 7200, () => 1560)).toEqual([null, null, 'slow']);
  });

  it('gives the line up after three over 3 s', () => {
    const clock = new RoomClock();
    run(clock, 0, 2000, () => 50);
    expect(run(clock, 2000, 2600, () => 3060)).toEqual([null, null, 'leave']);
  });

  it('is fine again after a minute with nothing over 0.5 s', () => {
    const clock = new RoomClock();
    run(clock, 0, 1000, () => 50);
    run(clock, 1000, 1200, () => 600);
    const news = run(clock, 1200, 63_000, () => 500);
    expect(news.indexOf('fine') * 200).toBe(60_000);
  });

  it('measures against the best of the last minute only', () => {
    const clock = new RoomClock();
    clock.arrived(0, 0);
    // The way has become 2 s longer for good: that is late for a minute, and then it is what it is.
    const news = run(clock, 200, 70_000, () => 2000);
    expect(news[10]).toBe('slow');
    expect(news[news.length - 1]).toBeNull();
  });

  it('measures nothing right after a page that slept', () => {
    const clock = new RoomClock();
    run(clock, 0, 1000, () => 50);
    clock.excuse(8000);
    expect(run(clock, 1000, 3000, () => 4900)).toEqual(Array(10).fill(null));
    // And afterwards it starts to count anew.
    expect(run(clock, 8000, 8600, () => 3060)).toEqual([null, null, 'leave']);
  });

  it('and still knows how late the line was before it', () => {
    const clock = new RoomClock();
    run(clock, 0, 1000, () => 50);
    clock.advance(1000, 0, 'normal');
    run(clock, 1000, 5000, () => 950);
    clock.excuse(62_000);
    run(clock, 5000, 7000, () => 55_000);
    expect(clock.advance(60_000, 55_000, 'normal')).toBeCloseTo(60_000 - 950 - 250, 0);
  });

  it('waits no longer than 3 s and a step for a single message, however late it is', () => {
    const clock = new RoomClock();
    run(clock, 0, 1000, () => 50);
    let most = 0, shown = 0;
    for (let now = 1000; now < 40_000; now += 16) {
      // One that was five seconds on its way, and then every one in time.
      if (now === 6056) expect(clock.arrived(1000, now)).toBeNull();
      else if (now > 6056 && now % 200 < 16) clock.arrived(now - 50, now);
      shown = clock.advance(now, 16, 'normal')!;
      most = Math.max(most, now - shown);
    }
    expect(most).toBeGreaterThan(3200);
    expect(most).toBeLessThan(50 + 3000 + 250 + 16);
    expect(39_992 - shown).toBeCloseTo(450, 0);
  });

  it('is not late after a step of one of the two clocks, nor stands still for it', () => {
    // The room's clock jumps ahead, or the page's stood still while the computer slept. Then what the room said
    // meanwhile may come in one go, with a frame in between or none.
    for (const [step, waiting] of [[5000, 'nothing'], [30_000, 'nothing'], [6000, 'at once'], [30_000, 'at once'], [6000, 'over some frames']] as const) {
      const clock = new RoomClock(), what = `${step} ms, waiting: ${waiting}`;
      let sent = 0, ahead = 0, stood = 0, last = 0;
      for (let now = 0; now < 30_000; now += 16) {
        // What is on its way when the clock makes its step comes 50 ms after it was sent, as ever.
        if (now === 10_000) ahead = step;
        const until = now + ahead - 50, most = waiting === 'over some frames' ? 10 : Infinity;
        if (now === 10_000 && waiting === 'nothing') sent = Math.floor(until / 200) * 200;
        for (let n = 0; sent <= until && n < most; n++, sent += 200) clock.arrived(sent, now);
        const shown = clock.advance(now, 16, 'normal')!;
        if (now > 1000) stood = shown > last ? 0 : stood + 16;
        expect(stood, what).toBeLessThan(200);
        last = shown;
        if (now > 11_000) expect(now + ahead - shown, `${what}, after ${now - 10_000} ms`).toBeLessThan(50 + 400 + 220);
      }
    }
  });

  it('still takes its very first message right after one, or nobody would show', () => {
    const clock = new RoomClock();
    clock.excuse(8000);
    clock.arrived(1000, 5000);
    expect(clock.advance(5000, 0, 'normal')).toBe(600);
  });
});
