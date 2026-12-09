import * as THREE from 'three';
import { EXPANSION_FILES } from '../../assets/expansionFiles';
import { expansionVfx, resolveExpansionAsset, type VfxPlaceholder } from '../../content/expansionAssets';
import type { HitFx } from './HitFx';

type P3 = { x: number; y: number; z: number };

/** Sprites a real effect texture is drawn with at once. */
const MAX_FILE_SPRITES = 8;
const FILE_LIFE = 0.6;

type FileSprite = THREE.Sprite & { fx: { born: number; life: number; size: number } };

/**
 * The Pacha expansion's effects (content/expansionAssets.ts kind V): each id plays an existing effect
 * re-tinted (HitFx's sparks, flashes and rings) until its real art exists. A real file in
 * EXPANSION_FILES (a sprite texture under public/assets) is drawn instead, as a billboard in the
 * effect's colour. Everything comes from fixed pools: playing one allocates nothing. The sprites
 * animate as they are drawn, so nothing has to tick them.
 */
export class ExpansionFx {
  readonly root = new THREE.Group();
  private readonly sprites: FileSprite[] = [];
  private readonly textures = new Map<string, THREE.Texture>();

  constructor(
    private readonly fx: HitFx,
    private readonly texture: (path: string) => THREE.Texture = loadTexture,
    private readonly files: Readonly<Record<string, string>> = EXPANSION_FILES,
    private readonly now: () => number = () => performance.now() / 1000,
  ) {}

  /** Play an effect at `p` (feet height); `scale` sizes it. False for an id that is not an expansion effect. */
  play(id: string, p: P3, scale = 1): boolean {
    const a = expansionVfx(id);
    if (!a) return false;
    const r = resolveExpansionAsset(id, this.files);
    if (r?.source === 'file') this.sprite(r.file, a.placeholder, p, scale);
    else playPlaceholderVfx(this.fx, a.placeholder, p, scale);
    return true;
  }

  private sprite(file: string, v: VfxPlaceholder, p: P3, scale: number): void {
    let tex = this.textures.get(file);
    if (!tex) {
      tex = this.texture(file);
      this.textures.set(file, tex);
    }
    let s = this.sprites.find((x) => !x.visible);
    if (!s) {
      if (this.sprites.length >= MAX_FILE_SPRITES) s = this.sprites[0];
      else {
        const mat = new THREE.SpriteMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
        const sprite = Object.assign(new THREE.Sprite(mat), { fx: { born: 0, life: 0, size: 1 } });
        sprite.onBeforeRender = () => this.step(sprite);
        this.sprites.push((s = sprite));
        this.root.add(s);
      }
    }
    s.material.map = tex;
    s.material.color.setHex(v.color);
    s.material.needsUpdate = true;
    s.position.set(p.x, p.y + 1, p.z);
    s.fx.born = this.now();
    s.fx.life = FILE_LIFE;
    s.fx.size = (v.size ?? 1.5) * scale;
    s.scale.setScalar(s.fx.size * 0.7);
    s.material.opacity = 1;
    s.visible = true;
  }

  /** A sprite's frame: it fades and grows over its life, then hides. */
  step(s: FileSprite): void {
    const k = (this.now() - s.fx.born) / s.fx.life;
    if (k >= 1) {
      s.visible = false;
      return;
    }
    s.material.opacity = 1 - k;
    s.scale.setScalar(s.fx.size * (0.7 + 0.3 * k));
  }

  clear(): void {
    for (const s of this.sprites) s.visible = false;
  }

  dispose(): void {
    for (const s of this.sprites) s.material.dispose();
    for (const t of this.textures.values()) t.dispose();
    this.textures.clear();
    this.root.removeFromParent();
  }
}

/** A real effect's sprite texture, under public/assets. */
function loadTexture(path: string): THREE.Texture {
  const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}assets/${path}`);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** One placeholder effect: the existing effect its base names, in its colour. */
export function playPlaceholderVfx(fx: HitFx, v: VfxPlaceholder, p: P3, scale = 1): void {
  const c = v.color;
  const size = (v.size ?? 1.5) * scale;
  const at = (dy: number) => ({ x: p.x, y: p.y + dy, z: p.z });
  switch (v.base) {
    case 'spark':
      fx.emit(at(1), 'resist', 12, Math.max(0.6, size / 2), 0, c);
      fx.flash(at(1), c, 0.5 * size, 0.12);
      return;
    case 'flash':
      fx.flash(at(1), c, size, 0.25);
      fx.emit(at(1), 'arcane', 10, 1, 0, c);
      return;
    case 'ring':
      fx.ring(p, c, 0.2 * size, size, 0.5);
      return;
    case 'decal':
      fx.ring(p, c, 0.5 * size, size, 1.2);
      return;
    case 'shield':
      fx.ring(at(0.6), c, 0.8 * size, 1.1 * size, 0.6);
      fx.flash(at(1), c, size, 0.3);
      return;
    case 'motes':
      fx.emit(at(1), 'ash', 14, 0.8, 1.2, c);
      return;
    case 'glow':
      fx.flash(at(1), c, size, 0.6);
      return;
    case 'beam':
      // A column of soft flashes up into the sky.
      for (let k = 0; k < 6; k++) fx.flash(at(1 + (k * size) / 6), c, 0.6 * scale, 0.5);
      return;
    case 'fire':
      fx.emit(at(0.3), 'fire', 10, 0.4, 1.5, c);
      return;
    case 'smoke':
      fx.emit(at(0.5), 'ash', 12, 0.5, 1, c);
      return;
    case 'feathers':
      fx.emit(at(0.5), 'ash', 16, 1.5, 1, c);
      return;
    case 'splash':
      fx.emit(at(0.2), 'frost', 18, 0.8, 2, c);
      return;
    case 'bolt':
      fx.emit(at(1), 'arcane', 12, 1.5, 0, c);
      fx.flash(at(1), c, 0.8 * size, 0.15);
      return;
    case 'blink':
      fx.flash(at(1), c, size, 0.18);
      fx.emit(at(1), 'arcane', 20, 1.2, 0, c);
      return;
    case 'rain':
    case 'fall':
      // Drops from above, falling past the point (rain, embers, stars).
      fx.emit(at(Math.max(3, size * 0.3)), v.base === 'rain' ? 'frost' : 'ash', 40, 0.3, -6, c);
      return;
    case 'grade':
    case 'sky':
      // A screen-wide look (the dream grade, Pacha's sky) is a setting, not a burst: a wide soft wash.
      fx.flash(at(1.5), c, 6 * scale, 0.8);
      return;
  }
}

const BY_FX = new WeakMap<HitFx, ExpansionFx>();
/** The expansion effects drawn with this HitFx (one set each, under its root). */
export function expansionFx(fx: HitFx): ExpansionFx {
  let out = BY_FX.get(fx);
  if (!out) {
    out = new ExpansionFx(fx);
    fx.root.add(out.root);
    BY_FX.set(fx, out);
  }
  return out;
}
