# Sproto Open World: sound-event audit (immersion pass)

Repo: `Sproto-Open-World/.claude/worktrees/audio-immersive-sound-db1b17` (read-only audit, 2026-12-14).
Legend: **GOOD** = EXISTS-GOOD (fitting sound), **WEAK** = EXISTS-WEAK (stand-in: one of the ~32 shipped
fighter/shooter one-shots pitched, or a tiny synth blip), **SILENT** = nothing plays.

## 0. How sound works today (read this first)

| Piece | Where | Notes |
|---|---|---|
| One-shot player | `src/audio/AudioManager.ts:5-43` (SOUNDS table), `play()` :58 | Howler, **2D only, no positional/spatial audio, no distance falloff, no buses besides master/sfx**. 32 ids, all imported from sibling games (`public/assets/audio/*.webm/.m4a`, 66 files incl. `musicBattle`). Every gameplay sound reuses these, re-pitched. |
| Sim → sound (main) | `App.present` `src/app/App.ts:1745-1930`, `presentSpell` :1939-2048, `presentRpg` :2055-2195, `presentHit` :2197-2219, `presentBoss` :1370-1425, gun events :1704-1740 | |
| Sim → sound (2nd layer) | `src/audio/eventSounds.ts:12-127`, called for *every* event by `Polish.event` `src/app/Polish.ts:122-123` | Runs **in addition** to App.present → several events double-play (see §1.9). |
| Powers (C3 spells) | `src/app/powerFeedback.ts:17-92` | |
| Gun synth | `src/audio/gunSfx.ts` (Web Audio oscillators/noise) | `playGrappleSfx` :165 and `playExplosionSfx` :173 are **never called**. |
| Ambience beds + footsteps | `src/audio/Ambience.ts` (pure Web Audio synth: wind/water noise, drone, chirps) | 7 zone beds; zone from `src/audio/zones.ts:15-31`. |
| Music | `src/audio/MusicDirector.ts` | **Only boss-fight music** (`musicBattle` loop, rate +4%/phase). No title, exploration, town, dungeon, dream, victory music. |
| Expansion (Pacha) sound ids | `src/content/expansionAssets.ts:148-385`, `src/audio/expansionSounds.ts` | ~45 `sfx_*/mus_*/amb_*/vo_*` ids registered with placeholders; **only `sfx_spell_*` is ever triggered** (`Polish.ts:151`). `sfx_sleep/wake`, `sfx_thunder`, `sfx_rain`, `sfx_bell_true`, `sfx_dreamgate`, `sfx_singing_ice`, `sfx_animal_*` (11), `amb_crowd_*` (3), `mus_pacha*`, `mus_dream`, `vo_grand_wizard`, `sfx_song_fragment_1..6`, `sfx_fiddle_busk` are dead ids. |
| Settings | `src/ui/settingsRows.ts:83-86`, `src/ui/settings.ts:20-33` | Master, Music, Effects (sfx), Ambience. No UI or Voice slider. Footsteps ride the Effects slider (`Ambience.setVolumes`). |

The sim's `SimEvent` union is `src/sim/events.ts:16-164`. Movement-tech events (dash/slide/grapple/double-jump) are
**not** SimEvents: `stepMovementTech` returns them (`src/sim/systems/movementTech.ts:359-549`) and
`SimWorld.ts:1186-1215` drops them, so the presentation never sees them.

---

## 1. Player

### 1.1 Classes (`src/content/classes.ts:46-58`)
| Class | Weapon | Start | Identity sounds today |
|---|---|---|---|
| Wizard Sproto (`wizard`) | staff melee + spells | `staff_sproto` | shared whooshes/clang |
| Soldier Sproto (`soldier`) | guns (+ staff-shaped sidearm melee) | `gun_mg` | gun synth |
| Pepe Warrior (`pepe_warrior`) | staff | `staff_sproto` | same as Wizard |
| Pepe (`pepe`) | guns | `gun_mg` | same as Soldier |
No per-class voice (efforts, hurt, death), no per-class footwear/cloth foley. Class signature skills (`progression.ts:152-170` Arcane Surge / Tactical Handling / Trickster Tempo) have no sound of their own.

### 1.2 Melee moves (`src/content/combat.ts:67-83`; clip timing `src/content/generated/playerMoveTiming.ts`)
`swing` fires on the clip's `activeStart` tick (`src/sim/combat/playerCombat.ts:180-181`); `hit` via `presentHit` (`App.ts:2219`).
| Move | Clip / active ticks | Swing (App.ts:1763-1766) | Hit (App.ts:2219) | Status |
|---|---|---|---|---|
| light1 / light2 / light3 / light4 | attack_light_1 8-16, _2 7-14, _3 18-24 | `rugWhoosh` ±6% | `clash` (metal clang) | WEAK: staff is wood; clang for flesh; one whoosh for every combo step |
| heavy / comboHeavy (mv≥2) | attack_heavy charge 18-29, active 31-38 | `carpetWhoosh` | `pillarHit` (heavy) | WEAK |
| heavy **charging / fully charged** | `a.charging`/`a.charged` (playerCombat.ts:179) | — | — | SILENT (no charge-up, no "charged" ping, sunder shockwave silent) |
| riposte / guardCounter / counterLight / counterHeavy | crit:true | whoosh | + eventSounds crit `shieldPerfect 1.5` (eventSounds.ts:22) | WEAK |
| breakCrit / backstab strike | `hit.strike` | — | `bossSlam`+`stunHit` / `pillarHit`+`stunHit` (eventSounds.ts:15-23) | WEAK but punchy |
| rollAttack, sprintLight, sprintHeavy | | whoosh | clang/heavy | WEAK |
| plunge (`plunge.ts:37`) | | `carpetWhoosh` | land `bossSlam 1.15` (App.ts:1921-1928) | WEAK |
| Resist / weak / crit hit variants | rate 0.7 / 1.12 / 1.2 (App.ts:2218) | | pitch only | WEAK |
| Hit on player (`hurt`) | | | `hurt` (App.ts:2219) | GOOD-ish (single file, no variation, no voice) |
| Out of reach ("Too far", App.ts:1824) | | | | SILENT |

