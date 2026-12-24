import { describe, expect, it } from 'vitest';
import { TOTEM_HOLD_TICKS } from '../../../src/content/relics';
import { TICK_HZ } from '../../../src/content/tuning';
import { EMERALD, STARWELL } from '../../../src/content/world/starwell';
import { newMoment } from '../../../src/net/presence/buffer';
import type { Person } from '../../../src/net/presence/room';
import { BUBBLE_MS, nextWave, NO_WAVE, PROMPT_SETTLES_MS, SHORT_PRESS_MS, WAVE_REACH, Waves, wellTakes, type WaveFrame, type WaveState } from '../../../src/net/presence/wave';
import { ARRIVAL_MS } from '../../../src/ui/MenuNav';
import { userId } from './pretendRoom';

/** Waving (src/net/presence/wave.ts): the prompt, the button, and what is told of others' waves. */

function person(n: number, x: number, z: number, more: { y?: number; name?: string; c?: number } = {}): Person {
  return { slot: n, u: userId(n), c: more.c ?? 1, name: more.name, here: true, now: { ...newMoment(), x, y: more.y ?? 0, z } };
}

const FRAME = 10;

/** The player at the origin, looking to +Z, and the Interact button. */
class Play {
  now = 1000;
  state: WaveState = NO_WAVE;
  people: Person[];
  taken = false;
  yaw = 0;
  word: WaveFrame['word'] = () => 'Wave';
  readonly waved: Person[] = [];
  private down = false;

  constructor(...people: Person[]) {
    this.people = people;
  }

  frame(o: { down?: boolean; pressed?: boolean; cut?: boolean } = {}): this {
    const down = o.down ?? this.down, pressed = o.pressed ?? (down && !this.down);
    this.down = down;
    this.now += FRAME;
    this.state = nextWave(this.state, { now: this.now, me: { x: 0, y: 0, z: 0, yaw: this.yaw }, people: this.people, taken: this.taken, pressed, down, cut: o.cut ?? false, word: this.word });
    if (this.state.wave) this.waved.push(this.state.wave);
    return this;
  }
  frames(ms: number): this {
    for (const end = this.now + ms; this.now < end; ) this.frame();
    return this;
  }
  /** Until the prompt has been up for long enough. */
  settle(): this {
    return this.frames(PROMPT_SETTLES_MS + FRAME * 2);
  }
  press(ms: number): this {
    return this.frame({ down: true }).frames(ms - FRAME).frame({ down: false });
  }
}

describe('whom the Interact prompt means', () => {
  it('says "Wave" for somebody within 5 m in front, and nothing for anybody else', () => {
    const said = (p: Person) => new Play(p).frame().state.word;
    expect(said(person(2, 0, WAVE_REACH - 0.1))).toBe('Wave');
    expect(said(person(2, 0, WAVE_REACH + 0.1))).toBeNull();
    expect(said(person(2, 4, 1))).toBe('Wave');
    expect(said(person(2, 0, -3))).toBeNull();
    expect(said(person(2, 0, -0.5))).toBe('Wave');
    // On the bridge overhead.
    expect(said(person(2, 0, 3, { y: 4.5 }))).toBeNull();
    expect(new Play().frame().state).toEqual(NO_WAVE);
  });

  it('means the nearest, whichever way the player looks', () => {
    const near = person(2, 0, 2), far = person(3, 0, 4), behind = person(4, 0, -1.5);
    const play = new Play(far, near, behind).frame();
    expect(play.state.who).toBe(near);
    play.yaw = Math.PI;
    expect(play.frame().state.who).toBe(behind);
    // The same direction, some turns on.
    play.yaw = -5 * Math.PI;
    expect(play.frame().state.who).toBe(behind);
  });

  it('keeps to one of two at the same distance, and does not blink at the edge', () => {
    const a = person(2, -1, 3), b = person(3, 1, 3), play = new Play(a, b).frame();
    expect(play.state.who).toBe(a);
    b.now.z = 2.9;
    expect(play.frame().state.who).toBe(a);
    b.now.z = 2;
    expect(play.frame().state.who).toBe(b);
    play.people = [b];
    b.now.x = 0;
    b.now.z = WAVE_REACH + 0.3;
    expect(play.frame().state.who).toBe(b);
    b.now.z = WAVE_REACH + 0.7;
    expect(play.frame().state.word).toBeNull();
  });

  it('takes the next one when there is nothing to wave for with the nearest', () => {
    const near = person(2, 0, 2), far = person(3, 0, 4), play = new Play(near, far);
    play.word = (p) => (p === near ? null : 'Wave back');
    expect(play.frame().state).toMatchObject({ who: far, word: 'Wave back' });
  });

  it('leaves the button to everything else', () => {
    const play = new Play(person(2, 0, 2)).settle();
    play.taken = true;
    expect(play.frame().state).toEqual(NO_WAVE);
    play.press(80);
    expect(play.waved).toEqual([]);
  });
});

