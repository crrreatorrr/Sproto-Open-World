import type { Entity } from '../../src/sim/entity';
import { existsSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { expansionSoundPlan, playExpansionSound } from '../../src/audio/expansionSounds';
import type { AudioManager } from '../../src/audio/AudioManager';
import { EXPANSION_ASSETS } from '../../src/content/expansionAssets';
import { ExpansionFx } from '../../src/render/fx/expansionFx';
import type { HitFx } from '../../src/render/fx/HitFx';
import type { AssetLoader } from '../../src/assets/AssetLoader';
import { loadPlaceholders, PLACEHOLDER_PATH } from '../../src/render/placeholderLoader';
import { PlaceholderPropView, cacheViewClass, chestLook, expansionView, useViewKit, type CacheView } from '../../src/render/views/expansionViews';
import { ChestView } from '../../src/render/views/RpgViews';
import { DeferredView, VIEW_KIT, chestView, objectView } from '../../src/render/views/deferredViews';
import { PLACEHOLDER_PROP_PREFIX } from '../../src/content/expansionAssets';
import { GLYPHS, itemIconHtml } from '../../src/ui/expansionIcons';
import { itemIconHtml as menuIconHtml } from '../../src/ui/icons';
import { buildPlaceholderProp, placeholderPropScene, tintStaff } from '../../src/world/placeholderProps';
import { SECTION_10_IDS } from '../content/fixtures/pachaSection10Ids';

// The glow sprite's canvas texture needs a DOM; a plain texture does here.
vi.mock('../../src/render/fx/textures', async () => {
  const T = await import('three');
  const glow = new T.Texture();
  return { glowTexture: () => glow, starTexture: () => glow };
});

// The chunk's views borrow the boot path's chest, tome and sprites, as deferredViews.ts hands them over.
useViewKit(VIEW_KIT);

/** An asset loader that records what a view asks it for and never resolves (nothing to draw here). */
function fakeAssets(): { assets: AssetLoader; asked: string[] } {
  const asked: string[] = [];
  const never = new Promise<never>(() => {});
  const assets = {
    instance: (key: string) => (asked.push(`instance:${key}`), never),
    gltf: (path: string) => (asked.push(`gltf:${path}`), never),
  } as unknown as AssetLoader;
  return { assets, asked };
}

/** A HitFx that only counts what it is asked to draw. */
function fakeFx(): { fx: HitFx; calls: string[] } {
  const calls: string[] = [];
  const fx = {
    emit: (_p: unknown, style: string, _n: number, _s?: number, _l?: number, color?: number) => calls.push(`emit:${style}:${color}`),
    flash: (_p: unknown, color: number) => calls.push(`flash:${color}`),
    ring: (_p: unknown, color: number) => calls.push(`ring:${color}`),
  } as unknown as HitFx;
  return { fx, calls };
}

describe('Pacha expansion placeholders, drawn and played', () => {
  it('every item and interface id has a coloured glyph icon', () => {
    for (const id of [...SECTION_10_IDS.I, ...SECTION_10_IDS.U]) {
      const html = itemIconHtml(id);
      expect(html, id).toContain('<svg');
      expect(html, id).toMatch(/style="color:#[0-9a-f]{6}"/);
    }
    for (const a of EXPANSION_ASSETS) if (a.kind === 'I' || a.kind === 'U') expect(GLYPHS[a.placeholder.glyph], a.id).toBeTruthy();
    expect(itemIconHtml('staff_sproto')).toBeNull();
  });

  it('a real icon file replaces the glyph', () => {
    const html = itemIconHtml('itm_lucid_shard', 'item-ico', { itm_lucid_shard: 'icons/expansion/lucid-shard.png' });
    expect(html).toContain('<img');
    expect(html).toContain('assets/icons/expansion/lucid-shard.png');
  });

  it('every prop id builds a primitive standing on the ground within its size', () => {
    for (const a of EXPANSION_ASSETS) {
      if (a.kind !== 'P') continue;
      const g = buildPlaceholderProp(a.placeholder);
      let meshes = 0;
      g.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
      expect(meshes, a.id).toBeGreaterThan(0);
      const b = new THREE.Box3().setFromObject(g);
      const [w, h] = a.placeholder.size;
      expect(b.min.y, a.id).toBeGreaterThanOrEqual(-1e-6);
      expect(b.max.y, a.id).toBeLessThanOrEqual(Math.max(h, 0.02) + 1e-6);
      expect(b.max.x - b.min.x, a.id).toBeLessThanOrEqual(w + 1e-6);
    }
  });

  it('a prop resolves to its file, else its re-used mesh, else its primitive', async () => {
    const load = vi.fn(async () => new THREE.Group());
    await placeholderPropScene('prop_dream_anchor', load, { prop_dream_anchor: 'models/props/pacha/dream_anchor.glb' });
    expect(load).toHaveBeenLastCalledWith('models/props/pacha/dream_anchor.glb');
    await placeholderPropScene('prop_laundry_line', load, {});
    expect(load).toHaveBeenLastCalledWith('models/props/bellmere_laundry_airer.glb');
    load.mockClear();
    const prim = await placeholderPropScene('prop_bread_oven', load, {});
    expect(load).not.toHaveBeenCalled();
    expect(prim.name).toBe('placeholder_prop');
    // A file that fails to load falls back to the primitive.
    const failed = await placeholderPropScene('prop_dream_anchor', async () => { throw new Error('404'); }, { prop_dream_anchor: 'x.glb' });
    expect(failed.name).toBe('placeholder_prop');
  });

  it('caches that re-use the chest give their tint to the chest view', () => {
    expect(chestLook('prop_dreamers_cache', {})).toEqual({ tint: 0xd8d0e8 });
    expect(chestLook('prop_bread_oven', {})).toBeUndefined();
    expect(chestLook('chest', {})).toBeUndefined();
  });

  it('an HD file for a cache wins over the re-tinted chest', () => {
    const file = 'models/props/pacha/dreamers_cache.glb';
    for (const kind of ['chest', 'object'] as const) {
      const plain = fakeAssets();
      const tinted = expansionView('prop_dreamers_cache', kind, plain.assets, {});
      expect(tinted).toBeInstanceOf(cacheViewClass());
      expect((tinted as CacheView).look).toEqual({ tint: 0xd8d0e8 });
      expect(plain.asked).toEqual(['instance:chest']);
      const hd = fakeAssets();
      const real = expansionView('prop_dreamers_cache', kind, hd.assets, { prop_dreamers_cache: file });
      expect(real).toBeInstanceOf(cacheViewClass());
      expect((real as CacheView).look).toEqual({ file });
      expect(hd.asked).toEqual([`gltf:assets/${file}`]);
      tinted.dispose();
      real.dispose();
    }
    expect(chestLook('prop_dreamers_cache', { prop_dreamers_cache: file })).toEqual({ file });
  });

  it('a prop interactable draws its primitive, shared per prop, or its file', () => {
    const a = new PlaceholderPropView('prop_bread_oven', null, {});
    const b = new PlaceholderPropView('prop_bread_oven', null, {});
    const geo = (v: PlaceholderPropView) => {
      const out: THREE.BufferGeometry[] = [];
      v.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push((o as THREE.Mesh).geometry); });
      return out;
    };
    expect(geo(a)).toEqual(geo(b));
    const freed = vi.fn();
    for (const g of geo(a)) g.addEventListener('dispose', freed);
    a.dispose();
    expect(freed).not.toHaveBeenCalled();
    b.dispose();
    const hd = fakeAssets();
    const v = expansionView('prop_bread_oven', 'object', hd.assets, { prop_bread_oven: 'models/props/pacha/bread_oven.glb' });
    expect(v).toBeInstanceOf(PlaceholderPropView);
    expect(hd.asked).toEqual(['gltf:assets/models/props/pacha/bread_oven.glb']);
    expect(expansionView('prop_not_in_registry', 'chest', null, {})).toBeInstanceOf(ChestView);
  });

  it('loops the lost lamb idle on the owned scene and stops on collection or disposal', async () => {
    const scene = new THREE.Group();
    const head = new THREE.Group();
    head.name = 'Head';
    scene.add(head);
    const idle = new THREE.AnimationClip('idle', 1, [new THREE.NumberKeyframeTrack('Head.position[y]', [0, .5, 1], [0, 1, 0])]);
    const assets = { gltf: async () => ({ scene, animations: [idle] }) } as unknown as AssetLoader;
    const v = new PlaceholderPropView('prop_lost_lamb', assets);
    await vi.waitFor(() => expect(v.primitive).toBe(false));
    const tf = { pos: new THREE.Vector3(), prevPos: new THREE.Vector3(), yaw: 0, prevYaw: 0 };
    const step = (dt: number, used = false) => v.update({ tf, interactable: { used } } as unknown as Entity, 0, dt);
    step(.1);
    const initial = head.position.y;
    step(.25);
    const mid = head.position.y;
    step(.25);
    expect(Math.max(initial, mid, head.position.y) - Math.min(initial, mid, head.position.y)).toBeGreaterThan(.2);
    const last = head.position.y;
    step(.25, true);
    expect(head.position.y).toBe(last);
    step(1);
    expect(head.position.y).toBeCloseTo(last);
    v.dispose();
    expect(head.position.y).toBe(0);
  });

  it("a prop interactable that re-uses a mesh asks for a file that is there (final QA: the Glade Grove's flora 404ed)", () => {
    for (const a of EXPANSION_ASSETS) {
      if (a.kind !== 'P') continue;
      const id = a.id;
      const reuse = (a.placeholder as { reuse?: { model: string } }).reuse;
      if (!reuse || reuse.model === 'chest') continue;
      const ask = fakeAssets();
      const v = new PlaceholderPropView(id, ask.assets, {});
      expect(ask.asked, id).toEqual([`gltf:assets/${reuse.model}`]);
      expect(existsSync(`public/${ask.asked[0].slice('gltf:'.length)}`), `${id}: ${ask.asked[0]}`).toBe(true);
      v.dispose();
    }
  });

  it('views, icons and props of the expansion wait for the deferred chunk', async () => {
    expect(PLACEHOLDER_PATH).toBe(PLACEHOLDER_PROP_PREFIX);
    const chest = chestView('prop_dreamers_cache');
    const obj = objectView('prop_bread_oven');
    expect(chest).toBeInstanceOf(DeferredView);
    expect(obj).toBeInstanceOf(DeferredView);
    // Never nothing: a stand-in draws until the chunk is in.
    expect((chest as DeferredView).view.constructor).toBe(ChestView);
    expect(obj.root.children).toHaveLength(1);
    expect(chestView('chest')).toBeInstanceOf(ChestView);
    await loadPlaceholders();
    await Promise.resolve();
    expect((chest as DeferredView).view).toBeInstanceOf(cacheViewClass());
    expect((obj as DeferredView).view).toBeInstanceOf(PlaceholderPropView);
    expect(obj.root.children).toHaveLength(1);
    expect((chest as DeferredView).view.root.parent).toBe(chest.root);
    expect(menuIconHtml('itm_lucid_shard')).toContain('<svg');
    chest.dispose();
    obj.dispose();
  });

  it('an expansion staff re-tints the mesh it re-uses; any other item leaves it be', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    const own: THREE.Material[] = [];
    tintStaff('itm_staff_glowcap', mesh, own);
    expect(own).toHaveLength(1);
    expect((mesh.material as THREE.MeshStandardMaterial).color.getHex()).toBe(0x9fe0c8);
    tintStaff('staff_sproto', mesh, own);
    tintStaff('itm_lucid_shard', mesh, own);
    expect(own).toHaveLength(1);
  });

  it('every effect id plays an existing effect in its colour', () => {
    for (const id of SECTION_10_IDS.V) {
      const { fx, calls } = fakeFx();
      const fxs = new ExpansionFx(fx, () => new THREE.Texture(), {});
      expect(fxs.play(id, { x: 0, y: 0, z: 0 }), id).toBe(true);
      expect(calls.length, id).toBeGreaterThan(0);
    }
    expect(new ExpansionFx(fakeFx().fx, () => new THREE.Texture(), {}).play('prop_bread_oven', { x: 0, y: 0, z: 0 })).toBe(false);
  });

  it('disposing the effects frees the textures they loaded', () => {
    const tex = new THREE.Texture();
    const freed = vi.fn();
    tex.addEventListener('dispose', freed);
    const fxs = new ExpansionFx(fakeFx().fx, () => tex, { vfx_bell_ring: 'textures/expansion/bell_ring.webp' });
    fxs.play('vfx_bell_ring', { x: 0, y: 0, z: 0 });
    fxs.dispose();
    expect(freed).toHaveBeenCalledTimes(1);
  });

  it('a real effect texture replaces the re-tinted effect', () => {
    const { fx, calls } = fakeFx();
    const texture = vi.fn(() => new THREE.Texture());
    const fxs = new ExpansionFx(fx, texture, { vfx_bell_ring: 'textures/expansion/bell_ring.webp' });
    expect(fxs.play('vfx_bell_ring', { x: 0, y: 0, z: 0 })).toBe(true);
    expect(texture).toHaveBeenCalledWith('textures/expansion/bell_ring.webp');
    expect(calls).toEqual([]);
    expect(fxs.root.children.some((c) => c.visible)).toBe(true);
  });

  it('every sound id has a plan: a shipped sound, the music loop or an ambience bed', () => {
    for (const id of SECTION_10_IDS.A) expect(expansionSoundPlan(id, {}), id).not.toBeNull();
    expect(expansionSoundPlan('sfx_bell_true', {})).toEqual({ via: 'sfx', sound: 'shieldPerfect', rate: 1.2, volume: 1 });
    expect(expansionSoundPlan('mus_unsung', {})).toEqual({ via: 'music', base: 'audio/musicBattle', rate: 0.85 });
    expect(expansionSoundPlan('amb_pacha', {})).toEqual({ via: 'ambience', zone: 'hill' });
    expect(expansionSoundPlan('sfx_bell_true', { sfx_bell_true: 'audio/expansion/bell_true' })).toEqual({ via: 'file', base: 'audio/expansion/bell_true' });
    expect(expansionSoundPlan('itm_lucid_shard', {})).toBeNull();
  });

  it('a one-shot plays its alias through the audio manager', () => {
    const play = vi.fn(() => true);
    const audio = { play, sfx: 1 } as unknown as AudioManager;
    expect(playExpansionSound(audio, 'sfx_warded_thud')).toBe(true);
    expect(play).toHaveBeenCalledWith('shieldBlock', 0.8, 1);
    expect(playExpansionSound(audio, 'amb_pacha')).toBe(false);
  });
});