### 1.3 Defense & mobility
| Moment | Event / hook | Sound today | Status |
|---|---|---|---|
| Roll / backstep | `dodge` (playerCombat.ts:497) → App.ts:1821 | `dodge` ±5% | GOOD (no cloth/ground scuff, same for backstep) |
| Perfect dodge | `dodgePerfect` App.ts:1814 | `shieldUp 1.35` | WEAK |
| Guard raise | block action (no event) | — | SILENT |
| Block hit / guard break | `block` App.ts:1778 | `shieldBlock` / +`clash 0.6` | GOOD / WEAK |
| Parry (melee / projectile) | `parry` App.ts:1796 | `shieldPerfect`+`clash 1.9` | GOOD |
| No stamina | `noStamina` App.ts:1832 | `noMana 1.2` | WEAK |
| Stagger (player / enemy) | `stagger` eventSounds.ts:35 + App.ts:1838 | `stunHit` (+`pillarHit 0.6` enemy) | WEAK |
| Jump | `jump` (locomotion.ts:117) eventSounds.ts:26 | `dodge 1.35 @0.35` | WEAK |
| Land | `land` eventSounds.ts:29 (fallSpeed>2.5) | `pillarHit 1.5` scaled | WEAK (no soft landing, no surface) |
| Dash / slide / slide-hop / double-jump / grapple fire-attach-miss-release | movementTech.ts:359-549 (dropped at SimWorld.ts:1186) | — | SILENT (grapple synth exists unused, gunSfx.ts:165) |
| Lock-on / release | `lock` App.ts:1914, eventSounds.ts:46 | `lockBeep` / `lockBeep 0.7` | GOOD |
| Death (player) | `death` eventSounds.ts:49 | `defeat` + death screen | WEAK (no body fall, no voice) |
| Respawn / wake at shrine | `respawn` eventSounds.ts:53 | `bossRise 1.25` | WEAK |
| Riding: mount / dismount | `mount` App.ts:1751 | `rugWhoosh 0.8` (start/dismount); seated/off silent | WEAK |
| Riding: call the bull (whistle) | `mountCall` App.ts:2092 | feed text only | SILENT |
| Riding: gallop/trot hooves, bull breath/moo | MountView gait (MountView.ts:43-63) | — | SILENT |
| Riding: flight takeoff / landed / dropped | `mountFlight` (riding.ts:270-330) | — (landed also emits `land` → pillarHit) | SILENT |
| Jetpack thrust / hover / ignite / empty | `loco.jet` → JetpackModel (PlayerView.ts:456-459) | — | SILENT |
| Jetpack part installed | `jetPart` | — | SILENT |
| Swim / climb / glide | do not exist in sim | n/a | n/a |
| Footsteps (local player only) | `Polish.footsteps` Polish.ts:213-227 | synth noise tick (Ambience.ts:184-199) | WEAK (see §2) |

### 1.4 Spells (`src/content/spells.ts:121-136`, `packs/c3.ts:11-24`, `packs/pacha/spells.ts:19-54`)
Generic for all: `castStart` (non-woven) `shieldUp 0.85` (eventSounds.ts:32), woven `shieldUp 1.7` (App.ts:1944), `noMana` → `noMana` (App.ts:1968), `cooldown` → `uiHover 0.7` (App.ts:1975), `interrupt` → `clash 1.35` (App.ts:2020).
| Spell | Element | Cast (App.ts:1961-1966) | Travel / effect | Impact | Status |
|---|---|---|---|---|---|
| Arcane Bolt `bolt` | arcane | `boltCast` | projectile: silent loop | `boltHit` | WEAK |
| Charged Bolt (bolt held) | arcane | `boltCharge` → `shieldUp 1.1+frac` (App.ts:1953) | | | WEAK |
| Blast `blast` | fire | `boltCast 0.62` | orb flight silent | `explode` → `blastExplode` (App.ts:1982) + burn status `fireBurn` | GOOD impact / WEAK cast |
| Frost Nova `frostNova` | ice | **silent at cast** | `nova` → `shieldPerfect 0.6`+`shieldBlock 1.5` (App.ts:1992) | `frozen` `shieldBlock 0.55`, thaw shatter silent | WEAK |
| Chain Zap `chainZap` | lightning | silent at cast | `zap` → `boltHit 1.5`+`boltCast 1.9` (App.ts:2002) | | WEAK |
| Mirror Ward `mirrorWard` | — | silent | `power ward` `shieldUp 1.3`; reflect `shieldPerfect 1.2`; block `shieldBlock 1.3` (powerFeedback.ts:20-34) | | WEAK |
| Static Snare `staticSnare` | lightning | `boltCast 1.45` | `snareRoot` `boltHit 1.6`+`stunCharge 1.7` | | WEAK |
| Seeker Swarm `seekerSwarm` | — | silent | `swarm` `shieldUp 1.75` | swarm hits soft | WEAK |
| Bramble Wall `brambleWall` | nature | silent | `wall` `pillarHit 0.7`+`rugWhoosh`; stun `bossSlam`; end `rugWhoosh 0.5` | | WEAK |
| Vine Pull `vinePull` | nature | silent | `vine` `rugWhoosh 1.45`+`boltHit 0.75` | | WEAK |
| Healing Bloom `healingBloom` | — | silent | `bloom` `shieldPerfect 1.5` | | WEAK |
| Ember Breath `emberBreath` | fire | silent | `emberStart` `blastExplode 1.5`; `emberPulse` `carpetWhoosh 0.7` per pulse (no flame loop) | | WEAK |
| Sprout Surge `sproutSurge` | nature | `surgeReady` `shieldPerfect 1.35` | `surge` `blastExplode 0.7`+`bossSlam 1.25` | | WEAK |
| Ice Lance `iceLance` (Pacha) | ice | silent | `spellFx` → `sfx_spell_ice_lance` = `boltCast 1.2` (Polish.ts:151, expansionAssets.ts:313-327) | | WEAK |
| Emberfall | fire | silent | `fireBurn 0.9` | | WEAK |
| Thunderclap | lightning | silent | `blastExplode 1.3` | | WEAK |
| Moonstep | arcane (blink) | silent | `dodge 1.4`; `blink` `shieldUp 1.6` (App.ts:2031) | | WEAK |
| Petal Ward | arcane | silent | `shieldUp 1.1` | | WEAK |
| Arcane Orb | arcane | silent | `boltCast 0.7` | | WEAK |
| Mote Familiar | arcane | silent | `uiHover 1.6` | | WEAK (a UI tick for a creature) |
| Starfall | arcane | silent | `blastExplode 0.8` | | WEAK |
| Spell learned / attuned / equipped | `spellLearned` eventSounds.ts:65 / `spellAttuned` / `spellEquipped` App.ts:2168 | `spellLearned` / — / `uiClick 1.1` | GOOD / SILENT / WEAK |
Statuses (eventSounds.ts:38-42): burn `fireBurn` GOOD-ish; chill `shieldBlock 1.7` WEAK; shock `stunHit 1.4` WEAK; `statusEnd` SILENT; `cleanse` `shieldUp 1.5` WEAK. No per-element impact layer (fire whump, ice crackle, electric snap) on spell hits: all spell hits share `boltHit` (App.ts:2219).

