import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newMoment } from '../../src/net/presence/buffer';
import type { Person } from '../../src/net/presence/room';
import type { WaveNews } from '../../src/net/presence/wave';
import { WaveBubble } from '../../src/ui/waveBubble';
import { el, type El } from './pretendPage';

/** "… waves at you" (src/ui/waveBubble.ts): over the figure, or a line at the side. */

const SCREEN = { width: 800, height: 400 };
const who: Person = { slot: 2, u: 'id-2', c: 0, here: true, now: newMoment() };
const news = (text = 'Wizard Sproto waves at you'): WaveNews => ({ who, text });

function open() {
  const hud = el('div'), lines: string[] = [];
  const bubble = new WaveBubble(hud as unknown as HTMLElement, (text) => lines.push(text));
  const camera = new THREE.PerspectiveCamera(60, 2, 0.1, 600);
  camera.position.set(0, 2, 0);
  camera.updateMatrixWorld(true);
  const it = bubble.el as unknown as El;
  /** A frame with their name at this place (null: not drawn). */
  const frame = (n: WaveNews | null, at: [number, number, number] | null, inView = true) => bubble.frame(n, at && { at: new THREE.Vector3(...at), inView }, camera, SCREEN);
  const place = () => /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(it.style.transform)!.slice(1).map(Number);
  return { hud, it, lines, frame, place, shown: () => it.classList.contains('active') };
}

beforeEach(() => void vi.stubGlobal('document', { createElement: el }));
afterEach(() => vi.unstubAllGlobals());

describe('the bubble', () => {
  it('stands over the name of whoever waves, and goes with them', () => {
    const s = open(), one = news();
    s.frame(one, [0, 2, -6]);
    expect(s.shown()).toBe(true);
    expect(s.it.textContent).toBe('Wizard Sproto waves at you');
    const [x, y] = s.place();
    expect(x).toBeCloseTo(400, 0);
    // Above the name, which is at least 16 px high and stands on the middle of the picture.
    expect(y).toBeLessThan(200 - 16);
    expect(y).toBeGreaterThan(150);
    s.frame(one, [1.5, 2, -6]);
    expect(s.place()[0]).toBeGreaterThan(440);
    s.frame(null, null);
    expect(s.shown()).toBe(false);
    expect(s.lines).toEqual([]);
  });

  it('stays on the screen when they stand at its edge or right in front', () => {
    const s = open(), one = news();
    s.frame(one, [-6.5, 2, -6]);
    expect(s.place()[0]).toBeGreaterThanOrEqual(80);
    s.frame(one, [6.5, 2, -6]);
    expect(s.place()[0]).toBeLessThanOrEqual(720);
    s.frame(one, [0, 2.5, -1]);
    expect(s.place()[1]).toBeGreaterThanOrEqual(28);
  });

  it('is one line at the side when they are behind the camera, beside the picture or not drawn', () => {
    for (const at of [[0, 2, 6], [30, 2, -6], null] as const) {
      const s = open(), one = news();
      for (let i = 0; i < 5; i++) s.frame(one, at as [number, number, number] | null);
      expect(s.shown()).toBe(false);
      expect(s.lines).toEqual(['Wizard Sproto waves at you']);
      // It has been told. Turning round does not tell it again.
      s.frame(one, [0, 2, -6]);
      expect(s.shown()).toBe(false);
    }
    const s = open();
    s.frame(news(), [0, 2, -6], false);
    expect(s.lines).toHaveLength(1);
  });

  it('goes with them out of the picture, without a line after it', () => {
    const s = open(), one = news();
    s.frame(one, [0, 2, -6]);
    s.frame(one, [0, 2, 6]);
    expect(s.shown()).toBe(false);
    s.frame(one, [0, 2, -6]);
    expect(s.shown()).toBe(true);
    expect(s.lines).toEqual([]);
  });

  it('is one element, whoever waves', () => {
    const s = open();
    for (let i = 0; i < 20; i++) s.frame(news(`Moss ${i} waves at you`), [0, 2, -6]);
    expect(s.hud.children).toHaveLength(1);
    expect(s.it.textContent).toBe('Moss 19 waves at you');
  });
});
