import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KEEP_TEXTURE, halveTextures } from '../../src/assets/halfTextures';

const image = (width: number, height: number) => ({ width, height, close: vi.fn() });
const texture = (img: ReturnType<typeof image>) => new THREE.Texture(img as unknown as HTMLImageElement);

afterEach(() => vi.unstubAllGlobals());

describe('halving a model\'s large textures', () => {
  it('halves each large image once, lets go of the full one, and leaves the small ones', async () => {
    const make = vi.fn((_img: unknown, o: ImageBitmapOptions) => Promise.resolve(image(o.resizeWidth!, o.resizeHeight!)));
    vi.stubGlobal('createImageBitmap', make);
    const big = image(1024, 512), small = image(KEEP_TEXTURE, KEEP_TEXTURE);
    // One image as two maps of two materials: a glTF packs roughness and metalness together.
    const map = texture(big), again = map.clone();
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map, roughnessMap: again })));
    root.add(new THREE.Mesh(new THREE.BufferGeometry(), [new THREE.MeshStandardMaterial({ map: again, normalMap: texture(small) })]));
    await halveTextures(root);
    expect(make).toHaveBeenCalledTimes(1);
    expect(map.image).toMatchObject({ width: 512, height: 256 });
    expect(again.image).toBe(map.image);
    expect(big.close).toHaveBeenCalledTimes(1);
    expect(small.close).not.toHaveBeenCalled();
  });

  it('keeps the full image where the browser can\'t resize it', async () => {
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('no')));
    const big = image(2048, 2048), map = texture(big);
    await halveTextures(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map })));
    expect(map.image).toBe(big);
    expect(big.close).not.toHaveBeenCalled();
  });
});