### 1.5 Guns (`classes.ts:116-156`, `src/audio/gunSfx.ts:86-128`, App.ts:1704-1740)
All 9 types have a synthesized shot (oscillator+noise, ~0.05-0.45 s). Hit → `playHitmarkerSfx`/`playCritSfx` **plus** `presentHit` plays `clash` (sword clang) per bullet (move `gun_shot`, SimWorld.ts:1432).
| Type | Shot | Status | Gun-specific gaps |
|---|---|---|---|
| mg | noise 2600 + 220 Hz | WEAK (thin "pew") | no tail, no mechanical action |
| handgun | WEAK | | |
| machinepistol | WEAK | | |
| shotgun | WEAK | | no pump/rack |
| sniper | WEAK | | no bolt cycle, no long tail/echo |
| bazooka | WEAK | | no rocket flight loop; boom via `explode` → `blastExplode` (OK) |
| raygun | WEAK (zappy, fits) | | |
| bigbullets | WEAK | | |
| duckgun | WEAK (quack-ish) | | |
Reload start/end (`playReloadSfx`, two blips) WEAK; dry fire WEAK; ADS in/out SILENT; weapon swap / draw / holster SILENT (no event); bullet impacts on terrain/props SILENT; shell casings SILENT; bullet whiz-by from enemy shooters SILENT; ricochet SILENT; gun element procs (Burn/Shock/Chill, `gun_shock_chain` SimWorld.ts:1454) only status sounds.

### 1.6 Consumables
| Moment | Event | Sound | Status |
|---|---|---|---|
| Drink Sprout Tonic | `drink` eventSounds.ts:74 + App.ts:2102 | `lifePackPickup` + `shieldUp 0.7` (double) | WEAK (no gulp/cork) |
| Out of tonic charges | `refused` | `noMana 1.1` | WEAK |
| Totem placed / relic or totem equipped | `totemPlaced` / `relicEquipped` / `totemEquipped` | — | SILENT |
| Equip staff/robe/charm | `equip` eventSounds.ts:62 | `shieldUp 1.25` | WEAK |

### 1.7 Interactions
| Moment | Event | Sound | Status |
|---|---|---|---|
| Shrine activate / sit | `interact kind:shrine` eventSounds.ts:88 | `shieldUp 0.6` | WEAK |
| Shrine rest (heal, save) | `shrineRest` App.ts:2137 | `shieldPerfect 0.8` | WEAK |
| Dream start / end (sleep at shrine) | `dreamStart`/`dreamEnd` App.ts:2117-2136 | — (`sfx_sleep`/`sfx_wake` unused) | SILENT |
| Chest open | `interact kind:chest` App.ts:2108 | `shieldBlock 0.6` | WEAK (no creak, no lid, no loot jingle) |
| Object: lever, beacon, tome, bell, storm stone, Ley stone… (`objects.ts:36-46` + packs) | `interact kind:object` eventSounds.ts:90 | `uiClick 0.7` | WEAK (a menu click for pulling a lever / ringing a bell / lighting a beacon) |
| Quarry gate opens | `gateOpened` App.ts:1410 | `bossSlam 1.3` | WEAK |
| Portal / hidden entrance travel | `portalTravel` | — | SILENT |
| Fast travel (shrine, Brick Phone) | `travel` App.ts:1887 | — | SILENT |
| NPC talk start | `talk` eventSounds.ts:77 | `uiHover 0.9` | WEAK |
| Dialogue line advance / end | MenuNav confirm / `dialogueEnd` eventSounds.ts:80 | `uiClick` / `uiClick 0.85` | WEAK (no voice blips/grunts per NPC) |
| NPC passing bark bubble | `npcBark` (ui/barkBubble.ts:17) | — | SILENT |
| Boss / elite bark toast | `bark` App.ts:2114 | — | SILENT |
| Shop buy | `bought` App.ts:2088 | `uiClick 0.8` | WEAK (no coin) |
| Shop sell / not enough Sprouts | (no sell event) / `refused` | — / `noMana 1.1` | SILENT / WEAK |
| Crafting | none in game | n/a | n/a |

