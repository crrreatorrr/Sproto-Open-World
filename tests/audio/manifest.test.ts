import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DUNGEON_OWNER, EVENT_OWNER } from '../../src/audio/api';
import { SOUND_IDS } from '../../src/audio/AudioManager';
import { hasFiles, stem } from '../../src/audio/engine/format';
import { soundDef } from '../../src/audio/engine/SoundEngine';
import { SOUND_DEFS } from '../../src/audio/generated/soundTable';

/**
 * The sound manifest's coverage (docs/audio/SOUND_ARCHITECTURE.md §3.6, §7): the table, the files on
 * disk, the fallbacks, one owner per SimEvent and per trigger, and every literal id the code plays.
 */
const ROOT = path.resolve(__dirname, '../..');
const AUDIO = path.join(ROOT, 'public/assets/audio');
const defs = SOUND_DEFS.map(soundDef);
const ids = new Set(defs.map((d) => d.id));
const legacy = new Set<string>(SOUND_IDS);
const MANIFEST = path.join(ROOT, 'art/audio/manifest');
const fragments = fs.readdirSync(MANIFEST).filter((f) => f.endsWith('.json'));
const raw = fragments.flatMap((f) => (JSON.parse(fs.readFileSync(path.join(MANIFEST, f), 'utf8')) as { id: string; triggers?: string[] }[]).map((e) => ({ ...e, file: f })));

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

describe('sound manifest', () => {
  it('is up to date with its fragments (npm run gen:sounds -- --check)', () => {
    expect(() => execFileSync(process.execPath, [path.join(ROOT, 'tools/gen-sound-table.mjs'), '--check'], { cwd: ROOT, stdio: 'pipe' })).not.toThrow();
  });

  it('has unique ids named per §3.6 (legacy entries keep their camelCase ids)', () => {
    expect(ids.size).toBe(defs.length);
    for (const d of defs) {
      if (d.dir === 'legacy') expect(d.id, d.id).toMatch(/^[a-z][A-Za-z0-9]*$/);
      else expect(d.id, d.id).toMatch(/^(mus|amb|sfx|ui|stg|vo)_[a-z0-9_]+$/);
    }
  });

  it('holds exactly the legacy sounds AudioManager plays, plus musicBattle', () => {
    const core = defs.filter((d) => d.dir === 'legacy').map((d) => d.id).sort();
    expect(core).toEqual([...SOUND_IDS, 'musicBattle'].sort());
  });

  it('finds both formats of every variant of every sound with files', () => {
    const missing: string[] = [];
    for (const d of defs.filter(hasFiles)) {
      for (let i = 1; i <= d.variants; i++) {
        const s = stem(d, i);
        const exts = d.dir === 'legacy' ? ['webm', 'm4a'] : ['ogg', 'm4a'];
        for (const ext of exts) {
          const rel = d.dir === 'legacy' ? `${s}.${ext}` : `${d.dir}/${s}.${ext}`;
          if (!fs.existsSync(path.join(AUDIO, rel))) missing.push(rel);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('lists every owned audio file (a file in a subfolder of audio/ is a manifest entry)', () => {
    const listed = new Set<string>();
    for (const d of defs.filter((x) => hasFiles(x) && x.dir !== 'legacy')) {
      for (let i = 1; i <= d.variants; i++) for (const ext of ['ogg', 'm4a']) listed.add(`${d.dir}/${stem(d, i)}.${ext}`);
    }
    const files = walk(AUDIO).map((f) => path.relative(AUDIO, f).split(path.sep).join('/')).filter((f) => f.includes('/') && !path.basename(f).startsWith('.'));
    expect(files.filter((f) => !listed.has(f))).toEqual([]);
  });

  it('falls back only to legacy sounds AudioManager knows', () => {
    for (const d of defs) if (d.fallback) expect(legacy.has(d.fallback.legacy), `${d.id} → ${d.fallback.legacy}`).toBe(true);
  });

  it('gives music loops their tempo and stingers the music bus', () => {
    for (const d of defs) {
      if (d.bus === 'music' && d.loop) {
        expect(d.music, d.id).toBeDefined();
        expect(d.music!.beatsPerBar, d.id).toBeGreaterThan(0);
        expect(d.music!.bpm > 0 ? d.music!.bars > 0 : true, d.id).toBe(true);
      }
      if (d.dir === 'stinger') expect(d.bus, d.id).toBe('music');
      if (d.group) expect(d.bus, d.id).toBe('sfx');
    }
  });

  it('owns every SimEvent type exactly (EVENT_OWNER matches src/sim/events.ts)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/sim/events.ts'), 'utf8');
    const start = src.indexOf('export type SimEvent =');
    const end = src.indexOf('\nexport ', start + 1);
    const union = src.slice(start, end < 0 ? undefined : end);
    const types = [...union.matchAll(/\|\s*\{\s*type:\s*'(\w+)'/g)].map((m) => m[1]).sort();
    expect(types.length).toBeGreaterThan(50);
    expect(Object.keys(EVENT_OWNER).sort()).toEqual([...new Set(types)].sort());
  });

  it('owns every DungeonEvent type', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/sim/dungeon/DungeonDirector.ts'), 'utf8');
    const types = [...src.matchAll(/readonly type: '(\w+)'/g)].map((m) => m[1]);
    expect(Object.keys(DUNGEON_OWNER).sort()).toEqual([...new Set(types)].sort());
  });

  it('gives each trigger one entry (one owner per moment)', () => {
    const seen = new Map<string, string>();
    const twice: string[] = [];
    for (const e of raw) {
      for (const t of e.triggers ?? []) {
        if (seen.has(t)) twice.push(`${t}: ${seen.get(t)} and ${e.id}`);
        else seen.set(t, e.id);
      }
    }
    expect(twice).toEqual([]);
  });

  it('knows every literal id the code plays (cue, play, stream under src/audio and src/app)', () => {
    const unknown: string[] = [];
    const files = [...walk(path.join(ROOT, 'src/audio')), ...walk(path.join(ROOT, 'src/app'))].filter((f) => f.endsWith('.ts') && !f.includes(`${path.sep}generated${path.sep}`));
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8');
      for (const m of src.matchAll(/\b(?:cue|play|stream)\(\s*'([A-Za-z0-9_]+)'/g)) {
        if (!ids.has(m[1])) unknown.push(`${path.relative(ROOT, f)}: ${m[1]}`);
      }
    }
    expect(unknown).toEqual([]);
  });
});
