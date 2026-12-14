# Sproto Open World: regions, bosses, story beats and music audit (audio overhaul)

Repo: `/Users/kenhiraoka/games/Sproto-Open-World/.claude/worktrees/audio-immersive-sound-db1b17` (all paths below are relative to it).
Spec: `/Users/kenhiraoka/games/audio-overhaul/AUDIO_SPEC.md` §5 (states: menu, explore, combat, boss_intro, boss_p1, boss_p2, low_health, victory, defeat).

## 0. What plays today (the short version)

| System | File | Behaviour |
|---|---|---|
| Music | `src/audio/MusicDirector.ts:14-125` | ONE loop, `assets/audio/musicBattle` (.webm/.m4a). Fades in (1.8 s) when any entity has `boss.state` `intro`/`fight` (`src/app/Polish.ts:203-204`), fades out (2.2 s) when none does. Each later phase only raises playback rate +4% (`MusicDirector.ts:8,99-101`, called from `Polish.ts:162-163`). Duck 0.5 under pause (`Polish.ts:232`). |
| Music provenance | `public/assets/IMPORTED.json:183-194` | `musicBattle` comes from sproto-duel `public/assets/audio/placeholder/musicBattle.wav`: a **placeholder**, so spec rule 1 lets us replace it. |
| Non-boss music | none | No title, menu, explore, town, dungeon, dream, combat, victory or defeat music anywhere. |
| Title screen | `src/app/App.ts:589-594`, `Polish.ts:233` | Silent except UI hover/click (`App.ts:437-442`). Ambience duck is 0 at the title; Ambience only builds its graph on Play (`Polish.ts:85-91`, `Ambience.ts:70-82`). |
| Ambience | `src/audio/Ambience.ts:21-29` (BEDS) | Procedural Web Audio: noise wind (gain + low-pass), band-pass "water", triangle drone, plus random "life" one-shots (birds, crickets, hawk, creak, owl, pebbles). 7 beds keyed by Sproutvale's `ZoneId`. Ducked to 0.45 during a boss fight (`Polish.ts:30,234`). |
| Zone lookup | `src/audio/zones.ts:14-30` | Sproutvale geometry; past x/z 512 maps other regions onto Sproutvale beds (town→village, river/waterfalls→millrun, mountains→quarry, zen→orchard). **Rootdeep and Pacha are not mapped**, so they fall through to the Sproutvale rectangles: z<340 → `millrun` (river water + birds in a cave), 340-392 → `thornwood`, z≥392 → `quarry`. |
| Non-world modes | `App.ts:143-144,352`, `Polish.ts:208` | `streamed` is only true in `world` mode. Dungeons (`?dungeon=L0x`), the yard (`?yard=1`) and the wave sandbox all play the `meadow` bed (crickets, birds), even in "Hellfire Underworks". PvP arena (`src/app/PvpArenaMode.ts`) has no audio at all. |
| Footsteps | `Ambience.ts:184-199`, `zones.ts:9-11` | Filtered noise; surfaces only grass/dirt/stone. No snow, wood (bridges, Pacha root bridges), water or cave rock. |
| Planned expansion music ids | `src/content/expansionAssets.ts:151,322-326,368-370`, briefs `src/content/expansionBriefs.ts:16,170-174,220-222` | Declared with placeholders, **never consumed**: `expansionSoundPlan` (`src/audio/expansionSounds.ts:24-35`) is only re-exported (`src/render/ExpansionPlaceholders.ts:5`). Nothing hands a `music`/`ambience` plan to MusicDirector or Ambience. |
| Day/night, weather | none | No clock, hour, sun movement or weather in sim or render. Permanent daylight sky (`src/render/Renderer.ts:22,125`); yard has a fixed night sky (`Renderer.ts:106-113`); cave sky black (`Renderer.ts:50`); dream grade (`Renderer.ts:69,200`). "Night" exists only in dialogue (Maple "Lanterns of the Long Night", Moon Thread "only shows at night"). **Recommendation: no day/night variants are needed now.** Author day beds; reuse a "dream" processing variant (see §1). |

## 1. Regions and areas

Region table: `src/content/world/regions.ts:44-53` (CELL_SIZE 64 m, `format.ts:9`). Sub-areas: Sproutvale `src/content/world/areas.ts:14-21`, Rootdeep caves `areas.ts:24-34`, overworld labels `src/ui/mapTab.ts:26-58`, Pacha places `src/content/packs/pacha/region.ts:48-67`.

### 1a. Overworld + off-map regions