### 1.8 Pickups & progression
| Moment | Event | Sound | Status |
|---|---|---|---|
| Sprouts (coins) from ground | `pickup kind:sprouts` App.ts:2105 | `uiHover 1.5` | WEAK |
| Heart (life) | `pickup kind:heart` | `uiHover 0.8` | WEAK (`lifePackPickup` exists, unused here) |
| Item pickup | `pickup kind:item` + `itemGained` eventSounds.ts:59 | `uiHover 1.5` + `ticketPickup` | WEAK |
| Keepsake relic/totem (epic) | `itemGained.keepsake` App.ts:2072 | + `victory 0.55` if epic | WEAK |
| Currency from chest/reward | `currency` App.ts:2081 | — | SILENT |
| XP gain | `xp` App.ts:2062 | — | SILENT |
| Level up | `levelUp` eventSounds.ts:56 + App.ts:2065 | `roundWin` + `shieldPerfect 1.3` (double) | WEAK |
| Skill points / skill spent / reset | `skillPoints` eventSounds.ts:71 / `skillSpent` App.ts:2168 | `ultReady 1.2` / `uiClick 1.1` | WEAK |
| Perk unlocked (banner) | `perk` eventSounds.ts:68 | `ultReady` | WEAK |
| Magic Mastery rank | `masteryRank` | — | SILENT |
| Quest started / step / progress / complete | App.ts:2144-2163, eventSounds.ts:83 | `shieldUp 1.1` / `uiClick 1.3` / `uiHover 1.3` / `shieldPerfect 1.1` | WEAK (no fanfare sting) |
| Wave / wave clear (training yard) | App.ts:2035-2046 | `shieldUp 0.8` / `shieldPerfect 1.2` | WEAK |
| Dungeon checkpoint / lockdown / room cleared / dungeon cleared | dungeon events App.ts:1690-1700 | toast only | SILENT |
| God mode toggle | `godMode` | toast only | SILENT (fine) |

### 1.9 Double-plays (two stand-ins stacked, App + eventSounds)
levelUp (roundWin+shieldPerfect), drink (lifePackPickup+shieldUp), enemy death (pillarHit 0.75 App.ts:1858 + pillarCrumble eventSounds.ts:51), enemy stagger (stunHit+pillarHit), bossIntro (bossRoar+bossSlam), bossPhase (bossRise+bossSlam), bossDefeated (victory+bossSlam), bossSummon (bossRoar only, App toast), gun hit (hitmarker synth + `clash`), pickup item (uiHover+ticketPickup). A new manifest should give each moment exactly one owner.

---

## 2. Animation-synced moments
| Moment | Today | Where the render knows the phase (hook to use) |
|---|---|---|
| Footsteps | **Distance-based, not animation**: `Polish.footsteps` (Polish.ts:213-227) adds `speed/1.9 m` per frame, fires at ≥1 stride; min speed 1.2 m/s; silenced during any combat action but cast; volume 1 sprint / 0.75 run. Surface is per **zone** not per material (`ZONE_SURFACE` zones.ts:10-12: grass/dirt/stone only, no wood/water/snow/sand). Synth: a 0.07-0.11 s low-passed noise blip (Ambience.ts:184-199). Local player only; no NPC/enemy/crowd/animal steps. **Riding:** rider's `loco.speed` is the bull's (locomotion.ts:178-186) and `grounded` is true, so human footsteps tick at up to ~9/s while galloping (bug). | `Animator.locomotion` (src/render/anim/Animator.ts:141-158) picks `run`/`run_back`/`strafe_l/r`/`idle`/`jump` with `timeScale = speed/RUN_CLIP_SPEED`; the mixer action's `time/duration` gives the stride phase → foot-contact markers per clip (left/right). PlayerView calls it per frame. |
| Swing whoosh vs hit | `swing` emitted on `activeStart` (playerCombat.ts:180) → whoosh starts on the same tick the hitbox opens, so whoosh and impact overlap; enemy `swing` at `a.t === windup` (brain.ts:306). | `PLAYER_MOVE_TIMING` (generated/playerMoveTiming.ts): start whoosh ~3-5 ticks before `activeStart` (e.g. light1 tick 4-5, heavy at `chargeEnd` 29). PlayerView scrubs clips from `a.clipT` (PlayerView.ts:543-547), so render could fire at exact clip ticks. |
| Heavy charge-up | SILENT | `attack_heavy` `chargeStart 18`→`chargeEnd 29`; `a.charging/a.charged` (playerCombat.ts:179-184) → rising charge loop + "charged" ping. |
| Cast wind-up | one `shieldUp 0.85` blip on `castStart` | `castStart.release` gives wind-up ticks; `castPose` (PlayerView.ts:87-92) + `CAST_PEAKS` (render/anim/castTiming.ts:11-14: cast 0.45, cast_big 0.62) → a wind-up swell sized to `release`, release crack at peak. |
| Block raise | SILENT | `block` clip `raised: 7` (playerMoveTiming.ts) → cloth/staff-raise foley. |
| Roll | `dodge` at start | `ROLL.ticks` / `BACKSTEP.ticks` scrub (PlayerView.ts:549-552) → ground-contact thump mid-roll, separate backstep scuff. |
| Hit reaction / flinch | `hurt` | `player.flinch` (Polish.ts:127), `guardRecoil`, `reel` (Polish.ts:136) → vocal grunt layers. |
| Jump / landing | dodge blip / pillarHit if fast | `jump` clip once (Animator.ts:142-145); `land.fallSpeed` → light/medium/heavy landing + surface. |
| Plunge | swing + bossSlam | `plunge.landT` (PlayerView.ts:554-561) → fall whistle loop until land. |
| Death | `defeat` sting | `dead` scrub of `defeat` clip (PlayerView.ts:576) → body-fall thud at clip contact; enemy dissolve `BodyGlow`/`fx/dissolve.ts` → ash-burn whoosh. |
| Mount gallop | SILENT | `MountView` gaits idle/walk/run/gallop with clip `follow_walk/follow_run/gallop` and rate (MountView.ts:43-63) → hoofbeat pattern per gait from clip phase; snort on stop; wing beats in flight (`mountFlight`). |
| Jetpack | SILENT | `JetpackModel.update(…, 'thrust'|'hover'|null)` (JetpackModel.ts:261-292, PlayerView.ts:459) → ignition, thrust loop, hover pulse loop, sputter when fuel<10%, shutoff. |
| Gun reload | 2 synth blips | `reloadTicks`/`dual_reload*` clips (PlayerView.ts:400-402) → mag out / mag in / slide by clip phase. |
| Enemy telegraph | only unblockable (`stunCharge`, App.ts:1844) and charge/dive/burrow (`stunCharge 0.8`, App.ts:1414-1418); Rivet gunner `whine` cue | `EnemyView.telegraph(move, unblockable, ticks)` (EnemyViews.ts:19, 144, 274) + `telegraph.ticks` → per-kind wind-up vocal/foley sized to the wind-up. |
| Enemy footsteps / wings / slithers | SILENT | Enemy views' locomotion; `PlaceholderMonsterView` shapes (biped/quadruped/floater/serpent/blob/swarmMote/crystal/rootedPlant). |

