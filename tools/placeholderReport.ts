/**
 * The placeholder inventory (docs/art/PLACEHOLDERS.md and PLACEHOLDERS.csv), built from the live
 * registries: every asset the game draws, shows or plays with a stand-in until its real art exists.
 *
 *   - the Pacha expansion registry (src/content/expansionAssets.ts) and its briefs (expansionBriefs.ts):
 *     item icons, held and worn items, props, effects, sounds and interface pieces; a line in
 *     EXPANSION_FILES (src/assets/expansionFiles.ts) marks one real;
 *   - every EnemyDef with `model: 'placeholder'` (creatures and bosses, PlaceholderMonsterView);
 *   - every NpcDef whose `npc_*` model key has no manifest entry (NpcView's greybox villager);
 *   - greybox buildings: the GLBs tools/build-greybox-props.mjs writes, the `bld_*` ids the code and
 *     world-src name, and world-src kinds that re-use another building's mesh for one;
 *   - interactable objects no view draws (they fall back to the tome), totems without their GLB, and
 *     the few older stand-ins the code calls out by hand (OLDER below).
 *
 * The HD brief's CSV (docs/art/2026-12-08-pacha-hd-assets.csv) adds a name and size where the code has
 * no brief, and lists the ids that are not in the game yet. Run by tools/placeholder-report.ts
 * (`npm run assets:placeholders`); tests/content/placeholder-report.test.ts fails when the docs are stale.
 * A dev tool: nothing under src imports it, so it never reaches the game bundle.
 */
import fs from 'node:fs';
import path from 'node:path';
import { EXPANSION_FILES } from '../src/assets/expansionFiles';
import { MODELS } from '../src/assets/manifest';
import type { EnemyDef } from '../src/content/enemies';
import { ENEMIES } from '../src/content/enemies';
import { EXPANSION_ASSETS, OWNED_ELSEWHERE, type ExpansionAsset } from '../src/content/expansionAssets';
import { EXPANSION_BRIEFS } from '../src/content/expansionBriefs';
import { NPCS, type NpcDef } from '../src/content/npcs';
import { OBJECTS, type ObjectDef } from '../src/content/objects';
import { EXPANSION_PACKS } from '../src/content/packs/expansion';
import { QUESTS, type QuestDef } from '../src/content/quests';
import { KEEPSAKES } from '../src/content/relics';

const ROOT = path.resolve(import.meta.dirname, '..');
export const DOC_PATH = 'docs/art/PLACEHOLDERS.md';
export const CSV_PATH = 'docs/art/PLACEHOLDERS.csv';
const HD_CSV = 'docs/art/2026-12-08-pacha-hd-assets.csv';
const HD_BRIEF = 'docs/art/2026-12-08-pacha-hd-asset-brief.md';
const GREYBOX_TOOL = 'tools/build-greybox-props.mjs';
const GREYBOX_LIST = 'art/source/greybox/GREYBOX_PROPS.json';

/** The kinds the report groups by, in order; each has its section in docs/art/making-assets.md. */
export const KINDS = [
  ['creature', 'Creatures', 'creatures-and-bosses'],
  ['boss', 'Bosses', 'creatures-and-bosses'],
  ['character', 'Characters', 'characters'],
  ['building', 'Buildings and structures', 'buildings-and-world-props'],
  ['prop', 'Props and interactables', 'buildings-and-world-props'],
  ['held', 'Held and worn items', 'held-and-worn-items'],
  ['icon', 'Item icons', 'item-icons'],
  ['vfx', 'Visual effects', 'visual-effects'],
  ['sound', 'Sounds and music', 'sounds-and-music'],
  ['ui', 'Interface', 'interface'],
] as const;
export type Kind = (typeof KINDS)[number][0];

export interface Row {
  id: string;
  kind: Kind;
  /** Pack, region and quests it appears in. */
  usedIn: string;
  /** What draws, shows or plays it now. */
  placeholder: string;
  status: 'placeholder' | 'real';
  /** Its real file under public/assets, when it has one. */
  file: string;
  brief: string;
  /** Its id in the HD brief's CSV, when it has one. */
  hd: string;
  /** Where the report found it. */
  source: string;
}

// ---------------------------------------------------------------------------------------------- inputs

const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel: string): boolean => fs.existsSync(path.join(ROOT, rel));
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
const posix = (p: string): string => p.split(path.sep).join('/');
function walk(rel: string, re: RegExp): string[] {
  const dir = path.join(ROOT, rel);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => {
    const r = `${rel}/${e.name}`;
    return e.isDirectory() ? walk(r, re) : re.test(e.name) ? [r] : [];
  });
}