| id (RegionId) | Name | Look / mood (source) | Zone bed today | Music today | Should sound like: ambience (amb_ id ideas) | Music mood |
|---|---|---|---|---|---|---|
| `sproutvale` | Sproutvale (start, title view) | Green starter valley, village, orchard, river mill, dark wood, quarry. Zones `zones.ts:5` | village/orchard/meadow/hill/millrun/thornwood/quarry (`Ambience.ts:22-28`) | none | Keep the 7 sub-beds but make them real loops: `amb_valley_village` (distant chatter, hens, a dog, wind-chime), `amb_valley_orchard` (bees, leaves, birdsong), `amb_valley_meadow` (grass wind, crickets), `amb_valley_hill` (open wind, hawk), `amb_valley_millrun` (river + mill wheel), `amb_valley_thornwood` (dense, creaks, owl, spore "puffs"), `amb_valley_quarry` (hollow stone wind, pebble trickles, low rumble) | Pastoral, warm, curious; home theme. Explore 88 BPM. |
| `town` | Bellmere (lv 4-9, "The Silent Bell", `packs/bellmere.ts:1-8`) | Canal town: Bell Plaza, Bell Canal, Harbour, Old Town ring terraces, keep (`world-src/town/terrain.json _doc`), market crowds (`src/content/world/crowds.ts`) | `village` (light wind + birds) | none | `amb_town_bellmere` (crowd murmur, footsteps on cobbles, cart wheels, hammer from a smithy), `amb_town_harbour` (gulls, water slap, rigging creak), `amb_town_canal` (lapping water); planned `amb_crowd_market` (`expansionAssets.ts:368`). Story hook: the town's bell is silent until the quest chain ends: add a distant bell toll to the bed after `q` completion. | Town theme: lute/fiddle/accordion, bustling, 96 BPM. |
| `zen` | The Maple Terraces (lv 6-11, "Lanterns of the Long Night", `packs/maple.ts:1-6`) | Zen garden on concentric terraces, torii, temple, pagoda, Koi Ponds, lanterns and moths (`world-src/zen/terrain.json _doc`) | `orchard` (birds + crickets) | none | `amb_maple_garden` (wind chimes, bamboo creak, shishi-odoshi knock, koi pond trickle, cicadas), `amb_maple_temple` (far temple bell, low chant drone; planned `amb_crowd_temple`, `expansionAssets.ts:369`) | Contemplative: koto/shakuhachi/handpan, 72 BPM. |
| `river` | The Willowrun ("The Stormless Mill", `packs/willowrun.ts:1-9`) | Green valley, meandering river, watermill, stone bridge, ferry, shepherd (`world-src/river/terrain.json _doc`) | `millrun` (water 0.085, creak, birds) | none | `amb_willowrun_river` (broad river, frogs, reeds, sheep bells), `amb_willowrun_mill` (mill wheel loop near Willowrun Mill), distant thunder rolls tied to the Storms verse quest | Pastoral folk, breezy, 84 BPM (can share the valley theme in a lighter mix). |
| `mountains` | The Frostspine ("The Lost Climbers", `packs/frostspine.ts:1-7`) | Alpine uplift 40→200 m, Lowpine Meadow, Tarnhollow, Frost Tarn, Switchback Stair, Rope Bridge, Rimecleft, Old Watch; "every night the ice sings" (`packs/life.ts:704`) | `quarry` (stone wind, 41 Hz drone, pebbles) | none | `amb_frost_wind` (high cold wind with whistle, gusts), `amb_frost_tarn` (ice creak, groans), `amb_frost_rimecleft` (eerie "singing ice" pads near the Choir Wraith). Add `snow` footstep surface. | Cold, sparse, high strings/choir, 60 BPM. |
| `waterfalls` | The Veilfalls | Basalt plateau, amphitheatre with two tall falls, gorge cascade, rope bridge, Veil Tarn, Mistwatch tents (`world-src/waterfalls/terrain.json _doc`, `packs/life.ts:13`) | `millrun` | none | `amb_veilfalls_falls` (roaring falls scaled by distance to the pool, mist hiss, swifts), `amb_mistwatch_camp` (planned `amb_crowd_camp` fire crackle, `expansionAssets.ts:370`) | Awe, ethereal, wide pads, 72 BPM (share highlands theme with Frostspine). |
| `rootdeep` | The Rootdeep (cave, off-map x 4096-4608, `regions.ts:51`, `packs/rootdeep.ts:1-11`) | 8 caves (Lantern Hall, Grunt Warren, Slinger Gallery, Wisp Hollow, Brute Den, Fungus Crossing, Old Mine, Echo Pit) + Vault; glowing chandelier fungus and bubble gills (`src/world/GroveAtmosphere.ts:8-13`); 8 hidden entrances; the Dreamgate in the Echo Pit | **wrong**: millrun/thornwood/quarry by z (fall-through in `audio/zones.ts`) | none | `amb_cave_rootdeep` (drips, low drone, sub rumbles, long reverb send), sub-beds: `amb_cave_fungus` (bubbling, soft glassy chimes), `amb_cave_mine` (creaking timbers, dripping), `amb_cave_echopit` (dreamy hum near the Dreamgate). Add a `cave` footstep surface. | Dungeon: low pulse, mallets, 70 BPM. |
| `pacha` | Pacha (off-map dream-land past the Dreamgate, x 5120-5888, `zones.ts:11-13`, `pacha/region.ts:1-15`) | Heartwood hill, mist chasms, root bridges, the Mistwalk; four lands: Emberbloom Fields (fire), Rimepetal Mire (frost), Stormthistle Heights (storm, high), Moonlit Library (bells/pages); Waking Glade, Spellcourt, Wizard's Spire, Fennel's Workshop | **wrong**: same fall-through | none (planned `mus_pacha` placeholder = orchard bed, `expansionAssets.ts:322`) | Planned `amb_pacha` = "wind chimes, soft hum, distant bells" (`expansionBriefs.ts:174`). Per land: `amb_pacha_embers` (crackling flower fields, warm wind), `amb_pacha_mire` (frozen marsh, ice tinkles), `amb_pacha_storm` (static crackle, thunder, high wind), `amb_pacha_library` (page rustle, distant bells, hush), `amb_pacha_chasm` (mist wind, deep air). | Planned: `mus_pacha` (Pacha theme), `mus_pacha_combat`, `mus_unsung`, `mus_old_song` (`expansionBriefs.ts:170-173`). Mystical, music-box + choir, 76 BPM. |

### 1b. Special spaces

