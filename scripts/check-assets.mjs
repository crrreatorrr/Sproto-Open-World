#!/usr/bin/env node
/**
 * Asset gates (plan §3.5, §7.3): triangle caps by folder tier (props 4k, landmarks 10k), the
 * player's clip list and its staff socket, the class bodies' clips and gun socket, the guns' muzzle, that every file under public/assets is tracked
 * (IMPORTED.json, the art pipeline, or a prop LOD1 generated from a tracked LOD0) and that every
 * world prop has its LOD1; the M4 models' clips and the chest's lid node.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('public/assets');
/**
 * World props that are landmarks or set pieces (plan §3.5: landmarks ≤ 10k triangles, other props
 * ≤ 4k). Matched by file name under models/props/, LOD0 and LOD1.
 */
/** Environment kits built by this repo (tools/build-env-props.mjs): their files are owned, and their landmarks take the landmark cap. */
const ENV_PROPS_FILE = path.resolve('art/source/env/ENV_PROPS.json');
const ENV_PROPS = fs.existsSync(ENV_PROPS_FILE) ? JSON.parse(fs.readFileSync(ENV_PROPS_FILE, 'utf8')).props : {};
const BIRDS = ['frostspine-ptarmigan', 'willowrun-kingfisher', 'veilfalls-heron', 'thornwood-owl', 'bellmere-swift'];
const LIFE_MODELS = ['orchard-butterfly', 'veilfall-dragonfly', 'rootdeep-firefly', 'frostspine-moth', ...BIRDS]
  .map((name) => `models/life/${name}.glb`);
