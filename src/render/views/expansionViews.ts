import * as THREE from 'three';
import type { AssetLoader } from '../../assets/AssetLoader';
import { EXPANSION_FILES } from '../../assets/expansionFiles';
import { expansionProp, resolveExpansionAsset } from '../../content/expansionAssets';
import type { Entity } from '../../sim/entity';
import { buildPlaceholderProp, placeholderPropScene, tintModel } from '../../world/placeholderProps';
import type { disposeTree } from '../modelTools';
import type { EntityView } from './EnemyViews';
import type { placeEntity } from './interp';
import type { ChestView, TomeView, disposeSprite, glowSprite } from './RpgViews';

/**
 * The views of the Pacha expansion's props used as interactables (content/expansionAssets.ts kind P).
 * They load after Play, in the deferred chunk (render/ExpansionPlaceholders.ts); deferredViews.ts' DeferredView
 * stands in until then.
 */

/**
 * What these views borrow from the boot path's (deferredViews.ts VIEW_KIT hands it over, useViewKit),
 * so this chunk imports none of RpgViews and interp. Code the chunk shared with App and the late views
 * (render/views/lateViews.ts) would be split out of App by the bundler, into more, worse-compressed
 * critical chunks (tests/architecture-placeholders.test.ts).
 */
export interface ViewKit {
  ChestView: typeof ChestView;
  TomeView: typeof TomeView;
  glowSprite: typeof glowSprite;
  disposeSprite: typeof disposeSprite;
  disposeTree: typeof disposeTree;
  placeEntity: typeof placeEntity;
}

let kit: ViewKit;
let Cache: ReturnType<typeof makeCacheView> | undefined;

/** Set before the first view is made. */
export function useViewKit(k: ViewKit): void {
  if (kit?.ChestView !== k.ChestView) Cache = undefined;
  kit = k;
}

/**
 * The loader's path for a file under public/assets. EXPANSION_FILES and a placeholder's re-used mesh
 * name it from there (`models/…`), as the world manifest does; the loader wants it from the site's
 * root (`assets/models/…`), as WorldSession's propPath gives it.
 */
export const assetUrl = (path: string): string => {
  const p = path.replace(/^\/+/, '');
  return p.startsWith('assets/') ? p : `assets/${p}`;
};

type Files = Readonly<Record<string, string>>;

/** How an expansion cache looks as a chest: the chest re-tinted, or its own HD file. */
export type ChestLook = { tint: number; file?: undefined } | { file: string; tint?: undefined };

/**
 * An expansion cache that re-uses the chest (`reuse: chest`): the chest and its greybox re-tinted, or
 * its HD file (which has the chest's `chest_lid`; without one it still draws, its lid shut).
 */
function makeCacheView(Chest: ViewKit['ChestView']) {
  return class CacheView extends Chest {
    private owned: THREE.Object3D | null = null;
    private disposed = false;

    constructor(assets: AssetLoader | null, readonly look: ChestLook) {
      super(look.file === undefined ? assets : null);
      if (look.tint !== undefined) (this.mats[0] as THREE.MeshStandardMaterial).color.setHex(look.tint);
      if (look.file === undefined || !assets) return;
      void assets.gltf(assetUrl(look.file), 'later').then((gltf) => {
        if (this.disposed) return kit.disposeTree(gltf.scene);
        this.owned = gltf.scene;
        if (this.useModel(gltf.scene)) return;
        this.greybox.visible = false;
        this.root.add(gltf.scene);
      }, (err: unknown) => console.warn(`[chest] ${look.file} failed to load; drawing the chest`, err));
    }

    protected override useModel(root: THREE.Object3D): boolean {
      if (this.look.tint !== undefined) tintModel(root, this.look.tint, false, this.mats);
      return super.useModel(root);
    }

    override dispose(): void {
      this.disposed = true;
      if (this.owned) kit.disposeTree(this.owned);
      super.dispose();
    }
  };
}

/** The cache view's class, made on the chest of the kit in use. */
export function cacheViewClass(): ReturnType<typeof makeCacheView> {
  return (Cache ??= makeCacheView(kit.ChestView));
}
export type CacheView = InstanceType<ReturnType<typeof makeCacheView>>;

