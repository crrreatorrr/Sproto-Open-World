#!/usr/bin/env node
/**
 * `npm run gen:sounds` (docs/audio/SOUND_ARCHITECTURE.md §3.6): reads the sound manifest fragments
 * art/audio/manifest/{core,music,combat,world}.json (one per work package; any other *.json there is
 * read after them, by name) and writes
 *
 *   src/audio/generated/soundTable.ts  the runtime table: runtime fields only, defaults left out
 *   art/audio/sound_manifest.json      every entry merged, in the AUDIO_SPEC §7 shape (with `files`)
 *
 * It fails on a malformed entry: a duplicate or badly named id, a missing required field, or a
 * value outside its set. `npm run gen:sounds -- --check` also fails if either file is stale.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const MANIFEST = path.join(ROOT, 'art/audio/manifest');
const OUT_TABLE = path.join(ROOT, 'src/audio/generated/soundTable.ts');
const OUT_MERGED = path.join(ROOT, 'art/audio/sound_manifest.json');
const FRAGMENTS = ['core', 'music', 'combat', 'world'];
const check = process.argv.includes('--check');

/** The engine's defaults: a table entry leaves a field out when it holds this value. */
const DEFAULTS = { variants: 1, loop: false, priority: 50, maxInstances: 4, gainDb: 0, pitchJitter: 0.03, gainJitterDb: 1.5, minGapMs: 25 };
/** SoundDef's fields (src/audio/api.ts), in table order. Everything else (triggers, source, notes) stays in the manifest. */
const RUNTIME = ['id', 'status', 'bus', 'group', 'dir', 'variants', 'loop', 'priority', 'maxInstances', 'gainDb', 'pitchJitter',
  'gainJitterDb', 'minGapMs', 'scope', 'scopes', 'ducksMusic', 'spatial', 'music', 'fallback', 'sets'];
const REQUIRED = ['id', 'status', 'bus', 'dir', 'scope'];
// 'new' and 'generated' have files on disk; 'planned' and 'pending' don't yet; 'synth' is made in code.
const STATUS = ['existing', 'new', 'generated', 'synth', 'planned', 'pending'];
const BUS = ['music', 'ambience', 'sfx', 'ui', 'voice'];
const GROUP = ['player', 'enemy', 'boss', 'world'];
const DIR = ['music', 'ambience', 'sfx', 'ui', 'stinger', 'voice', 'legacy'];
const SCOPE = /^(boot|play|late|dream|dungeon|region:(sproutvale|town|zen|river|mountains|waterfalls|rootdeep|pacha)|boss:(beast|sky|tyrant|arcane|unsung))$/;
const SPEC_ID = /^(mus|amb|sfx|ui|stg|vo)_[a-z0-9_]+$/;
const LEGACY_ID = /^[a-z][A-Za-z0-9]*$/;

const errors = [];
const fail = (msg) => errors.push(msg);

const names = fs.readdirSync(MANIFEST).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const order = [...FRAGMENTS.filter((n) => names.includes(n)), ...names.filter((n) => !FRAGMENTS.includes(n)).sort()];
for (const n of FRAGMENTS) if (!names.includes(n)) fail(`art/audio/manifest/${n}.json is missing`);

const entries = [];
const seen = new Map();
for (const name of order) {
  const file = `art/audio/manifest/${name}.json`;
  let list;
  try {
    list = JSON.parse(fs.readFileSync(path.join(MANIFEST, `${name}.json`), 'utf8'));
  } catch (err) {
    fail(`${file}: ${err.message}`);
    continue;
  }
  if (!Array.isArray(list)) {
    fail(`${file}: must be an array of entries`);
    continue;
  }
  for (const raw of list) {
    const e = normalize(raw);
    const at = `${file} ${e?.id ?? '(no id)'}`;
    for (const k of REQUIRED) if (e?.[k] === undefined) fail(`${at}: missing ${k}`);
    if (typeof e?.id !== 'string') continue;
    if (seen.has(e.id)) fail(`${at}: id also in ${seen.get(e.id)}`);
    seen.set(e.id, file);
    const legacy = e.dir === 'legacy';
    if (legacy ? !(e.status === 'existing' && LEGACY_ID.test(e.id)) : !SPEC_ID.test(e.id)) {
      fail(`${at}: ${legacy ? 'a legacy entry is status existing with a camelCase id' : 'ids are <mus|amb|sfx|ui|stg|vo>_<snake_case>'}`);
    }
    if (!STATUS.includes(e.status)) fail(`${at}: status ${e.status}`);
    if (!BUS.includes(e.bus)) fail(`${at}: bus ${e.bus}`);
    if (e.group !== undefined && (e.bus !== 'sfx' || !GROUP.includes(e.group))) fail(`${at}: group ${e.group} (sfx only: ${GROUP.join(', ')})`);
    if (!DIR.includes(e.dir)) fail(`${at}: dir ${e.dir}`);
    if (typeof e.scope !== 'string' || !SCOPE.test(e.scope)) fail(`${at}: scope ${e.scope}`);
    if (e.scopes !== undefined && !(Array.isArray(e.scopes) && e.scopes.every((s) => typeof s === 'string' && SCOPE.test(s) && s !== e.scope))) {
      fail(`${at}: scopes must be a list of further scopes (${e.scopes})`);
    }
    if (e.sets !== undefined && Object.values(e.sets).some((ix) => !Array.isArray(ix) || ix.some((i) => !Number.isInteger(i) || i < 1 || i > (e.variants ?? 1)))) {
      fail(`${at}: sets name variants 1..variants`);
    }
    if (e.dir === 'stinger' && e.bus !== 'music') fail(`${at}: a stinger plays on the music bus`);
    const variants = e.variants ?? 1;
    if (!Number.isInteger(variants) || variants < 1) fail(`${at}: variants ${e.variants}`);
    if (e.music && !(e.music.bpm >= 0 && e.music.beatsPerBar > 0 && e.music.bars >= 0)) fail(`${at}: music needs bpm, beatsPerBar and bars`);
    if (e.bus === 'music' && e.loop && !e.music) fail(`${at}: a music loop needs its music meta (bpm, beatsPerBar, bars)`);
    if (e.fallback && typeof e.fallback.legacy !== 'string') fail(`${at}: fallback.legacy`);
    entries.push(e);
  }
}
// Every fallback names a legacy entry.
const legacyIds = new Set(entries.filter((e) => e.dir === 'legacy').map((e) => e.id));
for (const e of entries) if (e.fallback && !legacyIds.has(e.fallback.legacy)) fail(`${e.id}: fallback.legacy ${e.fallback.legacy} is not a legacy entry`);