---

## 3. Enemies and creatures
Shared behaviour for every enemy today: swing `rugWhoosh 0.86` (0.72 for `brute` model) or `bossSlam` if unblockable (App.ts:1767-1772); ranged `fire` → `boltCast 1.6` (0.85 if arcane) (App.ts:1846-1851); hit taken `clash`/`pillarHit`/`boltHit`; stagger `stunHit 0.8`+`pillarHit 0.6`; death `pillarHit 0.75`+`pillarCrumble`. **No enemy has a vocal (idle, alert/aggro, attack shout, pain, death).** There is no aggro event (brain.ts:488 `b.state='engage'` emits nothing). Enemy `spawn` silent. All sounds are non-positional and full volume across the map.

### 3.1 Base & shooter roster (`src/content/enemies.ts`, `shooterEnemies.ts`, `packs/duelBosses.ts`)
| id (model) | Moves (proj / unbl / charge) | Specific sound today | Vocal identity needed |
|---|---|---|---|
| dummy_passive / dummy_straw / dummy_swing / dummy_shooter (dummy) | swing, coin(proj) | generic | wood/straw thunk, burlap; coin ting |
| brute, rd_brute, bramble_colossus (brute) | punch, kick, slam(unbl) / haymaker, root_slam | lower whoosh 0.72 | big troll grunts, root creak |
| grunt, grunt_orchard, grunt_vet, rd_grunt, rootdeep_digger, bramble_thrall, duel_midget (grunt) | swipe, leap | generic | sprout goblin chatter/squeal |
| slinger, rd_slinger, big_coin (slinger/big_coin) | coinBurst(proj), coinBomb | `coinRing` cue on hit `shieldPerfect 2.1` (projectiles.ts:102; eventSounds.ts:110), bell cue for adds | jingling coin creature, cash-register voice |
| wisp, wisp_seeded, rd_wisp (wisp) | homingHex(proj), curseCircle | generic | ghostly whisper, hex hum loop |
| gatekeeper, hollow_giant, deep_warden (gatekeeper) | smash, string1-3, ground_wave(unbl) / ground_stomp | generic | stone golem groan, grinding |
| rivet_gunner, shooter_bot (robot_shooter) | rivet_burst/suppressing_burst(proj), charged/overcharge shot | `whine` cue rising `stunCharge` (encounters.ts:212) | robot servo, beeps, rivet gun |
| lens_warden, laser_bot (robot_laser) | beam_sweep(proj), lens_flare / laser_sweep, thermal_focus | generic `boltCast` | laser hum loop, lens charge |
| midget_swarmer, flying_midget (midget_stage3) | frenzy_slash, swarm_lunge / air_pellet_burst, dive_bomb | generic | high-pitched shriek, propeller buzz (flyer) |
| bitcoin_obama, big_bitcoin_obama (obama_stage3/big_coin) | coin bursts, airdrop, shield_bash, bullion_slam(unbl) | generic | (parody) speech-like barks, coin |
| mega_tinubu (BOSS) | cleave, missile_salvo, caldera_rush(charge), inferno_stomp(unbl, burn), roar | bossRoar intro | huge roar, missile whistle, lava |
| hex_sahil (BOSS) | hex_volley, void_sigil_storm(unbl), arcane_nova(unbl), roar | | sorcerer chant |
| duel_obama (BOSS) | coin_burst, phone_swat, green_candles, shill_calls, pump_and_dump, liquidation, roar | | |
| broccoli_head (BOSS), floret_sprout | vape_bolt, stalk_whip, floret_mortar, hotbox(unbl), big_exhale / sprout_spit, mortar | | vegetable squelch, vape hiss/exhale |
| glowie (BOSS), glowie_agent (agent_*) | sidearm, baton, drone_strike(unbl), burst_fire, flashbang(unbl), full_auto | | agent radio chatter, flashbang ring |
| blue_monster (BOSS, gatekeeper) | smash/string, wave(unbl), spit, rush(charge), roar | | monster roar, spit |
| sproto_beast (BOSS, brute) | punch/kick/boot, slam(unbl, burn), missiles, rush(charge), roar | | beast roar |
| scrapjaw (BOSS) | bite, smash×3, slam(unbl, burn), charge×3, scrap_throw, roar | bossRoar/bossRise/bossSlam, `bossImpact` pillarHit, `rockLand` pillarHit | metal jaw clank, scrap rattle |
| burrowmother (BOSS) | smash, slam, charge, burrow_sink/rise(unbl), spit_volley, roar | `roar` cue (encounters.ts:203), burrow `stunCharge` | burrowing earth rumble loop, insect screech |
| skyfire_drake (BOSS) | volley/lance/barrage(proj), dive×3(unbl), roar | flyover cry `bossSlam 0.5` (App.ts:1352); `crack` cue on reflected hit | dragon roar, wing beats, fire breath |
| Edge Warden (`systems/edgeWarden.ts`) | appear/strike/burn/leave | `roar` cue; strike `bossRise 0.8`; burn `bossRoar 1.5` | otherworldly drone |

