import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXPANSION_FILES } from '../../src/assets/expansionFiles';
import {
  EXPANSION_ASSETS, OWNED_ELSEWHERE, expansionAsset, expansionCounts, expansionHeld, placeholderPropId, placeholderPropPath,
  resolveExpansionAsset,
} from '../../src/content/expansionAssets';
import { EXPANSION_BRIEFS } from '../../src/content/expansionBriefs';
import { SECTION_10_IDS, SECTION_10_OWNED_ELSEWHERE } from './fixtures/pachaSection10Ids';

const ASSETS = path.resolve(__dirname, '../../public/assets');
const KINDS = ['I', 'P', 'V', 'A', 'U'] as const;

describe('Pacha expansion placeholder assets (plan §9, §10)', () => {
  it('every in-scope §10 id resolves to a placeholder of its kind', () => {
    for (const kind of KINDS) {
      for (const id of SECTION_10_IDS[kind]) {
        const r = resolveExpansionAsset(id, {});
        expect(r, `${id} is in the registry`).toBeDefined();
        expect(r!.kind, `${id} is a ${kind}`).toBe(kind);
        expect(r!.source, id).toBe('placeholder');
        expect(EXPANSION_BRIEFS[id]?.length ?? 0, `${id} has a brief`).toBeGreaterThan(3);
      }
    }
  });

  it('ships the lost lamb and uses placeholders only for unmapped assets', () => {
    expect(EXPANSION_FILES.prop_lost_lamb).toBe('models/life/lost_lamb.glb');
    for (const a of EXPANSION_ASSETS) {
      const file = EXPANSION_FILES[a.id];
      expect(resolveExpansionAsset(a.id, EXPANSION_FILES)?.source, a.id).toBe(file ? 'file' : 'placeholder');
      if (file) expect(fs.existsSync(path.join(ASSETS, file)), file).toBe(true);
    }
  });

  it('a real file entry overrides its placeholder, one id at a time', () => {
    const files = { itm_lucid_shard: 'icons/expansion/lucid-shard.png', prop_dream_anchor: 'models/props/pacha/dream_anchor.glb' };
    expect(resolveExpansionAsset('itm_lucid_shard', files)).toEqual({ id: 'itm_lucid_shard', kind: 'I', source: 'file', file: 'icons/expansion/lucid-shard.png' });
    expect(resolveExpansionAsset('prop_dream_anchor', files)).toMatchObject({ source: 'file', file: 'models/props/pacha/dream_anchor.glb' });
    // Its neighbours stay placeholders.
    expect(resolveExpansionAsset('itm_star_seed', files)?.source).toBe('placeholder');
    expect(resolveExpansionAsset('not_an_asset', files)).toBeUndefined();
  });

  it('every placeholder has its design brief, and every brief its placeholder', () => {
    expect(Object.keys(EXPANSION_BRIEFS).sort()).toEqual(EXPANSION_ASSETS.map((a) => a.id).sort());
  });

  it('the game never loads the briefs: only tests and tools import them', () => {
    const src = path.resolve(__dirname, '../../src');
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    for (const f of walk(src)) if (/\.tsx?$/.test(f)) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/from '[^']*expansionBriefs'/);
  });

  it('skips the interface pieces other workstreams own', () => {
    expect(Object.keys(OWNED_ELSEWHERE).sort()).toEqual([...SECTION_10_OWNED_ELSEWHERE].sort());
    for (const id of SECTION_10_OWNED_ELSEWHERE) expect(expansionAsset(id), id).toBeUndefined();
  });

  it('ids are unique, and their prefixes match their kinds', () => {
    const ids = EXPANSION_ASSETS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    const prefix = { I: /^itm_/, P: /^prop_/, V: /^(vfx_|sky_|prop_blight_patch$)/, A: /^(sfx_|mus_|amb_|vo_)/, U: /^ui_/ };
    for (const a of EXPANSION_ASSETS) expect(prefix[a.kind].test(a.id), `${a.id} (${a.kind})`).toBe(true);
  });

  it('the registry holds the §10 list, the trial objects it splits out, the Ley Stone, the illusion rune and the dialogue\'s two charms, nothing more', () => {
    const listed = new Set(KINDS.flatMap((k) => SECTION_10_IDS[k]));
    const extra = EXPANSION_ASSETS.map((a) => a.id).filter((id) => !listed.has(id));
    expect(extra.sort()).toEqual(['itm_echo_charm', 'itm_splash_charm', 'prop_chained_tome', 'prop_ember_flower', 'prop_frost_lily', 'prop_illusion_rune', 'prop_ley_stone', 'prop_storm_thistle']);
    const n = expansionCounts();
    for (const k of KINDS) expect(n[k], k).toBe(SECTION_10_IDS[k].length + (k === 'P' ? 6 : k === 'I' ? 2 : 0));
  });

  it('every registry id has its own row in the HD asset brief, so art and code name each asset alike', () => {
    const csv = fs.readFileSync(path.join(__dirname, '../../docs/art/2026-12-08-pacha-hd-assets.csv'), 'utf8');
    const rows = new Set(csv.split('\n').slice(1).map((l) => l.split(',')[0]));
    for (const a of EXPANSION_ASSETS) expect(rows.has(a.id), a.id).toBe(true);
  });

  it('the meshes and sounds placeholders borrow are files the game ships', () => {
    for (const a of EXPANSION_ASSETS) {
      if (a.kind === 'P' && a.placeholder.reuse && a.placeholder.reuse.model !== 'chest') {
        expect(fs.existsSync(path.join(ASSETS, a.placeholder.reuse.model)), `${a.id} reuses ${a.placeholder.reuse.model}`).toBe(true);
      }
      if (a.kind === 'A' && a.placeholder.via !== 'ambience') {
        const base = a.placeholder.via === 'sfx' ? a.placeholder.sound : a.placeholder.track;
        expect(fs.existsSync(path.join(ASSETS, 'audio', `${base}.webm`)), `${a.id} plays ${base}`).toBe(true);
      }
      if (a.kind === 'P') for (const v of a.placeholder.size) expect(v, `${a.id} size`).toBeGreaterThan(0);
    }
  });

  it('held and worn items name an existing staff mesh or a robe tint', () => {
    expect(expansionHeld('itm_staff_glowcap')).toEqual({ slot: 'staff', model: 'staff_moonward', tint: 0x9fe0c8 });
    expect(expansionHeld('itm_starweave_robe')).toMatchObject({ slot: 'robe' });
    expect(expansionHeld('itm_seers_eye')).toEqual({ slot: 'charm' });
    expect(expansionHeld('itm_lucid_shard')).toBeUndefined();
    for (const a of EXPANSION_ASSETS) {
      const h = a.kind === 'I' ? a.placeholder.held : undefined;
      if (h?.slot === 'staff') expect(fs.existsSync(path.join(ASSETS, 'models/staffs', `${h.model}.glb`)), a.id).toBe(true);
    }
  });

  it('a placeholder world prop has its own path, which names it back', () => {
    expect(placeholderPropPath('prop_bread_oven')).toBe('placeholder:prop_bread_oven');
    expect(placeholderPropId('placeholder:prop_bread_oven')).toBe('prop_bread_oven');
    expect(placeholderPropId('placeholder:itm_lucid_shard')).toBeNull();
    expect(placeholderPropId('models/props/well.glb')).toBeNull();
  });
});