if (errors.length) {
  for (const m of errors) console.error(`gen:sounds: ${m}`);
  process.exit(1);
}

/**
 * The draft manifest's shapes (docs/audio/sound_manifest.json), read as the runtime's: a fallback
 * given as a bare legacy id, `spatial: true | false`, and a ui or music "group" equal to its bus.
 */
function normalize(e) {
  if (!e || typeof e !== 'object') return e;
  const out = { ...e };
  if (typeof out.fallback === 'string') out.fallback = { legacy: out.fallback };
  if (out.fallback === null) delete out.fallback;
  if (out.spatial === false || out.spatial === null) delete out.spatial;
  else if (out.spatial === true) out.spatial = {};
  if (out.group !== undefined && out.bus !== 'sfx' && out.group === out.bus) delete out.group;
  return out;
}

/** The files an entry plays, under public/assets (spec §7 `files`). */
function files(e) {
  const v = e.variants ?? 1;
  const stems = v > 1 ? Array.from({ length: v }, (_, i) => `${e.id}_${String(i + 1).padStart(2, '0')}`) : [e.id];
  if (e.dir === 'legacy') return stems.flatMap((s) => [`audio/${s}.webm`, `audio/${s}.m4a`]);
  return stems.flatMap((s) => [`audio/${e.dir}/${s}.ogg`, `audio/${e.dir}/${s}.m4a`]);
}

/** The runtime fields, in table order, with defaults left out. */
function runtime(e) {
  const out = {};
  for (const k of RUNTIME) {
    if (e[k] === undefined) continue;
    if (k in DEFAULTS && e[k] === DEFAULTS[k]) continue;
    out[k] = e[k];
  }
  return out;
}

const table = `// Generated by tools/gen-sound-table.mjs from art/audio/manifest/*.json. Do not edit: run \`npm run gen:sounds\`.
import type { SoundDef } from '../api';

/** A table entry: the fields every sound has, and the rest where they differ from SOUND_DEFAULTS. */
export type SoundTableEntry = Pick<SoundDef, 'id' | 'status' | 'bus' | 'dir' | 'scope'> & Partial<SoundDef>;

/** The engine's defaults for the fields an entry leaves out. */
export const SOUND_DEFAULTS = ${JSON.stringify(DEFAULTS).replace(/"(\w+)":/g, '$1: ').replace(/,/g, ', ')} as const satisfies Partial<SoundDef>;

export const SOUND_DEFS: readonly SoundTableEntry[] = [
${entries.map((e) => `  ${JSON.stringify(runtime(e))},`).join('\n')}
];
`;

const merged = `${JSON.stringify(entries.map((e) => {
  const out = {};
  for (const [k, v] of Object.entries(e)) {
    out[k] = v;
    if (k === (e.group !== undefined ? 'group' : 'bus')) out.files = files(e);
  }
  return out;
}), null, 2)}\n`;

const outputs = [[OUT_TABLE, table], [OUT_MERGED, merged]];
if (check) {
  const stale = outputs.filter(([f, text]) => !fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== text).map(([f]) => path.relative(ROOT, f));
  if (stale.length) {
    console.error(`gen:sounds: stale ${stale.join(', ')}: run \`npm run gen:sounds\``);
    process.exit(1);
  }
  console.log(`gen:sounds: generated files are up to date (${entries.length} sounds)`);
} else {
  for (const [f, text] of outputs) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
  }
  console.log(`gen:sounds: wrote ${outputs.map(([f]) => path.relative(ROOT, f)).join(' and ')} (${entries.length} sounds)`);
}
