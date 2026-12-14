import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SoundDef } from '../../src/audio/api';
import { soundDef } from '../../src/audio/engine/SoundEngine';
import { SOUND_DEFS } from '../../src/audio/generated/soundTable';

/**
 * Asset and loudness QA (docs/audio/SOUND_ARCHITECTURE.md §5). `npm run qa:audio` measures every file
 * under public/assets/audio with ffmpeg into docs/audio/qa-measure.json; this checks that file
 * without ffmpeg: every audio file has an entry with its current sha256 (stale: run qa:audio again),
 * and each owned file meets the target of its manifest kind. The legacy flat files are placeholders
 * from sproto-duel (SOUND_QA.md) and are measured but not held to the targets.
 */
interface Measure { sha256: string; lufs: number | null; truePeak: number | null; samplePeak: number | null; leadSilenceMs: number; seamJumpDb?: number | null; seamClick?: boolean | null; seamStep?: number; aacLeadSec?: number }

const ROOT = path.resolve(__dirname, '../..');
const AUDIO = path.join(ROOT, 'public/assets/audio');
const QA = path.join(ROOT, 'docs/audio/qa-measure.json');
const measures: Record<string, Measure> = fs.existsSync(QA) ? JSON.parse(fs.readFileSync(QA, 'utf8')).files : {};
const defs = new Map(SOUND_DEFS.map((e) => [e.id, soundDef(e)]));

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.startsWith('.') ? [] : [path.join(dir, e.name)]));
}
const files = walk(AUDIO).filter((f) => /\.(ogg|m4a|webm)$/.test(f)).map((f) => path.relative(AUDIO, f).split(path.sep).join('/')).sort();

/** The def a file belongs to: `<dir>/<id>[_NN].ext`, or a flat legacy `<id>.ext`. */
function defOf(rel: string): SoundDef | undefined {
  const base = path.basename(rel).replace(/\.(ogg|m4a|webm)$/, '');
  return defs.get(base) ?? defs.get(base.replace(/_\d\d$/, ''));
}

/**
 * One-shots the director schedules ahead to end on a bar, so a quiet start costs no latency: the
 * shared pack's riser swells in from 172 ms of near-silence by design.
 */
const SCHEDULED = new Set(['sfx_boss_phase_riser']);

/** §5's targets for a file of this def; an empty list when it has none. */
function problems(rel: string, d: SoundDef, m: Measure): string[] {
  const out: string[] = [];
  const at = (what: string, v: number | null | undefined, ok: boolean) => {
    if (!ok) out.push(`${rel}: ${what} ${v}`);
  };
  const tp = m.truePeak ?? -Infinity, sp = m.samplePeak ?? -Infinity;
  if (d.bus === 'music') {
    if (d.loop) at('LUFS (music −16 ±1)', m.lufs, m.lufs !== null && Math.abs(m.lufs + 16) <= 1);
    at('true peak (music ≤ −1.5 dBTP)', m.truePeak, tp <= -1.5);
  } else if (d.bus === 'ambience') {
    if (d.loop) at('LUFS (ambience −24 ±2)', m.lufs, m.lufs !== null && Math.abs(m.lufs + 24) <= 2);
    at('true peak (ambience ≤ −3 dBTP)', m.truePeak, tp <= -3);
  } else if (d.bus === 'ui') {
    at('sample peak (ui ≤ −3 dBFS)', m.samplePeak, sp <= -3);
  } else {
    at('sample peak (sfx ≤ −1 dBFS)', m.samplePeak, sp <= -1);
    if (!d.loop && !SCHEDULED.has(d.id)) at('leading silence (sfx < 5 ms)', m.leadSilenceMs, m.leadSilenceMs < 5);
  }
  // A seam click fails; the seam's level jump is information only (a loud downbeat is music).
  if (d.loop && m.seamClick !== undefined && m.seamClick !== null) at('loop seam click (step across the seam)', m.seamStep ?? null, !m.seamClick);
  return out;
}

describe('audio asset QA', () => {
  it('has a current qa-measure.json entry for every audio file (else run npm run qa:audio)', () => {
    const stale: string[] = [];
    for (const rel of files) {
      const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(AUDIO, rel))).digest('hex');
      if (measures[rel]?.sha256 !== sha) stale.push(rel);
    }
    expect(stale).toEqual([]);
  });

  it('measures nothing that is gone', () => {
    const have = new Set(files);
    expect(Object.keys(measures).filter((rel) => !have.has(rel))).toEqual([]);
  });

  it('meets the §5 loudness and peak targets of each file’s manifest kind', () => {
    const bad: string[] = [];
    for (const rel of files) {
      const d = defOf(rel);
      const m = measures[rel];
      if (!d || !m || d.dir === 'legacy') continue; // unlisted files fail the manifest test
      bad.push(...problems(rel, d, m));
    }
    expect(bad).toEqual([]);
  });
});
