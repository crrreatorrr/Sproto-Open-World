#!/usr/bin/env node
/**
 * Byte budgets on the production build (plan §3.5). Run after `npm run build`.
 *   - Title shell (index.html + CSS + entry JS, gzip): ≤ 150 KiB.
 *   - Critical transfer to playable in the world (all JS, the player, the small boot staff, the terrain textures, the combat sounds,
 *     the village's villagers, shrine, chests, pickups and square props,
 *     every region's region.json, the village cells (3–4, 0–1) and their ring, every prop those cells place (both LODs unless detail waits for Play) and
 *     the start region's horizon.glb), as served (JS and region.json gzip; GLB/JPG/WebM already compressed; cell .bin/.json
 *     counted raw): ≤ 6 MiB. The other overworld horizons load after Play, at low priority.
 *     Enemies, other staffs and the full starter staff load later, by distance or when calm, so they don't count.
 *     Nor do the expansion packs' content (src/content/packs: the regions, life and Pacha): it is one lazy chunk,
 *     `ExpansionContent-*`, that src/app/expansion.ts loads after Play, budgeted on its own below.
 *     Each class (content/classes.ts) boots with its own body and weapon, so the budget holds for each: the
 *     Wizard's player.glb and small staff, the Soldier's and Pepe's bodies with the Toy MG.
 *     Nor do the Pacha expansion's placeholder assets (content/expansionAssets.ts and what draws them): one
 *     lazy chunk, `ExpansionPlaceholders-*`, that render/placeholderLoader.ts loads after Play.
 *   - Deferred code, gzip: the wildlife (AmbientLife-*) ≤ 8 KiB; the sound runtime (SoundRuntime-*) ≤ 48 KiB
 *     (docs/audio/SOUND_ARCHITECTURE.md §6; raised from 40, see the row below); the expansion content (ExpansionContent-*) ≤ 128 KiB;
 *     the expansion placeholders (ExpansionPlaceholders-*) ≤ 16 KiB (measured at 8.6 KiB with all 217
 *     placeholders, 2026-12-08). The expansion content measured 27 KiB with the four region packs filled (Bellmere, Willowrun, Maple, Frostspine, from their
 *     branches on 2026-12-08), about 7 KiB each; the Dreamer's Path, life and Pacha were still empty. Those three
 *     are estimates, not measurements: Dreamer's Path about one region pack (~7), life about two (~15, 34
 *     residents), Pacha about four (~30, spells, staffs, creatures, quests), so about 80 KiB in all. 128 KiB is
 *     that estimate times 1.5, rounded up to a power of two; re-measure once those packs fill.
 *   - Owned audio by scope (docs/audio/SOUND_ARCHITECTURE.md §6), as the user's format (Ogg Opus), from
 *     the sound manifest (art/audio/manifest/*.json): boot ≤ 512 KiB of effects (the title track is
 *     reported beside it: one ~0.9 MB track would fill the boot cap alone), play ≤ 2 MiB, each region:* and
 *     boss:* ≤ 3 MiB, dream ≤ 2 MiB, dungeon reported. A sound in several scopes counts in each.
 *   - World (plan §3.1, §3.5): every cell (bin + json) ≤ 120 KB; each region under world/ ≤ 30 MiB.
 * Prints the Rapier chunk size, which the plan asked M0 to measure.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST = path.resolve('dist');
const KiB = 1024, MiB = 1024 * 1024;
const gz = (f) => zlib.gzipSync(fs.readFileSync(f)).length;
const size = (f) => fs.statSync(f).size;
const build = path.join(DIST, 'build');
const files = fs.readdirSync(build);
const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const entry = [...html.matchAll(/(?:src|href)="\.\/build\/([^"]+)"/g)].map((m) => m[1]);
const shell = gz(path.join(DIST, 'index.html')) + entry.reduce((n, f) => n + gz(path.join(build, f)), 0);
// These chunks load only in another mode or after Play. Wildlife and animal rigs are deferred.
// The crowd shares its painted materials and expressions with the deferred NPC views. The tabbed
// menu (ui/gameMenuShell.ts), the deferred world views (render/views/lateViews.ts: bosses, the Edge
// Warden, the bull, the elite and humanoid enemies' bodies, the powers' and statuses' visuals,
// quest objects, the dialogue portraits) and the hub feedback window (with its screenshot library) load
// once the player stands in the world (App.startLateLoads), or when first wanted. The Jetpack's model
// loads the first time one is worn (src/render/views/PlayerView.ts). The expansion placeholders
// (render/placeholderLoader.ts) load after Play, on their first use. The sound runtime
// (audio/SoundRuntime.ts: mixer, engine, music, combat and world sound) loads while the title shows,
// and nothing waits for it (docs/audio/SOUND_ARCHITECTURE.md §3.2). The touch controls (src/ui/touch)
// load only once a finger is in use. The Hub items screen (src/app/hubItems.ts) loads when a hub visit
// has items, and what is worn of them (src/render/looks) in play, the first time something is. The other
// players (render/views/OtherPlayers.ts, with their room, src/net/presence, and "Players nearby",
// src/app/greeting.ts) and the hub SDK's line to them (realtime) load after Play, on a hub that has the
// room, unless the setting is Off. The account's party (src/app/party.ts, with the hub SDK's `social`)
// loads once the visit of a hub account has settled.
// A chunk by its exact name stem: `<stem>-<8-char hash>.js`, so `feedback` isn't also `feedbackFoo`.
const chunks = (...stems) => new RegExp(`^(?:${stems.join('|')})-[A-Za-z0-9_-]{8}\\.js$`);
const optional = chunks('PvpArenaMode', 'DungeonView', 'AmbientLife', 'animalRig', 'AmbientCrowd', 'residentMotion', 'gameMenu', 'lateViews', 'feedback', 'modern-screenshot', 'JetpackModel', 'ExpansionContent', 'ExpansionPlaceholders', 'SoundRuntime', 'WaterEngine', 'TouchControls', 'arenaTouch', 'TouchSurface', 'hubItems', 'HubLooks', 'OtherPlayers', 'realtime', 'party');
const jsGz = (re) => files.filter((f) => f.endsWith('.js') && re.test(f)).reduce((n, f) => n + gz(path.join(build, f)), 0);
const allJs = files.filter((f) => f.endsWith('.js') && !optional.test(f)).reduce((n, f) => n + gz(path.join(build, f)), 0);
const lifeJs = jsGz(chunks('AmbientLife'));
const soundChunks = files.filter((f) => chunks('SoundRuntime').test(f));
// A deferred chunk that a boot chunk imports statically would load with it: then it isn't deferred.
let staticFailures = 0;
for (const f of files.filter((f) => f.endsWith('.js') && !optional.test(f))) {
  const src = fs.readFileSync(path.join(build, f), 'utf8');
  for (const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*)["'`]\.\/([^"'`]+\.js)["'`]/g)) {
    if (!optional.test(m[1])) continue;
    staticFailures++;
    console.log(`FAIL ${f} imports the deferred chunk ${m[1]} statically`);
  }
}
// A build without the placeholder chunk would mean the placeholders went back on the critical path.
const placeholderChunks = files.filter((f) => chunks('ExpansionPlaceholders').test(f));
const expansionChunks = files.filter((f) => /^ExpansionContent-.*\.js$/.test(f));
const expansionJs = expansionChunks.reduce((n, f) => n + gz(path.join(build, f)), 0);
// Only a dynamic import() may reach it: a static one would put it back on the way to Play, uncounted.
const expansionStatic = files.filter((f) => f.endsWith('.js') && !optional.test(f) && /from\s*["']\.\/ExpansionContent-/.test(fs.readFileSync(path.join(build, f), 'utf8')));
const rapier = files.filter((f) => f.startsWith('rapier') && f.endsWith('.js')).reduce((n, f) => n + gz(path.join(build, f)), 0);
// The class's own body and starting weapon (one class plays at a time).
const CLASS_BOOT = {
  wizard: ['assets/models/characters/player.glb', 'assets/models/staffs/staff_sproto-lod1.glb'],
  soldier: ['assets/models/characters/soldier.glb', 'assets/models/guns/gun_mg.glb'],
  pepe_warrior: ['assets/models/characters/pepe_warrior.glb', 'assets/models/staffs/staff_sproto-lod1.glb'],
  pepe: ['assets/models/characters/pepe_player.glb', 'assets/models/guns/gun_mg.glb'],
};
const critical = ['assets/textures/environment/brush-grain.jpg', 'assets/textures/environment/meadow.webp', 'assets/textures/environment/districts.webp', 'assets/textures/grove/stone.jpg'];
// The combat sounds load when play starts (App's COMBAT_SOUNDS); Opus is what most browsers fetch.
critical.push(...fs.readdirSync(path.join(DIST, 'assets/audio')).filter((f) => f.endsWith('.webm')).map((f) => `assets/audio/${f}`));
// M4: the village start draws its villagers, its shrine and chests, the pickups and the village
// square's props.
// The veterans, Big Coin and the Gatekeeper live out in the wilds: not critical.
critical.push(
  ...['pepe_general', 'pepe', 'pepe_tux', 'broccoli', 'agent'].map((id) => `assets/models/npcs/${id}.glb`),
  'assets/models/interactables/shrine.glb', 'assets/models/interactables/chest.glb',
  ...['gem', 'heart', 'potion'].map((id) => `assets/models/pickups/${id}.glb`),
  ...['bench', 'cart', 'lantern_post'].flatMap((id) => [`assets/models/props/${id}.glb`, `assets/models/props/${id}-lod1.glb`]),
);

// Sproutvale: the village cells and their ring load before Playing (plan §3.2), with their props and the horizon.
const WORLD = path.join(DIST, 'world');
const region = JSON.parse(fs.readFileSync(path.join(WORLD, 'sproutvale/region.json'), 'utf8'));
const villageRing = region.cells.filter((c) => c.cx >= 2 && c.cx <= 5 && c.cz >= 0 && c.cz <= 2);
const villageProps = new Set();
for (const c of villageRing) {
  critical.push(c.bin, c.json);
  for (const key of Object.keys(JSON.parse(fs.readFileSync(path.join(DIST, c.json), 'utf8')).props)) villageProps.add(key);
}
for (const key of [...villageProps].sort()) {
  const k = region.props[key];
  // A Pacha expansion placeholder prop (`placeholder:<id>`) is built from primitives: no file.
  if (k.path.startsWith('placeholder:')) continue;
  // PropInstancer draws the distant versions until WorldSession.setPlaying(true).
  if (!k.detailAfterPlay || !k.lod1Path) critical.push(`assets/${k.path}`);
  else if (!fs.existsSync(path.join(DIST, 'assets', k.path))) throw new Error(`Missing detailed prop ${k.path}`);
  if (k.lod1Path) critical.push(`assets/${k.lod1Path}`);
}
// The start region's horizon is on the way to Play; the other overworld horizons load behind it at
// low priority (src/app/WorldSession.ts), so they don't count.
critical.push(region.horizon);
// The world loads every region's manifest before Play (src/content/world/regions.ts). JSON is
// served compressed, so the manifests count gzipped, like the JS.
const manifests = fs.readdirSync(WORLD).sort().map((id) => path.join(WORLD, id, 'region.json')).filter((m) => fs.existsSync(m));
const sharedBytes = allJs + manifests.reduce((n, f) => n + gz(f), 0) + [...new Set(critical)].reduce((n, f) => n + size(path.join(DIST, f)), 0);
// A class whose art isn't built yet counts as missing, and fails.
const classRows = Object.entries(CLASS_BOOT).map(([cls, boot]) => {
  const missing = boot.filter((f) => !fs.existsSync(path.join(DIST, f)));
  const bytes = missing.length ? Infinity : sharedBytes + boot.reduce((n, f) => n + size(path.join(DIST, f)), 0);
  return [`critical to playable (${cls}${missing.length ? `: missing ${missing.join(', ')}` : ''})`, bytes, 6 * MiB];
});

// Per-cell and per-region payloads, for every baked region.
let largestCell = 0, largestCellName = '';
const regionRows = [];
let cellFailures = 0;
for (const id of fs.readdirSync(WORLD).sort()) {
  const manifestPath = path.join(WORLD, id, 'region.json');
  if (!fs.existsSync(manifestPath)) continue;
  const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  for (const c of m.cells) {
    const bytes = size(path.join(DIST, c.bin)) + size(path.join(DIST, c.json));
    if (bytes > largestCell) [largestCell, largestCellName] = [bytes, `${id} ${c.cx},${c.cz}`];
    if (bytes > 120 * 1000) {
      cellFailures++;
      console.log(`FAIL cell ${id} ${c.cx},${c.cz}: ${(bytes / 1000).toFixed(1)} KB (budget 120 KB)`);
    }
  }
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? walk(path.join(d, e.name)) : size(path.join(d, e.name))), 0);
  regionRows.push([`region ${id}`, walk(path.join(WORLD, id)), 30 * MiB]);
}

// Owned audio per scope (the subfolders of assets/audio, which the critical path above does not count).
const SOUND_MANIFEST = path.resolve('art/audio/manifest');
const scopeBytes = new Map();
const scopeMusic = new Map();
if (fs.existsSync(SOUND_MANIFEST)) {
  for (const f of fs.readdirSync(SOUND_MANIFEST).filter((n) => n.endsWith('.json')).sort()) {
    for (const s of JSON.parse(fs.readFileSync(path.join(SOUND_MANIFEST, f), 'utf8'))) {
      if ((s.status !== 'new' && s.status !== 'generated') || s.dir === 'legacy') continue;
      const v = s.variants ?? 1;
      const stems = v > 1 ? Array.from({ length: v }, (_, i) => `${s.id}_${String(i + 1).padStart(2, '0')}`) : [s.id];
      const bytes = stems.reduce((n, st) => {
        const file = path.join(DIST, 'assets/audio', s.dir, `${st}.ogg`);
        return n + (fs.existsSync(file) ? size(file) : 0);
      }, 0);
      const music = s.bus === 'music' && s.loop;
      for (const sc of [s.scope, ...(s.scopes ?? [])]) {
        const m = music && sc === 'boot' ? scopeMusic : scopeBytes;
        m.set(sc, (m.get(sc) ?? 0) + bytes);
      }
    }
  }
}
const scopeCap = (sc) => (sc === 'boot' ? 512 * KiB : sc === 'play' || sc === 'dream' ? 2 * MiB : sc === 'late' ? 3 * MiB : /^(region|boss):/.test(sc) ? 3 * MiB : Infinity);
const audioRows = [...new Set([...scopeBytes.keys(), ...scopeMusic.keys()])].sort().map((sc) => [
  `audio scope ${sc} (ogg${sc === 'boot' ? ', effects' : ''})`, scopeBytes.get(sc) ?? 0, scopeCap(sc),
]);

const rows = [
  ['title shell (gzip)', shell, 150 * KiB],
  ['deferred wildlife code (gzip)', lifeJs, 8 * KiB],
  // Requested on first skinned habitat load, after the ambient module.
  ['deferred animal animation (gzip)', jsGz(chunks('animalRig')) || Infinity, 4 * KiB],
  ['deferred crowd and resident motion (gzip)', jsGz(chunks('AmbientCrowd', 'residentMotion')) || Infinity, 9 * KiB],
  ['deferred game menu code (gzip)', jsGz(chunks('gameMenu')), 14 * KiB],
  // Raised from 27 KiB to 30 KiB (2026-12-24, livelier water): the rivers' shader took on the sky, the light on the
  // bed, the shore and the foam round rocks, and the map of waves it reads is made here, not downloaded.
  ['deferred water engine and the things to throw into it (gzip)', jsGz(chunks('WaterEngine')) || Infinity, 30 * KiB],
  ['deferred world views code (gzip)', jsGz(chunks('lateViews')), 24 * KiB],
  ['deferred hub feedback code (gzip)', jsGz(chunks('feedback', 'modern-screenshot')), 24 * KiB],
  ['deferred Hub items screen (gzip)', jsGz(chunks('hubItems')) || Infinity, 5 * KiB],
  ['deferred looks from other games (gzip)', jsGz(chunks('HubLooks')) || Infinity, 8 * KiB],
  // Both only on a hub that has the room: a build without them means they are back on the way to Play.
  ['deferred other players (gzip)', jsGz(chunks('OtherPlayers')) || Infinity, 24 * KiB],
  ['deferred line to the other players (gzip)', jsGz(chunks('realtime')) || Infinity, 10 * KiB],
  ['deferred party of a hub account (gzip)', jsGz(chunks('party')) || Infinity, 8 * KiB],
  // A build without the chunk would mean the sound runtime went back on the critical path: that fails.
  // Raised from 40 KiB to 48 KiB (2026-12-14, audio architecture pass): the chunk measured 41 KiB at
  // the overhaul's commit and 43.9 KiB after the pass (spatial voices and terrain occlusion, the music
  // director's fixes, the engine's voice stealing and revive path). The generated sound table (486
  // entries) is about 6 KiB of it, and gzip already takes most of its repetition: a denser format
  // saves under 0.5 KiB. Loading the table as a fetched JSON beside the chunk would bring it back
  // under 40 KiB; until then 48 is the measurement plus about 10% headroom. It is deferred: it loads
  // while the title shows, and nothing waits for it.
  [
    `deferred sound runtime (gzip)${soundChunks.length ? '' : ': no SoundRuntime chunk'}`,
    soundChunks.length ? jsGz(chunks('SoundRuntime')) : Infinity, 48 * KiB,
  ],
  [
    `deferred expansion placeholders (gzip)${placeholderChunks.length ? '' : ': no ExpansionPlaceholders chunk'}`,
    placeholderChunks.length ? jsGz(chunks('ExpansionPlaceholders')) : Infinity, 16 * KiB,
  ],
  // A build without the chunk would mean the packs went back on the critical path: that fails.
  [
    `deferred expansion content (gzip)${!expansionChunks.length ? ': no ExpansionContent chunk' : expansionStatic.length ? `: imported statically by ${expansionStatic.join(', ')}` : ''}`,
    expansionChunks.length && !expansionStatic.length ? expansionJs : Infinity, 128 * KiB,
  ],
  ...classRows,
  ...regionRows,
  ...audioRows,
];
let bad = cellFailures + staticFailures;
for (const [name, bytes, cap] of rows) {
  const ok = bytes <= cap;
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${(bytes / KiB).toFixed(0)} KiB (${cap === Infinity ? 'no budget, reported' : `budget ${(cap / KiB).toFixed(0)} KiB`})`);
}
console.log(`${cellFailures ? 'FAIL' : 'ok  '} largest cell: ${largestCellName} ${(largestCell / 1000).toFixed(1)} KB (budget 120 KB)`);
if (scopeMusic.size) console.log(`info audio scope boot music (ogg): ${[...scopeMusic.values()].reduce((a, b) => a + b, 0) / KiB | 0} KiB (the title track)`);
console.log(`info rapier chunk (gzip): ${(rapier / KiB).toFixed(0)} KiB; all JS (gzip): ${(allJs / KiB).toFixed(0)} KiB`);
console.log(`info village critical: ${villageRing.length} cells, ${villageProps.size} prop kinds (${[...villageProps].sort().join(', ')}) + horizon`);
if (bad) process.exit(1);