| Space | Where | Today | Should |
|---|---|---|---|
| Dream layer | Sleep at any overworld shrine with the Dreamcatcher (`src/content/dream.ts:1-30`, `src/sim/systems/dream.ts`), Echo Pit shrine with Dream Incense. `dreamStart`/`dreamEnd` events (`src/sim/events.ts:131,133`) only toast (`App.ts:2117-2135`). Dream sky/grade in `Renderer.ts:69,200`. Upside-down trees, uphill river, low moon (`expansionAssets.ts:156-160`). | Same bed as awake; no sound for sleep/wake (planned `sfx_sleep`, `sfx_wake` at `expansionAssets.ts:148-149` unused) | `mus_dream` (planned, `expansionBriefs.ts:16`): music box/celesta, 66 BPM. `amb_dream` or a processed region bed (low-pass + reverse swells + pitch −3 st). Lucidity drain (`LucidityMeter`) → progressively low-pass and detune as lucidity falls; `stg_dream_enter`, `stg_dream_wake`, `sfx_dream_break` (reason `hurt`). |
| Campaign dungeons L01-L10 | Own page `?dungeon=L01` (`src/save/dungeonReturn.ts:1-5`), defs `src/content/dungeons/catalog.ts:157-1021`, portals in `packs/overworldMix.ts:1-15` | `meadow` bed; no music; boss strings (`bigObama`, `sahil`, `hexAuditor`, `obamaDuo`, `auditor`, `broccoli`, `miniTinubu`, `glowie`, `tinubu`) are not enemy ids, so they spawn as brute/wisp/slinger/grunt placeholders (`src/sim/SimWorld.ts:1587-1591`) with **no BossDef: no boss bar, no boss music**. Events toast only (`App.ts:1688-1701`). | One bed per theme family: L01 Sproto Landing (dusk strip-mall: HVAC hum, neon buzz), L02 Grand Bazaar (souk crowd, heat), L03 Vegetable Grove (twilight canopy, spores), L04 Blockchain Void (digital drones, glitch), L05 Frostspire Black Site (polar wind, server hum), L06 Vape Cabal Skyline (rain, freeway), L07 Hellfire Underworks (magma bubbling, furnace roar), L08 Government Office (fluorescent hum, phones), L09 Moonlit Ruins (night wind, crypt drips), L10 Hellfire Caldera (eruptions, geysers). Music: `mus_dungeon` loop + combat layer on `encounterStarted`, boss family theme on a boss encounter, `stg_dungeon_clear` on `dungeonCleared`. |
| Training yard / wave sandbox | `?yard=1`, wave sandbox (`App.ts:143-144`) | `meadow` bed; waves: `shieldUp` 0.8 on `wave` (`App.ts:2035-2041`) | Night-yard bed (crickets, torches); wave sandbox: `mus_combat` + `stg_wave_start`/`stg_wave_clear`. |
| PvP 1v1 arena | `src/app/PvpArenaMode.ts` (title "Free 1v1 Arena") | No audio | `mus_arena` (or reuse `mus_combat`), countdown/round stingers. |
| Hidden/secret places | Pacha groves behind illusion walls, Library Pages (one on a shelf "that is not there"), 12 Ley Stones + Wizard's Caches, dream-only moonlight rings + Dream Caches (`src/content/packs/pacha/secrets.ts:1-27`); Rootdeep hidden entrances and the Vault (`packs/rootdeep.ts:2`, `areas.ts:33`); the dormant Deep Seam (`packs/c5.ts:25`, wake flag `seam.awake`); the beanstalk relic reveal (`src/sim/systems/rpg.ts:512`) | Only the generic `itemGained` → `ticketPickup` (`eventSounds.ts:59-61`); `beanstalkReveal` cue has no sound (camera turn only, `App.ts:1789-1793`) | `stg_secret_found` (bright harp gliss), `sfx_illusion_wall` (shimmer loop near, dissolve on reveal), `sfx_ley_stone_hum` (proximity), `sfx_beanstalk_reveal`. |

### 1c. ZoneId changes needed (`src/audio/zones.ts`)
Add zones: `town`, `harbour`, `maple`, `willowrun`, `frost`, `veilfalls`, `cave` (Rootdeep, with sub-areas from `CAVE_AREAS`), `pacha_glade`, `pacha_embers`, `pacha_mire`, `pacha_storm`, `pacha_library`, `pacha_heartwood`, `dungeon_<theme>`, `yard`; plus a `dream` modifier. Use `src/content/world/zones.ts:15-19` (`zoneAt` → overworld/rootdeep/pacha) before the Sproutvale geometry to fix the cave/Pacha fall-through. Surfaces: add `snow`, `wood`, `cave`, `water`.

## 2. Bosses, mini-bosses and elites

### 2a. Boss mechanics shared by every BossDef boss
`BossDef` `src/content/enemies.ts:32-59`; logic `src/sim/systems/boss.ts`.
- Intro: `boss.state='intro'` for `introTicks`, emits `bossIntro` (`boss.ts:105`). Drake emits its own (`src/sim/systems/drake.ts:271`).
- 3 phases by HP (`phase2`, `phase3`), one at a time; `bossPhase` (`boss.ts:192`); a queued roar move plays at each change (shove); phase 2's roar starts falling rocks (`rockLand` events, one decal at a time, `boss.ts:63-80,119-127`); phase 3 = enrage (speed ×`enrage`, `boss.ts:39`), slams leave Burn patches.
- Adds: `bossSummon` once below `summon.below` (`boss.ts:240`).
- Charges into a pillar/wall: `bossImpact` + stagger (`boss.ts:296-317`).
- Death: `bossDefeated`.
Sounds now (all reused one-shots): intro `bossRoar` (`eventSounds.ts:92-93`) + `bossSlam` 0.7 + shake (`App.ts:1373-1382`); phase `bossRise` + `bossSlam` 0.6 + flash (`eventSounds.ts:95-96`, `App.ts:1384-1389`); impact `pillarHit` (`App.ts:1390-1393`); summon `bossRoar` ×1.25 (`eventSounds.ts:118-119`); defeated `victory` + `bossSlam` 0.5 + "X falls" banner (`eventSounds.ts:121-122`, `App.ts:1398-1401`); rock `pillarHit` 0.9 (`App.ts:1403-1408`); charge/dive/burrow-rise telegraph `stunCharge` 0.8 (`App.ts:1414-1418`); any unblockable telegraph `stunCharge` (`App.ts:1843-1845`); unblockable swing `bossSlam`, other swings `rugWhoosh` (`App.ts:1768-1772`).

