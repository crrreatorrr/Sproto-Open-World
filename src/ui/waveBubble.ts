import type * as THREE from 'three';
import type { WaveNews } from '../net/presence/wave';

/**
 * "… waves at you", over the one who does: the bubble of a resident's bark (styles.css `.bark-bubble`),
 * above their name. When they are out of the picture it is a line at the side instead.
 */

/** A name's height over its place: in the world (m), and at least this on the screen (px), as render/views/OtherPlayers.ts draws it. */
const NAME_M = 0.23;
const NAME_PX = 16;
/** Between the name and the bubble with its tip, and between the bubble and the edge of the screen (px). */
const GAP = 9;
const EDGE = 6;

/** Where somebody's name stands, and whether it is in the picture (`OtherPlayers.spotOf`). */
export type NameSpot = { at: Readonly<THREE.Vector3>; inView: boolean } | null;

export class WaveBubble {
  readonly el: HTMLElement;
  private news: WaveNews | null = null;
  /** What is told now is told by the bubble, not by the line. */
  private over = false;
  private width = 0;
  private height = 0;

  /** `line`: a small line at the side of the screen (`RpgHud.feed`). */
  constructor(hud: HTMLElement, private readonly line: (text: string) => void) {
    this.el = document.createElement('div');
    this.el.className = 'bark-bubble wave-bubble';
    this.el.setAttribute('role', 'status');
    hud.append(this.el);
  }

  /** Until the next frame. */
  hide(): void {
    this.el.classList.remove('active');
  }

  /** One drawn frame: what is told now (`Waves.told`), and where the one it is about has their name. */
  frame(news: WaveNews | null, spot: NameSpot, camera: THREE.Camera, screen: { width: number; height: number }): void {
    const begins = news !== null && news !== this.news;
    this.news = news;
    const at = news && spot?.inView ? place(spot.at, camera, screen) : null;
    if (begins) {
      this.over = at !== null;
      if (this.over) this.el.textContent = news.text;
      else this.line(news.text);
    }
    const shown = this.over && at !== null;
    this.el.classList.toggle('active', shown);
    if (!shown) return;
    if (begins) {
      this.width = this.el.offsetWidth;
      this.height = this.el.offsetHeight;
    }
    const half = this.width / 2 + EDGE;
    const x = Math.max(half, Math.min(screen.width - half, at.x)), y = Math.max(this.height + EDGE, at.y - GAP);
    this.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
  }
}

/** The top of a name on the screen, or null outside the picture. */
function place(name: Readonly<THREE.Vector3>, camera: THREE.Camera, screen: { width: number; height: number }): { x: number; y: number } | null {
  const low = name.clone().project(camera);
  if (low.z >= 1 || Math.abs(low.x) > 1 || Math.abs(low.y) > 1) return null;
  const high = name.clone();
  high.y += NAME_M;
  high.project(camera);
  const px = (y: number) => ((1 - y) / 2) * screen.height;
  return { x: ((low.x + 1) / 2) * screen.width, y: px(low.y) - Math.max(NAME_PX, px(low.y) - px(high.y)) };
}