describe('the button', () => {
  it('waves once, when it is let go', () => {
    const p = person(2, 0, 2), play = new Play(p).settle();
    play.frame({ down: true }).frames(80);
    expect(play.waved).toEqual([]);
    expect(play.state.word).toBe('Wave');
    play.frame({ down: false });
    expect(play.waved).toEqual([p]);
    play.frames(500);
    expect(play.waved).toHaveLength(1);
  });

  it('waves for a press that is over within one frame', () => {
    const p = person(2, 0, 2), play = new Play(p).settle();
    play.frame({ pressed: true, down: false });
    expect(play.waved).toEqual([p]);
  });

  it('does not wave when it was held long enough for a totem', () => {
    expect(SHORT_PRESS_MS).toBeLessThan((TOTEM_HOLD_TICKS / TICK_HZ) * 1000);
    expect(new Play(person(2, 0, 2)).settle().press(SHORT_PRESS_MS - 20).waved).toHaveLength(1);
    const long = new Play(person(2, 0, 2)).settle().press(SHORT_PRESS_MS + 30);
    expect(long.waved).toEqual([]);
    expect(long.frames(500).waved).toEqual([]);
    // The prompt is there for as long as it is held, and after.
    const held = new Play(person(2, 0, 2)).settle().frame({ down: true }).frames(900);
    expect(held.state.word).toBe('Wave');
  });

  it('means the same person for as long as it is down', () => {
    const p = person(2, 0, 3), nearer = person(3, 0, 1), play = new Play(p).settle().frame({ down: true });
    play.people = [nearer, p];
    p.now.z = -4;
    expect(play.frames(60).state.who).toBe(p);
    play.frame({ down: false });
    expect(play.waved).toEqual([p]);
    // Somebody who steps in as it goes down is not meant either.
    const other = new Play(p).settle();
    other.people = [nearer, p];
    p.now.z = 3;
    other.press(60);
    expect(other.waved).toEqual([]);
    const at = new Play(p).settle();
    at.people = [nearer, p];
    at.frame({ down: true }).frame({ down: false });
    expect(at.waved).toEqual([p]);
  });

  it('waves at nobody who has gone meanwhile', () => {
    const play = new Play(person(2, 0, 3)).settle().frame({ down: true });
    play.people = [];
    expect(play.frame().state.word).toBeNull();
    expect(play.frame({ down: false }).waved).toEqual([]);
    const other = new Play(person(2, 0, 3)).settle().frame({ down: true });
    other.people = [person(3, 0, 2)];
    expect(other.frame().frame({ down: false }).waved).toEqual([]);
  });

  it('counts only a press that began on this prompt', () => {
    const p = person(2, 0, 2);
    // Held from before: from a shrine, say.
    const early = new Play();
    early.frame({ down: true });
    early.people = [p];
    early.settle().frame({ down: false });
    expect(early.waved).toEqual([]);
    // Something came into reach on the way, and was gone again.
    const crossed = new Play(p).settle().frame({ down: true });
    crossed.taken = true;
    crossed.frame();
    crossed.taken = false;
    crossed.frame().frame({ down: false });
    expect(crossed.waved).toEqual([]);
    // Taken from the finger: a menu, a turned screen, a call.
    const cut = new Play(p).settle().frame({ down: true }).frame().frame({ down: false, cut: true });
    expect(cut.frames(100).waved).toEqual([]);
  });

  it('takes no press for what was under the finger before the prompt came up', () => {
    expect(PROMPT_SETTLES_MS).toBe(ARRIVAL_MS);
    const play = new Play(person(2, 0, 2));
    play.taken = true;
    play.frames(1000);
    play.taken = false;
    play.frames(200).press(60);
    expect(play.waved).toEqual([]);
    play.frames(300).press(60);
    expect(play.waved).toHaveLength(1);
  });
});

