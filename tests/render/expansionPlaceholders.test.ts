import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { expansionSoundPlan, playExpansionSound } from '../../src/audio/expansionSounds';
import type { AudioManager } from '../../src/audio/AudioManager';
import { EXPANSION_ASSETS } from '../../src/content/expansionAssets';
import { ExpansionFx } from '../../src/render/fx/expansionFx';
import type { HitFx } from '../../src/render/fx/HitFx';
import { chestTint } from '../../src/render/views/RpgViews';
import { GLYPHS, itemIconHtml } from '../../src/ui/icons';
import { buildPlaceholderProp, placeholderPropScene } from '../../src/world/placeholderProps';
import { SECTION_10_IDS } from '../content/fixtures/pachaSection10Ids';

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
    expect(chestTint('prop_dreamers_cache')).toBe(0xd8d0e8);
    expect(chestTint('prop_bread_oven')).toBeUndefined();
    expect(chestTint('chest')).toBeUndefined();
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
    const audio = { play, playFile: vi.fn(() => true) } as unknown as AudioManager;
    expect(playExpansionSound(audio, 'sfx_warded_thud')).toBe(true);
    expect(play).toHaveBeenCalledWith('shieldBlock', 0.8, 1);
    expect(playExpansionSound(audio, 'amb_pacha')).toBe(false);
  });
});
