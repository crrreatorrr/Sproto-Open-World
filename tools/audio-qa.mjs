#!/usr/bin/env node
/**
 * `npm run qa:audio` (docs/audio/SOUND_ARCHITECTURE.md §5): measures every file under
 * public/assets/audio with ffmpeg and writes docs/audio/qa-measure.json, one entry per file:
 * sha256, integrated loudness (LUFS), true and sample peak (dBFS), leading silence (ms), the loop
 * seam (loops only: a click, the sample step across it, and the level jump in dB, which is
 * information only: a loud downbeat is not a fault) and the AAC lead (s, .m4a only). By hand, like the camera and busy e2e
 * runs: it needs ffmpeg and ffprobe on the PATH. tests/audio/assetQa.test.ts checks the committed
 * file against the files (sha256) and the §5 targets, without ffmpeg.
 *
 *   npm run qa:audio              measure what changed (sha256 differs or no entry), keep the rest
 *   npm run qa:audio -- --all     measure everything again
 */
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const AUDIO = path.join(ROOT, 'public/assets/audio');
const OUT = path.join(ROOT, 'docs/audio/qa-measure.json');
const MANIFEST = path.join(ROOT, 'art/audio/manifest');
const all = process.argv.includes('--all');

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.startsWith('.') ? [] : [path.join(d, e.name)]));
const files = walk(AUDIO).filter((f) => /\.(ogg|m4a|webm)$/.test(f)).map((f) => path.relative(AUDIO, f).split(path.sep).join('/')).sort();

// Loops (seam jump) come from the manifest.
const loops = new Set();
for (const f of fs.readdirSync(MANIFEST).filter((n) => n.endsWith('.json'))) {
  for (const e of JSON.parse(fs.readFileSync(path.join(MANIFEST, f), 'utf8'))) if (e.loop) loops.add(e.id);
}
const idOf = (rel) => path.basename(rel).replace(/\.(ogg|m4a|webm)$/, '').replace(/_\d\d$/, '');

/** ffmpeg writes its filter reports on stderr: run with stderr folded into the result. */
const report = (args) => {
  try {
    return execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats ${args.map((a) => `'${a.replace(/'/g, "'\\''")}'`).join(' ')} 2>&1`], { encoding: 'utf8', maxBuffer: 64 << 20 });
  } catch (err) {
    return `${err.stdout ?? ''}${err.stderr ?? ''}`;
  }
};
const num = (s) => (s === undefined || s === null || /inf/i.test(s) ? null : Math.round(Number(s) * 100) / 100);

function measure(rel) {
  const file = path.join(AUDIO, rel);
  const out = { sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') };
  // Loudness and peaks (EBU R128, true peak and sample peak).
  const r = report(['-i', file, '-filter_complex', 'ebur128=peak=true+sample', '-f', 'null', '-']);
  const summary = r.slice(r.lastIndexOf('Summary:'));
  out.lufs = num(/I:\s+(-?[\d.]+|-inf)\s+LUFS/.exec(summary)?.[1]);
  out.truePeak = num(/True peak:\s+Peak:\s+(-?[\d.]+|-inf)/.exec(summary)?.[1]);
  out.samplePeak = num(/Sample peak:\s+Peak:\s+(-?[\d.]+|-inf)/.exec(summary)?.[1]);
  // Leading silence below −60 dBFS.
  const s = report(['-i', file, '-af', 'silencedetect=noise=-60dB:d=0.001', '-f', 'null', '-']);
  const first = /silence_start:\s*(-?[\d.e-]+)[\s\S]*?silence_end:\s*([\d.]+)/.exec(s);
  out.leadSilenceMs = first && Math.abs(Number(first[1])) < 0.0005 ? Math.round(Number(first[2]) * 1000) : 0;
  // The loop seam. A click is a sample step across the seam far larger than nearly every step
  // inside the file (the 99.9th percentile). The level jump of the last 30 ms against the first
  // 30 ms is kept as information only: a loud downbeat after a quiet bar end is music, not a click.
  if (loops.has(idOf(rel))) {
    const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
    if (r.status === 0 && r.stdout.length >= 4 * 2880) {
      const smp = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4));
      const n = smp.length, w = 1440;
      const steps = new Float32Array(n - 1);
      for (let i = 0; i < n - 1; i++) steps[i] = Math.abs(smp[i + 1] - smp[i]);
      steps.sort();
      const p999 = steps[Math.floor(steps.length * 0.999)];
      const seamStep = Math.abs(smp[0] - smp[n - 1]);
      const rmsDb = (a, b) => { let t = 0; for (let i = a; i < b; i++) t += smp[i] * smp[i]; return 20 * Math.log10(Math.max(Math.sqrt(t / (b - a)), 1e-6)); };
      out.seamStep = Math.round(seamStep * 10000) / 10000;
      out.seamClick = seamStep > Math.max(p999 * 1.5, 0.02);
      out.seamJumpDb = Math.round(Math.abs(rmsDb(n - w, n) - rmsDb(0, w)) * 100) / 100;
    } else {
      out.seamClick = null;
      out.seamJumpDb = null;
    }
  }
  // AAC: the stream's start (encoder priming the decoder skips).
  if (rel.endsWith('.m4a')) {
    const st = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=start_time', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim();
    out.aacLeadSec = num(st) ?? 0;
  }
  return out;
}

try {
  execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
} catch {
  console.error('qa:audio needs ffmpeg and ffprobe on the PATH');
  process.exit(1);
}

const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')).files ?? {} : {};
const result = {};
let measured = 0;
for (const rel of files) {
  const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(AUDIO, rel))).digest('hex');
  if (!all && old[rel]?.sha256 === sha) {
    result[rel] = old[rel];
    continue;
  }
  result[rel] = measure(rel);
  measured++;
  process.stdout.write(`\rqa:audio: ${measured} measured (${rel})${' '.repeat(20)}`);
}
fs.writeFileSync(OUT, `${JSON.stringify({ generator: 'tools/audio-qa.mjs (npm run qa:audio)', files: result }, null, 1)}\n`);
console.log(`\nqa:audio: wrote ${path.relative(ROOT, OUT)} (${files.length} files, ${measured} measured)`);