/** A tiny CSV reader for the HD brief's file (quoted fields, doubled quotes). */
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (c === '"') quoted = false; else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; } else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; } else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

interface Hd { id: string; kind: string; name: string; group: string; region: string; used_in: string; size_m: string; status: string }
const HD: Hd[] = exists(HD_CSV) ? (parseCsv(read(HD_CSV)) as unknown as Hd[]) : [];
const HD_BY_ID = new Map(HD.map((h) => [h.id, h]));

/** The plan's §10 groups, named as the HD brief heads them (`### 10.3 Bellmere: …`). */
const SECTIONS = new Map<string, string>(
  exists(HD_BRIEF) ? [...read(HD_BRIEF).matchAll(/^### (10\.\d) (.+)$/gm)].map((m) => [m[1], m[2].trim()]) : [],
);
const sectionLabel = (s: string): string => (SECTIONS.get(s) ? `§${s} ${SECTIONS.get(s)}` : `§${s}`);

/** Source text by owner: each expansion pack's files, the base game's content, and each world-src region. */
const PACK_IDS = EXPANSION_PACKS.map((p) => p.id);
const strip = (src: string): string => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const OWNER_TEXT: { owner: string; code: string }[] = [
  ...walk('src/content/packs', /\.ts$/).flatMap((f) => {
    const rel = f.slice('src/content/packs/'.length);
    const owner = rel.includes('/') ? rel.split('/')[0] : rel.replace(/\.ts$/, '');
    return PACK_IDS.includes(owner) ? [{ owner: `pack ${owner}`, code: strip(read(f)) }] : [];
  }),
  ...walk('world-src', /^placements\.json$/).map((f) => ({ owner: `world ${f.split('/')[1]}`, code: read(f) })),
];
/** The packs and world regions that name an id as a string. */
function owners(id: string): string[] {
  const re = new RegExp(`['"\`]${id}['"\`]`);
  return [...new Set(OWNER_TEXT.filter((o) => re.test(o.code)).map((o) => o.owner))];
}

/** Every quest, base and expansion, with the pack it comes from. */
const ALL_QUESTS: { q: QuestDef; json: string }[] = (() => {
  const byId = new Map<string, QuestDef>(Object.entries(QUESTS));
  for (const p of EXPANSION_PACKS) for (const [id, q] of Object.entries(p.quests)) byId.set(id, q);
  return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).map((q) => ({ q, json: JSON.stringify(q) }));
})();
/** The quests that name an id (an objective's target, an item reward, a giver). */
function questsOf(id: string): string[] {
  const s = `"${id}"`;
  return ALL_QUESTS.filter(({ json }) => json.includes(s)).map(({ q }) => `"${q.title}"`);
}
const MAX_QUESTS = 3;
function usedIn(parts: (string | undefined)[], id: string, extraOwners: string[] = []): string {
  const qs = questsOf(id);
  const q = qs.length > MAX_QUESTS ? [...qs.slice(0, MAX_QUESTS), `+${qs.length - MAX_QUESTS} more`] : qs;
  const own = [...new Set([...extraOwners, ...owners(id)])];
  return [...new Set([...parts.filter((x): x is string => Boolean(x)), ...own, ...(q.length ? [`quests ${q.join(', ')}`] : [])])].join('; ') || '—';
}

/** A brief for an id with none in the registry: the HD CSV's name and size. */
function hdBrief(id: string): string {
  const h = HD_BY_ID.get(id);
  return h ? [h.name, h.size_m].filter(Boolean).join(': ') : '';
}
/** The HD CSV's target size, for a row that has its own name. */
const hdSize = (id: string): string => (HD_BY_ID.get(id)?.size_m ? `HD size: ${HD_BY_ID.get(id)!.size_m}` : '');

// ---------------------------------------------------------------------------------------------- expansion registry

function expansionPlaceholder(a: ExpansionAsset): string {
  switch (a.kind) {
    case 'I': {
      const p = a.placeholder;
      return `glyph \`${p.glyph}\` in ${hex(p.color)}`;
    }
    case 'P': {
      const p = a.placeholder;
      if (p.reuse) {
        const base = p.reuse.model === 'chest' ? 'the chest' : `\`${p.reuse.model}\``;
        return `${base} re-tinted ${hex(p.reuse.tint)}${p.reuse.flip ? ', upside down' : ''}`;
      }
      const glow = p.glow !== undefined ? `, glow ${hex(p.glow)}` : '';
      const see = p.opacity !== undefined ? `, opacity ${p.opacity}` : '';
      return `${p.shape} ${p.size.join(' × ')} m, ${hex(p.color)}${glow}${see}`;
    }
    case 'V': {
      const p = a.placeholder;
      return `the \`${p.base}\` effect re-tinted ${hex(p.color)}${p.size !== undefined ? `, ${p.size} m` : ''}`;
    }
    case 'A': {
      const p = a.placeholder;
      if (p.via === 'sfx') return `plays \`${p.sound}\`${p.rate !== undefined ? ` at rate ${p.rate}` : ''}${p.volume !== undefined ? `, volume ${p.volume}` : ''}`;
      if (p.via === 'music') return `the boss music loop (\`${p.track}\`)${p.rate !== undefined ? ` at rate ${p.rate}` : ''}`;
      return `the \`${p.bed}\` ambience bed`;
    }
    case 'U': {
      const p = a.placeholder;
      return `glyph \`${p.glyph}\` in ${hex(p.color)}`;
    }
  }
}

const KIND_OF: Record<ExpansionAsset['kind'], Kind> = { I: 'icon', P: 'prop', V: 'vfx', A: 'sound', U: 'ui' };

function expansionRows(): Row[] {
  const out: Row[] = [];
  for (const a of EXPANSION_ASSETS) {
    const file = Object.prototype.hasOwnProperty.call(EXPANSION_FILES, a.id) ? EXPANSION_FILES[a.id] : '';
    // A world prop with its GLB in models/props is real too: the bake takes the file (tools/bake-world.ts).
    const propFile = a.kind === 'P' && !file && exists(`public/assets/models/props/${a.id}.glb`) ? `models/props/${a.id}.glb` : '';
    const real = file || propFile;
    const base: Row = {
      id: a.id,
      kind: KIND_OF[a.kind],
      usedIn: usedIn([sectionLabel(a.section)], a.id),
      placeholder: expansionPlaceholder(a),
      status: real ? 'real' : 'placeholder',
      file: real,
      brief: EXPANSION_BRIEFS[a.id] ?? hdBrief(a.id),
      hd: HD_BY_ID.has(a.id) ? a.id : '',
      source: 'src/content/expansionAssets.ts',
    };
    out.push(base);
    // A staff, robe or charm is also drawn on the player: a second row for the held or worn look.
    if (a.kind === 'I' && a.placeholder.held) {
      const h = a.placeholder.held;
      const look = h.slot === 'staff'
        ? `\`${h.model}\` re-tinted ${hex(h.tint)}`
        : h.slot === 'robe' ? `the player's robe tinted ${hex(h.tint)}` : 'not drawn on the body (a charm: icon only)';
      out.push({ ...base, kind: 'held', placeholder: `${h.slot}: ${look}`, status: 'placeholder', file: '' });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- creatures

/** Enemies by id with the pack they come from (a base enemy reads "base game"). */
function enemiesWithOwner(): { def: EnemyDef; owner: string; size: number }[] {
  const out = new Map<string, { def: EnemyDef; owner: string; size: number }>();
  for (const [id, def] of Object.entries(ENEMIES)) out.set(id, { def, owner: 'base game', size: 1 });
  // Packs win: their own tables hold the defs before registerExpansion scales them.
  for (const p of EXPANSION_PACKS) for (const [id, def] of Object.entries(p.enemies)) out.set(id, { def, owner: `pack ${p.id}`, size: p.sizes[id] ?? 1 });
  return [...out.values()];
}

/** The clips HumanoidEnemyView plays (render/views/EnemyBodies.ts) plus the def's own move clips. */
const BASE_CREATURE_CLIPS = ['idle', 'walk', 'run', 'hit', 'stun', 'defeat'];
export function creatureClips(def: EnemyDef): string[] {
  return [...new Set([...BASE_CREATURE_CLIPS, ...def.moves.map((m) => m.clip).filter((c): c is string => Boolean(c))])];
}

function creatureRows(): Row[] {
  return enemiesWithOwner()
    .filter(({ def }) => def.model === 'placeholder')
    .map(({ def, owner, size }) => {
      const p = def.placeholder;
      const boss = Boolean(p?.boss || def.boss);
      const hdId = `mon_${def.id}`;
      const height = +(def.body.height * size).toFixed(2);
      const look = p
        ? `${p.shape} primitive, ${hex(p.color)}${p.glow !== undefined ? `, glow ${hex(p.glow)}` : ''}${p.scale ? `, ×${p.scale}` : ''}${p.boss ? ', boss crown' : ''}${p.dream ? ', dream motes' : ''}`
        : 'no placeholder spec: the fallback capsule';
      return {
        id: def.id,
        kind: boss ? 'boss' : 'creature',
        usedIn: usedIn([], def.id, [owner]),
        placeholder: `${look}; body ${height} m tall, radius ${+(def.body.radius * size).toFixed(2)} m`,
        status: 'placeholder',
        file: '',
        brief: [
          def.name,
          `Clips: ${creatureClips(def).join(', ')}`,
          def.moves.length ? `Moves (one attack clip each, named in the move's \`clip\`): ${def.moves.map((m) => m.id).join(', ')}` : '',
          hdSize(hdId),
        ].filter(Boolean).join('. '),
        hd: HD_BY_ID.has(hdId) ? hdId : '',
        source: 'EnemyDef model: placeholder',
      } satisfies Row;
    });
}

// ---------------------------------------------------------------------------------------------- characters

const isModelKey = (k: string): boolean => Object.prototype.hasOwnProperty.call(MODELS, k);

function characterRows(): Row[] {
  const npcs = new Map<string, { def: NpcDef; owner: string }>();
  for (const [id, def] of Object.entries(NPCS)) npcs.set(id, { def, owner: 'base game' });
  for (const p of EXPANSION_PACKS) for (const [id, def] of Object.entries(p.npcs)) npcs.set(id, { def, owner: `pack ${p.id}` });
  // One row per model key: several NPCs may share one look.
  const byModel = new Map<string, { defs: NpcDef[]; owners: Set<string> }>();
  for (const { def, owner } of npcs.values()) {
    if (isModelKey(def.model)) continue;
    const e = byModel.get(def.model) ?? { defs: [], owners: new Set<string>() };
    e.defs.push(def);
    e.owners.add(owner);
    byModel.set(def.model, e);
  }
  const rows: Row[] = [...byModel.entries()].map(([model, { defs, owners: own }]) => {
    const names = defs.map((d) => d.name);
    const h = defs[0].body.height;
    const walks = defs.some((d) => d.route || d.travel);
    return {
      id: model,
      kind: 'character',
      usedIn: usedIn([], model, [...own, ...defs.flatMap((d) => questsOf(d.id).length ? [`quests ${questsOf(d.id).slice(0, MAX_QUESTS).join(', ')}`] : [])]),
      placeholder: `NpcView's greybox villager (a robed capsule and a head), ${h} m`,
      status: 'placeholder',
      file: '',
      brief: [names.join(', '), `Clips: idle${walks ? ', walk (it walks a route)' : ''}`, hdSize(model)].filter(Boolean).join('. '),
      hd: HD_BY_ID.has(model) ? model : '',
      source: 'NpcDef model with no MODELS entry',
    };
  });
  return rows;
}

// ---------------------------------------------------------------------------------------------- buildings

interface GreyboxPiece { name: string; note: string; ids: string[] }

/** The greybox GLBs and the comment above each in the greybox tool's KIT table (the `bld_*` id it stands for). */
function greyboxPieces(): GreyboxPiece[] {
  if (!exists(GREYBOX_LIST)) return [];
  const names = Object.keys(JSON.parse(read(GREYBOX_LIST)).props as Record<string, unknown>).sort();
  const lines = exists(GREYBOX_TOOL) ? read(GREYBOX_TOOL).split('\n') : [];
  const start = lines.findIndex((l) => /^const KIT = \{/.test(l));
  const noteAt = new Map<string, string>();
  let note = '';
  let fresh = false;
  for (let i = Math.max(0, start); i < lines.length; i++) {
    const l = lines[i];
    if (/^\};/.test(l)) break;
    const c = /^ {2}\/\/ ?(.*)$/.exec(l);
    if (c) {
      note = fresh ? `${note} ${c[1]}` : c[1];
      fresh = true;
      continue;
    }
    fresh = false;
    const key = /^ {2}([a-z0-9_]+):/.exec(l)?.[1] ?? /`([a-z0-9_]+)\$\{/.exec(l)?.[1];
    if (key && !noteAt.has(key)) noteAt.set(key, note);
  }
  return names.map((name) => {
    const n = noteAt.get(name) ?? [...noteAt.entries()].find(([k]) => k.endsWith('_') && name.startsWith(k))?.[1] ?? '';
    return { name, note: n, ids: [...new Set(n.match(/\b(?:bld|prop)_[a-z_]+/g) ?? [])] };
  });
}

/** world-src kinds that use another mesh than their own name, by region. */
function worldKinds(): { region: string; kind: string; model: string }[] {
  return walk('world-src', /^placements\.json$/).flatMap((f) => {
    const kinds = (JSON.parse(read(f)).kinds ?? {}) as Record<string, { model?: string }>;
    return Object.entries(kinds).map(([kind, k]) => ({ region: f.split('/')[1], kind, model: k.model ?? kind }));
  });
}

/** Every world-src placement whose `_` note names a `bld_*` id, with the prop key it places. */
function worldNotes(): { region: string; ids: string[]; key: string; note: string }[] {
  const out: { region: string; ids: string[]; key: string; note: string }[] = [];
  for (const f of walk('world-src', /^placements\.json$/)) {
    const region = f.split('/')[1];
    const visit = (v: unknown): void => {
      if (Array.isArray(v)) return v.forEach(visit);
      if (!v || typeof v !== 'object') return;
      const o = v as Record<string, unknown>;
      if (typeof o._ === 'string' && typeof o.key === 'string') {
        const ids = o._.match(/\bbld_[a-z_]+/g);
        if (ids) out.push({ region, ids: [...new Set(ids)], key: o.key, note: o._.replace(/\s+/g, ' ').trim() });
      }
      Object.values(o).forEach(visit);
    };
    visit(JSON.parse(read(f)));
  }
  return out;
}

/** The `bld_*` ids named in the game's code, with the files that name them. */
function codeBuildingRefs(): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const f of [...walk('src', /\.ts$/), ...walk('world-src', /\.json$/)]) {
    for (const m of read(f).matchAll(/\bbld_[a-z_]+\b/g)) {
      const s = out.get(m[0]) ?? new Set<string>();
      s.add(posix(f));
      out.set(m[0], s);
    }
  }
  return out;
}

function buildingRows(existing: Map<string, Row>): Row[] {
  const rows = new Map<string, Row & { looks: string[] }>();
  const regionsOf = (model: string) => [...new Set(worldKinds().filter((k) => k.model === model).map((k) => `world ${k.region}`))];
  const row = (id: string): Row & { looks: string[] } => {
    let r = rows.get(id);
    if (!r) {
      r = { id, kind: 'building', usedIn: '', placeholder: '', status: 'placeholder', file: '', brief: hdBrief(id), hd: HD_BY_ID.has(id) ? id : '', source: '', looks: [] };
      rows.set(id, r);
    }
    return r;
  };
  const sources = new Map<string, Set<string>>();
  const addSource = (id: string, s: string) => sources.set(id, (sources.get(id) ?? new Set<string>()).add(s));

  // Greybox GLBs: under the `bld_*` id their comment names, else under their own name.
  for (const g of greyboxPieces()) {
    const look = `greybox GLB \`models/props/${g.name}.glb\``;
    const regions = regionsOf(g.name);
    const targets = g.ids.length ? g.ids : [g.name];
    for (const id of targets) {
      // A registry prop (prop_pacha_flora) keeps its own row; the greybox is noted on it.
      const reg = existing.get(id);
      if (reg) {
        reg.placeholder += `; also ${look}`;
        continue;
      }
      const r = row(id);
      r.looks.push(look);
      if (!g.ids.length) r.brief ||= g.note;
      r.usedIn = [...new Set([...r.usedIn.split('; ').filter(Boolean), ...regions])].join('; ');
      addSource(id, GREYBOX_LIST);
    }
  }
  // Finished environment-kit buildings replace the corresponding greybox in the same world slot.
  const kit = JSON.parse(read('art/source/env/ENV_PROPS.json')).props as Record<string, { landmark: boolean }>;
  for (const { region, model } of worldKinds()) {
    if (!kit[model]?.landmark || !model.startsWith(region + '_')) continue;
    const id = 'bld_' + model.slice(region.length + 1);
    if (!HD_BY_ID.has(id)) continue;
    const r = row(id);
    r.status = 'real';
    r.file = `models/props/${model}.glb`;
    r.usedIn = regionsOf(model).join('; ');
    r.looks.push('Retired greybox');
    addSource(id, 'art/source/env/ENV_PROPS.json');
  }
  // Structures that use several props or a quest view have a representative
  // asset in the kit. They need not be landmarks or share a region prefix.
  const designs = JSON.parse(read('art/source/env/enchanted/props.json')) as Record<string, { building?: string }>;
  for (const [model, { building }] of Object.entries(designs)) {
    if (!building || !kit[model]) continue;
    const r = row(building);
    r.status = 'real';
    r.file = `models/props/${model}.glb`;
    r.usedIn = regionsOf(model).join('; ');
    r.looks = ['Regional building model'];
    addSource(building, 'art/source/env/enchanted/props.json');
  }
  // world-src kinds named for a building that re-use another mesh (`willow_sprig_hut` → grove_shed).
  for (const k of worldKinds()) {
    if (k.kind === k.model) continue;
    const id = `bld_${k.kind.split('_').slice(1).join('_')}`;
    if (!HD_BY_ID.has(id)) continue;
    const r = row(id);
    if (r.status === 'real') continue;
    r.looks.push(`the \`${k.model}\` mesh stands in (kind \`${k.kind}\`, world-src/${k.region})`);
    addSource(id, `world-src/${k.region}/placements.json`);
  }
  // world-src placements whose note names the building.
  for (const n of worldNotes()) {
    for (const id of n.ids) {
      const r = row(id);
      if (r.status === 'real') continue;
      r.looks.push(`the \`${n.key}\` prop stands in (world-src/${n.region})`);
      addSource(id, `world-src/${n.region}/placements.json`);
    }
  }
  // Interactable objects with a building's id: drawn by their object view.
  const drawn = drawnObjectModels();
  for (const { def, owner } of allObjects()) {
    if (!def.id.startsWith('bld_')) continue;
    const r = row(def.id);
    r.looks.push(drawn.has(def.model) ? `an interactable object drawn by the \`${def.model}\` view (${owner})` : `an interactable object whose model \`${def.model}\` no view draws: the default tome on a stand (${owner})`);
  }
  // Ids the code names: drawn by a view, placed as an object, or a placeholder in content.
  for (const [id, files] of codeBuildingRefs()) {
    const r = row(id);
    const code = [...files].filter((f) => f.startsWith('src/'));
    if (!r.looks.length && code.length) r.looks.push(`drawn by code (${code.join(', ')})`);
    for (const f of files) addSource(id, f);
  }
  return [...rows.values()].map(({ looks, ...r }) => ({
    ...r,
    usedIn: [usedIn(r.usedIn.split('; ').filter(Boolean), r.id), HD_BY_ID.get(r.id)?.region ? `HD brief: ${HD_BY_ID.get(r.id)!.region}` : '']
      .filter((x) => x && x !== '—').join('; ') || '—',
    placeholder: [...new Set(looks)].join('; ') || 'named in code, no look of its own yet',
    source: [...(sources.get(r.id) ?? [])].sort().join(', '),
  }));
}

// ---------------------------------------------------------------------------------------------- objects, totems, older stand-ins

/** Object models a view draws (render/views/RpgViews.ts objectView, lateViews.ts, DrakeViews.ts). */
function drawnObjectModels(): Set<string> {
  const out = new Set<string>(['tome']);
  for (const f of ['src/render/views/RpgViews.ts', 'src/render/views/lateViews.ts', 'src/render/views/DrakeViews.ts']) {
    if (!exists(f)) continue;
    for (const m of read(f).matchAll(/model === '([a-z_]+)'/g)) out.add(m[1]);
  }
  return out;
}

function allObjects(): { def: ObjectDef; owner: string }[] {
  const objs = new Map<string, { def: ObjectDef; owner: string }>();
  for (const [id, def] of Object.entries(OBJECTS)) objs.set(id, { def, owner: 'base game' });
  for (const p of EXPANSION_PACKS) for (const [id, def] of Object.entries(p.objects)) objs.set(id, { def, owner: `pack ${p.id}` });
  return [...objs.values()];
}

function objectRows(skip: Set<string>): Row[] {
  const drawn = drawnObjectModels();
  const registry = new Set(EXPANSION_ASSETS.map((a) => a.id));
  return allObjects()
    .filter(({ def }) => !drawn.has(def.model) && !registry.has(def.model) && !skip.has(def.model))
    .map(({ def, owner }) => ({
      id: def.model,
      kind: def.model.startsWith('bld_') ? 'building' : 'prop',
      usedIn: usedIn([], def.id, [owner]),
      placeholder: `no view draws model \`${def.model}\`: the default object view (a tome on a stand)`,
      status: 'placeholder',
      file: '',
      brief: `${def.name} (${def.verb})${hdBrief(def.model) ? `. ${hdBrief(def.model)}` : ''}`,
      hd: HD_BY_ID.has(def.model) ? def.model : '',
      source: 'ObjectDef model no view draws',
    }) satisfies Row);
}

function totemRows(): Row[] {
  return KEEPSAKES.filter((k) => k.kind === 'totem').map((k) => {
    const file = `models/totems/${k.id}.glb`;
    const real = exists(`public/assets/${file}`);
    return {
      id: k.id,
      kind: 'prop',
      usedIn: usedIn(['base game, a keepsake totem'], k.id),
      placeholder: 'a brown pentagonal post 1 m tall (WorldViews.syncTotems)',
      status: real ? 'real' : 'placeholder',
      file: real ? file : '',
      brief: `${k.name}, a planted totem (docs/plans/quest-polish-blender-assets-spec.md)`,
      hd: '',
      source: 'src/content/relics.ts totems',
    } satisfies Row;
  });
}

/**
 * Older stand-ins no registry marks: found by searching the code for "stand-in", "greybox" and
 * "placeholder". Each names the comment that says so.
 */
const OLDER: readonly Row[] = [
  {
    id: 'npc_nobu', kind: 'character', usedIn: 'base game; Nobu, the mechanical hound (story.ts)',
    placeholder: 'the Trader\'s Pepe (`models/npcs/pepe.glb`) at 1.15 m, tinted #d5dde6', status: 'placeholder', file: '',
    brief: 'Nobu, a talking mechanical hound. Clips: idle', hd: '', source: 'src/assets/manifest.ts npc_nobu ("No hound mesh yet")',
  },
  {
    id: 'still_cone', kind: 'prop', usedIn: 'base game; "A cone, standing too still in the rows" (story.ts)',
    placeholder: 'the lever mesh (LeverView)', status: 'placeholder', file: '',
    brief: 'A too-still cone in the crop rows; Nobu bristles once he has seen it', hd: '', source: 'src/content/objects.ts still_cone ("The lever mesh is a stand-in")',
  },
];

// ---------------------------------------------------------------------------------------------- the report

export function collectRows(): Row[] {
  const rows = expansionRows();
  const byId = new Map(rows.filter((r) => r.kind !== 'held').map((r) => [r.id, r]));
  rows.push(...creatureRows(), ...characterRows());
  const buildings = buildingRows(byId);
  rows.push(...buildings);
  rows.push(...objectRows(new Set(buildings.map((b) => b.id))), ...totemRows());
  const seen = new Set(rows.map((r) => `${r.kind}:${r.id}`));
  for (const o of OLDER) if (!seen.has(`${o.kind}:${o.id}`)) rows.push(o);
  const order = new Map<string, number>(KINDS.map(([k], i) => [k, i]));
  return rows.sort((a, b) => order.get(a.kind)! - order.get(b.kind)! || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

const cell = (s: string): string => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const csvField = (s: string): string => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function buildReport(): { md: string; csv: string; rows: Row[] } {
  const rows = collectRows();
  const covered = new Set(rows.flatMap((r) => [r.id, r.hd]).filter(Boolean));
  // HD ids the game has nothing for yet (not even a placeholder), and the §10 interface pieces another workstream owns.
  const notYet = HD.filter((h) => !covered.has(h.id) && !covered.has(h.id.replace(/^(mon|npc)_/, '')) && !OWNED_ELSEWHERE[h.id]);

  const md: string[] = [];
  md.push('# Placeholder assets');
  md.push('');
  md.push('<!-- Generated by `npm run assets:placeholders` (tools/placeholder-report.ts). Do not edit by hand: `npm test` fails when this file is stale. -->');
  md.push('');
  md.push('Every asset the game draws, shows or plays with a stand-in until its real art exists, read from the live registries. **How to make and ship each kind: [making-assets.md](making-assets.md).** Art direction, palettes and per-asset specs: [the HD asset brief](2026-12-08-pacha-hd-asset-brief.md) and [its CSV](2026-12-08-pacha-hd-assets.csv). The same rows as a spreadsheet: [PLACEHOLDERS.csv](PLACEHOLDERS.csv).');
  md.push('');
  md.push('Where each row comes from:');
  md.push('');
  md.push('- **Icons, held items, props, effects, sounds, interface:** `src/content/expansionAssets.ts`, briefs from `expansionBriefs.ts`. A line in `EXPANSION_FILES` (`src/assets/expansionFiles.ts`) makes one real.');
  md.push('- **Creatures and bosses:** every `EnemyDef` with `model: \'placeholder\'` (drawn by `PlaceholderMonsterView`). The clips listed are the ones `HumanoidEnemyView` plays plus the def\'s own move clips.');
  md.push('- **Characters:** every `NpcDef` whose `npc_*` model key has no `MODELS` entry (`NpcView`\'s greybox villager), one row per model key.');
  md.push('- **Buildings:** the greybox GLBs `tools/build-greybox-props.mjs` writes (`art/source/greybox/GREYBOX_PROPS.json`), filed under the `bld_*` id their comment names; world-src kinds and notes that stand another mesh in for a `bld_*` id; and every `bld_*` id the code names.');
  md.push('- **Older stand-ins:** interactable objects no view draws (they fall back to the tome), totems without `models/totems/<id>.glb`, and a few the code calls out by hand.');
  md.push('');
  md.push('"Used in" lists the plan section, the packs and world regions whose source names the id, and up to three quests that name it. "HD id" is the row in the HD brief\'s CSV.');
  md.push('');
  md.push('## Summary');
  md.push('');
  md.push('| Kind | Placeholder | Real | How to make it |');
  md.push('|---|---:|---:|---|');
  let tp = 0, tr = 0;
  for (const [k, title, anchor] of KINDS) {
    const p = rows.filter((r) => r.kind === k && r.status === 'placeholder').length;
    const r = rows.filter((x) => x.kind === k && x.status === 'real').length;
    tp += p;
    tr += r;
    md.push(`| [${title}](#${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}) | ${p} | ${r} | [making-assets.md](making-assets.md#${anchor}) |`);
  }
  md.push(`| **Total** | **${tp}** | **${tr}** | |`);
  md.push('');
  const elsewhere = Object.entries(OWNED_ELSEWHERE);
  if (elsewhere.length) {
    md.push(`Built by another workstream, so not placeholders here: ${elsewhere.map(([id, by]) => `\`${id}\` (${by})`).join(', ')}.`);
    md.push('');
  }
  for (const [k, title, anchor] of KINDS) {
    const list = rows.filter((r) => r.kind === k);
    md.push(`## ${title}`);
    md.push('');
    md.push(`How to make one: [making-assets.md](making-assets.md#${anchor}).`);
    md.push('');
    if (!list.length) {
      md.push('None.');
      md.push('');
      continue;
    }
    md.push('| Id | Used in | Placeholder now | Status | Brief | HD id |');
    md.push('|---|---|---|---|---|---|');
    for (const r of list) {
      const status = r.status === 'real' ? `real: \`${r.file}\`` : 'placeholder';
      md.push(`| \`${r.id}\` | ${cell(r.usedIn)} | ${cell(r.placeholder)} | ${status} | ${cell(r.brief) || '—'} | ${r.hd ? `\`${r.hd}\`` : '—'} |`);
    }
    md.push('');
  }
  md.push('## In the HD brief, not in the game yet');
  md.push('');
  md.push('These ids have a row in the HD brief\'s CSV but nothing in the game draws them yet, not even a placeholder: the content that uses them has not landed. They join the tables above once it does.');
  md.push('');
  if (!notYet.length) md.push('None.');
  else {
    const byKind = new Map<string, string[]>();
    for (const h of notYet) byKind.set(h.kind, [...(byKind.get(h.kind) ?? []), `\`${h.id}\``]);
    const KIND_NAMES: Record<string, string> = { B: 'Buildings', C: 'Characters', M: 'Creatures', P: 'Props', I: 'Items', V: 'Effects', A: 'Audio', U: 'Interface' };
    for (const [kind, ids] of [...byKind.entries()].sort()) md.push(`- **${KIND_NAMES[kind] ?? kind}** (${ids.length}): ${ids.join(', ')}`);
  }
  md.push('');

  const head = ['id', 'kind', 'used_in', 'placeholder', 'status', 'file', 'brief', 'hd_id', 'source'];
  const csv = [head.join(','), ...rows.map((r) => [r.id, r.kind, r.usedIn, r.placeholder, r.status, r.file, r.brief, r.hd, r.source].map(csvField).join(','))].join('\n') + '\n';
  return { md: md.join('\n'), csv, rows };
}
