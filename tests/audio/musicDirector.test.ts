import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * QA OW-020: boss music in a hidden tab. Hiding the tab pauses the game, but the music's duck runs
 * from the frame loop, and a hidden tab runs no frames, so the boss track played on at full level.
 * The music now follows the page's visibility itself.
 */

interface Call { fn: string; args: unknown[] }
const calls: Call[] = [];
const fadeListeners: (() => void)[] = [];

vi.mock('howler', () => {
  class Howl {
    private vol = 0;
    play(id?: number): number {
      calls.push({ fn: 'play', args: id === undefined ? [] : [id] });
      return 7;
    }
    pause(id: number) {
      calls.push({ fn: 'pause', args: [id] });
      return this;
    }
    stop(id: number) {
      calls.push({ fn: 'stop', args: [id] });
      return this;
    }
    fade(_from: number, to: number) {
      this.vol = to;
      return this;
    }
    volume(v?: number) {
      if (typeof v === 'number') this.vol = v;
      return typeof v === 'number' ? this : this.vol;
    }
    rate() {
      return this;
    }
    once(_e: string, fn: () => void) {
      fadeListeners.push(fn);
      return this;
    }
  }
  return { Howl, Howler: {} };
});

class FakeDocument extends EventTarget {
  hidden = false;
  setHidden(h: boolean) {
    this.hidden = h;
    this.dispatchEvent(new Event('visibilitychange'));
  }
}

let doc: FakeDocument;

beforeEach(() => {
  calls.length = 0;
  fadeListeners.length = 0;
  doc = new FakeDocument();
  vi.stubGlobal('document', doc);
});
afterEach(() => vi.unstubAllGlobals());

const count = (fn: string) => calls.filter((c) => c.fn === fn).length;

describe('boss music and a hidden tab (OW-020)', () => {
  it('pauses the boss track when the tab is hidden and resumes it on return', async () => {
    const { MusicDirector } = await import('../../src/audio/MusicDirector');
    const music = new MusicDirector();
    music.setFight(true);
    expect(count('play')).toBe(1);
    doc.setHidden(true);
    expect(calls.at(-1)).toEqual({ fn: 'pause', args: [7] });
    doc.setHidden(false);
    expect(calls.at(-1)).toEqual({ fn: 'play', args: [7] });
    expect(count('play')).toBe(2);
  });

  it('does nothing with no fight on, and does not come back after the fight ended', async () => {
    const { MusicDirector } = await import('../../src/audio/MusicDirector');
    const music = new MusicDirector();
    doc.setHidden(true);
    doc.setHidden(false);
    expect(calls).toEqual([]);
    music.setFight(true);
    music.setFight(false);
    doc.setHidden(true);
    for (const fn of fadeListeners) fn();
    doc.setHidden(false);
    expect(count('play')).toBe(1);
  });

  it('a fight that starts while the tab is hidden stays silent until it is shown', async () => {
    const { MusicDirector } = await import('../../src/audio/MusicDirector');
    const music = new MusicDirector();
    doc.setHidden(true);
    music.setFight(true);
    expect(calls.at(-1)).toEqual({ fn: 'pause', args: [7] });
    doc.setHidden(false);
    expect(calls.at(-1)).toEqual({ fn: 'play', args: [7] });
  });
});
