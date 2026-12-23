import * as THREE from 'three';

/** A texture this large or smaller is left alone (px). */
export const KEEP_TEXTURE = 512;

/** Every image a model's materials draw with, once each: materials share textures, and textures share images. */
function images(root: THREE.Object3D): Set<THREE.Texture['source']> {
  const out = new Set<THREE.Texture['source']>();
  root.traverse((o) => {
    const material = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const m of Array.isArray(material) ? material : material ? [material] : []) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture && v.source.data) out.add(v.source);
    }
  });
  return out;
}

/**
 * Halve a freshly loaded model's large textures, before anything uploads them (Low graphics quality).
 *
 * A 1024 × 1024 texture is 5.3 MB on the GPU with its mips, and the decoded image is kept beside it, so
 * the big models' textures are most of what the game holds, and a phone closes a page that holds too
 * much. On a phone's small picture they are nearly always drawn from the half-size mip or a smaller one.
 * A browser that can't do it keeps the image it has.
 */
export async function halveTextures(root: THREE.Object3D): Promise<void> {
  await Promise.all([...images(root)].map(async (source) => {
    const image = source.data as ImageBitmap;
    if (!(Math.max(image.width, image.height) > KEEP_TEXTURE)) return;
    try {
      source.data = await createImageBitmap(image, {
        resizeWidth: image.width >> 1, resizeHeight: image.height >> 1, resizeQuality: 'high',
        premultiplyAlpha: 'none', colorSpaceConversion: 'none',
      });
      image.close?.();
    } catch {
      // Full size, then.
    }
  }));
}