describe('the well of Sproutvale', () => {
  const at = (x: number, y: number = STARWELL.y, bag: Record<string, number> = {}) => wellTakes({ tf: { pos: { x: STARWELL.x + x, y, z: STARWELL.z } }, progress: { inventory: bag } });
  it('has the button first until its stone is taken', () => {
    expect(at(3)).toBe(true);
    expect(at(3.8)).toBe(false);
    expect(at(1, STARWELL.y + 2)).toBe(false);
    expect(at(1, STARWELL.y, { [EMERALD]: 1 })).toBe(false);
  });
});

describe('who waved at whom', () => {
  const anna = person(2, 0, 2, { name: 'Moss' }), bob = person(3, 0, 3, { c: 1 });

  it('says "Wave back" after somebody waved, until it is done or a minute has passed', () => {
    const waves = new Waves();
    expect(waves.word(anna, 0)).toBe('Wave');
    waves.heard(anna, 1000);
    expect(waves.word(anna, 1000)).toBe('Wave back');
    expect(waves.word(bob, 1000)).toBe('Wave');
    expect(waves.word(anna, 60_000)).toBe('Wave back');
    expect(waves.word(anna, 62_000)).toBe('Wave');
    waves.heard(anna, 70_000);
    waves.sent(anna, 71_000);
    expect(waves.word(anna, 82_000)).toBe('Wave');
  });

  it('offers no wave the room would drop, and none that says nothing new', () => {
    const waves = new Waves();
    waves.sent(anna, 1000);
    expect(waves.word(bob, 3900)).toBeNull();
    expect(waves.word(bob, 4000)).toBe('Wave');
    expect(waves.word(anna, 10_900)).toBeNull();
    expect(waves.word(anna, 11_000)).toBe('Wave');
  });

  it('owes nothing for the answer to its own wave', () => {
    const waves = new Waves();
    waves.sent(anna, 1000);
    waves.heard(anna, 2500);
    expect(waves.told(2500)?.text).toBe('Moss waves at you');
    expect(waves.word(anna, 12_000)).toBe('Wave');
  });

  it('tells a flood of waves once in ten seconds', () => {
    const waves = new Waves(), told = new Set<object>();
    for (let t = 0; t < 9900; t += 100) {
      waves.heard(bob, t);
      const news = waves.told(t);
      if (news) told.add(news);
      if (t > BUBBLE_MS) expect(news).toBeNull();
    }
    expect(told.size).toBe(1);
    expect([...told][0]).toMatchObject({ who: bob, text: 'Soldier Sproto waves at you' });
    waves.heard(bob, 10_000);
    expect(waves.told(10_000)).not.toBeNull();
  });

  it('tells one at a time when many wave, each for long enough to be read, and drops what is old', () => {
    const waves = new Waves(), crowd = Array.from({ length: 30 }, (_, i) => person(10 + i, 0, 2));
    crowd.forEach((p) => waves.heard(p, 0));
    const seen: { who: Person; from: number; to: number }[] = [];
    for (let t = 0; t < 10_000; t += 50) {
      const news = waves.told(t), last = seen[seen.length - 1];
      if (news && last?.who === news.who) last.to = t;
      else if (news) seen.push({ who: news.who, from: t, to: t });
    }
    // The first, and the latest: not thirty in a row.
    expect(seen.map((s) => s.who)).toEqual([crowd[0], crowd[29]]);
    expect(seen[0].to - seen[0].from).toBeGreaterThan(1300);
    expect(seen[1].to - seen[1].from).toBeGreaterThan(3000);
  });

  it('tells nothing of somebody who was hidden meanwhile', () => {
    const waves = new Waves();
    waves.heard(anna, 0);
    waves.heard(bob, 100);
    waves.drop(anna.u);
    expect(waves.told(200)?.who).toBe(bob);
    waves.drop(bob.u);
    expect(waves.told(300)).toBeNull();
    // Nor when it was still waiting.
    waves.heard(anna, 20_000);
    waves.heard(bob, 20_100);
    waves.drop(bob.u);
    expect(waves.told(21_600)?.who).toBe(anna);
    expect(waves.told(23_600)).toBeNull();
  });
});