### 2b. Bosses with a BossDef (boss bar + musicBattle today): 10

| Boss | Where (pos) / def | Phases (p2/p3, enrage) | Signature attacks and telegraphs | Adds | Extra cues | Proposed audio (family) |
|---|---|---|---|---|---|---|
| **Scrapjaw**, The Quarry Beast (main story boss 1) | Old Quarry, Sproutvale (440,452); `packs/m5.ts:22-118` | 0.60 / 0.25, ×1.2; drawn bigger each phase (`stageScale`) | P1 `bite` (two-beat wind-up + hold, gold glint = parry cue); P1-2 `smash` overhand; P3 `smash_a→smash_b` string; `slam` 6 m jagged ring, unblockable, Burn patch in P3; `charge` (tracks then commits; into a pillar = stun, back weak spot); P3 `charge_a→charge_b` turns and comes back; P2+ `scrap_throw` (parry reflect = 8% HP); `roar` shove 16 m | 3 grunts ≤45% | Bark "STAY. DIG. SLEEP." (`src/content/story.ts:14`); end card `SCRAPJAW_END_CARD` (`m5.ts:139-143`, `App.ts:1421`) | Family BEAST. Intro: scrap-metal clank + furnace roar + low boom. Tells: bite = jaw grind + bright "ting" on the glint; charge = engine rev/hoof scrape; slam = rising metallic groan; scrap throw = whoosh of tumbling scrap. Impact on pillar: crunching stone + metal. Phase: furnace roar + riser. Death: collapsing scrap pile, furnace hiss out. Theme: industrial-tribal drums + brass, base 138 / intense 146 BPM. |
| **The Burrowmother**, Mother of the Deep Seam | Deep Seam bowl, Sproutvale (388,469); `packs/c5.ts:102-145`; dormant until `seam.awake` | 0.65 / 0.30 | `smash` / P3 string; `slam`; `charge`(s); P2+ `burrow_sink` → `burrow_rise` (58-tick jagged decal under you); `spit_volley`, P2+ `spit_far` (arcane) | 2 grunts ≤30% | Extra `roar` cue at every phase (`src/sim/systems/encounters.ts:201-203`); quest Tremors `tremor` cue near `TREMOR_AT` (`encounters.ts:249-255`) | BEAST (subterranean). Intro: earth splitting, gravel rain, deep growl. Burrow: digging rumble that travels (3D) then eruption. Spit: wet hiss/acid splat. Death: long falling-rock collapse into silence. Theme variant of beast with sub-bass and taiko. |
| **Skyfire Drake**, Terror of the Orchard | Orchard, Sproutvale (126,160, `packs/c6.ts:73,173`); also world boss "Veilfalls Overlook" (`overworldMix.ts:272-279`) | 0.65 / 0.30; no adds | Flies (brain `sim/systems/drake.ts`); `volley` 3 fireballs, `lance` big slow fireball, P2+ `barrage` 5, P1-2 `dive` (84-tick wind-up); Mirror Ward reflects a fireball → `crack` cue (`src/sim/combat/projectiles.ts:99`) | none | Flyover cry over the valley (`App.ts:1352`, `bossSlam` 0.5); bait post `distantRoar` (`rpg.ts:560-561`); end card `SKYFIRE_END_CARD` (`c6.ts:233-237`) | Family SKY. Intro: distant cry, wingbeats passing overhead (pan), roar. Tells: fireball inhale + mouth flare; lance = long charging roar; dive = wind-shear whistle; reflect = glassy crack + scream. Death: falling wingbeats, ground impact. Theme: soaring strings + choir, base 148 / intense 156. |
| **Mega Tinubu**, Overlord of the Caldera | World boss, Frostspine Summit (384,2304) lv 28-30 (`overworldMix.ts:313-322`); `src/content/shooterEnemies.ts:604-744` | 0.68 / 0.34 | `sovereign_cleave`; `missile_salvo` (projectiles); P2+ `caldera_rush` (charge), `inferno_stomp` (decal) | 4 midget swarmers ≤50% | Mill lever `sealDrop` hook "tinubu_seal" (`rpg.ts:555-557`) | Family TYRANT (satire bosses). Intro: stadium horn + crowd roar sample. Missiles: launch thumps + whistle; stomp: volcanic boom. Theme: trap/brass "tyrant" 145 / 152. |
| **Hex Sahil**, Arch-Hexer of the Moonlit Veil | World boss, Maple high shrine (248,1264) lv 24-26 (`overworldMix.ts:216-223`); `shooterEnemies.ts:745-` | 0.66 / 0.33 | `hex_volley`, `void_sigil_storm` (decal), P2+ `arcane_nova` (decal) | 3 flying midgets ≤55% | | Family ARCANE. Intro: reversed chant + gong. Sigils: rising glyph hum before each lands; nova: inhaled whoosh → bloom. Theme: dark ritual, 120 / 128. |
| **Bitcoin Obama & The Midget**, Pump & Dump | World boss, Willowrun Trading Floor (`overworldMix.ts:330-336`); `src/content/packs/duelBosses.ts:49-71` | 0.66 / 0.33 (all duel bosses use `fight()` defaults, `duelBosses.ts:27-39`); evolves through 3 Duel models per phase | `coin_burst`, `phone_swat`, `green_candles` (decal), P2+ `shill_calls`, `pump_and_dump`, P3 `liquidation` (decal) | The Midget at 100% (double fight from the start) | `obama_roar` | TYRANT. Coin-shower jingles, cash register, phone ring tell, market crash "dump" whoosh-down. |
| **Broccoli Head**, Floret Colossus of the Grove | World boss, Bellmere Commons (`overworldMix.ts:352-359`); `duelBosses.ts:120-142` | 0.66 / 0.33 | `vape_bolt`, `stalk_whip`, `floret_mortar` (decal), P2+ `floret_spray`, `hotbox` (decal), P3 `big_exhale` | 3 floret sprouts ≤50% | `react` cue hook `farmer_broccoli` (no sound) | TYRANT (comic). Vape hiss tell, leafy whip crack, mortar thump + whistle, big exhale = long fog hiss. |
| **Glowie**, Black Ops Section Chief | World boss, Bellmere East Checkpoint (`overworldMix.ts:378-385`); `duelBosses.ts:187-209` | 0.66 / 0.33 | `sidearm`, `baton`, `drone_strike` (decal), P2+ `burst_fire`, `flashbang` (decal), P3 `full_auto` with `whine` cue (`duelBosses.ts:220`) | 2 glowie agents ≤55% | `whine` during wind-up | TYRANT (spy/tech). Radio chatter intro, drone buzz then strike, flashbang ring (tinnitus + duck), minigun spin-up whine. |
| **Blue Monster**, Terror of the Second Wave | World boss, Veilfalls High Shelf (`overworldMix.ts:391-397`); `duelBosses.ts:257-280`; Gatekeeper model | 0.66 / 0.33; rocks | `monster_smash`, P2+ 3-hit `monster_string`, `monster_wave` (decal), `monster_spit`, P2+ `monster_rush` (charge) | 4 veteran grunts ≤50% | | BEAST. |
| **Sproto Beast**, The Last Wave | World boss, Frostspine Hollow (`overworldMix.ts:400-406`); `duelBosses.ts:300-323`; Brute model | 0.66 / 0.33, enrage ×1.25, Burn patch | punches/kicks/boot, `beast_slam` (decal), `beast_missiles`, P2+ `beast_rush` | 5 midget swarmers ≤50% | | BEAST (heaviest variant). |