### 3.2 Expansion creatures (`packs/dreamersPath, bellmere, willowrun, maple, frostspine, pacha/creatures`; all `model:'placeholder'` + shape)
All use the generic set above; none has any specific sound.
| Shape | Creatures (moves) | Vocal identity needed |
|---|---|---|
| floater | fadeling (touch), great_fadeling (grasp, fog, motes), pilfer_jay / jay_matriarch (peck, swoop, rake, dive), hush_queen (wing_beat, hush_wave unbl), lantern_moth, wick_eater (swallow, gloom), stone_koi (beam, ripple), rime_hawk (dive charge), whisper_wraith (song, wail), choir_wraith (voice_fan/ring/chase), cinderling (dart, burst), frostmoth (dust), static_kite (dive, spark), glass_moth, page_wraith, unwritten, unsung (element_wave, shadow_hands, moon_tears) | jay caws/squawks; moth wing flutter; wraith choir/wail (sung attacks need pitched vocals); koi bubbles; hawk screech; ember crackle; paper rustle (page/unwritten) |
| biped | cobblewalker (slam, shove), old_mortar (haymaker, wall_slam), scarecrow_husk / hollow_scarecrow (claw, straw_flail, lightning_line, bolt_fall), bamboo_stalker / shadow_in_bamboo (lunge, vanish_lunge, cross_slash), thistle_imp (blink_stab), nightmare_sprout, thrice_burnt (flame_wave) | stone grind; straw rustle + crow; bamboo clack, ninja hiss; imp giggle; burning man roar |
| quadruped | blight_beetle (nip, rot_patch), spark_hare / hare_king (shock_ring, call_lightning), shrine_lion (swipe, pounce, stomp), snowburrow (claw, burst), kiln_toad (tongue, belly_flop), stormherd / spark_of_the_herd (charge, mane_bolts) | beetle click; hare squeak + static; stone lion roar; toad croak/gulp; thunder-horse whinny |
| serpent | canal_lurker (bite, tail_sweep), bog_sleeper (grab, lunge) | water slosh, hiss |
| blob | sleepwalker_grub, mudback / old_mudgut (mud_spit, roll, crush), puffcap / nightcap (puff, spore_cloud, yawn unbl), inkling, ink_tyrant (ink_spit) | squelch, mud gloop, spore puff, sleepy yawn, ink splat |
| swarmMote | hush_moth (flutter), mote (poke) | buzzing swarm loop |
| crystal | glacier_shell, old_hoarfrost (shards), old_winterbloom (ring_freeze, petals), conductor_totem (zap), sigil_construct_* ×5, rank_construct_3..10 | ice crackle/chime; crystal hum; electric totem buzz; construct chime per element |
| rootedPlant | ashbloom (seed, seed_bomb) | pod pop |

### 3.3 Ambient wildlife (render only, all SILENT)
`src/world/AmbientLife.ts` insects (orchard-butterfly, veilfall-dragonfly, rootdeep-firefly, frostspine-moth) and birds `BirdFlight.ts:1-3` (frostspine-ptarmigan, willowrun-kingfisher, veilfalls-heron, thornwood-owl, bellmere-swift); `animalShapes.ts` (hen, pigeon, koi, bat); life pack habitats `packs/life.ts:239-297`: rabbit, bee, cow, crow, frog, cat, gull, canal_fish, sheep, duck, deer, jump_fish, egret, squirrel, goat, marmot, snow_hare, eagle, otter, salmon, glow_snail. The registered `sfx_animal_*` (cluck, moo, bleat, quack, caw, croak, marmot_whistle, eagle_cry, gull, bats, splash) are never played. The bed's random "birds/crickets/owl/hawk" chirps are unrelated to the visible animals. The Pepe Bull (mount) has no voice.

### 3.4 Crowds (`src/content/world/crowds.ts:30-56`, `src/world/AmbientCrowd.ts`) — all SILENT
Sproutvale green villagers/children, field hands (hoe), Bellmere market shoppers (browse) & plaza, Miss Quill's class, keep guards, Willowrun field hands, Maple monks (sweep), pilgrims, Frostspine porters, Tarnhollow fire-warmers, Mistwatch resters + cook, Rootdeep resters. `amb_crowd_market/temple/camp` registered, unused. Tasks hoe/sweep/carry are natural foley loops.

---