/**
 * How a cache that re-uses the chest looks: its real file once EXPANSION_FILES lists one (the HD
 * cache keeps the chest's `chest_lid`), else the chest re-tinted. Undefined for a prop that is not a
 * re-used chest.
 */
export function chestLook(model: string, files: Files = EXPANSION_FILES): ChestLook | undefined {
  const reuse = expansionProp(model)?.placeholder.reuse;
  if (reuse?.model !== 'chest') return undefined;
  const r = resolveExpansionAsset(model, files);
  return r?.source === 'file' ? { file: r.file } : { tint: reuse.tint };
}

/**
 * The view for a `chest` or `object` interactable whose model is an expansion prop: a cache is a chest
 * (re-tinted, or its HD file), any other prop its placeholder. An id the registry does not know
 * draws as the plain chest or the tome, like any unknown model.
 */
export function expansionView(model: string, kind: 'chest' | 'object', assets: AssetLoader | null, files: Files = EXPANSION_FILES): EntityView {
  if (!expansionProp(model)) return kind === 'chest' ? new kit.ChestView(assets) : new kit.TomeView();
  const look = chestLook(model, files);
  if (look) return new (cacheViewClass())(assets, look);
  return new PlaceholderPropView(model, assets, files);
}

/** Each prop's primitive, built once: views draw clones, which share its geometry and material. */
const PRIMITIVES = new Map<string, THREE.Group>();
function primitive(id: string): THREE.Group {
  let g = PRIMITIVES.get(id);
  if (!g) {
    g = buildPlaceholderProp(expansionProp(id)!.placeholder);
    PRIMITIVES.set(id, g);
  }
  return g;
}

/**
 * An expansion prop as an interactable: its primitive at once (shared per prop), swapped for its
 * real file or re-used mesh when that loads (world/placeholderProps.ts). It glints until used, then
 * dims.
 */
export class PlaceholderPropView implements EntityView {
  readonly root = new THREE.Group();
  readonly height: number;
  private readonly glint: THREE.Sprite;
  private body: THREE.Object3D;
  /** The loaded scene, which this view owns (the primitive is shared and never freed here). */
  private owned: THREE.Object3D | null = null;
  private disposed = false;
  private t = 0;
  private idle?: THREE.AnimationMixer;

  constructor(id: string, assets: AssetLoader | null = null, files: Files = EXPANSION_FILES) {
    const p = expansionProp(id)!.placeholder;
    this.height = p.size[1];
    this.body = primitive(id).clone();
    this.glint = kit.glowSprite(p.glow ?? 0xffe08a, Math.max(0.5, p.size[0] * 0.8), 0.4);
    this.glint.position.y = this.height * 0.6;
    this.root.add(this.body, this.glint);
    const r = resolveExpansionAsset(id, files);
    if (!assets || (r?.source !== 'file' && !p.reuse)) return;
    void placeholderPropScene(id, (path) => assets.gltf(assetUrl(path), 'later').then((g) => {
      g.scene.animations = g.animations;
      return g.scene;
    }), files).then((scene) => {
      if (this.disposed) return kit.disposeTree(scene);
      this.body.removeFromParent();
      this.body = this.owned = scene;
      const clip = scene.animations.find(a => a.name === 'idle');
      if (clip) {
        this.idle = new THREE.AnimationMixer(scene);
        this.idle.clipAction(clip).play();
        this.idle.setTime(((this.root.id * .618) % 1) * clip.duration);
      }
      this.root.add(scene);
    });
  }

  /** Whether the shared primitive is drawn (no file or mesh has replaced it). */
  get primitive(): boolean {
    return this.owned === null;
  }

  update(e: Readonly<Entity>, alpha: number, dt: number): void {
    kit.placeEntity(this.root, e, alpha);
    this.t += dt;
    const used = e.interactable?.used ?? false;
    if (!used) this.idle?.update(dt);
    this.glint.visible = !used;
    this.glint.material.opacity = 0.25 + 0.2 * Math.sin(this.t * 3);
  }

  dispose(): void {
    this.disposed = true;
    this.idle?.stopAllAction();
    if (this.owned) {
      this.idle?.uncacheRoot(this.owned);
      kit.disposeTree(this.owned);
    }
    kit.disposeSprite(this.glint);
    this.root.removeFromParent();
  }
}