### 2c. Elites / mini-bosses (no BossDef: no boss bar, no music, just combat one-shots)

The `placeholder.boss: true` flag is only the crown visual. **The Pacha Wardens and the final boss, The Unsung, are elites with no BossDef**, so the game's final fight has no boss bar, no intro and no music today.

| Elite | Region / def | Signature (telegraph) | Cue | Proposed |
|---|---|---|---|---|
| Thornwood Brute / `rd_brute` | Thornwood; Rootdeep Brute Den (`enemies.ts:326`, `packs/rootdeep.ts:159`) | `slam` (decal) | | heavy grunt, ground thud |
| The Gatekeeper | Thornwood, before the Quarry Gate (`enemies.ts:454-486`) | 3-hit string (dodge each); `ground_wave` jagged, unblockable | bark "NO KEY. NO EXIT." (`story.ts:10`) | mini-boss sting on engage; metal-gate groan on the wave |
| Big Coin | Sproutvale (`enemies.ts:450-453`) | slinger shots | `bell` when it calls 3 adds (`encounters.ts:44-62`); `coinRing` when a reflected shot kills a slinger (`projectiles.ts:100-102`) | coin-bell "call", cash ring |
| Rivet Gunner | Orchard salvage yard (`packs/c4.ts:33,621-622`) | `charged_shot` | `whine` rising in the wind-up (`encounters.ts:207-213`) | keep a rising capacitor whine |
| Lens Warden | Mill loft (470,300) (`c4.ts:68,624`) | `beam_sweep`, `lens_flare` (decal) | | lens focus hum, beam sizzle |
| Hollow Giant / Deep Warden | Giant Hollow (36,292) (`c4.ts:100,626`); Rootdeep (`rootdeep.ts:162`) | `ground_stomp` (decal) | bark "…WHERE WAS I GOING?" | hollow wooden boom |
| Bramble Colossus | Sproutvale (`c4.ts:129`) | `root_slam` (decal) | bark "GROW. HOLD…" | creaking roots |
| Shooter elites: Big Bitcoin Obama, Laser Bot, Shooter Bot | mixed camps in all regions (`shooterEnemies.ts:348,448,524`; `overworldMix.ts`) | `bullion_slam`, `thermal_focus`, `overcharge_slug` (`whine`) | `whine` | |
| The Great Fadeling | Dreamer's Path, dream layer (262,284) (`packs/dreamersPath.ts:77`) | `grasp`, `fog` (decal), `motes` | | dream whispers |
| Jay Matriarch / Old Mortar / The Hush Queen | Bellmere (`packs/bellmere.ts:37,70,90`) | `dive`; `wall_slam`; `hush_wave` (Hush Queen is dream-only) | `bell` adds (Jay ×3 pilfer jays, Queen ×4 hush moths) | screech; masonry; muffled "hush" that ducks the mix |
| The Hollow Scarecrow / Old Mudgut / The Hare King | Willowrun (`packs/willowrun.ts:71,100,120`) | `lightning_line`, `bolt_fall`; `roll` charge, `crush`; `leap`, `call_lightning` (dream) | | thunder cracks; mud squelch roll |
| The Wick-Eater / Shadow-in-the-Bamboo / Shrine Lion | Maple (`packs/maple.ts:40,70,101`) | `swallow` (decal), `gloom`; `vanish_lunge`, cross slashes; `pounce`, `stomp` | | flame snuff; bamboo rustle + blade; stone-lion roar |
| The Choir Wraith / Old Hoarfrost | Frostspine (`packs/frostspine.ts:126,160`) | `voice_fan`, `voice_ring`, `voice_chase` (sung attacks); `shards` | | choir swells as the telegraph (pitch = attack) |
| Pacha Wardens: The Thrice-Burnt / Old Winterbloom / The Stormherd / The Unwritten | Emberbloom Fields (5754,420), Rimepetal Mire (5254,420), Stormthistle Heights (5644,645), Moonlit Library (5320,604) (`packs/pacha/creatures.ts:437,463,490,515`; rings `pacha/region.ts:58-62`) | `flame_wave` jagged; `ring_freeze` jagged; `charge` + `mane_bolts`; `copied_bolts`, `page_storm`, `ink_chase` | | Treat as bosses (trial fights): give them `boss_intro`, a shared `mus_boss_warden` theme with element colour stingers |
| **The Unsung** (final boss) | The Heartwood (`creatures.ts:539-567`; trials `pacha/trials.ts:88-90,162`) | `element_wave` (circle in the phase colour; fire → frost → storm, `vfx_unsung_phases`), `shadow_hands`, `moon_tears` | | Planned `mus_unsung` (`expansionBriefs.ts:172`). Needs base + intense + element shifts, and `mus_old_song` for the epilogue. |
| Hunts: Nightcap / The Ink Tyrant / Spark of the Herd | Pacha (5480,170), (5302,558), (5612,690) | `yawn`, `spore_cloud`; `ink_spit`; `charge` | Ink Tyrant `bell` → 4 inklings | |
| **Edge Warden** (not a fight: it guards the world edge) | `src/content/packs/edge.ts:12-49`; `src/sim/systems/edgeWarden.ts` | appear (circles for a 240-tick grace) → strike (fireball barrage) → burn (72-tick telegraph, a whole health bar) → leave | `edgeWarden` events (`edgeWarden.ts:125,175,195,223`) + `roar` cue on appear (`:224`). Sounds: appear `bossRoar`, strike `bossRise` 0.8, burn `bossRoar` 1.5 (`eventSounds.ts:98-101`) | Threat music sting `stg_edge_warning` on appear, rising burn charge (72 ticks = 1.2 s riser), massive wingbeats in 3D; duck the explore music |