## 4. UI and menus (`src/ui/*`; no file in `src/ui` imports audio — all UI sound is `MenuNav` callbacks wired at App.ts:437-442)
| Moment | Where | Sound | Status |
|---|---|---|---|
| Focus move (list/grid/tab/slider adjust) | `MenuNav.move/move2d/tab/adjust` (MenuNav.ts:231-280) → `onMove` | `uiHover` | WEAK (tab switch, slider tick and cursor move all identical) |
| Confirm | `MenuNav.confirm` :283 | `uiClick` + rumble | GOOD |
| Back | `MenuNav.back` :290 | `uiClick 0.8` | WEAK |
| Error / refused / can't afford | `refused` App.ts:2096 | `noMana 1.1` | WEAK (no dedicated UI error) |
| Title screen (`ui/menus.ts:84-190`: Continue/New/Play/Settings/Return to Hub; class picker :191) | | nav sounds only; **no title music, no ambience at title** (`Polish.mix` sets bed 0 when not playing, Polish.ts:233) | SILENT |
| Start game / class chosen | | uiClick | WEAK |
| Pause open / close (`App.pause` :858, `resume` :875) | | — (only music/bed duck) | SILENT |
| Game menu tabs Powers/Skills/Gear/Relics/Quests/Map/Settings (`menuTabs.ts:7-15`, `gameMenu.ts`) | | uiHover on switch | WEAK; Map open/zoom/pin SILENT |
| Shop screen (`rpgMenus.ts:241`) | | nav; buy `uiClick 0.8` | WEAK |
| Dialogue box (`rpgMenus` dialogue) | | `talk` uiHover, advance uiClick | WEAK |
| Shrine menu (Rest / Skills / Attune / Travel) (`rpgMenus.ts:282-283`) | | nav | WEAK |
| Brick Phone (`rpgMenus.ts:309-340`, `phone.css`) | `phoneOpen` event | — no ring/keypad beeps/dial tone | SILENT |
| Spell wheel (`ui/SpellWheel.ts`) | | — | SILENT |
| Toasts / feed lines (`ui/notices.ts:59`, `Hud.toast` :433) | | — | SILENT |
| Banners: Level up, New quest, Quest complete, Perk, Wave (`hud.waveBanner`) | | via the event sound | WEAK |
| Boss HP bar intro card (`BossHud.intro`) / end card | | bossSlam / — | WEAK / SILENT |
| Death screen / Rest screen (`ScreenFades`) | | `defeat` / shieldPerfect | WEAK |
| Settings sliders | Master, Music, Effects, Ambience | slider tick = uiHover; no preview sound per bus | WEAK |
| Loading veil (`ui/loadingVeil.ts`) | | — | SILENT (fine) |
| Hub feedback window (N twice) | keyboard only by owner's rule | — | leave |

---

## 5. World emitters, weather and clock
**There is no positional audio at all.** Ambience is a zone bed (Ambience.ts:22-30) chosen by `zoneAt` (zones.ts:15-31) every 0.5 s.

### 5.1 Zone mapping problems
| Region (`content/world/regions.ts:44-52`) | Bed used | Problem |
|---|---|---|
| Sproutvale | village/orchard/meadow/hill/millrun/thornwood/quarry | OK as a base |
| Bellmere (town) | `village` (wind+birds) | no town bustle, bell tower, canal |
| Maple Terraces (zen) | `orchard` | no temple bells, koi pond water, bamboo creak |
| Willowrun (river) | `millrun` (water 0.085) | OK-ish, no mill wheel |
| Frostspine (mountains) | `quarry` (stone, pebbles, drone) | no snow wind/howl, no crunchy snow steps |
| Veilfalls (waterfalls) | `millrun` | a waterfall region with a faint trickle |
| **Rootdeep (cave, x≈4096-4608)** | falls through to `millrun`/`quarry` (zones.ts:24-27) | **birds and wind in a cave**; needs cave drip/reverb bed |
| **Pacha (x≈5120-5888)** | falls through to `millrun`/`quarry` | `amb_pacha`, `mus_pacha` registered but unused |
| Dungeons / training yard / PvP (non-streamed) | always `meadow` (Polish.ts:208) | crickets in dungeons |

### 5.2 Positional emitters that should exist (all SILENT; counts are occurrences in `world-src/*/placements.json`, approximate)
| Emitter | Prop / placement | Suggested loop |
|---|---|---|
| Mill wheel + mill | `river_mill_wheel` (~2), `river_mill` (~3); mill lever sets `mill.running` (objects.ts:38) | wheel churn + water slap; only when running |
| Waterfalls | `wf_fall_tall` (~5), `wf_fall_mid` (~3), `wf_cascade_steps` (~3), `wf_mist` (~16) | roaring fall, distance-attenuated |
| River foam / rapids | `river_foam_ring` (~22), Water.ts rivers | babbling water near the river surface |
| Fountains | `fountain` (~6, town + sproutvale) | splash loop |
| Wells | `well` (~14) | faint drip/echo |
| Koi pond | `zen_koi` (~9) | gentle water, koi plips |
| Fires: Tarnhollow fires, Mistwatch cook fire (crowds.ts:49-54), watchtower beacon (lit), `frost_beacon` (~3), `pacha_ember_vent` (~10), `bld_signal_fire` | campfire crackle loop; vent hiss |
| Lanterns / lamps | `lantern_post`, `town_lamp`, `zen_lantern`, `rootdeep_lantern_pods` | very soft flame/buzz (low priority) |
| Bells / clock | `town_clock_tower` (~3), Great Bell objects (`packs/bellmere.ts:148-150`), `sfx_bell_true` unused | hourly chime, strike on interact |
| Shrines (~50, `packs/shrines.ts`) | shrine hum loop near; the `hum`/`chord` cues exist only for the sanctuary trial (encounters.ts:247) | ethereal hum + activation chord |
| Industrial | `skyline_crane`, `underworks_hoist`, `quarry_ore_sorter`, `orchard_cider_press` | creaks, chains, clatter |
| Pacha magic props | `pacha_floating_tomes` (~8), `pacha_frozen_pool` (~8), `pacha_storm_rock` (~8), `bld_singing_ice` (`sfx_singing_ice` unused), Dreamgate (`sfx_dreamgate` unused) | page flutter, ice sing, static crackle |
| Rootdeep | `rootdeep_bubble_gills` (~4), glowstone, chandelier fungus | bubbling, cave drip |
| Market | `market_stall` (~22), Bellmere market crowd | crowd murmur bed (`amb_crowd_market`) |
| Temple | `zen_temple`, monks sweeping | `amb_crowd_temple`, broom swish |
| Beanstalk reveal (`cue beanstalkReveal`, App.ts:1789) | camera swing only | magical growth swell — SILENT |
| Tinubu seal drop (`sealDrop` cue) | `ticketPickup 0.8` | WEAK |
| Tremor cue (sanctuary) | `pillarHit 0.45` | WEAK |

