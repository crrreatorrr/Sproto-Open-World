import * as THREE from 'three';
import type { AssetLoader } from '../../assets/AssetLoader';
import type { Entity } from '../../sim/entity';
import { disposeTree } from '../modelTools';
import { isExpansionModel, loadPlaceholders } from '../placeholderLoader';
import { FallbackView, type EntityView } from './EnemyViews';
import type { ViewKit } from './expansionViews';
import { placeEntity } from './interp';
import { ChestView, TomeView, disposeSprite, glowSprite, objectView as plainObjectView } from './RpgViews';

/** What the placeholder chunk's views borrow from these (render/views/expansionViews.ts ViewKit). */
export const VIEW_KIT: ViewKit = { ChestView, TomeView, glowSprite, disposeSprite, disposeTree, placeEntity };

/**
 * A `chest` or `object` interactable whose model is a Pacha expansion prop (`prop_*`): its view comes
 * from the deferred placeholder chunk (render/placeholderLoader.ts), which this asks for. Until then,
 * and for good if the chunk cannot load, a stand-in draws: the plain chest, or the boot path's
 * FallbackView.
 *
 * It lives apart from RpgViews, which the loader's import would otherwise put on the late views' path.
 */
export class DeferredView implements EntityView {
  readonly root = new THREE.Group();
  private clue: number | null = null;
  private disposed = false;

  constructor(private inner: EntityView, model: string, kind: 'chest' | 'object', assets: AssetLoader | null) {
    this.root.add(inner.root);
    loadPlaceholders().then((m) => {
      m.useViewKit(VIEW_KIT);
      const v = m.expansionView(model, kind, assets);
      if (this.disposed) return v.dispose();
      this.inner.dispose();
      this.inner = v;
      v.shimmer?.(this.clue);
      this.root.add(v.root);
    }, () => {});
  }

  /** The view drawn now: the stand-in, then the expansion's. */
  get view(): EntityView {
    return this.inner;
  }

  get height(): number {
    return this.inner.height;
  }

  update(e: Readonly<Entity>, alpha: number, dt: number, tick: number): void {
    this.inner.update(e, alpha, dt, tick);
  }

  shimmer(strength: number | null): void {
    this.clue = strength;
    this.inner.shimmer?.(strength);
  }

  lanternTwinkle(): void {
    if (this.inner instanceof ChestView) this.inner.lanternTwinkle();
  }

  dispose(): void {
    this.disposed = true;
    this.inner.dispose();
    this.root.removeFromParent();
  }
}

/** A `chest` interactable's view: the chest, or an expansion cache's (DeferredView). */
export function chestView(model: string | undefined, assets: AssetLoader | null = null): EntityView {
  return isExpansionModel(model) ? new DeferredView(new ChestView(assets), model, 'chest', assets) : new ChestView(assets);
}

/** An `object` interactable's view: an expansion prop's (DeferredView), else RpgViews' by model key. */
export function objectView(model: string, assets: AssetLoader | null = null, e?: Readonly<Entity>): EntityView {
  if (isExpansionModel(model)) return new DeferredView(e ? new FallbackView(e) : new TomeView(), model, 'object', assets);
  return plainObjectView();
}