Camps (not bosses): when a camp's first wave dies, the next wave comes with a `horn` cue (`src/sim/SimWorld.ts:1876-1877`; sound `bossRoar` ×1.6 at 0.55, `eventSounds.ts:104`; shake `App.ts:1794`).

### 2d. Every `cue` SimEvent kind (`src/sim/events.ts:164`)

| Cue | Emitter (file:line) | When | Plays now (`src/audio/eventSounds.ts`) | Proposed |
|---|---|---|---|---|
| `horn` | `SimWorld.ts:1877` | Camp's next wave arrives | `bossRoar` ×1.6, 0.55 (104) + shake | `sfx_camp_war_horn` (real horn), starts combat music |
| `bell` | `encounters.ts:62` via `adds.cue` (`enemies.ts:280`) | Big Coin, Jay Matriarch, Hush Queen, Ink Tyrant call adds | `shieldPerfect` ×1.8 (105) + shake | `sfx_call_adds_bell` (hand bell ring) |
| `whine` | `encounters.ts:212` (every 10 ticks in a `cue:'whine'` move's wind-up, `frac` 0→1) | Rivet Gunner, Shooter Bot, Glowie `full_auto` | `stunCharge` rate 0.55→1.65 (106) | continuous capacitor riser |
| `roar` | `encounters.ts:203` (Burrowmother phase), `edgeWarden.ts:224` (Warden appears) | | `bossRoar` (107) | per-creature roar |
| `distantRoar` | `rpg.ts:561` | Using the drake bait post (quest Bait) | `bossRoar` ×0.55, 0.45 (107) | far drake cry with long reverb |
| `coinRing` | `projectiles.ts:102` | A reflected shot kills a slinger | `shieldPerfect` ×2.1 (108) | coin ring |
| `crack` | `projectiles.ts:99` | A bonus (reflected) hit on a drake | `pillarHit` ×1.4 (109) | scale crack + pained screech |
| `sizzle` | `projectiles.ts:98` | A bonus hit by a burn glob | `fireBurn` ×1.3 (110) | sizzle |
| `hum` | `encounters.ts:247` | Elder's Garden: nearing a shrine (3 distance bands, `SHRINE_HUM_M`=18, `packs/encounterTune.ts:53`) | `shieldUp`, rate by band (111) | tuned shrine tone (one note per shrine) |
| `chord` | `encounters.ts:247` | Band 3 at a shrine while ≥2 others are also at 3 | `shieldUp` + `shieldPerfect` (112-114) | the three shrine notes as a chord (resolution sting) |
| `tremor` | `encounters.ts:254` | Quest Tremors active, near `TREMOR_AT` | `pillarHit` ×0.45 (115) + shake | sub rumble + gravel |
| `sealDrop` | `rpg.ts:557` | Mill lever (hook `tinubu_seal`) | `ticketPickup` ×0.8 (116) | heavy seal clunk |
| `beanstalkReveal` | `rpg.ts:512` | Beanstalk relic chest | **none** (camera only, `App.ts:1789-1792`) | `stg_secret_found` + growing vines |
| `react` | `encounters.ts:197` | Farmer Broccoli reacts to a first light-3 combo | **none** | small NPC cheer |

## 3. Story, menus and progression beats

| Beat | Where in code | What plays now | Proposed |
|---|---|---|---|
| Title screen (Play / New game, Continue, Free 1v1 Arena, settings; Sproutvale in the background) | `src/ui/menus.ts:83-170`, `App.ts:589-594` | UI hover/click only | `mus_title` (needs a user gesture: start on the first input, or show a "press any button" gate); title ambience = soft valley bed |
| New game / intro | `menus.ts:16-17` `play(cls)` → session; `Polish.begin` (`Polish.ts:85-92`) | Nothing; no intro cutscene (`public/assets/cutscenes/` is empty) | `stg_new_game` (short motif) into the valley explore theme |
| First shrine / shrine rest | `story.ts:19-24` (First Light note); `interact` shrine → `shieldUp` 0.6 (`eventSounds.ts:88`); `shrineRest` → "Rested" fade (`Polish.ts:176-180`, `ScreenFades.ts`) | `shieldUp` 0.6 | `stg_shrine_rest` (warm chime), music dips while resting |
| Quest started / step / complete | `App.ts:2144-2162` | `shieldUp` 1.1 / `uiClick` 1.3 / `shieldPerfect` 1.1, plus banners | `stg_quest_start`, `ui_quest_update`, `stg_quest_complete` (music-bus stinger with duck) |
| Level up | `eventSounds.ts:56-57`, `Polish.ts:173-175` | `roundWin` | `stg_level_up` |
| Spell learned / perk / skill points | `eventSounds.ts:65-73` | `spellLearned`, `ultReady` | keep, re-record |
| Boss intro / phase / victory | §2a | one-shots over `musicBattle` | spec §5 boss flow (dip −18 dB, sting, impact, theme on the downbeat; riser into hit on phase; 150-300 ms near-silence on the final blow, death SFX, `stg_victory_boss`) |
| End cards (Scrapjaw, Skyfire) | `App.ts:1350,1356-1367,1420-1425`; `BossHud.ts:32-80` | silent (the boss music is already fading) | `stg_chapter_end` (longer, 6-8 s) |
| Act One end: "The Deep Door", Dreamgate opens (`act1.done`) | `src/content/world/zones.ts:25`, `packs/dreamersPath.ts` | nothing | `stg_act_end` + a Dreamgate hum that grows |
| Travel through a portal / Dreamgate / to Pacha | `portalTravel` `App.ts:1888-` (veil) | nothing | `sfx_portal_enter`, `sfx_portal_exit`, region-name sting on first arrival (`stg_region_discover`) |
| Dungeon enter / room lockdown / boss / clear | `App.ts:1688-1701` | toasts only | `sfx_door_seal`, combat music on `encounterStarted`, `stg_room_clear`, `stg_dungeon_clear` |
| Pacha trials (Wardens) → Mastery ranks | `packs/pacha/trials.ts`, `content/mastery.ts:18` | elite combat sounds only | warden boss flow + `stg_mastery_rank` |
| Final boss and epilogue | `q_the_unsung` (`packs/pacha/wizard.ts:390-430`); epilogue song `mus_old_song` (`expansionBriefs.ts:173`, placeholder `spellLearned` 0.7 at `expansionAssets.ts:325`) | nothing special; no credits screen | `mus_unsung` base/intense, then `mus_old_song` (sung epilogue, the one place for a vocal track) over a credits/epilogue card (needs UI) |
| Dream start / end | `App.ts:2117-2135` | toast only | `stg_dream_enter`, `mus_dream`, `stg_dream_wake` / `sfx_dream_break` |
| Death ("You wilted") / respawn | `eventSounds.ts:49-55`; `ScreenFades.ts:22-45` (`Polish.ts:165-172`) | player death `defeat`; respawn `bossRise` 1.25 | `stg_defeat` (music-bus stinger; music cuts), `sfx_respawn_wake` |
| Gate opened (Quarry Gate) | `App.ts:1410-1413` | `bossSlam` 1.3 | `sfx_stone_gate_open` |
| Pause | `Polish.ts:230-235` | music ×0.5, beds ×0.35 | spec low-pass under menus |

## 4. Music

### 4a. Where `musicBattle` is used
1. `src/audio/MusicDirector.ts:15,50` (the only player), driven by `Polish.ts:53,89,99,163,204,232`.
2. The expansion registry's music placeholder (`src/content/expansionAssets.ts:82,125-126`; `src/audio/expansionSounds.ts:33`): `mus_pacha_combat` (rate 0.92) and `mus_unsung` (rate 0.85) point at it, but nothing plays those plans.
3. Imported by `tools/import-sibling-assets.mjs:167`; recorded in `public/assets/IMPORTED.json:183-194` (a placeholder from sproto-duel).

### 4b. Planned `mus_*` / `amb_*` ids already in the code

| id | Brief (`expansionBriefs.ts`) | Placeholder (`expansionAssets.ts`) | Intended use |
|---|---|---|---|
| `mus_dream` | "the music in dreams" (:16) | ambience bed `meadow` (:151) | dream layer loop |
| `mus_pacha` | "Pacha's theme" (:170) | bed `orchard` (:322) | Pacha explore |
| `mus_pacha_combat` | "Pacha's theme, its fight version" (:171) | musicBattle ×0.92 (:323) | Pacha combat / Wardens |
| `mus_unsung` | "the final boss" (:172) | musicBattle ×0.85 (:324) | The Unsung fight |
| `mus_old_song` | "the old song itself (the epilogue, sung)" (:173) | sfx `spellLearned` 0.7 (:325) | epilogue (sung) |
| `amb_pacha` | "wind chimes, soft hum, distant bells" (:174) | bed `hill` (:326) | Pacha bed |
| `amb_crowd_market` / `_temple` / `_camp` | busy market / quiet temple / camp at night (:220-222) | beds `village` / `orchard` / `quarry` (:368-370) | Bellmere market, Maple temple, Mistwatch |

### 4c. Recommended minimal music set (follows spec §5 states and §6 file names)

Every loop needs tempo metadata (bpm, beats per bar 4, loop length) so transitions quantise to the bar.

| Id | State | Used for | Mood / instrumentation | BPM |
|---|---|---|---|---|
| `mus_title` | menu | title, pause (ducked/low-passed), PvP lobby | Warm main theme ("Sprout" motif), acoustic guitar, flute, strings | 80 |
| `mus_explore_valley` | explore | Sproutvale, Willowrun (and as the fallback anywhere) | Pastoral folk, light percussion | 88 |
| `mus_town_bellmere` | explore (town) | Bellmere (and other settlements) | Lute/fiddle/accordion, bustling | 96 |
| `mus_explore_maple` | explore | the Maple Terraces | Koto/shakuhachi/handpan, calm | 72 |
| `mus_explore_highlands` | explore | the Frostspine, the Veilfalls | Cold, wide pads, sparse piano, high choir | 64 |
| `mus_cave` | explore (dungeon) | the Rootdeep, all ten L01-L10 dungeons | Low pulse, mallets, drips in the rhythm | 70 |
| `mus_dream` (planned) | explore (dream) | the dream layer, the Echo Pit | Music box/celesta, reversed swells | 66 |
| `mus_pacha` (planned) | explore | Pacha | Mystical, chimes + choir + harp | 76 |
| `mus_combat` | combat | camps, elites, waves, dungeon rooms, the Edge Warden | Driving percussion + ostinato strings; works as a layer over explore | 132 |
| `mus_pacha_combat` (planned) | combat | Pacha creatures and hunts | Pacha theme in a fight arrangement | 128 |
| `mus_boss_beast` + `_p2` | boss_p1 / boss_p2 | Scrapjaw, Burrowmother, Blue Monster, Sproto Beast (Gatekeeper as a mini-boss) | Industrial-tribal drums, brass stabs, metal hits | 138 → 146 |
| `mus_boss_drake` + `_p2` | boss_p1 / boss_p2 | Skyfire Drake (both sites) | Soaring strings, choir, timpani | 148 → 156 |
| `mus_boss_tyrant` + `_p2` | boss_p1 / boss_p2 | Mega Tinubu, Bitcoin Obama & Midget, Broccoli Head, Glowie (meme rivals from Duel/Shooter) | Trap/hybrid orchestral, brass, 808, comic edge | 145 → 152 |
| `mus_boss_arcane` + `_p2` | boss_p1 / boss_p2 | Hex Sahil, Pacha Wardens (needs a BossDef or an elite trigger), Great Fadeling | Dark ritual choir, gongs, pulsing synth | 120 → 128 |
| `mus_unsung` (planned) + `mus_unsung_p2` | boss_p1 / boss_p2 | The Unsung (final) | Full orchestra + choir quoting the Pacha theme; the p2 uses the old song's melody | 100 → 120 (or half-time feel) |
| `mus_old_song` (planned) | stinger/epilogue | ending | Sung version of the main theme | 72 |
| Stingers | victory/defeat etc. | `stg_boss_intro_<family>` (2-3 s), `stg_victory_boss` (4-6 s), `stg_defeat` (3 s, "You wilted"), `stg_level_up` (2 s), `stg_quest_complete` (2 s), `stg_secret_found` (1.5 s), `stg_region_discover` (3 s), `stg_act_end` / `stg_chapter_end` (6-8 s), `stg_dream_enter` / `stg_dream_wake` (2 s), `stg_shrine_rest` (3 s), `stg_dungeon_clear` (4 s), `stg_edge_warning` (2 s) | in the key of the current track if possible | match track |

Minimum viable cut (if credits are tight): `mus_title`, `mus_explore_valley`, `mus_town_bellmere`, `mus_cave`, `mus_dream`, `mus_combat`, `mus_boss_beast(+_p2)`, `mus_boss_tyrant(+_p2)`, `mus_unsung(+_p2)` plus 6 stingers (boss intro, victory, defeat, level up, quest complete, secret). Drake/arcane can borrow beast/tyrant with different stingers; Maple/highlands/Pacha can borrow valley/dream until made.

### 4d. Mapping the boss phases to spec §5
Bosses have 3 phases; spec has `boss_p1`/`boss_p2`. Suggested: phase 1 = base theme; phase 2 (`bossPhase` phase=2, the first roar + rocks) = riser + hit, still the base theme with a +percussion layer or filter opening; phase 3 (enrage, `bossSpeed` ×1.2-1.25) = crossfade to `_p2` (the "enrage / final phase"). `bossIntro` → `boss_intro` (dip −18 dB, intro sting, deep impact, theme on the downbeat, inside `introTicks` 80-200 ticks = 1.3-3.3 s). `bossDefeated` → final-blow silence 150-300 ms, death SFX, `stg_victory_boss`. Low health (<25%): music low-pass ~1.2 kHz + heartbeat (no low-health hook exists today; read player `vitals.hp/hpMax` in `Polish.frame`).

Combat (non-boss) trigger: no "in combat" signal exists. Derive it in `Polish.frame` from enemy brains (`brain.state === 'engage'` with `brain.target === player`, `src/sim/entity.ts:537-542`) within ~30 m, with a hold time (~6 s) so music does not flap. Elites with `placeholder.boss: true` or the Pacha Warden/Unsung ids should use a boss family theme even without a BossDef.

## 5. Gaps worth flagging to the implementer
1. The final boss (the Unsung) and the four Pacha Wardens have no BossDef: no boss bar, no intro, no music. Spec boss flow needs either a BossDef or an "elite boss" trigger in the presentation layer (presentation only; sim untouched).
2. The Rootdeep and Pacha play Sproutvale beds (birds and river in a cave) because of the `audio/zones.ts` fall-through.
3. Dungeons, the yard and the wave sandbox always play the `meadow` bed; dungeon "bosses" are generic placeholder enemies with no boss audio.
4. The PvP arena is completely silent.
5. The `mus_*`/`amb_*` expansion ids are declared but never played: wire `expansionSoundPlan` music/ambience plans into MusicDirector/Ambience or retire them in favour of the new manifest.
6. `beanstalkReveal` and `react` cues and the `dreamStart`/`dreamEnd`/`portalTravel`/`dungeonCleared`/end-card beats have no sound.
7. There is no day/night or weather; author day beds only. The one "night" look is the yard's sky.