### 5.3 Weather and time of day
- **No day-night clock** anywhere (`grep dayNight|timeOfDay|weather` → nothing). Daylight sky is fixed (Renderer.ts:22-26, 125-127); the training yard has a fixed night sky.
- **Weather:** one storm state: `renderer.setStorm(drake.baited && !drake.dead)` (App.ts:1103, Renderer.ts:181-186) dims the light. **No rain or thunder sound**; `sfx_thunder` / `sfx_rain` and `vfx_storm` (expansionAssets.ts:212-214) are unused. Willowrun's "storm" questline (`willow_storm_stone`, packs/willowrun.ts:198) also silent.
- Dream state (lucidity grade, Renderer.ts:200) has no bed or music (`mus_dream` unused).

---

## 6. Top 40 missing/weak sounds that hurt immersion most (priority order)
1. **Exploration music per region** (Sproutvale, Bellmere, Maple, Willowrun, Frostspine, Veilfalls, Rootdeep, Pacha) — today total silence outside bosses.
2. **Title screen music + ambience** (first impression is silent).
3. **Melee hit impacts for a wooden staff on flesh/creature** (replace the metal `clash` for every light hit; 3-4 variants, light/heavy/crit/resist).
4. **Staff swing whooshes in variants per combo step** (light1/2/3, heavy, sprint, roll attack), timed a few ticks before `activeStart`.
5. **Enemy vocal sets for the common foes**: sprout grunt (goblin chatter: attack/pain/death), brute (troll), wisp (ghost), slinger/Big Coin (coin creature).
6. **Enemy death sounds per family** (replace `pillarHit`+`pillarCrumble` stone crumble) + dissolve/ash whoosh.
7. **Footsteps by animation contact and real surface** (grass, dirt, stone, wood bridge, snow, shallow water, cave), with sprint/walk variants; fix human steps while riding.
8. **Bull mount hooves per gait** (walk/trot/gallop) + snort/moo + call whistle (`mountCall`).
9. **Positional waterfall / river / mill wheel emitters** (Veilfalls, Willowrun, Sproutvale mill).
10. **Cave ambience bed for the Rootdeep** (drips, low wind, reverb) instead of birds.
11. **Spell cast wind-ups and releases per element** (arcane, fire, ice, lightning, nature) sized to `castStart.release`; Frost Nova / Chain Zap / most C3+Pacha spells have no cast sound.
12. **Per-element spell impacts** (fire whump, ice crackle/shatter, electric snap, nature thorns) instead of one `boltHit`.
13. **Gun shots with body** (layered recorded-style shots per 9 types, with tail), replacing thin synth; keep raygun/duckgun character.
14. **Bullet impacts on enemies** (flesh/thud, not sword clang) and on terrain (dirt/stone puffs).
15. **Enemy attack telegraph vocals/wind-ups** for normal (blockable) attacks — currently only unblockables have a cue.
16. **Boss identities**: Scrapjaw (metal jaw/scrap), Burrowmother (burrow rumble loop, screech), Skyfire Drake (roar, wing beats, fireball whoosh, dive scream) — beyond the shared `bossRoar`.
17. **Player hurt vocals and death vocal/body fall** (per class: Wizard/Soldier/Pepe).
18. **Chest open** (wood creak + lid + loot jingle).
19. **Shrine hum loop + activation chord + rest/heal swell**, fast-travel whoosh, sleep/wake (dream) stings.
20. **Sprout (coin) pickup jingle** and **heart pickup** (use a heal chime, not `uiHover`).
21. **Quest started / quest complete / level-up stings** (short musical fanfares; one per moment, no double-play).
22. **Ambient animal calls tied to visible animals** (cow, sheep, hen, duck, crow, frog, gull, goat, marmot, eagle, owl, heron) — the ids already exist.
23. **Bellmere town bed + market crowd murmur + clock tower bell**.
24. **Jetpack ignition, thrust loop, hover pulse, low-fuel sputter**.
25. **Dash / slide / double-jump / grapple** (fire, zip, attach, miss) — events exist in movementTech, unplumbed.
26. **Heavy-attack charge-up loop + fully-charged ping + sunder shockwave**.
27. **Guard raise** foley and a distinct **perfect-dodge** "time slow" whoosh.
28. **Lever / beacon / tome / bell / stone interactions** with their own foley (pull, ignite, page turn, bell strike) instead of `uiClick`.
29. **Frostspine snow wind bed** + crunchy snow steps + Tarnhollow campfire crackle.
30. **Maple Terraces temple bed** (wind chimes, distant temple bell, koi pond, monks sweeping).
31. **Drake storm rain + thunder** (and Willowrun storm stone), using the existing storm flag.
32. **Robot enemies** (Rivet Gunner, Lens Warden, Laser/Shooter Bot): servo steps, beeps, laser hum, charge whine.
33. **Expansion creature families** (moths/wraith choir/scarecrow/hares/toads/mudback/spores/ink) — at least one vocal per shape family.
34. **Drinking a tonic** (cork + gulp + heal shimmer).
35. **Gun reload foley per type** (mag out/in, shotgun shell, bolt cycle) by reload clip phase; weapon swap/draw/holster; ADS cloth.
36. **Pause / menu open & close whoosh, tab switch, slider tick, error buzz** as distinct UI sounds; **Brick Phone** ring/keypad.
37. **Shop buy coin clink** and dialogue open/advance per-NPC voice blips (and `npcBark` murmurs).
38. **Pacha region bed + Pacha theme** (`amb_pacha`, `mus_pacha`, `mus_pacha_combat`), Dreamgate and singing ice.
39. **Enemy aggro/alert bark** (needs a sim event on idle→engage, brain.ts:488) so the player hears a camp notice them.
40. **Landing by height/surface** (soft step, medium thump, heavy impact) and a proper **jump** effort instead of the pitched `dodge`.

Cross-cutting fixes the manifest/engine should carry: positional (panned + attenuated) playback for world/enemy sounds; a UI bus and a voice bus; one owner per event (kill the §1.9 doubles); `maxInstances` for per-bullet sounds (MG `clash` spam).