/** Greybox placeholder props built by this repo (tools/build-greybox-props.mjs): owned the same way. */
const GREYBOX_PROPS_FILE = path.resolve('art/source/greybox/GREYBOX_PROPS.json');
const GREYBOX_PROPS = fs.existsSync(GREYBOX_PROPS_FILE) ? JSON.parse(fs.readFileSync(GREYBOX_PROPS_FILE, 'utf8')).props : {};
const ENV_LANDMARKS = Object.entries({ ...ENV_PROPS, ...GREYBOX_PROPS }).filter(([, p]) => p.landmark).map(([name]) => name);
const ownedEnvProp = (rel) => {
  const m = /^models\/props\/(.+?)(-lod1)?\.glb$/.exec(rel);
  return Boolean(m && (ENV_PROPS[m[1]] || GREYBOX_PROPS[m[1]]));
};
const LANDMARKS = [...ENV_LANDMARKS, 'grove_water_tower', 'grove_tower', 'grove_beanstalk', 'grove_silo', 'skyline_crane', 'frost_beacon', 'frost_gate', 'underworks_hoist'];
/** Triangle caps (plan §3.5, revision 2): 9k standard; 22k elites, bosses, NPCs and the player. */
const CAPS = [
  [new RegExp(`^models/props/(${LANDMARKS.join('|')})(-lod1)?\\.glb$`), 10000],
  [/^models\/characters\/(player|soldier|pepe_player|pepe_warrior)\.glb$/, 22000],
  // Class guns (art/tools/classes/build-guns.mjs), gear and projectiles, held or flown like props.
  [/^models\/(guns|gear|projectiles)\//, 4000],
  [/^models\/(bosses|elites|npcs|mounts)\//, 22000],
  [/^models\/enemies\//, 9000],
  [/^models\/staffs\/.*-lod1\.glb$/, 4000],
  [/^models\/staffs\//, 12000],
  [/^models\/props\//, 4000],
  [new RegExp(`^models/life/(${BIRDS.join('|')})\\.glb$`), 650],
  [/^models\/life\//, 400],
  [/^models\/pickups\//, 1000],
  // M4: shrines and chests (the cartoon kit), as small as props.
  [/^models\/interactables\//, 4000],
];
/** Clips the views play from the M4 models (the importer keeps only these on the villagers). */
const REQUIRED_CLIPS = {
  'models/npcs/gorilla.glb': ['idle', 'chest_beat'],
  'models/npcs/condor.glb': ['flight'],
  'models/elites/gatekeeper.glb': ['idle', 'walk', 'run', 'smash'],
  'models/bosses/drake.glb': ['fly', 'fireball'],
  'models/bosses/drake_far.glb': ['fly'],
  'models/bosses/scrapjaw.glb': ['idle', 'walk', 'smash', 'slam', 'charge_start', 'charge', 'stunned', 'roar', 'throw_start', 'throw_loop'],
  ...Object.fromEntries(['pepe_general', 'pepe', 'pepe_tux', 'broccoli', 'agent'].map((id) => [`models/npcs/${id}.glb`, ['idle']])),
};
/**
 * Batch 5 (docs/ASSET-QA-BATCH-5.md, art/tools/batch5_creature.py): the creatures and bosses
 * (src/content/creatureModels.ts) and the story villagers (manifest.ts), made by this repo.
 */
const BATCH5_CLIPS = ['idle', 'walk', 'run', 'hit', 'stun', 'defeat', 'jump', 'attack', 'slam', 'spell', 'charge'];
const BATCH5_BOSSES = ['choir_wraith', 'great_fadeling', 'hare_king', 'hollow_scarecrow', 'hush_queen', 'ink_tyrant', 'jay_matriarch', 'nightcap', 'old_hoarfrost', 'old_mortar', 'old_mudgut', 'old_winterbloom', 'shadow_in_bamboo', 'shrine_lion', 'spark_of_the_herd', 'stormherd', 'thrice_burnt', 'unsung', 'unwritten', 'wick_eater'];
const BATCH5_CREATURES = ['ashbloom', 'bamboo_stalker', 'blight_beetle', 'bog_sleeper', 'canal_lurker', 'cinderling', 'cobblewalker', 'conductor_totem', 'fadeling', 'frostmoth', 'glacier_shell', 'glass_moth', 'hush_moth', 'inkling', 'kiln_toad', 'lantern_moth', 'mote', 'mudback', 'nightmare_sprout', 'page_wraith', 'pilfer_jay', 'puffcap', 'rank_construct', 'rime_hawk', 'scarecrow_husk', 'sigil_construct', 'sleepwalker_grub', 'snowburrow', 'spark_hare', 'static_kite', 'stone_koi', 'thistle_imp', 'whisper_wraith'];
const BATCH5_NPCS = ['granny_nod', 'grand_wizard', 'mayor_gilda', 'pip', 'wren', 'old_tolly', 'hazel', 'granny_fern', 'doctor_sprig', 'keeper_juniper', 'lamplighter_ember', 'climber_juno', 'guide_hollis', 'innkeeper_marrow', 'old_flint'];
const BATCH5 = {
  ...Object.fromEntries(BATCH5_BOSSES.map((id) => [`models/bosses/${id}.glb`, BATCH5_CLIPS])),
  ...Object.fromEntries(BATCH5_CREATURES.map((id) => [`models/enemies/${id}.glb`, BATCH5_CLIPS])),
  ...Object.fromEntries(BATCH5_NPCS.map((id) => [`models/npcs/npc_${id}.glb`, ['idle', 'walk']])),
};
Object.assign(REQUIRED_CLIPS, BATCH5);
// Batch 6 side villagers (docs/ASSET-QA-BATCH-6.md): the batch 5 biped rig, idle and walk.
const BATCH6_NPCS = [
  'cook_pottage',
  'easel',
  'fennel',
  'ferryman_lute',
  'gardener_bonsai',
  'master_still',
  'sergeant_brass',
  'shepherd_bo',
  'splash',
  'wick',
  'dill',
  'bean',
  'baker_rye',
  'postie_clover',
  'mags_pedlar',
  'bard_tamberly',
  'fizz',
  'mira',
  'spud',
  'lark_busker',
  'sweeper_tib',
  'coral_fishmonger',
];
const BATCH6 = Object.fromEntries(BATCH6_NPCS.map((id) => [`models/npcs/npc_${id}.glb`, ['idle', 'walk']]));
Object.assign(REQUIRED_CLIPS, BATCH6);
const PLAYER_CLIPS = ['idle', 'walk', 'run', 'run_back', 'strafe_l', 'strafe_r', 'jump', 'roll', 'hit', 'stun', 'defeat', 'victory', 'cast', 'cast_big', 'attack_light_1', 'attack_light_2', 'attack_light_3', 'attack_heavy', 'block', 'mount', 'ride', 'dismount'];
/** Class bodies (art/tools/classes): the wizard's clips plus the upper-body gun layers. */
const CLASS_BODIES = ['models/characters/soldier.glb', 'models/characters/pepe_player.glb', 'models/characters/pepe_warrior.glb'];
/** Sproto Shooter's gun layers and movement, on every playable body (art/tools/classes/shooter-clips.mjs). */
const SHOOTER_CLIPS = ['aim', 'hold', 'shoot', 'reload', 'slide', 'dash', 'aim_1h', 'hold_1h', 'shoot_1h', 'reload_1h', 'dual', 'dual_shoot_r', 'dual_shoot_l', 'dual_reload', 'dual_reload_r', 'dual_reload_l'];
const CLASS_CLIPS = [...PLAYER_CLIPS, ...SHOOTER_CLIPS];
const GUNS = ['mg', 'shotgun', 'sniper', 'bazooka', 'raygun', 'bigbullets', 'duckgun', 'handgun', 'machinepistol'].map((id) => `models/guns/gun_${id}.glb`);
/** Files made by this repo's own pipelines (not copied from a sibling). */
function populationCap(rel) {
  if (rel.startsWith('models/npcs/')) return 6000;
  if (rel.startsWith('models/life/crowd_')) return 1200;
  if (rel.endsWith('/lost_lamb.glb')) return 800;
  return /\/(bee|bat|glow_snail)\.glb$/.test(rel) ? 400 : 650;
}
const RESIDENT_ART = new Set(JSON.parse(fs.readFileSync('art/tools/residents/files.json','utf8')));
for (const file of RESIDENT_ART) {
  if (file.startsWith('models/npcs/')) {
    REQUIRED_CLIPS[file] = /npc_(rowan|alder)\.glb$/.test(file) ? ['idle', 'walk', 'attack', 'turnLeft', 'turnRight']
      : file.endsWith('/npc_nobu.glb') ? ['idle', 'greet', 'walk', 'sniff', 'look']
      : file.endsWith('/npc_talking_mushrooms.glb') ? ['idle'] : ['idle', 'walk'];
  } else if (!file.startsWith('models/life/crowd_')) {
    const movement = /\/(bee|bat|eagle)\.glb$/.test(file) ? 'fly'
      : /\/(koi|salmon|canal_fish|jump_fish)\.glb$/.test(file) ? 'swim'
      : /\/(frog|rabbit|snow_hare|squirrel|marmot)\.glb$/.test(file) ? 'hop'
      : file.endsWith('/glow_snail.glb') ? 'crawl' : 'walk';
    REQUIRED_CLIPS[file] = ['idle', movement];
  }
}
const OWN = new Set([
  'models/interactables/wish_gem.glb',
  ...RESIDENT_ART,
  'textures/environment/districts.webp', 'textures/environment/meadow.webp',
  // Original Moonlit Shrine menu paintings.
  'menus/shrine.webp', 'menus/astrolabe.webp', 'menus/quest-book.webp', 'menus/settings-book.webp','textures/environment/brush-grain.jpg', 'models/characters/player.glb', 'models/characters/player.melee.json', 'models/mounts/pepe_bull.glb', 'models/staffs/staff_rootcleaver.glb', 'models/staffs/staff_brick_phone.glb', 'models/gear/jetpack.glb', 'models/npcs/condor.glb', 'models/npcs/gorilla.glb', 'IMPORTED.json', ...CLASS_BODIES, ...GUNS, ...Object.keys(BATCH5), ...Object.keys(BATCH6)]);
/**
 * Relic and totem icons. Design expert finals from the approved Higgsfield sheets
 * (relics hf_20261119_155949_8f60c417, totems hf_20261119_160337_090c3573). Not sibling imports,
 * so they are not in IMPORTED.json. 128 px PNG masters and 24 px currentColor SVGs.
 */
const ownedKeepsakeIcon = (rel) => /^icons\/keepsakes\/[a-z0-9-]+\.(png|svg)$/.test(rel);
/**
 * Owned audio (docs/audio/SOUND_ARCHITECTURE.md §3.6): generated by ElevenLabs and recorded in the
 * sound manifest (art/audio/manifest/*.json), so not sibling imports and not in IMPORTED.json. Every
 * file in a subfolder of audio/ must be `<id>[_NN].ogg|.m4a` of an entry with status new or
 * generated, a matching dir and an ElevenLabs source with a generation id per variant; every such
 * entry must have both formats of every variant. The flat audio/ folder stays in IMPORTED.json.
 */
const SOUND_MANIFEST = path.resolve('art/audio/manifest');
const soundManifest = fs.existsSync(SOUND_MANIFEST)
  ? fs.readdirSync(SOUND_MANIFEST).filter((f) => f.endsWith('.json')).sort()
    .flatMap((f) => JSON.parse(fs.readFileSync(path.join(SOUND_MANIFEST, f), 'utf8')))
  : [];
const OWNED_AUDIO = new Map(); // rel path → entry
for (const s of soundManifest) {
  if (s.status !== 'new' && s.status !== 'generated') continue;
  const v = s.variants ?? 1;
  const ids = v > 1 ? Array.from({ length: v }, (_, i) => `${s.id}_${String(i + 1).padStart(2, '0')}`) : [s.id];
  for (const id of ids) for (const ext of ['ogg', 'm4a']) OWNED_AUDIO.set(`audio/${s.dir}/${id}.${ext}`, s);
}
const ownedAudio = (rel) => {
  const s = OWNED_AUDIO.get(rel);
  return !!s && s.source?.generator === 'elevenlabs' && Boolean(s.source.generation_id || s.source.generation_ids?.length === (s.variants ?? 1));
};
/** Prop LOD1s are generated by tools/import-sibling-assets.mjs from a tracked LOD0. */
const ownedLod1 = (rel) => /^models\/props\/.+-lod1\.glb$/.test(rel) && Boolean(imported[rel.replace(/-lod1\.glb$/, '.glb')]);

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const imported = JSON.parse(fs.readFileSync(path.join(ROOT, 'IMPORTED.json'), 'utf8')).files;
let failures = 0;
const fail = (msg) => {
  console.error(`check-assets: ${msg}`);
  failures++;
};
for (const rel of RESIDENT_ART) if (!fs.existsSync(path.join(ROOT, rel))) fail(`${rel}: resident art missing`);
for (const rel of LIFE_MODELS) if (!fs.existsSync(path.join(ROOT, rel))) fail(`${rel}: ambient model missing`);
for (const [rel, s] of OWNED_AUDIO) {
  if (!fs.existsSync(path.join(ROOT, rel))) fail(`${rel}: listed in the sound manifest (${s.id}) but missing`);
  else if (!ownedAudio(rel)) fail(`${rel}: ${s.id} needs source.generator "elevenlabs" and a generation id per variant`);
}

function walk(dir, base = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const rel = base ? `${base}/${e.name}` : e.name;
    return e.isDirectory() ? walk(path.join(dir, e.name), rel) : e.name.startsWith('.') ? [] : [rel];
  });
}

for (const rel of walk(ROOT)) {
  if (/^audio\/[^/]+\//.test(rel)) {
    if (!ownedAudio(rel)) fail(`${rel}: audio in a subfolder must be a sound manifest entry (status new or generated, source.generator elevenlabs)`);
    continue;
  }
  if (!OWN.has(rel) && !LIFE_MODELS.includes(rel) && !imported[rel] && !ownedLod1(rel) && !ownedKeepsakeIcon(rel) && !ownedEnvProp(rel)) fail(`${rel} is not tracked in IMPORTED.json`);
  if (/^models\/props\/[^/]+\.glb$/.test(rel) && !rel.endsWith('-lod1.glb') && !fs.existsSync(path.join(ROOT, rel.replace(/\.glb$/, '-lod1.glb')))) {
    fail(`${rel} has no generated LOD1 (run npm run import:assets)`);
  }
  if (!rel.endsWith('.glb')) continue;
  const doc = await io.read(path.join(ROOT, rel));
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      tris += (idx ? idx.getCount() : prim.getAttribute('POSITION').getCount()) / 3;
    }
  }
  // Pacha HD brief §10.8 gives these instanced sets their own caps.
  // Retain the original 400-triangle fallback for other ambient art.
  const cap = RESIDENT_ART.has(rel) ? populationCap(rel) : CAPS.find(([re]) => re.test(rel))?.[1];
  if (cap && tris > cap) fail(`${rel}: ${tris} triangles, cap ${cap}`);
  if (RESIDENT_ART.has(rel)) {
    const root = doc.getRoot();
    const parts = root.listMeshes().flatMap(m => m.listPrimitives());
    if (!tris || parts.length !== 1 || !parts[0].getAttribute('COLOR_0')) fail(`${rel}: expected one painted mesh`);
    const actor = !rel.startsWith('models/life/crowd_');
    if (actor && rel.startsWith('models/life/')) {
      const skin = root.listSkins()[0];
      const joints = skin?.listJoints().length ?? 0;
      const ids = parts[0]?.getAttribute('JOINTS_0');
      const weights = parts[0]?.getAttribute('WEIGHTS_0');
      if (!ids || !weights || joints < 3) fail(rel + ': incomplete wildlife skeleton');
      else {
        for (let i = 0; i < weights.getCount(); i++) {
          const w = weights.getElement(i, []);
          const total = w.reduce((sum, n) => sum+n, 0);
          if (!(Math.abs(total-1) < .01) || ids.getElement(i, []).some(j => j >= joints)) {
            fail(rel + ': invalid joint weights at vertex ' + i);
            break;
          }
        }
      }
      for (const clip of root.listAnimations()) {
        const moving = clip.listChannels().some(channel => {
          const samples = channel.getSampler()?.getOutput();
          if (!samples || samples.getCount() < 2) return false;
          const first = samples.getElement(0, []);
          for (let i = 1; i < samples.getCount(); i++) {
            if (samples.getElement(i, []).some((n,j) => Math.abs(n-first[j]) > .0001)) return true;
          }
          return false;
        });
        if (!moving) fail(rel + ': static animation ' + clip.getName());
      }
    }
    if (root.listSkins().length !== Number(actor)) fail(`${rel}: incorrect skin count`);
    const mat = parts[0]?.getMaterial();
    const glows = rel.endsWith('/npc_talking_mushrooms.glb');
    const texture = mat?.getBaseColorTexture();
    const size = texture?.getSize();
    if (!parts[0]?.getAttribute('TEXCOORD_0') || mat?.getBaseColorTextureInfo()?.getTexCoord() !== 0
        || texture?.getMimeType() !== 'image/webp' || texture.getURI() || !size || size.some(d => d > 256))
      fail(`${rel}: expected one embedded WebP albedo up to 256 px on UV set 0`);
    if (root.listTextures().length !== (glows ? 2 : 1)) fail(`${rel}: unexpected texture count`);
    if (glows) {
      const glow = mat?.getEmissiveTexture();
      const lightSize = glow?.getSize();
      if (!lightSize || lightSize.some(d => d > 128) || glow.getURI() || mat.getEmissiveTextureInfo()?.getTexCoord() !== 0)
        fail(`${rel}: expected an embedded glow map up to 128 px on UV set 0`);
    }
  }
  if (LIFE_MODELS.includes(rel)) {
    const root = doc.getRoot();
    const primitives = root.listMeshes().flatMap((mesh) => mesh.listPrimitives());
    if (!tris || primitives.length > 6 || root.listSkins().length > 0) fail(`${rel}: ambient art needs 1–6 rigid primitives`);
    if (!root.listAnimations().some((clip) => clip.getName() === 'Flutter' && clip.listChannels().length >= 2)) fail(`${rel}: wing animation missing`);
    if (root.listTextures().length) fail(`${rel}: ambient art should use vertex colours, not textures`);
  }
  if (REQUIRED_CLIPS[rel]) {
    const names = new Set(doc.getRoot().listAnimations().map((a) => a.getName()));
    const missing = REQUIRED_CLIPS[rel].filter((c) => !names.has(c));
    if (missing.length) fail(`${rel} is missing clips: ${missing.join(', ')}`);
  }
  // ChestView swings this node open (the importer splits the lid off the kit's one-mesh chest).
  if (rel === 'models/interactables/chest.glb' && !doc.getRoot().listNodes().some((n) => n.getName() === 'chest_lid')) fail(`${rel} has no chest_lid node`);
  if (rel === 'models/characters/player.glb') {
    const names = new Set(doc.getRoot().listAnimations().map((a) => a.getName()));
    const missing = CLASS_CLIPS.filter((c) => !names.has(c));
    if (missing.length) fail(`player.glb is missing clips: ${missing.join(', ')}`);
    for (const name of ['socket_weapon', 'socket_weapon_l']) if (!doc.getRoot().listNodes().some((n) => n.getName() === name)) fail(`player.glb has no ${name} (run art/tools/build-player-glb.mjs)`);
    const socket = doc.getRoot().listNodes().find((n) => n.getName() === 'socket_staff');
    if (!socket) fail('player.glb has no socket_staff');
    else if (Math.abs(socket.getTranslation()[1]) > 50) fail('player.glb socket_staff is misplaced (run art/tools/build-player-glb.mjs)');
  }
  if (CLASS_BODIES.includes(rel)) {
    const names = new Set(doc.getRoot().listAnimations().map((a) => a.getName()));
    const missing = CLASS_CLIPS.filter((c) => !names.has(c));
    if (missing.length) fail(`${rel} is missing clips: ${missing.join(', ')}`);
    const socket = doc.getRoot().listNodes().find((n) => n.getName() === 'socket_weapon');
    const hand = doc.getRoot().listNodes().find((n) => n.listChildren().includes(socket));
    if (!socket) fail(`${rel} has no socket_weapon (run art/tools/classes/build-class-glbs.mjs)`);
    else if (hand?.getName() !== 'mixamorig:RightHand') fail(`${rel} socket_weapon is under ${hand?.getName()}, expected mixamorig:RightHand`);
    else if (Math.hypot(...socket.getTranslation()) > 0.2) fail(`${rel} socket_weapon is ${Math.hypot(...socket.getTranslation()).toFixed(2)} m from the hand`);
  }
  if (GUNS.includes(rel) && !doc.getRoot().listNodes().some((n) => n.getName() === 'muzzle')) fail(`${rel} has no muzzle node (run art/tools/classes/build-guns.mjs or build-sidearms.mjs)`);
}
if (failures) process.exit(1);
console.log('check-assets: all assets within caps and tracked');
