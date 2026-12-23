import * as THREE from 'three';
import { len } from './hydraulics';
import { STILL, waterLook } from './look';
import { RippleField } from './RippleField';
import type { Pond, River } from './rivers';
import { WaterMap, type Basin } from './WaterMap';

/** A ripple grid as a texture, and on the graphics card before anything needs it. */
export function gridTexture(f: RippleField, upload: (t: THREE.Texture) => void): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(f.n * f.n * 4), f.n, f.n);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  sendGrid(f, t);
  upload(t);
  return t;
}

/** The grid as it is now; and, given its `box`, where it lies. */
export function sendGrid(f: RippleField, t: THREE.DataTexture, box?: THREE.Vector4, level = 0): void {
  f.write(t.image.data as Uint8Array);
  t.needsUpdate = true;
  box?.set(f.x0, f.z0, 1 / f.size, level);
}

/**
 * A second ripple grid, for what lands out of reach of the one round the player: that one ends 8 to 12 m
 * away, and a good throw goes 30. It stays where the last thing splashed, follows it if it drifts, and
 * sleeps the rest of the time.
 */
const CELLS = 64;

export class FarRipples {
  readonly field = new RippleField(CELLS);
  readonly map: WaterMap;
  private readonly texture: THREE.DataTexture;
  private level = -Infinity;
  private shown = false;
  /** Where the thing that last splashed is now: only that one pulls the grid along. */
  private readonly lead = { x: Infinity, z: Infinity };

  constructor(rivers: readonly River[], ponds: readonly Pond[], upload: (t: THREE.Texture) => void) {
    this.map = new WaterMap(rivers, ponds);
    waterLook.uFar.value = this.texture = gridTexture(this.field, upload);
  }

  setBasins(basins: readonly Basin[]): void {
    this.map.setBasins(basins);
  }

  /** Does it lie over the water at (x, y, z) now? */
  covers(x: number, y: number, z: number): boolean {
    return Math.abs(y - this.level) < 1.5 && this.field.covers(x, z);
  }

  /**
   * The grid for something that happens at (x, y, z). A splash calls it over, and what made the splash pulls
   * it along as it drifts off. Whatever else floats outside it goes without: two things far apart would
   * have it back and forth between them at every step.
   */
  at(x: number, y: number, z: number, splash: boolean): RippleField | null {
    const f = this.field, leads = splash || len(x - this.lead.x, z - this.lead.z) < 1.5;
    if (leads) {
      this.lead.x = x;
      this.lead.z = z;
    }
    if (!this.covers(x, y, z)) {
      if (!leads) return null;
      const half = f.size / 2, level = Math.abs(y - this.level) < 1.5;
      if (!level || len(x - f.x0 - half, z - f.z0 - half) > half * 1.3) f.rest();
      this.level = y;
      this.map.focus(x, y, z, half);
      if (!f.follow(x, z, this.map.sample) || !level) f.refresh(this.map.sample);
    }
    return f.wet > 0 ? f : null;
  }

  /** Send it to the graphics card, if it has moved. */
  show(): void {
    const f = this.field;
    if (!f.awake && !this.shown) return;
    this.shown = f.awake;
    if (f.awake) sendGrid(f, this.texture, waterLook.uFarBox.value, this.level);
    else waterLook.uFarBox.value.z = 0;
  }

  calm(): void {
    if (this.field.awake) this.field.rest();
    this.lead.x = Infinity;
    this.show();
  }

  dispose(): void {
    this.texture.dispose();
    waterLook.uFar.value = STILL;
    waterLook.uFarBox.value.set(0, 0, 0, -1e6);
  }
}
