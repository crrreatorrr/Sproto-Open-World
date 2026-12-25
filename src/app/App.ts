import * as THREE from 'three';
import { AssetLoader } from '../assets/AssetLoader';
import { MODELS, STAFF_BOOT_LOD, type ModelKey } from '../assets/manifest';
import { AudioManager } from '../audio/AudioManager';
import { zoneAt } from '../audio/zones';
import { CAM, CameraRig, landingJolt, playCameraMode, type CameraOccluder } from '../camera/CameraRig';
import { classOf, type ClassId } from '../content/classes';
import { isJetpack, ITEMS } from '../content/items';
import { keepsake, keepsakeIcon } from '../content/relics';
import { affixName } from '../content/packs/c4';
import { isRootdeep } from '../content/packs/rootdeep';
import { SKYFIRE_END_CARD } from '../content/packs/c6';
import { BOSS_BARKS } from '../content/story';
import { POWER } from '../content/packs/c3';
import { PERKS, SKILLS, classPerkDef, classSpellCost, type PerkId, type SkillId } from '../content/progression';
import { spellCostMult } from '../content/pachaTraits';
import { QUESTS, type QuestOffer } from '../content/quests';
import { DUNGEON_SITE, SANDBOX } from '../content/sandbox';
import { SPELLS, WOVEN, type SpellId } from '../content/spells';
import { MOUNT } from '../content/mounts';
import { DT, PLAYER_BODY } from '../content/tuning';
import { worldLevel } from '../content/world/level';
import { overworldBounds } from '../content/world/regions';
import { WORLD_CONTENT } from '../content/world/worldContent';
import { inExpansionRegion, isExpansionRegistered } from '../content/expansionState';
import { CELL_SIZE } from '../content/world/format';
import type { Overlay } from '../debug/Overlay';
import { QA_LOG_ENABLED, qaLog } from '../debug/qaLog';
import type { FeedbackHost, FeedbackSnapshot } from '../hub/feedback';
import { signInFailedText, type SignInFailure } from '../hub/signInFailed';
import type { HubLink } from '../hub/link';
import { GAMEPAD, GUN_KEYS, GUN_PAD, KEYS, PAD, SPELL_WHEEL_PAD, THROW_PAD } from '../input/bindings';
import { NO_THROW, readThrow, throwOnPad } from '../input/throwing';
import { freshDigitChord, godChordPressed } from '../input/godChord';
import { CommandBuilder } from '../input/CommandBuilder';
import { applyControlPrefs, loadControlPrefs, muteKeyPressed, retiredBindings, retiredNote, saveControlPrefs, type RetiredBinding } from '../input/controlPrefs';
import { padGlyph } from '../input/Gamepad';
import { deviceLabel, keyLabel, promptLabel } from '../input/glyphs';
import { aimAssist, assistTargetsFromView } from '../input/aimAssist';
import { Input } from '../input/Input';
import { CAMERA_KICK, HIT_FEEL, RUMBLE, TRAUMA, hitTier, kickScale } from '../render/fx/feedback';
import { GunFx } from '../render/fx/GunFx';
import { HitFx, type SparkStyle } from '../render/fx/HitFx';
import { isSoftPowerHit, powerSpark } from '../render/fx/powerSpark';
import { deviceQuality } from '../render/autoQuality';
import type { PortraitStudio } from '../render/PortraitStudio';
import { smallTextures } from '../render/quality';
import { Renderer } from '../render/Renderer';
import { ResolutionGovernor } from '../render/resolutionGovernor';
import { warmModel } from '../render/warm';
import { UploadBudget } from '../world/UploadBudget';
import { dryFeet, wading } from '../world/water/wading';
import { getDungeon, getDungeonById } from '../content/dungeons/catalog';
import { dungeonFoe } from '../content/dungeons/foes';
import { ENEMIES } from '../content/enemies';
import type { DungeonId } from '../content/dungeons/types';
import type { DungeonView } from '../render/dungeon/DungeonView';
import { loadLateViews } from '../render/views/lateViewModels';
import { PlayerView } from '../render/views/PlayerView';
import { Viewmodel } from '../render/views/Viewmodel';
import { WorldViews, enemyDef } from '../render/views/WorldViews';
import { newerSave, readDiskSave, writeDiskSave } from '../save/DiskSave';
import { dungeonReturnSave, overworldUrl } from '../save/dungeonReturn';
import { deviceStaysOnce } from '../save/deviceNote';
import { bindExitSave } from '../save/exitSave';
import { saveSummary } from '../save/keptCopies';
import { holdForHubVisit, loadSave, saveSlot, writeSave } from '../save/slot';
import { SyncNotices } from '../save/syncNotice';
import { loadNotice } from '../save/SaveStore';
import type { SaveFile } from '../save/schema';
import { BTN, type UiAction } from '../sim/commands';
import type { Entity, EntityId } from '../sim/entity';
import type { SimEvent } from '../sim/events';
import { initPhysics } from '../sim/physics/PhysicsWorld';
import { FountainGate, enterBlue, returnFromBlue, atBlueExit } from '../sim/infiniteBlue';
import type { createInfiniteBlue } from '../render/InfiniteBlue';
import { SimWorld } from '../sim/SimWorld';
import type { ReadonlySimView } from '../sim/view';
import { BossHud, INTRO_SEC } from '../ui/BossHud';
import { DamageNumbers, type NumberStyle, type Projector } from '../ui/DamageNumbers';
import { MOMENT_SEC } from '../ui/notices';
import { OutOfReach } from '../ui/outOfReach';
import { GameMenuShell } from '../ui/gameMenuShell';
import type { MenuTab } from '../ui/menuTabs';
import { Hud, spellSlotGlyph, type HudCombat, type HudStatus } from '../ui/Hud';
import { MenuNav, type Screen } from '../ui/MenuNav';
import { Menus } from '../ui/menus';
import { loadingVeilText } from '../ui/loadingVeil';
import { Panels } from '../ui/panels';
import { Tutorial, counterPrompt } from '../ui/tutorial';
import { Reveals, affinityToast } from '../ui/Reveals';
import { RpgHud, type HudRpgState } from '../ui/RpgHud';
import { RpgMenus, menuStepSound } from '../ui/rpgMenus';
import { compassOffset, dreamDetour, gallopLabel, gunBlockHint, headingTo, interactLabel, leadLine, relicHint, trackedQuest } from '../ui/rpgText';
import { BarkBubbles } from '../ui/barkBubble';
import type { TouchControls } from '../ui/touch/TouchControls';
import { TOUCH_LOOK_GAIN } from '../input/touch/TouchInput';
import { loadSettings, motionScale, saveSettings, type Settings } from '../ui/settings';
import { GUNS, gunDef, isDualWieldGun, gunRange, hasInfiniteReserve, zoomLevelsOf, type FixedGunDef } from '../content/guns';
import { SpellWheel } from '../ui/SpellWheel';
import { SurgeMeter } from '../ui/SurgeMeter';
import { WeaponBarHud, type WeaponSlotView } from '../ui/WeaponBarHud';
import { FixedLoop } from './loop';
import { Polish } from './Polish';
import { powerFeedback } from './powerFeedback';
import { noteFailure, promptFeedback } from './earlyErrors';
import type { Others } from '../net/presence/others';
import type { Greeting } from './greeting';
import type { HubItemsFeature } from './hubItems';
import type { PartyFeature } from './party';
import { lazyImport } from './lazyImport';
import { WorldSession } from './WorldSession';
import { expansionNeedsReload, loadExpansion, loadExpansionContent } from './expansion';
import { joinExpansion as keepJoining } from './expansionJoin';
import { saveNeedsExpansion } from '../save/expansionHold';
import { migrate } from '../save/migrations';

export type AppState = 'title' | 'loading' | 'playing' | 'paused' | 'error';

/** What the hub feedback window froze, so closing it puts back exactly that (src/hub/feedback.ts). */
interface FeedbackHold {
  state: AppState;
  /** Play had the mouse when the screenshot was taken (the SDK releases it right after). */
  locked: boolean;
}

const LOCAL_PLAYER = 0;
/** The model's barrel tip is used for a shot's flash and tracer when it is this near the sim's barrel point (m). */
const MUZZLE_TRUST = 0.35;
/**
 * A shot's kick on the view: the most it may climb (rad), how fast it settles (rad/s, plus a share
 * of what is left per second), the share of that while the trigger is held, and how long a hit
 * marker shows (s).
 */
const RECOIL = { maxRad: (25 * Math.PI) / 180, settleRad: (9 * Math.PI) / 180, settleShare: 4, heldShare: 0.3, markerSec: 0.18 } as const;
/** How long a lost WebGL context may take to come back before we offer a reload (plan §2.9). */
const CONTEXT_RESTORE_TIMEOUT_MS = 10_000;
/** The enemy bar stays on the enemy you hit last for this long (ms) when nothing is locked. */
const ENEMY_BAR_MS = 6000;
/** The expansion's regions hold their ground until its packs are in (WorldSession.attach). */
const expansionCell = (cx: number, cz: number): boolean => inExpansionRegion((cx + 0.5) * CELL_SIZE, (cz + 0.5) * CELL_SIZE);
/** Combat sounds, loaded when play starts so the first hit isn't the one that waits on a file. */
const COMBAT_SOUNDS = [
  'clash', 'hurt', 'dodge', 'shieldBlock', 'shieldPerfect', 'shieldUp', 'rugWhoosh', 'carpetWhoosh', 'pillarHit', 'lockBeep', 'stunCharge', 'bossSlam',
  'boltCast', 'boltHit', 'blastExplode', 'noMana',
] as const;
/** Calm seconds before the boot staff sharpens into its full model. */
const STAFF_SHARPEN_SEC = 10;
const PARAMS = new URLSearchParams(location.search);
/** `?sandbox=1`: the M1b wave runner (plan §9 M1b), on the flat yard level. */
const WAVE_SANDBOX = PARAMS.get('sandbox') === '1';
/** `?dungeon=L01`..`L10`: boot directly into an instanced Campaign Dungeon. */
const DUNGEON_ID: DungeonId | null = getDungeonById(PARAMS.get('dungeon') ?? '')?.id ?? null;
/** `&shrine=<id>` with `?dungeon=`: start beside that shrine of the dungeon (god mode's phone sends you here). */
const DUNGEON_SHRINE = PARAMS.get('shrine') ?? undefined;
/**
 * Which level Play starts: Sproutvale, the streamed world (M2), by default; `?yard=1` keeps the M1
 * training yard, `?sandbox=1` the wave runner, and `?dungeon=L01..L10` an instanced Campaign Dungeon.
 */
export type GameMode = 'world' | 'yard' | 'waves' | 'dungeon';
const MODE: GameMode = DUNGEON_ID ? 'dungeon' : WAVE_SANDBOX ? 'waves' : PARAMS.get('yard') === '1' ? 'yard' : 'world';
/** The modes that play the saved character: the overworld, and a dungeon entered from it (QA OW-001). */
const SAVED_MODE = MODE === 'world' || MODE === 'dungeon';
/**
 * God mode (testing: can't die, every item, travel anywhere). The menu offers it in dev and QA
 * builds; `?god=1` offers it in any build and turns it on at the start of play.
 */
const GOD_URL = PARAMS.get('god') === '1';
const GOD_ALLOWED = import.meta.env.DEV || import.meta.env.VITE_QA === '1' || GOD_URL;
/** Blast shakes the camera less the further it is from you (m at which it stops). */
const BLAST_SHAKE_RANGE = 16;
/**
 * Local save mode (src/save/DiskSave.ts): on a dev server the save is also kept in one file on disk
 * (`~/.sproto-open-world/save.json`), so every port and worktree shares the same progress.
 * `?localsave=0` turns it off; automated browsers (the e2e runs) never touch the file.
 */
const LOCAL_SAVE = import.meta.env.DEV && PARAMS.get('localsave') !== '0' && !navigator.webdriver;
/** Said before a dungeon is left by a menu: only a clear is written, on purpose (`leaveDungeon`; QA APP-18). */
const LEAVE_RUN = 'Leaving now ends this dungeon run: what you earned since the portal is not kept. Only a clear is saved.';
/** How long Continue waits for the account's cloud save before it plays the copy it has. */
const CONTINUE_CLOUD_MS = 2500;
/** Autosave every 5 minutes of play when out of combat (plan §2.8), on top of the event saves. */
const AUTOSAVE_SEC = 300;

/**
 * The game shell: app state machine, the fixed-step loop, and the wiring between devices, sim,
 * renderer, camera and UI. The sim only ever receives commands from here.
 */
export class App {
  state: AppState = 'title';
  readonly input: Input;
  readonly assets = new AssetLoader();
  readonly renderer: Renderer;
  /** GPU uploads spread over frames: world cells, prop models and every character model share it. */
  readonly uploads = new UploadBudget();
  private readonly resolution = new ResolutionGovernor();
  /** The dialogue panel's render-to-texture speaker portraits: loaded once play has started (a line shows without one until then). */
  private portraits: PortraitStudio | null = null;
  private portraitLoad: Promise<void> | null = null;
  readonly rig: CameraRig;
  readonly nav: MenuNav;
  readonly menus: Menus;
  readonly panels: Panels;
  readonly hud: Hud;
  readonly surgeMeter: SurgeMeter;
  readonly spellWheel: SpellWheel;
  /** The buttons and stick on the screen: fetched once a finger is in use (ui/touch). */
  private touchControls: TouchControls | null = null;
  private touchLoad: Promise<void> | null = null;
  /** The interact button does something now (rpgFrame): someone in reach, or the saddle to get off. */
  private canInteract = false;
  /** The debug overlay (backquote) and its frame-data lines (debug/frameData.ts): dev and QA builds only. */
  private overlay: Overlay | null = null;
  private frameData: typeof import('../debug/frameData') | null = null;
  readonly audio = new AudioManager();
  readonly loop = new FixedLoop();
  readonly commands: CommandBuilder;
  readonly world: WorldViews;
  readonly fx = new HitFx();
  /** Tracers, muzzle flashes and the raygun's beam. */
  readonly gunFx = new GunFx();
  private readonly muzzleTmp = new THREE.Vector3();
  /** The view's climb from recent shots, still to settle back (rad). */
  private recoilPitch = 0;
  /** Hit and weak-spot markers on the crosshair, fading (0..1). */
  private gunHitFlash = 0;
  private gunCritFlash = 0;
  readonly numbers: DamageNumbers;
  /** Weakness and resistance reveals and their toasts: remembered for the session (plan §4.6). */
  readonly reveals = new Reveals();
  /** Impact and status visuals, music and beds, hit reactions, the death and rest screens (M6). */
  readonly polish: Polish;
  sim: SimWorld | null = null;
  private fountainGate = new FountainGate();
  private enteringBlue = false;
  private blue: { home: SimWorld; room: Awaited<ReturnType<typeof createInfiniteBlue>>; seconds: number } | null = null;
  player: PlayerView | null = null;
  /** The local player's entity id. */
  private playerId: EntityId | null = null;
  private lastHitEnemy: EntityId | null = null;
  private lastHitAt = 0;
  private readonly screenFlash: HTMLElement;
  /** QA: hits counted so far, and the attack whose first pose was logged. */
  private hitCount = 0;
  private posedAction: object | null = null;
  private castPosed: object | null = null;
  private readonly lockPos = new THREE.Vector3();
  /** The resident's bark on screen (Pacha L1). */
  private readonly barks = new BarkBubbles();
  private readonly v3 = new THREE.Vector3();
  private settings: Settings;
  private lastTime = 0;
  private simMs = 0;
  private orbit = 0;
  private clipIndex = 0;
  private clipName = '';
  private contextTimer = 0;
  private readonly target = new THREE.Vector3();
  /** Pointer lock was released by us (pausing): don't treat it as the player leaving. */
  private releasingLock = false;
  readonly mode: GameMode = MODE;
  /** The streamed world (world mode only). */
  readonly stream: WorldSession | null;
  /** Seconds the camera still stands aside for a throw. */
  private asideFor = 0;
  /** The player is held behind the loading veil until their cells have colliders (plan §3.2). */
  private groundWait = false;
  /** Saved keys that stopped working because the browser uses them: said once, in play. */
  private retiredKeys: RetiredBinding[] = [];
  /** The lost-context error panel's id while it is up (Panels.hideError). */
  private contextError = 0;
  /** QA teleport waiting for the target cell's heights, to set the player down on the ground. */
  private pendingDrop: { x: number; z: number } | null = null;
  private frameCount = 0;
  /** The hub feedback window (N twice, keyboard only) has started loading, after the boot path. */
  private feedbackLoad: Promise<boolean> | null = null;
  /** startLateLoads has run. */
  private lateLoads = false;
  /** This page's hub visit, settling (src/hub/link.ts). */
  private hubLoad: Promise<HubLink | null> | null = null;
  /** The visit once its module loaded: the chip shows it (before that, only the save slot's state). */
  private hubLink: HubLink | null = null;
  /** The account's items from every game, once the hub has said that it has them (./hubItems.ts). */
  private hubItems: HubItemsFeature | null = null;
  /** The account's party, where it goes and whether it plays here too (./party.ts). */
  private party: PartyFeature | null = null;
  /** The other players near you (src/net/presence), once play has begun in a visit to a hub that has them. */
  private others: Others | null = null;
  /** What greets them, for the player who signed in last: the wave, "… waves at you", the list of who was near. */
  private greeting: Greeting | null = null;
  /** `soon` once startLateLoads has come to them, `failed` until the player changes a setting. */
  private othersLoad: 'later' | 'soon' | 'loading' | 'failed' = 'later';
  /** Toasts a cloud save the hub refused for good, once per refusal (QA OW-025). */
  private readonly syncNotices = new SyncNotices();
  /** What the title has to tell about the account (`tellHub`), until a session starts. */
  private hubNews: string[] = [];
  /** The hub's own code did not load on a page that began with a sign-in. */
  private hubFailed: SignInFailure | null = null;
  /** The "played on another device" choice's panel id while it is up (QA OW-ON-001). */
  private conflictPanel = 0;
  /** "Load the newer save" is tearing the stale session down: nothing of it is saved or asked again. */
  private droppingSession = false;
  /** What the save question interrupted (Return to Hub, a portal, Quit): gone on with once it is answered. */
  private afterConflict: { keep: () => void; load?: () => void } | null = null;
  /** Menu sounds read off the menus each frame (§3.12): the Map tab's opening, a dialogue line typing out. */
  private mapShown = false;
  private blipIn = 0;
  /** Set while the feedback window holds the game: nothing ticks and the pad is ignored. */
  private feedbackHold: FeedbackHold | null = null;
  /** The feedback window's breadcrumbs: every sim event after its tick. */
  private simEventHook: ((e: SimEvent, me: EntityId | null) => void) | null = null;
  /** The RPG HUD layer and menus (plan §5; world mode). */
  readonly rpgHud: RpgHud;
  /** The boss bar, its intro card and the end card (M5). */
  readonly bossHud: BossHud;
  readonly weaponBar: WeaponBarHud;
  readonly viewmodel: Viewmodel;
  private dungeonView: DungeonView | null = null;
  /** The last quest is done: the end card shows once any open menu has closed. */
  private endCardPending = false;
  /** Seconds left of a phase change's pull-back (the phase camera moment). */
  private bossMoment = 0;
  readonly rpgMenus: RpgMenus;
  private readonly tutorial = new Tutorial();
  /** The one tabbed menu (C1): Powers, Skills, Gear, Quests, Settings (world mode). Its code loads once play has started. */
  readonly gameMenu: GameMenuShell;
  /** Where "Find a quest" is leading the player, until they take that quest. */
  private questLead: QuestOffer | null = null;
  /** The "a gun can't block" toast has been shown this session (QA QST-10). */
  private gunBlockSaid = false;
  /** "Too far": the player's hits from past an enemy's leash, which do nothing (QA NEW-1). */
  private readonly outOfReach = new OutOfReach();
  /** The save found at boot (or on returning to the title): Continue loads it. */
  private bootSave: SaveFile | null = null;
  /** On the way back to the overworld page from a dungeon: leave once. */
  private leavingDungeon = false;
  /** An event asked for a save; written once after this frame's ticks. */
  private saveWanted = false;
  private silentWellSave = false;
  /** Seconds of play since the last save (the 5-minute autosave). */
  private sinceSave = 0;
  /** Saves written this session (QA). */
  private saves = 0;
  /** Local save mode is on: off once the endpoint is missing or its file is from a newer build. */
  private diskSave = LOCAL_SAVE;
  /** The title's disk save check; Continue and New game wait for it. */
  private diskReady: Promise<void> = Promise.resolve();
  /** Disk writes, one after another so the last save is the one that lands. */
  private diskWrites: Promise<void> = Promise.resolve();
  private diskWriteWarned = false;
  /** God mode goes on at the start of each session (the URL asked, or it was on last session). */
  private godWanted = GOD_URL;
  /** Two quick 9s toggle testing God Mode through the same command as the Settings switch. */
  private readonly godChord = freshDigitChord();
  /** God mode was on at some point this session: nothing is saved until the next one, so the real save is kept. */
  private godUsed = false;
  /** God mode goes on with the first tick the player isn't held behind the veil (held ticks drop input). */
  private godPending = false;
  /** This frame's Start press closed the tabbed menu: it doesn't also pause. */
  private startUsed = false;
  /** Which way the left stick was pushed on the error panel: one push moves the focus once. */
  private panelStick = 0;
  /** The staff model shown on the player, to swap it when the equipment changes. */
  private staffShown = '';
  /** The full model to swap in for the small boot staff, once things have been calm for a while. */
  private staffToSharpen: ModelKey | null = null;
  private staffCalmSec = 0;

  constructor(host: HTMLElement, private readonly physicsReady: Promise<void>) {
    const canvas = document.createElement('canvas');
    canvas.className = 'game-canvas';
    host.appendChild(canvas);
    this.input = new Input(canvas);
    this.renderer = new Renderer(canvas, this.assets);
    // No model reaches a view before its textures are up and its shaders are compiled.
    this.assets.warm = (scene, body) => warmModel(scene, this.uploads, this.renderer, body);
    this.world = new WorldViews(this.assets, this.fx);
    this.renderer.scene.add(this.world.root, this.fx.root, this.gunFx.root);
    this.rig = new CameraRig(this.renderer.camera);
    // A dungeon's walls are walls: the camera never waits outside one for it to pass (CAM-03).
    this.rig.indoors = MODE === 'dungeon';
    this.viewmodel = new Viewmodel(this.renderer.camera, this.assets);
    this.commands = new CommandBuilder(this.input);
    this.settings = loadSettings();
    this.retiredKeys = retiredBindings();
    const prefs = loadControlPrefs();
    applyControlPrefs(prefs);

    const ui = document.createElement('div');
    ui.className = 'ui';
    host.appendChild(ui);
    this.numbers = new DamageNumbers(ui);
    this.hud = new Hud(ui, () => this.pause());
    this.surgeMeter = new SurgeMeter(this.hud.root);
    this.spellWheel = new SpellWheel(this.hud.root, (a) => this.sendUi(a));
    this.rpgHud = new RpgHud(this.hud.root);
    // A Campaign Dungeon has shrines to rest at too: it shows the level, tonics and the interact prompt.
    this.rpgHud.enabled = MODE === 'world' || MODE === 'dungeon';
    this.bossHud = new BossHud(this.hud.root, ui);
    this.bossHud.onContinue = () => this.resume();
    this.weaponBar = new WeaponBarHud(this.hud.root);
    this.screenFlash = document.createElement('div');
    this.screenFlash.className = 'screen-flash';
    ui.appendChild(this.screenFlash);
    // Before the menus: the death and rest screens sit under them.
    this.polish = new Polish({ host: ui, audio: this.audio, fx: this.fx, world: this.world, renderer: this.renderer, ground: (x, z) => this.stream?.heightAt(x, z) ?? null, streamed: MODE === 'world',
      mode: MODE === 'waves' ? 'sandbox' : MODE,
      cells: MODE === 'world' ? (cx, cz) => this.stream?.streamer?.grassSource(cx, cz)?.json ?? null : null,
    });
    this.applySettings(this.settings);
    this.pickTextures(true);
    this.nav = new MenuNav(this.input);
    this.menus = new Menus(ui, this.nav, this.input, {
      play: (cls) => {
        // No new game while a hub visit signs in: it could replace the account's save unasked (QA OW-ON-012).
        if (saveSlot.owner() === 'pending') return;
        this.audio.unlock();
        this.audio.cue('ui_class_select');
        void this.diskReady.then(() => this.play(null, cls));
      },
      continueGame: () => {
        this.audio.unlock();
        this.audio.cue('ui_title_start');
        void this.continueGame();
      },
      resume: () => this.resume(),
      audioLocked: () => this.audio.locked,
      journalAvailable: () => this.mode === 'world' || this.mode === 'dungeon',
      journal: () => {
        this.gameMenu.open('quests');
        this.nav.push(this.gameMenu.screen);
      },
      tracked: () => {
        const progress = this.sim?.playerEntity(LOCAL_PLAYER)?.progress;
        return this.questLead ? leadLine(this.questLead) : progress ? trackedQuest(progress) : null;
      },
      hubItems: () => this.hubItems?.open(),
      playersNearby: () => this.greeting?.open(),
      partyTrip: () => this.party?.open(),
      quitToTitle: () => this.quitFromMenu(),
      returnToHub: () => this.returnToHub(),
      signIn: () => this.signIn(),
      saveOwner: () => saveSlot.owner(),
      leaveWarning: () => (MODE === 'dungeon' && this.sim ? LEAVE_RUN : null),
      openPvp: () => {
        const url = new URL(window.location.href);
        url.searchParams.set('pvp', '1');
        window.location.assign(url.toString());
      },
      seesOthers: () => !!this.hubLink?.seesOthers,
      settingsChanged: (s) => {
        this.settings = s;
        this.applySettings(s);
        saveSettings(s);
        if (this.othersLoad === 'failed') this.othersLoad = 'soon';
      },
      settingsClosed: () => this.pickTextures(true),
      controlsChanged: (p) => {
        applyControlPrefs(p);
        saveControlPrefs(p);
      },
    }, this.settings, prefs);
    this.rpgMenus = new RpgMenus(ui, this.nav, {
      view: () => this.sim?.view() ?? null,
      player: () => this.sim?.playerEntity(LOCAL_PLAYER),
      choices: () => this.sim?.view().dialogueChoices(LOCAL_PLAYER) ?? [],
      send: (a) => this.sendUi(a),
      interactGlyph: () => promptLabel(this.input.pad.device, this.input.pad.style, KEYS.interact, PAD.interact),
      // From the shrine (the sim's menu, play running): the tabbed menu stacks on it, Back returns.
      openMenu: (tab) => {
        this.gameMenu.open(tab);
        this.nav.push(this.gameMenu.screen);
      },
      portrait: (npc) => {
        if (!this.portraits) this.loadPortraits();
        return this.portraits?.show(npc) ?? null;
      },
    });
    this.gameMenu = new GameMenuShell(ui, this.nav, {
      view: () => this.sim?.view() ?? null,
      player: () => this.sim?.playerEntity(LOCAL_PLAYER),
      send: (a) => this.sendUi(a),
      questOffers: () => this.sim?.view().questOffers(LOCAL_PLAYER) ?? [],
      questLead: () => this.questLead,
      setQuestLead: (lead) => {
        this.questLead = lead;
      },
      gearLocked: () => this.sim?.view().gearLocked(LOCAL_PLAYER) ?? false,
      prompt: (keys, padButtons) => promptLabel(this.input.pad.device, this.input.pad.style, keys, padButtons),
      slotGlyph: (i) => spellSlotGlyph(i, this.input.pad.device, this.input.pad.style, this.commands.gunLayout),
      wheelPrompt: () =>
        this.input.pad.device === 'gamepad'
          ? `${padGlyph((this.commands.gunLayout ? GUN_PAD.spellModifier : PAD.spellModifier)[0] ?? 'lt', this.input.pad.style)}+${padGlyph(SPELL_WHEEL_PAD, this.input.pad.style)}`
          : keyLabel(KEYS.spellWheel[0] ?? ''),
      inDungeon: () => this.mode === 'dungeon',
      godAllowed: () => GOD_ALLOWED && this.mode === 'world',
      setGod: (on) => this.setGodMode(on),
      resume: () => this.closeGameMenu(),
      quitToTitle: () => {
        if (MODE !== 'dungeon') return this.quitFromMenu();
        // This menu has no room for the pause menu's warning: it is asked instead.
        this.askLeaveRun(() => this.quitFromMenu());
      },
      openSettings: () => this.menus.openSettings(),
    });
    this.panels = new Panels(ui);
    // The feedback window's keys are its own: a letter of the note must not move the menu behind it.
    this.nav.blocked = () => this.panels.errorOpen || this.feedbackHold !== null;
    this.panels.blocked = () => this.feedbackHold !== null;
    // The debug overlay opens in dev and QA builds only: production never carries it.
    if (import.meta.env.DEV || import.meta.env.VITE_QA === '1') {
      void Promise.all([import('../debug/Overlay'), import('../debug/frameData')]).then(([o, f]) => {
        this.overlay = new o.Overlay(ui);
        this.frameData = f;
      });
    }
    // MenuNav names the kind of move (a cursor step, a tab, a slider) once it tells them apart.
    // The Brick Phone's keys and ring, and the Map tab's pins, replace the plain move and confirm.
    this.nav.onMove = (kind?: 'move' | 'tab' | 'adjust') => {
      if (kind === 'tab' || kind === 'adjust' || !this.menuCue('move')) this.audio.ui(kind ?? 'move');
    };
    this.nav.onConfirm = () => {
      if (!this.menuCue('confirm')) this.audio.ui('confirm');
      this.input.pad.rumble(GAMEPAD.rumble.uiConfirm);
    };
    this.nav.onBackSound = () => this.audio.ui('back');

    if (QA_LOG_ENABLED) this.bindQaLog();
    this.bindWindowEvents(canvas);
    window.addEventListener('resize', () => this.rpgHud.setCompassWidth(compassWidth()));
    this.rpgHud.setCompassWidth(compassWidth());
    this.stream = MODE === 'world' ? new WorldSession(this.renderer, this.assets, this.uploads, this.settings.grass) : null;
    this.stream?.setQuality(this.settings.quality);
    if (this.stream) this.stream.stage = {
      arm: (pose, yaw) => {
        this.player?.toss(pose, yaw);
        // The camera stands aside while something is aimed, and long enough to see it land.
        this.asideFor = pose === 'down' ? 0 : 1.6;
      },
      hand: (out, ahead) => this.player?.tossHand(out, ahead) ?? false,
      sound: (id, options) => void this.audio.cue(id, options),
      say: (name) => this.tellThrow(name),
      thump: (strong) => this.input.pad.rumble({ strong, weak: strong * 0.6, ms: 90 }),
    };
    if (!this.stream) {
      this.renderer.yardLook();
      this.renderer.buildLevel(DUNGEON_ID ? DUNGEON_SITE : SANDBOX);
    } else {
      // Daylight from the first frame; the manifest's own fog band replaces this when it arrives.
      this.renderer.worldLook({ fog: { near: 80, far: 180, farPlane: 450 } });
    }
    // Rapier failing to start is fatal and is said so up front, not when Play is pressed.
    physicsReady.catch((err) => {
      this.reportFailure(err);
      this.state = 'error';
      this.nav.reset(null);
      this.panels.showError(`The physics engine could not start: ${errorText(err)}`, 'Retry', () => location.reload());
    });
  }

  start(): void {
    // A portal visit (or a hub session cached in this tab): the title waits for the account's save.
    // The chip and the title follow the save slot from the first frame, not only once the hub
    // module has loaded: until then a held visit already reads "Signing in" with no Play (QA OW-ON-012).
    holdForHubVisit();
    saveSlot.subscribe(() => this.onSaveSlot());
    this.showHub();
    this.toTitle();
    void this.connectHub();
    // Warm the player model while the title is up, so Play is quick: the saved class's body for
    // Continue, else the Wizard's (the picker's first choice; another class loads when it is picked).
    void this.assets.template(classOf(this.bootSave?.player.class).model);
    // The world only needs the small starter staff here; enemies load when you get near them.
    if (MODE === 'world') void this.assets.template(STAFF_BOOT_LOD.staff_sproto ?? 'staff_sproto');
    else for (const k of ['staff_sproto', 'brute'] as const) void this.assets.template(k);
    if (WAVE_SANDBOX) for (const k of ['grunt', 'slinger', 'wisp'] as const) void this.assets.template(k);
    // The world streams in behind the title (around the player start), so Play is quick.
    this.stream?.load().catch((err: unknown) => console.warn('[world] the region manifest could not load yet', err));
    requestAnimationFrame((t) => this.frame(t));
    // The sound runtime (audio/SoundRuntime.ts, its own chunk) loads while the title shows.
    // Safari has no requestIdleCallback.
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => void this.audio.load(), { timeout: 2000 });
    else window.setTimeout(() => void this.audio.load(), 200);
    // N twice opens the hub feedback window: it and its screenshot code load once play has started
    // (startLateLoads), or when N is first pressed before that (that press only starts the load).
  }

  /**
   * Code the first second of play doesn't need loads once the player stands in the world: the tabbed
   * menu (ui/gameMenuShell.ts); the deferred world views (render/views/lateViews.ts: bosses, the
   * Edge Warden, the bull, the elite and humanoid enemies, quest objects, the powers' and statuses'
   * visuals, the dialogue portraits); the hub feedback window; and the other players, where there are
   * any (`othersFrame`). Each is also fetched when first wanted. scripts/check-budgets.mjs leaves their
   * chunks out of "critical to playable" and gives each its own row.
   */
  private startLateLoads(): void {
    if (this.lateLoads) return;
    this.lateLoads = true;
    window.setTimeout(() => {
      void this.gameMenu.preload();
      this.world.preloadLate();
      this.loadPortraits();
      void this.loadFeedback();
      this.othersLoad = 'soon';
    }, import.meta.env.DEV ? 0 : 500);
  }

  /** The dialogue portraits (render/PortraitStudio.ts). A failed fetch is tried again at the next line. */
  private loadPortraits(): void {
    // The same load as WorldViews' deferred views: one copy of the chunk.
    this.portraitLoad ??= loadLateViews().then(
      ({ PortraitStudio }) => {
        this.portraits = new PortraitStudio(this.renderer.renderer, this.assets);
      },
      (err: unknown) => {
        console.warn('[portraits] not loaded', err);
        this.portraitLoad = null;
      },
    );
  }

  /** Play the focused item's own menu sound (ui/rpgMenus.ts menuStepSound). False: it has none, or it was refused. */
  private menuCue(what: 'move' | 'confirm'): boolean {
    const id = menuStepSound(this.nav.focused(), what, this.nav.top === this.rpgMenus.phone);
    return id !== null && this.audio.cue(id);
  }

  /** Say which saved keys the browser took back, and save the layout without them: it's said once. */
  private tellRetiredKeys(): void {
    if (!this.retiredKeys.length || this.state !== 'playing' || this.groundWait) return;
    const prefs = loadControlPrefs();
    this.hud.toast(retiredNote(this.retiredKeys, prefs));
    this.retiredKeys = [];
    saveControlPrefs(prefs);
  }

  /** There is water here to throw things into. */
  private get canThrow(): boolean {
    return !this.blue && !this.groundWait && !!this.stream?.canThrow;
  }

  /** What is in the hand to throw, and the button for the next thing. On the screen that has its own name on it. */
  private tellThrow(name: string): void {
    const { device, style } = this.input.pad;
    const next = device === 'touch' ? '—' : device === 'kbm' ? promptLabel(device, style, KEYS.nextThrow, []) : throwOnPad(this.commands.gunLayout) ? `${padGlyph(THROW_PAD.throw, style)}+${padGlyph(THROW_PAD.next, style)}` : '—';
    this.hud.toast(next === '—' ? name : `${name} (${next}: next)`, { now: true });
  }

  /** M: mute or unmute (the same setting as Settings → Audio → Mute, saved with the rest). */
  private toggleMute(): void {
    const muted = this.menus.toggleMute();
    this.hud.toast(muted ? 'Sound muted (M to unmute)' : 'Sound on', { now: true });
  }

  private applySettings(s: Settings): void {
    // Before the view widens and asks for more models.
    this.pickTextures(false);
    this.rig.mouseScale = s.mouseSensitivity;
    this.rig.padScale = s.padSensitivity;
    this.rig.invertY = s.invertY;
    this.input.pad.rumbleEnabled = s.rumble;
    this.stream?.setGrass(s.grass);
    this.stream?.setQuality(s.quality);
    this.polish.apply(s);
    // The camera takes the drag as mouse movement: the mouse's own setting comes back out of it.
    this.input.touch.lookGain = (TOUCH_LOOK_GAIN * s.touchSensitivity) / s.mouseSensitivity;
  }

  /** `settled`: at start-up and when Settings closes, not at each step through its rows. */
  private pickTextures(settled: boolean): void {
    this.assets.smallTextures = smallTextures(this.assets.smallTextures, deviceQuality(this.settings.quality), settled);
  }

  /**
   * The on-screen controls, once per frame: what the player can do now decides which buttons show. They
   * go, and let go of everything, under a menu, the veil or the death screen, or once a pad or a key is used.
   */
  private touchFrame(p: Readonly<Entity> | undefined): void {
    const touch = this.input.pad.device === 'touch';
    if (!this.touchControls) {
      if (touch) this.loadTouchControls();
      return;
    }
    const active = touch && !!p && this.state === 'playing' && !this.nav.open && !this.groundWait && !this.enteringBlue
      && !this.panels.errorOpen && p.combat?.action?.kind !== 'dead';
    const riding = p?.riding?.state === 'riding';
    const rpg = this.mode === 'world' || this.mode === 'dungeon';
    this.touchControls.frame({
      active,
      gun: this.commands.gunLayout,
      dual: this.commands.dualWield,
      zoomed: (this.sim?.gunRuntime(LOCAL_PLAYER)?.runtime.scopeZoom ?? 0) > 0,
      riding,
      flying: riding && !!p?.riding?.flight,
      gallop: riding && !!p?.riding?.gallop,
      interact: this.canInteract || riding,
      locked: p?.combat?.lock != null,
      canRide: this.mode === 'world',
      hasMenu: rpg,
      tonics: p?.progress?.tonics.charges ?? 0,
      tech: p?.progress?.abilities,
      // Holding Interact with nothing in reach plants it, so it needs a button then too.
      totem: !!p?.progress?.relics?.totem,
      throws: this.canThrow,
      // A player may let go of every spell at a shrine: the wheel has nothing to show then.
      spells: (p?.progress?.attuned.length ?? 0) > 0,
    });
  }

  private loadTouchControls(): void {
    this.touchLoad ??= lazyImport(() => import('../ui/touch/TouchControls'), { label: 'the touch controls', stem: 'TouchControls' }).then(
      (m) => {
        this.touchControls = new m.TouchControls(this.hud.root, this.input);
      },
      (err: unknown) => console.warn('[touch] controls not loaded', err),
    );
  }

  private bindWindowEvents(canvas: HTMLCanvasElement): void {
    // Focus loss or pointer lock loss while playing: pause (plan §2.9).
    window.addEventListener('blur', () => {
      if (this.state === 'playing') this.pause();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });
    // The pad in use went away (battery, cable): pause, as focus loss does for the keyboard and mouse.
    this.input.pad.onConnectionChange((connected) => {
      if (!connected && this.input.pad.device === 'gamepad' && this.state === 'playing') this.pause();
    });
    this.input.onLockChange((locked) => {
      if (this.releasingLock) {
        this.releasingLock = false;
        return;
      }
      if (!locked && this.state === 'playing' && this.input.pad.device === 'kbm') this.pause();
    });
    canvas.addEventListener('click', () => {
      // A menu the sim opened (dialogue, shop, shrine) keeps the cursor it needs.
      if (this.state === 'playing' && !this.nav.open) this.input.requestLock();
    });
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Backquote' && (import.meta.env.DEV || import.meta.env.VITE_QA === '1')) this.overlay?.toggle();
      // Before play has started the feedback window isn't here yet: N fetches it (N twice then opens it).
      if (e.code === 'KeyN' && !this.feedbackLoad) void this.loadFeedback();
      if (this.overlay?.open && this.state === 'playing') {
        if (e.code === 'BracketRight') this.cycleClip(1);
        if (e.code === 'BracketLeft') this.cycleClip(-1);
      }
      // M mutes and unmutes, in play or paused. Ignored in a text field, while rebinding, and while feedback is open.
      if ((this.state === 'playing' || this.state === 'paused') && !this.feedbackHold && muteKeyPressed(e, !!this.nav.top?.capturing?.())) this.toggleMute();
      // 99 toggles testing God Mode. Ignored in a text field, while rebinding, and while feedback is open.
      if ((this.state === 'playing' || this.state === 'paused') && this.sim && !this.feedbackHold &&
        godChordPressed(this.godChord, e, performance.now(), !!this.nav.top?.capturing?.())) {
        this.setGodMode(!this.sim.playerEntity(LOCAL_PLAYER)?.progress?.god);
      }
    });
    // WebGL context loss: pause, veil, and offer a reload if it doesn't come back.
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (this.state === 'playing') this.pause();
      // Its own veil: the loading veil or error panel already up stays when the context comes back.
      this.panels.setGraphicsVeil(true);
      window.clearTimeout(this.contextTimer);
      this.contextTimer = window.setTimeout(() => {
        this.panels.setGraphicsVeil(false);
        this.contextError = this.panels.showError('The graphics device was lost and did not come back.', 'Reload', () => location.reload());
      }, CONTEXT_RESTORE_TIMEOUT_MS);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      window.clearTimeout(this.contextTimer);
      this.panels.setGraphicsVeil(false);
      if (this.contextError) this.panels.hideError(this.contextError);
      this.contextError = 0;
    });
  }

  private toTitle(): void {
    this.state = 'title';
    this.audio.title();
    this.hud.visible = false;
    if (SAVED_MODE) this.readSave();
    this.nav.reset(this.menus.title);
  }

  /**
   * Look for a save (plan §2.8) and tell the title: Continue when there is one, and a notice when
   * it was damaged (the backup loaded instead, or nothing could be).
   */
  private readSave(): void {
    let r: ReturnType<typeof loadSave>;
    try {
      r = loadSave();
    } catch (err) {
      r = { save: null, fromBackup: false, error: errorText(err) };
    }
    this.bootSave = r.save;
    this.checkPet(r.save);
    const notice = loadNotice(r);
    if (r.error) console.warn('[save]', r.error);
    this.menus.setSave(!!r.save, notice);
    // The disk file mirrors this browser's own slot only: a hub account's save never goes to it.
    if (this.diskSave && saveSlot.owner() === 'device') this.diskReady = this.syncDiskSave(r.save, notice);
    void this.diskReady.then(() => this.askKeptSave());
  }

  /**
   * Continue: the save is read again, so a title left open plays what another tab, or for an account
   * another device, saved since (QA APP-02), never the copy it was drawn with.
   */
  private async continueGame(): Promise<void> {
    if (this.state !== 'title' || saveSlot.owner() === 'pending') return;
    if (saveSlot.owner() === 'account') {
      this.nav.reset(null);
      this.panels.showVeil('Loading…');
      await Promise.race([saveSlot.pushNow(), new Promise((done) => window.setTimeout(done, CONTINUE_CLOUD_MS))]);
      this.panels.hideVeil();
      this.nav.reset(this.menus.title);
    }
    this.readSave();
    await this.diskReady;
    // Gone, or a question about it is up: the title shows which.
    if (this.state === 'title' && this.bootSave && !this.panels.errorOpen) await this.play(this.bootSave);
  }

  /**
   * At the title: a tab closed, or this device came back online, with progress the save doesn't have
   * (src/save/keptCopies.ts). Nobody could be asked then; the player picks now, and either stays kept.
   */
  private askKeptSave(): void {
    if (this.state !== 'title' || this.droppingSession || this.panels.errorOpen) return;
    const kept = saveSlot.kept();
    if (!kept) return;
    const answer = (useKept: boolean) => {
      this.panels.hideError();
      if (!saveSlot.resolveKept(useKept, new Date().toISOString()) && !saveSlot.conflict()) {
        this.menus.setSave(!!this.bootSave, "Couldn't save: the browser's storage is full or blocked.");
        return;
      }
      this.readSave();
    };
    const mine = this.bootSave ? `Your save: ${saveSummary(this.bootSave)}.` : 'There is no other save.';
    this.panels.showChoice(`This adventure was played in two places at once, and one could not be saved. ${mine} The other one: ${saveSummary(kept)}. Which do you go on with? The one you leave is kept in this browser as a backup.`, [
      { label: 'Keep my save', run: () => answer(false) },
      { label: 'Use the other one', run: () => answer(true) },
    ]);
  }

  /**
   * Local save mode at the title: the newer of the browser's save and the disk file wins. A newer
   * disk file is copied into localStorage (the browser's save becomes its backup) and Continue loads
   * it; a newer browser save is written to disk, which is how existing progress first gets there.
   */
  private async syncDiskSave(local: SaveFile | null, notice: string): Promise<void> {
    const d = await readDiskSave();
    if (!d.available) {
      this.diskSave = false;
      return;
    }
    if (this.state !== 'title' || saveSlot.owner() !== 'device') return;
    if (d.newerBuild) {
      this.diskSave = false;
      console.warn('[save] the local save file is from a newer build; this build saves in the browser only');
      this.menus.setSave(!!local, notice || 'Your local save file is from a newer build; this build will not overwrite it.', d.path);
      return;
    }
    if (d.error) console.warn('[save] local save file:', d.error);
    const pick = newerSave(local, d.save);
    if (pick === 'disk' && d.save) {
      // Another tab saved since the title read it: the title reads that one first.
      if (!writeSave(d.save) && saveSlot.conflict()) return this.readSave();
      this.bootSave = d.save;
      notice = d.fromBackup ? 'Your local save file was damaged; loaded its backup.' : '';
    } else if (pick === 'local' && local) this.queueDiskWrite(local);
    this.menus.setSave(!!this.bootSave, notice, d.path);
  }

  /** Write the save file after any write already on its way; the first failure is said once. */
  private queueDiskWrite(save: SaveFile): void {
    this.diskWrites = this.diskWrites.then(async () => {
      if (await writeDiskSave(save)) return;
      if (this.diskWriteWarned) return;
      this.diskWriteWarned = true;
      console.warn('[save] could not write the local save file');
      this.hud.toast("Couldn't write the local save file; saved in the browser only.");
    });
  }

  /** Queue a menu intent for the next tick. */
  private sendUi(a: UiAction): void {
    this.commands.queueUi(a);
  }

  /**
   * Testing God Mode, the same path as Settings → God mode and `?god=1`: the sim grants everything
   * and keeps the player alive. `99` toggles it in every build; the menu switch stays dev, QA, or `?god=1`.
   */
  private setGodMode(on: boolean): void {
    this.godWanted = on;
    this.sendUi({ kind: 'godMode', on });
  }

  /**
   * Write the autosave (plan §2.8): the sim's state as a SaveFile, stamped with the app's clock.
   * A full or blocked storage is said on screen, never fatal. `none`: there was nothing to write.
   */
  private writeSaveNow(silent = false): 'saved' | 'none' | 'conflict' | 'failed' {
    const sim = this.sim;
    const region = this.stream?.region;
    if (!sim || !region) return 'none';
    this.sinceSave = 0;
    if (this.godUsed || this.droppingSession) return 'none';
    let ok = false;
    let save: SaveFile | null = null;
    try {
      save = sim.toSave({ savedAt: new Date().toISOString(), build: __BUILD_ID__, region: region.manifest.id });
      ok = writeSave(save);
    } catch (err) {
      console.warn('[save] could not write', err);
    }
    // The save was played on elsewhere: nothing is written until the player picks (QA OW-ON-001, APP-01).
    // This session is kept aside meanwhile, as the page may be on its way out.
    if (!ok && saveSlot.conflict()) {
      if (save) saveSlot.keepAside(save);
      this.askSaveConflict();
      return 'conflict';
    }
    if (save && this.diskSave && saveSlot.owner() === 'device') this.queueDiskWrite(save);
    if (ok) {
      this.checkPet(save);
      this.saves++;
      if (!silent) this.rpgHud.saved();
      return 'saved';
    }
    this.hud.toast("Couldn't save: the browser's storage is full or blocked.");
    return 'failed';
  }

  /**
   * Save the session (`save`), then leave it. While the save question is up the page stays, and `again`
   * goes on with it once the player keeps this session, `loaded` once they load the newer save (QA
   * APP-03, APP-06). A save the storage refused is asked about too.
   */
  private saveThen(save: boolean, again: () => void, leave: () => void, loaded?: () => void): void {
    const r = save ? this.writeSaveNow() : 'none';
    if (r === 'conflict') this.afterConflict = { keep: again, load: loaded };
    else if (r === 'failed') {
      this.holdForPanel();
      this.panels.showChoice("Couldn't save: the browser's storage is full or blocked. If you leave now, what you earned since the last save is lost.", [
        { label: 'Stay', run: () => this.panels.hideError() },
        {
          label: 'Leave without saving',
          run: () => {
            this.panels.hideError();
            leave();
          },
        },
      ]);
    } else leave();
  }

  /** A panel's buttons need the game held and a cursor. */
  private holdForPanel(): void {
    if (this.state === 'playing') this.pause();
    if (this.input.locked) {
      this.releasingLock = true;
      this.input.releaseLock();
    }
  }

  /** Start a session: a new game of class `cls`, or `save` restored on top of it (Continue: the save keeps its class). */
  /** `godCarry`: this session goes on from a god-mode one (Return to start), so it never saves. */
  async play(save: SaveFile | null = null, cls: ClassId = 'wizard', godCarry = false): Promise<void> {
    if (this.state === 'loading') return;
    this.state = 'loading';
    this.hubNews = [];
    this.showHub();
    this.nav.reset(null);
    this.panels.showVeil('Loading…');
    try {
      await this.physicsReady;
    } catch (err) {
      this.reportFailure(err);
      this.state = 'error';
      this.panels.showError(`The physics engine could not start: ${errorText(err)}`, 'Retry', () => location.reload());
      return;
    }
    if (this.stream) {
      try {
        await this.stream.load();
      } catch (err) {
        this.reportFailure(err);
        this.state = 'error';
        this.panels.showChoice(`Sproutvale could not load: ${errorText(err)}`, [
          {
            label: 'Retry',
            run: () => {
              this.panels.hideError();
              this.state = 'title';
              void this.play(save, cls, godCarry);
            },
          },
          {
            label: 'Back to title',
            run: () => {
              this.panels.hideError();
              this.toTitle();
            },
          },
        ]);
        return;
      }
    }
    // A save that names the expansion's content, or wakes in one of its regions, waits for its packs
    // (src/app/expansion.ts), then migrates again in full: nothing it holds is let go meanwhile.
    if (save && saveNeedsExpansion(save)) {
      try {
        await loadExpansion();
        save = migrate(save);
      } catch (err) {
        this.state = 'error';
        this.panels.showChoice(`The world's content could not load: ${errorText(err)}`, [
          {
            label: 'Retry',
            run: () => {
              this.panels.hideError();
              this.state = 'title';
              void this.play(save, cls, godCarry);
            },
          },
          {
            label: 'Back to title',
            run: () => {
              this.panels.hideError();
              this.toTitle();
            },
          },
          // A chunk gone with a deploy, or a browser that doesn't name it, only comes back with the page.
          { label: 'Reload', run: () => location.reload() },
        ]);
        return;
      }
    }
    // Held out here so a failure part way through can release what was built (below).
    let sim: SimWorld | null = null;
    let view: PlayerView | null = null;
    try {
      const region = this.stream?.region;
      sim = new SimWorld(region ? worldLevel(region.manifest, overworldBounds()) : DUNGEON_ID ? DUNGEON_SITE : SANDBOX, 1);
      const entity = sim.spawnPlayer(LOCAL_PLAYER, undefined, undefined, save?.player.class ?? cls);
      // The sandbox's dummies and Brute (bare test worlds stay empty), the wave runner, or
      // Sproutvale's villagers, shrines, chest and training yard (its camps arrive in M4). A save
      // goes on top of the fresh world, so opened chests and found shrines come back as they were.
      this.dungeonView?.dispose();
      this.dungeonView = null;
      if (DUNGEON_ID) {
        const def = getDungeon(DUNGEON_ID);
        sim.startDungeon(DUNGEON_ID, DUNGEON_SHRINE);
        const { DungeonView } = await import('../render/dungeon/DungeonView');
        this.dungeonView = new DungeonView(def);
        this.renderer.scene.add(this.dungeonView.root);
        this.dungeonView.applyLighting(this.renderer.scene);
      } else if (WAVE_SANDBOX) sim.startWaves();
      else if (this.stream) sim.populateWorld(WORLD_CONTENT);
      else sim.populate();
      // The streamed world starts without the expansion when it isn't in yet: it joins once loaded.
      const joinLater = !DUNGEON_ID && !WAVE_SANDBOX && !!this.stream && !isExpansionRegistered();
      sim.contentPending = joinLater;
      // A dungeon is played by the saved character too: it keeps the dungeon's entrance (QA OW-001).
      if (save && (this.stream || DUNGEON_ID)) sim.applySave(save);
      if (this.stream) {
        this.stream.attach(sim, joinLater ? expansionCell : undefined);
        this.groundWait = true;
      }
      view = new PlayerView(this.assets, classOf(entity.progress?.class).model);
      const staff = this.staffModel(entity.progress?.equipment.staff);
      view.setStaffItem(entity.progress?.equipment.staff ?? null);
      // The world boots with a staff's small model; the full one swaps in once things are calm.
      // Rootcleaver has no small model of its own. A save that has it out still becomes playable
      // on the starter's small staff, and the sword downloads once play has started.
      const bootStaff = this.stream ? STAFF_BOOT_LOD[staff] : undefined;
      const standIn = this.stream && staff === 'staff_rootcleaver' && !bootStaff ? STAFF_BOOT_LOD.staff_sproto : undefined;
      await view.load(standIn ?? bootStaff ?? staff);
      this.staffShown = standIn ?? staff;
      this.staffToSharpen = bootStaff ? staff : null;
      this.staffCalmSec = 0;
      this.renderer.scene.add(view.root);
      this.sim = sim;
      this.player = view;
      this.playerId = entity.id;
      this.audio.preload(COMBAT_SOUNDS);
      this.polish.begin(view);
      this.target.set(entity.tf.pos.x, entity.tf.pos.y, entity.tf.pos.z);
      this.snapCamera(entity.tf.yaw);
      if (this.stream) this.renderer.setCave(isRootdeep(entity.tf.pos.x));
      this.loop.reset();
      this.commands.clear();
      this.commands.clearUi();
      this.saveWanted = false;
      this.sinceSave = 0;
      // A session that goes on from a god-mode one holds god's grants: it must not save them either.
      this.godUsed = godCarry;
      this.godPending = this.godWanted && GOD_ALLOWED && !!this.stream;
      this.rpgHud.clearFeed();
      this.state = 'playing';
      if (joinLater) this.joinExpansion(sim);
      this.stream?.loadFarHorizons();
      this.stream?.setPlaying(true);
      if (this.groundWait) this.showGroundVeil(entity.tf.pos.x, entity.tf.pos.z);
      else this.panels.hideVeil();
      this.hud.visible = !this.groundWait;
      this.input.requestLock();
    } catch (err) {
      // Release the half-built session (its SimWorld, the stream attached to it, the ground wait,
      // the player model), as Quit to title does; nothing is saved from a session that never began.
      if (sim && this.sim !== sim) this.sim = sim;
      if (view && this.player !== view) {
        this.player?.dispose();
        this.player = view;
      }
      this.quitToTitle();
      this.reportFailure(err);
      this.state = 'error';
      this.nav.reset(null);
      this.panels.showError(`The game could not start: ${errorText(err)}`, 'Back to title', () => {
        this.panels.hideError();
        this.toTitle();
      });
    }
  }

  pause(): void {
    // The feedback window releases the mouse and may take the focus: the game is already held.
    if (this.state !== 'playing' || this.feedbackHold) return;
    this.state = 'paused';
    this.commands.clear();
    this.input.clearHeld();
    if (this.input.locked) {
      this.releasingLock = true;
      this.input.releaseLock();
    }
    this.hud.visible = false;
    if (this.groundWait) this.panels.hideVeil();
    this.nav.reset(this.menus.pause);
  }

  /** Close the tabbed menu: back to play, or (opened from a shrine) back to the shrine's menu. */
  private closeGameMenu(): void {
    if (this.state === 'paused') this.resume();
    else if (this.nav.top === this.gameMenu.screen && this.nav.depth > 1) this.nav.pop();
  }

  resume(): void {
    if (this.state !== 'paused') return;
    this.nav.reset(null);
    this.state = 'playing';
    this.hud.visible = !this.groundWait;
    if (this.groundWait) {
      this.showGroundVeil(this.playerX());
      this.stream?.restartVeilClock();
    }
    this.loop.reset();
    this.commands.clear();
    if (this.input.pad.device === 'kbm') this.input.requestLock();
  }

  /**
   * Leaving a session (quit, page exit): save it, never while held behind the loading veil. While dead
   * too (QA PLAY-16): a save holds no health or place, and wakes at the last shrine as the respawn does.
   */
  private saveOnExit(): void {
    if (this.exitSaves()) this.writeSaveNow();
  }

  private exitSaves(): boolean {
    return (this.state === 'playing' || this.state === 'paused') && !!this.sim?.playerEntity(LOCAL_PLAYER) && !this.groundWait;
  }

  /** Quit to title from a menu: a dungeon's goes back to the overworld's title (QA OW-001). */
  private quitFromMenu(): void {
    if (MODE === 'dungeon') this.leaveDungeon(false);
    // Loading the newer save instead already ends at the title.
    else this.saveThen(this.exitSaves(), () => this.quitFromMenu(), () => this.quitToTitle(true), () => {});
  }

  /**
   * Leave a Campaign Dungeon for the overworld page (QA OW-001). After a clear the save is written
   * first: the clear, its rewards and unlocks. Quit leaves without saving the run, back to the save
   * written as the portal was used.
   */
  private leaveDungeon(withSave: boolean): void {
    if (this.leavingDungeon) return;
    const sim = this.sim;
    if (withSave && sim && !this.godUsed) {
      let ok = false;
      let save: SaveFile | null = null;
      try {
        const meta = { savedAt: new Date().toISOString(), build: __BUILD_ID__, region: this.bootSave?.region ?? 'sproutvale' };
        save = dungeonReturnSave(sim.toSave(meta), this.bootSave);
        ok = writeSave(save);
      } catch (err) {
        console.warn('[save] could not write', err);
      }
      if (!ok) {
        // Stay: leaving now would lose the clear. Quit still leaves.
        if (saveSlot.conflict()) {
          if (save) saveSlot.keepAside(save);
          this.askSaveConflict();
          this.afterConflict = { keep: () => this.leaveDungeon(true) };
        } else this.hud.toast("Couldn't save: the browser's storage is full or blocked.");
        return;
      }
    }
    this.leavingDungeon = true;
    window.location.assign(overworldUrl(window.location.href));
  }

  /** `saved`: the caller saved the session already. */
  quitToTitle(saved = false): void {
    // Quit keeps what was earned since the last autosave (kills, loot, buys), as Return to Hub does.
    if (!saved) this.saveOnExit();
    this.enteringBlue = false;
    this.fountainGate = new FountainGate();
    this.stream?.streamer?.props.well?.reset();
    this.leaveBlue();
    this.renderer.setCave(false);
    this.questLead = null;
    this.commands.clearUi();
    this.hubItems?.clear();
    this.player?.dispose();
    this.player = null;
    this.playerId = null;
    this.lastHitEnemy = null;
    this.world.clear();
    this.fx.clear();
    this.gunFx.clear();
    this.numbers.clear();
    this.outOfReach.clear();
    this.hud.clearToasts();
    this.polish.end();
    this.audio.end();
    this.bossHud.update(null, 0);
    this.endCardPending = false;
    this.rig.distanceScale = 1;
    // The title's pan uses the plain lens: a scope or aim zoom left on would frame it zoomed in.
    this.rig.setCameraMode('orbit');
    this.renderer.camera.fov = CAM.fov;
    this.renderer.camera.updateProjectionMatrix();
    this.stream?.detach();
    this.stream?.setPlaying(false);
    this.groundWait = false;
    this.pendingDrop = null;
    this.panels.hideVeil();
    this.sim?.dispose();
    this.sim = null;
    this.toTitle();
  }

  /**
   * The cell-load timeout's way out (plan §2.9): a fresh world session that keeps the player's
   * progress (the current state goes through a SaveFile, so it resumes at the last shrine, or at
   * the start before one is found). Cells already fetched stay cached.
   */
  private returnToStart(): void {
    this.panels.hideError();
    // The title reads the save again on the way: a newer one from elsewhere is asked about first.
    if (!this.godUsed && saveSlot.checkConflict()) {
      this.askSaveConflict();
      this.afterConflict = { keep: () => this.returnToStart() };
      return;
    }
    const sim = this.sim;
    const region = this.stream?.region;
    const save = sim && region ? sim.toSave({ savedAt: new Date().toISOString(), build: __BUILD_ID__, region: region.manifest.id }) : null;
    const god = this.godUsed;
    this.quitToTitle();
    void this.play(save, sim?.playerEntity(LOCAL_PLAYER)?.progress?.class ?? 'wizard', god);
  }

  /** The cell-load timeout (plan §2.9): Retry, or Return to start, pad or mouse. */
  private groundTimeout(): void {
    if (this.panels.errorOpen) return;
    this.reportFailure(new Error('The ground around the player timed out loading'));
    // The panel's buttons need a cursor.
    if (this.input.locked) {
      this.releasingLock = true;
      this.input.releaseLock();
    }
    this.panels.showChoice('The ground around you is taking too long to load. Check your connection.', [
      {
        label: 'Retry',
        run: () => {
          this.panels.hideError();
          this.stream?.retry();
          if (this.state === 'playing') this.showGroundVeil(this.playerX());
        },
      },
      { label: this.sim?.playerEntity(LOCAL_PLAYER)?.progress?.lastShrine ? 'Return to last shrine' : 'Return to start', run: () => this.returnToStart() },
      // Held for an expansion that keeps failing to load: a new page fetches it afresh (expansion.ts).
      ...(this.expansionGaveUp ? [{ label: 'Reload', run: () => location.reload() }] : []),
    ]);
  }

  /** This session stopped waiting for the expansion (expansionJoin.ts): the ground veil offers a reload. */
  private expansionGaveUp = false;

  private cycleClip(dir: number): void {
    const a = this.player?.animator;
    if (!a) return;
    const names = a.clipNames;
    this.clipIndex = (this.clipIndex + dir + names.length) % names.length;
    this.clipName = names[this.clipIndex];
    a.playOnce(this.clipName);
  }

  private frame(time: number): void {
    requestAnimationFrame((t) => this.frame(t));
    const dt = this.lastTime ? Math.min(0.1, (time - this.lastTime) / 1000) : 1 / 60;
    this.lastTime = time;
    qaLog.frame++;
    const frameStart = performance.now();
    const pad = this.input.pad;
    pad.update();
    // A machine that can't hold the frame rate at full resolution draws at a lower one (and back).
    if (this.state === 'playing') this.renderer.setResolution(this.resolution.sample(dt * 1000));
    // This frame's share of queued GPU uploads, before anything draws.
    this.uploads.run();
    this.othersFrame();
    this.partyFrame();
    if (this.feedbackHold) {
      this.feedbackFrame();
      return;
    }

    // Tracked all the time: a stick already held when the panel opens isn't a push.
    const stick = Math.abs(pad.move.x) > Math.abs(pad.move.y) ? pad.move.x : pad.move.y;
    const push = stick > 0.6 ? 1 : stick < -0.6 ? -1 : 0;
    const pushed = push !== this.panelStick;
    this.panelStick = push;
    if (this.panels.errorOpen) {
      if (pad.wasPressed(['left', 'up']) || (push < 0 && pushed)) this.panels.move(-1);
      if (pad.wasPressed(['right', 'down']) || (push > 0 && pushed)) this.panels.move(1);
      if (pad.wasPressed(['a'])) this.panels.confirmError();
    } else if (this.nav.open) {
      // Start (or Esc, through MenuNav's Back) closes the tabbed menu it opened.
      if ((this.nav.top === this.gameMenu.screen || this.nav.top === this.menus.pause) && pad.wasPressed(PAD.pause)) {
        this.closeGameMenu();
        this.startUsed = true;
      } else this.nav.frame(dt);
      this.menus.frame(dt, pad);
      this.rpgMenus.frame(dt);
      this.gameMenu.frame();
    }
    this.menuSounds(dt);
    // An equip or a track chosen in the pause menu reaches the sim through one tick of its own.
    if (this.state === 'paused' && this.sim && this.commands.hasUi && !this.groundWait) this.pausedTick();

    if (this.state === 'playing' && this.sim && this.player) this.playFrame(dt);
    else this.idleFrame(dt);
    this.polish.mix(this.state);

    this.startUsed = false;
    this.frameCount++;
    this.portraits?.frame(dt, this.nav.top === this.rpgMenus.dialogue);
    this.renderer.watchFirstDraw = this.state === 'playing' && !this.groundWait;
    if (this.state === 'playing' && !this.groundWait) this.startLateLoads();
    // The camera is where this frame shows it: the props in its view go into their buffers now.
    if (!this.blue) this.stream?.present();
    this.others?.late({ width: window.innerWidth, height: window.innerHeight });
    // The dream's grade follows the local player's sleep, in any state (render/dreamLook.ts).
    this.renderer.setDream(this.mode === 'world' && !!this.sim?.view().dreaming);
    this.renderer.stepDream(dt);
    if (this.blue) {
      if (this.state === 'playing') this.blue.seconds += dt;
      this.blue.room.prepare(this.blue.seconds);
    }
    this.renderer.render(this.blue?.room.scene);
    // A full menu (not a talk's box) holds the banner and the toasts until it closes (QA QST-07), and
    // so does the quick spell wheel, which covers their place (QA PLAY-10).
    this.hud.holdNotices(this.spellWheel.open || (this.nav.open && this.nav.top !== this.rpgMenus.dialogue));
    this.tellRetiredKeys();
    // Under a menu the cursor is free on purpose: no "click to look around".
    this.hud.update(pad, this.input.locked || this.nav.open, this.state === 'playing' && this.commands.gunLayout, this.commands.dualWield, MODE !== 'dungeon', this.input.lockRefused, !this.blue && !!this.stream?.canThrow);
    const p = this.sim?.playerEntity(LOCAL_PLAYER);
    this.touchFrame(p);
    const fs = this.renderer.frameStats();
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    const overlay = this.overlay;
    if (overlay) overlay.update(dt, this.renderer.renderer, {
      frameMs: performance.now() - frameStart,
      simMs: this.simMs,
      ticks: this.sim?.now ?? 0,
      // Called only while the overlay is open: hashing the whole sim takes tens of ms in a full world.
      hash: () => this.sim?.hash() ?? 0,
      device: deviceLabel(pad),
      pos: p ? p.tf.pos : null,
      grounded: p?.loco?.grounded ?? false,
      speed: p?.loco?.speed ?? 0,
      clip: this.clipName || '(locomotion)',
      combat: overlay.open && this.frameData ? [...this.frameData.frameDataLines(p, this.sim?.now ?? 0), '', ...this.frameData.targetLines(p?.combat?.lock != null ? this.sim?.get(p.combat.lock) : undefined)] : [],
      frame: fs,
      firstDraw: this.renderer.firstDraw,
      heapMb: mem ? mem.usedJSHeapSize / 1048576 : null,
      world: overlay.open && this.stream ? this.stream.overlayLines(p ? p.tf.pos : null) : [],
    });
    this.input.endFrame();
  }

  private async visitBlue(home: SimWorld): Promise<void> {
    this.enteringBlue = true;
    this.commands.clear();
    try {
      const { createInfiniteBlue } = await import('../render/InfiniteBlue');
      if (this.sim !== home) return;
      const room = await createInfiniteBlue(this.renderer.renderer, this.renderer.camera);
      if (this.sim !== home) {
        room.dispose();
        return;
      }
      this.sim = enterBlue(home);
      this.blue = { home, room, seconds: 0 };
      this.switchRoom(room.scene, true);
    } catch (error) {
      console.warn('[chamber] Could not enter', error);
      if (this.blue?.home === home) this.leaveBlue();
      if (this.sim === home) this.hud.toast('Could not load the area. Please try again.');
    } finally {
      if (this.sim === home || this.blue?.home === home) this.enteringBlue = false;
    }
  }

  private leaveBlue(): void {
    if (!this.blue) return;
    const { home, room } = this.blue;
    this.blue = null;
    this.sim?.dispose();
    this.sim = home;
    returnFromBlue(home);
    this.switchRoom(this.renderer.scene, false);
    room.dispose();
  }

  /** The player is somewhere else: the camera is behind them at once, and no longer aside for a throw. */
  private snapCamera(yaw: number): void {
    this.asideFor = 0;
    this.rig.aside = false;
    this.rig.snap(this.target, yaw);
  }

  private switchRoom(scene: THREE.Scene, inside: boolean): void {
    const p = this.sim!.playerEntity(LOCAL_PLAYER)!;
    this.playerId = p.id;
    this.world.clear();
    this.fx.clear();
    this.gunFx.clear();
    this.numbers.clear();
    this.commands.clear();
    this.stream?.dropThrow();
    scene.add(this.player!.root, this.world.root, this.fx.root, this.gunFx.root);
    this.target.copy(p.tf.pos);
    this.player!.root.position.copy(this.target);
    this.rig.indoors = inside;
    this.rig.overheadLook = inside;
    this.snapCamera(p.tf.yaw);
    if (inside) this.rig.pitch = 0.13;
    this.rig.update(0, this.target, this.sim!.view(), false, null);
  }

  private playFrame(dt: number): void {
    if (this.enteringBlue) return;
    const sim = this.sim!;
    const view = this.player!;
    const simView = sim.view();
    this.renderer.setStorm((simView.world.flags['drake.baited'] ?? 0) > 0 && (simView.world.flags['boss.drake.dead'] ?? 0) === 0);
    const pad = this.input.pad;
    if (!this.panels.errorOpen && (this.input.wasPressed(KEYS.pause) || (pad.wasPressed(PAD.pause) && !this.startUsed))) {
      this.pause();
      return;
    }
    // Menus the sim opens (dialogue, shop, shrine) follow the player's progress.
    const menu = this.syncSimMenus(sim.playerEntity(LOCAL_PLAYER));
    if (!menu && (this.mode === 'world' || this.mode === 'dungeon')) {
      if (this.input.wasPressed(KEYS.questLog) || pad.wasPressed(PAD.questLog)) return this.openFromPlay('quests');
      if (this.input.wasPressed(KEYS.inventory)) return this.openFromPlay('gear');
      if ((this.input.wasPressed(KEYS.interact) || pad.wasPressed(PAD.interact)) && simView.interactTarget(LOCAL_PLAYER)) this.toastWhileJoining(sim);
    }
    if (this.overlay?.open) {
      if (pad.wasPressed(['right'])) this.cycleClip(1);
      if (pad.wasPressed(['left'])) this.cycleClip(-1);
    }
    // Look: raw mouse, then the right stick. Locked on (plan §4.1), the camera turns itself to the
    // target and horizontal look becomes the target switch (CommandBuilder), so it doesn't turn yaw.
    // In a menu the sticks drive the menu and the camera frames the speaker.
    const locked = this.lockPoint(simView, sim.playerEntity(LOCAL_PLAYER)) !== null;
    const m = this.input.consumeMouseDelta();
    const drag = this.input.touch.takeLook();
    // A gun in hand switches the controls to the gun layout (fire, aim, one melee button).
    this.commands.gunLayout = !!gunDef(sim.playerEntity(LOCAL_PLAYER)?.progress?.equipment.staff);
    // Block pressed with a gun in hand while a quest waits on a parry: say once why nothing blocks (QA QST-10).
    if (!menu && this.commands.gunLayout && !this.gunBlockSaid && (this.input.wasPressed(KEYS.block) || pad.wasPressed(PAD.block))) {
      const hint = gunBlockHint(sim.playerEntity(LOCAL_PLAYER)?.progress ?? { quests: {} });
      if (hint) {
        this.gunBlockSaid = true;
        this.hud.toast(hint, { now: true });
      }
    }
    // Two guns in hand: a trigger and a bumper each.
    this.commands.dualWield = this.commands.gunLayout && !!sim.gunRuntime(LOCAL_PLAYER)?.runtime.dual;
    // The quick spell wheel: while it is open the mouse and right stick pick a spell, not the view.
    const me = sim.playerEntity(LOCAL_PLAYER);
    const wheelOpen = this.spellWheel.frame({
      input: this.input,
      progress: me?.progress,
      gunLayout: this.commands.gunLayout,
      mouse: m,
      blocked: !!menu || !me || me.combat?.action?.kind === 'dead',
      costMult: spellCostMult(me?.progress?.equipment.staff) * classSpellCost(me?.progress?.class),
      cooldowns: me?.combat?.cooldowns ?? {},
    });
    if (wheelOpen && !this.commands.wheelOpen) this.audio.cue('ui_spell_wheel_open');
    this.commands.wheelOpen = wheelOpen;
    if (!menu && !wheelOpen) {
      if (m.x || m.y) this.rig.rotateMouse(locked ? 0 : m.x, m.y);
      // A finger is as rough a pointer as a stick: with a gun in hand both get the aim assist.
      let dragSlow = 1;
      const curP = sim.playerEntity(LOCAL_PLAYER);
      const curGun = curP?.progress ? gunDef(curP.progress.equipment.staff) ?? null : null;
      if (pad.device !== 'kbm' && !locked && curGun && curP) {
        const camPos = this.renderer.camera.position;
        const assist = aimAssist({
          eye: { x: camPos.x, y: camPos.y, z: camPos.z },
          yaw: this.rig.yaw,
          pitch: this.rig.pitch,
          targets: assistTargetsFromView(simView),
          aiming: (sim.gunRuntime(LOCAL_PLAYER)?.runtime.scopeZoom ?? 0) > 0,
          input: Math.max(Math.hypot(pad.look.x, pad.look.y), Math.hypot(pad.move.x, pad.move.y), Math.hypot(this.input.touch.move.x, this.input.touch.move.y), drag.x || drag.y ? 1 : 0),
          dt,
          device: 'gamepad',
          range: gunRange(curGun.id).max,
        });
        if (pad.look.x || pad.look.y) this.rig.rotatePad(pad.look.x * assist.slow, pad.look.y * assist.slow, dt);
        if (assist.dYaw || assist.dPitch) this.rig.nudge(assist.dYaw, assist.dPitch);
        dragSlow = assist.slow;
      } else if (pad.look.x || pad.look.y) {
        this.rig.rotatePad(locked ? 0 : pad.look.x, pad.look.y, dt);
      }
      if (drag.x || drag.y) this.rig.rotateMouse(locked ? 0 : drag.x * dragSlow, drag.y * dragSlow);
    }

    // Something to throw into the water: hold to aim, let go to throw (world/water/Throwing.ts).
    const press = this.canThrow ? readThrow(this.input, this.commands.gunLayout) : NO_THROW;
    const ray = this.rig.aimRay();
    const shut = menu || wheelOpen || this.panels.errorOpen;
    const hand = ray && { ...press, ...ray, pressed: press.pressed && !shut, free: !press.off && !shut && !me?.combat?.action };
    this.asideFor = Math.max(0, this.asideFor - dt);
    this.rig.aside = this.asideFor > 0;
    if (menu) {
      // Gameplay input is suppressed while a menu is up: the ticks get idle moves (plus the
      // menu's queued intents). F / pad Y still advance a dialogue.
      this.commands.clear();
      if (this.input.wasPressed(KEYS.interact) || pad.wasPressed(PAD.interact)) this.rpgMenus.interactPressed();
    } else this.commands.frame({ locked, mouseDx: m.x, dt });
    // Streaming runs before the ticks, so colliders queued now are built at the top of this frame's ticks.
    // The Blue opens from inside a fountain and has no water of its own: up out of it.
    if (this.blue) dryFeet();
    const held = !this.blue && this.streamFrame(simView, hand);
    if (this.godPending && !held) {
      this.godPending = false;
      this.sendUi({ kind: 'godMode', on: true });
    }
    const ticks = this.loop.advance(dt);
    const t0 = performance.now();
    for (let i = 0; i < ticks; i++) {
      // Behind the veil the player is frozen by the sim anyway; their input is dropped, not buffered.
      const cmd = this.commands.take(this.rig.yaw, this.rig.aimRay());
      // The game is always third person (owner): the old first-person toggle (B / D-pad Left) does nothing.
      if (this.stream && !this.blue && this.fountainGate.step(simView, held || menu ? undefined : cmd)) {
        void this.visitBlue(sim);
        return;
      }
      sim.tick(held ? new Map() : new Map([[LOCAL_PLAYER, cmd]]));
      if (!this.blue) this.stream?.streamer?.props.well?.tick(simView);
      this.afterTick(simView);
      if (this.blue && atBlueExit(sim.playerEntity(LOCAL_PLAYER)!)) {
        this.leaveBlue();
        return;
      }
    }
    if (ticks) this.simMs = (performance.now() - t0) / ticks;

    const p = sim.playerEntity(LOCAL_PLAYER);
    if (!p) return;
    if (this.mode === 'world') {
      const cave = isRootdeep(p.tf.pos.x);
      this.renderer.setCave(cave);
      this.stream?.setCave(cave);
    }
    this.autosave(simView, p, dt, held);
    this.syncEquipment(p);
    view.saddleLift = p.riding ? this.world.saddleLift(p.riding.mount) : 0;
    this.sharpenStaff(p, dt);
    const gunRuntime = sim.gunRuntime(LOCAL_PLAYER)?.runtime;
    const tech = sim.movementTech(LOCAL_PLAYER);
    // A sidearm is carried in one hand; a second one elsewhere on the weapon bar goes in the other (the
    // sim's own rule for a dual-wielded pair, SimWorld.gunRuntimeTick).
    const inHand = p.progress?.equipment.staff;
    const sidearm = isDualWieldGun(inHand);
    const bar = p.progress?.weapons;
    // The same sidearm on two slots is a pair only with two in the bag.
    const offhand = sidearm ? bar?.find((w, i) => i !== (p.progress?.activeWeaponSlot ?? 0) && isDualWieldGun(w) && (w !== inHand || (p.progress?.inventory[w ?? ''] ?? 0) >= 2)) : undefined;
    void view.setOffhand(offhand ? this.staffModel(offhand) : null);
    view.input = {
      ads: gunRuntime?.adsActive ?? false,
      oneHanded: sidearm,
      reloadTicks: gunRuntime?.reloadTicks ?? 0,
      reloadTicksLeft: gunRuntime?.dual?.reloadTicks ?? 0,
      sliding: (tech?.slidingTicks ?? 0) > 0,
      dashing: (tech?.dashTicks ?? 0) > 0,
      grapple: tech?.grapple?.active ? tech.grapple.anchor : null,
    };
    view.update(p, this.loop.alpha, dt);
    const a = p.combat?.action;
    if (QA_LOG_ENABLED && a?.kind === 'attack' && view.attackShown && a !== this.posedAction) {
      this.posedAction = a;
      qaLog.add({ kind: 'pose', tick: sim.now, what: a.move });
    }
    if (QA_LOG_ENABLED && a?.kind === 'cast' && view.castShown && a !== this.castPosed) {
      this.castPosed = a;
      qaLog.add({ kind: 'castPose', tick: sim.now, what: a.spell });
    }
    this.world.sync(simView, this.loop.alpha, dt);
    if (this.others && this.stream) {
      this.stream.crowdRoom = this.others.draw(dt, {
        at: p.tf.pos, camera: this.renderer.camera, quality: deviceQuality(this.settings.quality), dreaming: simView.dreaming,
        calls: this.renderer.frameStats().calls, crowd: this.stream.crowdDraws,
      });
    }
    if (p.riding?.state === 'riding') view.tiltWithSaddle(this.world.saddleTilt(p.riding.mount));
    this.fx.update(dt);
    this.gunFx.update(dt);
    this.settleRecoil(dt, !!((this.commands.gunLayout) && (this.input.isDown(GUN_KEYS.fire) || pad.isDown(GUN_PAD.fire))));
    this.polish.frame(simView, p, dt, !!this.blue);
    this.target.copy(view.root.position);
    const riding = p.riding !== undefined && p.riding.state !== 'dismounting';
    const equippedId = p.progress?.equipment.staff ?? '';
    const activeGun = gunDef(equippedId) ?? null;
    // The sim owns the zoom (a toggle the aim button steps through); the camera follows it.
    const zoom = !menu && !riding && activeGun ? (gunRuntime?.scopeZoom ?? 0) : 0;
    const aiming = zoom > 0;
    const scoped = aiming && zoomLevelsOf(activeGun?.itemId) >= 2;
    this.rig.setCameraMode(playCameraMode(!!activeGun, riding, zoom, scoped), activeGun && !riding ? activeGun.base.zoomFov : undefined);
    const seen = (view.root.visible = !this.rig.isFirstPerson || riding);
    this.rig.riding = riding;
    this.rig.jetFlight = !!p.loco?.jet?.on;
    this.rig.flight = p.riding?.flight ? { yaw: p.tf.yaw, pitch: p.riding.flight.pitch } : null;
    this.stream?.setFlying(!!p.riding?.flight);
    this.rig.occluders = this.cameraOccluders(simView, p);
    this.rig.update(dt, this.target, simView, p.loco?.sprinting ?? false, this.speakerPoint(simView, p) ?? this.lockPoint(simView, p));
    if (this.lateLoads) this.hubItems?.frame({ body: view.root, bodyShown: seen, player: p, fighting: simView.gearLocked(LOCAL_PLAYER), camera: this.renderer.camera.position, ground: this.groundAt, water: wading.depth, dt });
    this.viewmodel.update(dt, Viewmodel.stateFromView(simView, LOCAL_PLAYER, this.rig.mode, activeGun?.itemId ?? null, null, m.x * 0.002, m.y * 0.002));
    this.renderer.follow(this.target);
    // Screen-space UI projects through this frame's camera.
    this.renderer.camera.updateMatrixWorld();
    this.numbers.update(dt, this.project);
    this.hud.combat(this.hudCombat(simView, p), dt);
    this.hud.lucidity.update(simView.dreaming ? simView.lucidity : null);
    this.surgeMeter.update(!!p.progress?.spells.includes('sproutSurge'), (p.powers?.surge ?? 0) / POWER.surge.max);
    this.weaponBarFrame(p, activeGun, aiming, !!menu);
    this.rpgFrame(simView, p, dt, !!menu);
    this.bossFrame(simView, p, dt, !!menu);
  }

  /**
   * The view settles back down after a shot's kick: quickly once the trigger is up, slowly while
   * it is held, so a burst climbs. The hit markers fade here too.
   */
  private settleRecoil(dt: number, firing: boolean): void {
    if (this.recoilPitch > 0) {
      const rate = (RECOIL.settleRad + this.recoilPitch * RECOIL.settleShare) * (firing ? RECOIL.heldShare : 1);
      const down = Math.min(this.recoilPitch, rate * dt);
      this.recoilPitch -= down;
      this.rig.nudge(0, -down);
    }
    this.gunHitFlash = Math.max(0, this.gunHitFlash - dt / RECOIL.markerSec);
    this.gunCritFlash = Math.max(0, this.gunCritFlash - dt / RECOIL.markerSec);
  }

  /** Updates the 4-slot weapon bar, ammo readout, and crosshair/scope overlay. */
  private weaponBarFrame(p: Readonly<Entity>, activeGun: FixedGunDef | null, aiming: boolean, inMenu: boolean): void {
    const prog = p.progress;
    // Fallen: the death screen has the whole view, so the bar goes with the rest of the HUD.
    if (!prog || inMenu || p.combat?.action?.kind === 'dead') {
      this.weaponBar.setVisible(false);
      return;
    }
    this.weaponBar.setVisible(true);
    const bar = prog.weapons ?? [prog.equipment.staff, null, null, null];
    const toSlot = (id: string | null): WeaponSlotView => {
      if (!id) return { name: '', kind: 'empty' };
      const g = gunDef(id);
      if (g) return { name: g.name, kind: 'gun', rarity: g.rarity };
      const item = ITEMS[id];
      return item ? { name: item.name, kind: 'staff', rarity: item.rarity } : { name: id, kind: 'staff' };
    };
    const slots: [WeaponSlotView, WeaponSlotView, WeaponSlotView, WeaponSlotView] = [
      toSlot(bar[0] ?? null), toSlot(bar[1] ?? null), toSlot(bar[2] ?? null), toSlot(bar[3] ?? null),
    ];
    const gunRt = this.sim?.gunRuntime(LOCAL_PLAYER);
    const rt = gunRt && activeGun && gunRt.gunId === activeGun.itemId ? gunRt.runtime : null;
    // The magazine size and reload time are the sim's, with the player's skills in them.
    const totalReloadTicks = Math.max(1, rt?.reloadTotalTicks ?? 1);
    const ammo = activeGun && prog.ammo ? {
      mag: rt ? rt.mag : activeGun.base.magSize,
      magSize: rt?.magSize ?? activeGun.base.magSize,
      // Two guns: the left one's magazine shows beside the right one's.
      ...(rt?.dual ? { offhandMag: rt.dual.offhandMag } : {}),
      // A gun that never runs out (the starters, the epics) reads ∞, not a count that never moves (ENM-03).
      reserve: hasInfiniteReserve(activeGun.id) ? Infinity : prog.ammo[activeGun.ammoType] ?? 0,
    } : null;
    const reloading = !!rt && rt.reloadTicks > 0;
    const blockedAt = gunRt?.aim?.blocked ? this.project(gunRt.aim.blocked) : null;
    const reloadProgress = reloading && rt ? Math.max(0, Math.min(1, 1 - rt.reloadTicks / totalReloadTicks)) : 0;
    this.weaponBar.update({
      slots,
      activeSlot: prog.activeWeaponSlot ?? 0,
      device: this.input.pad.device,
      padStyle: this.input.pad.style,
      ammo,
      reloading,
      reloadProgress,
      showCrosshair: !!activeGun,
      // The spread a shot would really get right now (heat, movement, zoom), as an angle.
      spread: ((rt?.spreadDeg ?? 0) * Math.PI) / 180,
      hitFlash: this.gunHitFlash,
      critFlash: this.gunCritFlash,
      blocked: blockedAt?.visible ? blockedAt : null,
      scopeZoom: activeGun && aiming && zoomLevelsOf(activeGun.itemId) >= 2 ? ((rt?.scopeZoom ?? 1) as 0 | 1 | 2) : 0,
    });
  }

  /** The boss bar, the camera pull-back for giants, and the end card once the talk is over. */
  private bossFrame(view: ReadonlySimView, p: Readonly<Entity>, dt: number, inMenu: boolean): void {
    const boss = view.entities.find((e) => e.boss?.state === 'intro' || e.boss?.state === 'fight');
    const def = enemyDef(boss);
    this.bossHud.update(boss?.vitals && def?.boss ? { name: def.name, title: def.boss.title, hp: boss.vitals.hp, hpMax: boss.vitals.hpMax } : null, dt);
    const locked = p.combat?.lock != null ? enemyDef(view.get(p.combat.lock)) : undefined;
    this.bossMoment = Math.max(0, this.bossMoment - dt);
    this.rig.distanceScale = (def?.cameraScale ?? locked?.cameraScale ?? 1) * (this.bossMoment > 0 ? 1.25 : 1);
    // The pull-back stays inside the fight's arena, off the rocks round its edge (CAM-04).
    this.rig.arena = boss?.brain && def?.boss ? { x: boss.brain.home.x, z: boss.brain.home.z, radius: def.boss.arenaRadius } : null;
    const solid = (p.combat?.lock != null ? view.get(p.combat.lock) : undefined) ?? boss;
    this.rig.solid = solid?.body && !solid.boss?.under ? { ...solid.tf.pos, radius: solid.body.radius, height: solid.body.height } : null;
    // The press that finished the quest can open its giver's last talk on the same tick: that comes first.
    if (this.endCardPending && !inMenu && !this.rpgMenus.wanted(p.progress)) this.showEndCard();
    // Far off over the valley, the Drake calls as it passes (high over the player).
    if (this.world.flyover?.takeCry()) {
      const at = this.player?.root.position;
      this.audio.flyover(at ? { x: at.x, y: at.y + 45, z: at.z } : null);
    }
  }

  /** The end card (plan §6.2): a menu screen over the paused game; Continue returns to play. */
  private showEndCard(): void {
    this.endCardPending = false;
    this.state = 'paused';
    this.commands.clear();
    this.input.clearHeld();
    if (this.input.locked) {
      this.releasingLock = true;
      this.input.releaseLock();
    }
    this.hud.visible = false;
    this.nav.reset(this.bossHud.endCard);
  }

  /** Boss fight moments (M5): the intro card, the phase camera moment, impacts and the gate. */
  private presentBoss(view: ReadonlySimView, e: SimEvent): void {
    const pad = this.input.pad;
    switch (e.type) {
      case 'bossIntro': {
        const def = enemyDef(view.get(e.boss));
        if (def?.boss) {
          this.bossHud.intro(def.name, def.boss.title);
          this.hud.coverNotices(INTRO_SEC, () => this.bossHud.endIntro());
        }
        const bark = def ? BOSS_BARKS[def.id] : undefined;
        if (bark) this.hud.toast(`${bark.speaker}: ${bark.text}`, { fresh: MOMENT_SEC });
        if (def?.drake) this.hud.toast('Raise Mirror Ward as its fireball lands, and send it back.');
        this.shake(0.35);
        return;
      }
      case 'bossPhase':
        this.bossMoment = 1.1;
        this.shake(0.55);
        this.flashScreen();
        pad.rumble(RUMBLE.hurt, 1.4);
        return;
      case 'bossImpact':
        this.shake(e.pillar ? 0.7 : 0.5);
        pad.rumble(RUMBLE.heavyHit, 1.4);
        return;
      case 'bossSummon':
        this.hud.toast(`${enemyDef(view.get(e.boss))?.name ?? 'The boss'} calls for help!`, { fresh: MOMENT_SEC });
        return;
      case 'bossDefeated':
        this.hud.waveBanner(`${enemyDef(view.get(e.boss))?.name ?? 'The boss'} falls`);
        this.shake(0.8);
        return;
      case 'rockLand': {
        const at = this.player?.root.position;
        const d = at ? Math.hypot(at.x - e.pos.x, at.z - e.pos.z) : BLAST_SHAKE_RANGE;
        this.shake(TRAUMA.blast * Math.max(0.25, 1 - d / BLAST_SHAKE_RANGE));
        return;
      }
      case 'gateOpened':
        this.hud.toast('The Quarry Gate grinds open.');
        return;
      case 'questComplete':
        if (e.entity === this.playerId && e.quest === 'q_scrapjaw') this.endCardPending = true;
        if (e.entity === this.playerId && e.quest === SKYFIRE_END_CARD.quest) {
          this.bossHud.setEndCard(SKYFIRE_END_CARD.title, SKYFIRE_END_CARD.text);
          this.endCardPending = true;
        }
        return;
      default:
        return;
    }
  }

  /**
   * Open or close the menus the sim drives (plan §5: the sim owns the cursor): dialogue while
   * `progress.dialogue` is set, else the shop, else the shrine. Returns the open one, or null.
   */
  private syncSimMenus(p: Readonly<Entity> | undefined): Screen | null {
    const want = this.rpgMenus.wanted(p?.progress);
    if (want) {
      if (!this.nav.has(want)) {
        this.rpgMenus.opened(want);
        this.nav.reset(want);
        this.commands.clear();
        // Free the mouse so the menu can be clicked; keyboard and pad work either way.
        if (this.input.locked) {
          this.releasingLock = true;
          this.input.releaseLock();
        }
      }
      return want;
    }
    // Nothing the sim opened is wanted any more (also under the tabbed menu stacked on a shrine).
    if (this.nav.open) {
      this.nav.reset(null);
      if (this.input.pad.device === 'kbm') this.input.requestLock();
    }
    return null;
  }

  /** The tabbed menu straight from play on a tab (J and pad View: Quests; I: Gear): paused, Back returns to play. */
  private openFromPlay(tab: MenuTab): void {
    // The quest log and the bags read the expansion's quests and items: they wait for it to join.
    if (this.sim?.contentPending) {
      this.menuAfterJoin = tab;
      this.toastWhileJoining(this.sim);
      return;
    }
    this.pause();
    this.gameMenu.open(tab);
    this.nav.reset(this.gameMenu.screen);
  }

  /** The tab asked for while the expansion was joining, opened when it has. */
  private menuAfterJoin: MenuTab | null = null;
  private joinToastShown = false;

  /** Something waits for the expansion: say so once. */
  private toastWhileJoining(sim: SimWorld): void {
    if (!sim.contentPending || this.joinToastShown) return;
    this.joinToastShown = true;
    this.hud.toast('Loading…');
  }

  /**
   * The expansion's packs load behind play: once they are in, the running world spawns their
   * placements, the held regions' ground comes in, and a held talk or menu goes on. A load that keeps
   * failing (expansionJoin.ts) stops holding up the base game, says so, and keeps trying.
   */
  private joinExpansion(sim: SimWorld): void {
    this.expansionGaveUp = false;
    this.menuAfterJoin = null;
    this.joinToastShown = false;
    keepJoining({
      load: loadExpansionContent,
      alive: () => this.sim === sim || this.blue?.home === sim,
      joined: (content) => {
        this.expansionGaveUp = false;
        sim.addContent(content);
        this.stream?.releaseHeld();
        // God's grants hand out every item there is: again, now that there are more.
        if (sim.playerEntity(LOCAL_PLAYER)?.progress?.god) this.sendUi({ kind: 'godMode', on: true });
        const tab = this.menuAfterJoin;
        this.menuAfterJoin = null;
        if (this.nav.top) this.nav.refresh();
        else if (tab && this.state === 'playing') this.openFromPlay(tab);
      },
      failed: (err, n) => console.warn(`[expansion] could not load (try ${n}); trying again`, err),
      gaveUp: () => {
        // The base game goes on: its talks, chests, shrines and menus. The expansion's regions stay
        // held behind the ground veil, and the content still joins if a later try lands.
        sim.releaseContentHold();
        this.menuAfterJoin = null;
        this.expansionGaveUp = true;
        // What was played so far is kept, in case the player reloads to get the rest.
        this.saveOnExit();
        this.hud.toast(expansionNeedsReload()
          ? "Part of the world couldn't load. Its far regions stay closed; reload the page to load them."
          : "Part of the world couldn't load. Its far regions stay closed while it keeps trying; if they don't open, reload the page.");
      },
      later: (ms, run) => window.setTimeout(run, ms),
    });
  }

  /** While paused, queued menu intents (equip, track) get one tick so the menu shows the result. */
  private pausedTick(): void {
    this.commands.clear();
    const command = this.commands.take(this.rig.yaw);
    if (this.blue && command.ui?.some(a => a.kind === 'fastTravel' || a.kind === 'godWarp' || a.kind === 'waystone')) this.leaveBlue();
    const sim = this.sim!;
    sim.tick(new Map([[LOCAL_PLAYER, command]]));
    this.afterTick(sim.view());
    // A skill spent or a power swapped while paused is saved now: Quit to title may come next.
    if (this.saveWanted && this.mode === 'world' && sim.playerEntity(LOCAL_PLAYER)?.combat?.action?.kind !== 'dead') {
      this.saveWanted = false;
      this.writeSaveNow();
    }
  }

  /**
   * Autosave (plan §2.8): when an event asked for it (shrine rest, quest step or completion, level
   * up), and every 5 minutes of play out of combat. Never while dead or held behind the veil.
   */
  private autosave(view: ReadonlySimView, p: Readonly<Entity>, dt: number, held: boolean): void {
    if (this.mode !== 'world' || !p.progress) return;
    const dead = p.combat?.action?.kind === 'dead';
    const fighting = view.entities.some((e) => e.brain && e.brain.target === p.id && (e.brain.state === 'engage' || e.brain.state === 'leash'));
    if (!fighting && !dead) this.sinceSave += dt;
    if (this.sinceSave >= AUTOSAVE_SEC && !fighting) this.saveWanted = true;
    if (this.saveWanted && !dead && !held) {
      this.saveWanted = false;
      this.writeSaveNow(this.silentWellSave);
      this.silentWellSave = false;
    }
  }

  /** The staff in the player's hands follows the equipment (the robe tint waits for M4's art). */
  private syncEquipment(p: Readonly<Entity>): void {
    const id = p.progress?.equipment.staff;
    if (!id || !this.player) return;
    const key = this.staffModel(id);
    this.player.setStaffItem(id);
    if (key === this.staffShown) return;
    this.staffShown = key;
    this.staffToSharpen = null;
    void this.player.setStaff(key);
  }

  /** Swap the small boot staff for the full model after calm seconds: never in the middle of a fight. */
  private sharpenStaff(p: Readonly<Entity>, dt: number): void {
    const full = this.staffToSharpen;
    if (!full || !this.player || !this.sim) return;
    const calm = !p.combat?.action && !this.sim.view().gearLocked(LOCAL_PLAYER);
    this.staffCalmSec = calm ? this.staffCalmSec + dt : 0;
    if (this.staffCalmSec < STAFF_SHARPEN_SEC) return;
    this.staffToSharpen = null;
    void this.player.setStaff(full, 'later');
  }

  private staffModel(item: string | undefined): ModelKey {
    const key = item ? ITEMS[item]?.staff?.model : undefined;
    return key && key in MODELS ? (key as ModelKey) : 'staff_sproto';
  }

  /**
   * In a dialogue the camera turns to frame the speaker's face (plan §5). It aims a little to the
   * speaker's left, so the speaker stands right of centre instead of behind the player's head.
   */
  private speakerPoint(view: ReadonlySimView, p: Readonly<Entity>): THREE.Vector3 | null {
    const npc = p.progress?.dialogue?.npc;
    if (!npc) return null;
    const e = view.entities.find((x) => x.npc?.id === npc);
    if (!e) return null;
    const v = this.world.get(e.id);
    const pos = v?.root.position ?? e.tf.pos;
    const me = this.player?.root.position ?? p.tf.pos;
    const yaw = Math.atan2(pos.x - me.x, pos.z - me.z);
    // Screen-left of the player → speaker line is (cos yaw, −sin yaw) (the camera's right is −that).
    const side = 1.3;
    return this.lockPos.set(pos.x + Math.cos(yaw) * side, pos.y + (v?.height ?? e.body?.height ?? 1.8) * 0.85, pos.z - Math.sin(yaw) * side);
  }

  /** The RPG HUD: level, Sprouts, tonics, tracker, compass and the interact prompt (the world and the dungeons). */
  private rpgFrame(view: ReadonlySimView, p: Readonly<Entity>, dt: number, inMenu: boolean): void {
    const pr = p.progress;
    this.canInteract = false;
    if ((this.mode !== 'world' && this.mode !== 'dungeon') || !pr) return;
    // The lead ends once its quest is taken (it is tracked from then on) or is no longer on offer.
    if (this.blue) {
      this.rpgHud.update({ level: pr.level, xp: pr.xp, points: pr.points, sprouts: pr.sprouts, tonics: pr.tonics,
        tracker: null, compass: { camYaw: this.rig.yaw, marker: null, ley: null }, prompt: null, ride: null }, dt);
      return;
    }
    const lead = this.questLead;
    if (lead && !view.questOffers(LOCAL_PLAYER).some((o) => o.quest === lead.quest)) this.questLead = null;
    // Awake on a dream step, the tracker and compass send the player to a shrine to sleep (QA QST-04).
    const tracker = this.questLead ? leadLine(this.questLead) : dreamDetour(trackedQuest(pr), pr, { dreaming: view.dreaming, me: p.tf.pos, locate: (id) => view.locate(id) });
    let marker: HudRpgState['compass']['marker'] = null;
    const at = tracker?.marker ? view.locate(tracker.marker) : null;
    if (at) marker = { offset: compassOffset(this.rig.yaw, headingTo(p.tf.pos, at)), dist: Math.hypot(at.x - p.tf.pos.x, at.z - p.tf.pos.z) };
    // The Ley Compass needle (systems/finding.ts): the nearest Ley Stone not yet touched.
    const leyAt = view.leyTarget;
    const ley = leyAt ? { offset: compassOffset(this.rig.yaw, headingTo(p.tf.pos, leyAt)), dist: Math.hypot(leyAt.x - p.tf.pos.x, leyAt.z - p.tf.pos.z) } : null;
    let prompt: HudRpgState['prompt'] = null;
    const t = inMenu || p.combat?.action?.kind === 'dead' ? null : view.interactTarget(LOCAL_PLAYER);
    this.canInteract = t !== null;
    if (t?.kind === 'shrine') this.rpgMenus.nameShrine(t.id, t.name);
    // Where Interact has nothing else to do it waves at whoever is near.
    const wave = this.greeting?.prompt({ player: p, taken: inMenu || this.nav.open || t !== null, input: this.input, gun: this.commands.gunLayout });
    const text = t ? interactLabel(t.kind, t.name) : wave;
    if (text) prompt = { key: promptLabel(this.input.pad.device, this.input.pad.style, KEYS.interact, PAD.interact), text };
    // By touch the gallop is a button that names itself.
    const ride: HudRpgState['ride'] = !inMenu && p.riding?.state === 'riding' && this.input.pad.device !== 'touch'
      // Flying, the same button is the throttle.
      ? { key: promptLabel(this.input.pad.device, this.input.pad.style, KEYS.sprint, PAD.sprint), text: p.riding.flight ? (p.riding.gallop ? 'Cruise' : 'Boost') : gallopLabel(p.riding.gallop) }
      : null;
    this.rpgHud.update({ level: pr.level, xp: pr.xp, points: pr.points, sprouts: pr.sprouts, tonics: pr.tonics, tracker, compass: { camYaw: this.rig.yaw, marker, ley }, prompt, ride }, dt);
  }

  /** World x of the local player, or 0 before one exists. */
  private playerX(): number {
    return this.sim?.playerEntity(LOCAL_PLAYER)?.tf.pos.x ?? 0;
  }

  /**
   * Hold the player behind the loading veil. The line names the region they are entering
   * (src/content/world/regions.ts).
   */
  private showGroundVeil(x: number, z?: number): void {
    this.panels.showVeil(loadingVeilText(x, z ?? this.sim?.playerEntity(LOCAL_PLAYER)?.tf.pos.z ?? 0));
  }

  /**
   * The world's frame while playing: stream around the player, then hold them behind the veil
   * until their cell and its neighbours have colliders (plan §3.2, §2.9). Returns true while held.
   */
  private streamFrame(view: ReadonlySimView, hand: Parameters<WorldSession['frame']>[2]): boolean {
    const w = this.stream;
    const p = this.sim?.playerEntity(LOCAL_PLAYER);
    if (!w || !p) return false;
    w.frame({ x: p.tf.pos.x, z: p.tf.pos.z, vx: p.tf.vel.x, vz: p.tf.vel.z }, view, this.groundWait ? null : hand);
    if (this.pendingDrop) this.dropPending();
    const ground = w.ground(view, p.tf.pos);
    if (ground === 'ready') {
      if (this.groundWait) {
        this.groundWait = false;
        this.panels.hideVeil();
        this.panels.hideError();
        this.hud.visible = true;
      }
      return false;
    }
    if (!this.groundWait) {
      this.groundWait = true;
      this.hud.visible = false;
      this.showGroundVeil(p.tf.pos.x, p.tf.pos.z);
    }
    if (ground === 'timeout') this.groundTimeout();
    return true;
  }

  /** Everything that reacts to one sim tick: QA stamps, then each event's feedback. */
  private afterTick(view: ReadonlySimView): void {
    if (QA_LOG_ENABLED && this.playerId !== null) {
      const a = view.get(this.playerId)?.combat?.action;
      // An attack's t is 0 only on the tick that started it (it advances before a new one starts).
      if (a?.kind === 'attack' && a.t === 0) qaLog.add({ kind: 'attackStart', tick: view.now, what: a.move });
    }
    for (const e of view.events) {
      this.simEventHook?.(e, this.playerId);
      this.barks.event(e, view.now);
      this.present(view, e);
      this.presentBoss(view, e);
      this.polish.event(view, e, this.playerId);
      // First-time hints teach the world's rules as they come up (not in the yard or the sandbox).
      if (this.mode === 'world') {
        const tip = this.tutorial.toast(e, this.playerId, this.input.pad.device === 'gamepad' ? 'pad' : this.input.pad.device, this.input.pad.style, this.commands.gunLayout);
        if (tip) this.hud.toast(tip.text, tip);
      }
    }
    if (this.dungeonView && this.sim?.dungeonEvents.length) {
      for (const ev of this.sim.dungeonEvents) {
        this.audio.dungeon(view, ev);
        if (ev.type === 'doorStateChanged') this.dungeonView.setDoorSealed(ev.doorId, ev.sealed);
        else if (ev.type === 'checkpointActivated') {
          this.dungeonView.setCheckpointActivated(ev.checkpointId, true);
          this.hud.toast('Checkpoint reached.');
        } else if (ev.type === 'encounterStarted') {
          const boss = ev.boss && ENEMIES[dungeonFoe(ev.boss) ?? ''];
          this.hud.toast(boss ? `Boss encounter: ${boss.name}` : ev.boss ? 'Boss encounter!' : 'Lockdown! Clear the room.', { fresh: MOMENT_SEC });
        } else if (ev.type === 'encounterCleared') {
          if (ev.boss) this.dungeonView.setExitUnlocked(true);
          if (ev.boss) this.hud.toast('Boss defeated! Exit portal unlocked.');
          else this.hud.toast('Room cleared.', { fresh: MOMENT_SEC });
        } else if (ev.type === 'dungeonCleared') {
          const bonus = ev.unlockAbility ? ` Unlocked ${ev.unlockAbility}!` : '';
          this.hud.toast(`Dungeon cleared! +${ev.rewardXp} XP, +${ev.rewardSprouts} Sprouts.${bonus}`);
        } else if (ev.type === 'returnToOverworld') this.leaveDungeon(true);
      }
    }
    if (this.sim?.gunEvents.length) {
      for (const ev of this.sim.gunEvents) {
        this.audio.gun(view, ev, this.playerId);
        if (ev.fired) {
          if (ev.entity === this.playerId) this.viewmodel?.kick(1, ev.hand === 'left' ? 'left' : 'right');
          if (ev.entity === this.playerId) this.player?.fired(ev.hand === 'left' ? 'left' : 'right');
          // Drawn from the model's own barrel when it is where the sim fired from (to within a
          // pose's sway); the sim's barrel point otherwise (another player, a staff-shaped sidearm).
          const tip = this.muzzleTmp;
          const onModel = ev.entity === this.playerId && !!this.player?.muzzleWorld(tip, ev.hand === 'left' ? 'left' : 'right')
            && Math.hypot(tip.x - ev.muzzle.x, tip.y - ev.muzzle.y, tip.z - ev.muzzle.z) < MUZZLE_TRUST;
          if (ev.entity === this.playerId) {
            // The kick turns the view, so it moves the crosshair and the next shot with it.
            const up = Math.min(RECOIL.maxRad - this.recoilPitch, (ev.recoil.pitchDeg * Math.PI) / 180);
            this.recoilPitch += Math.max(0, up);
            this.rig.nudge((ev.recoil.yawDeg * Math.PI) / 180, Math.max(0, up));
            this.input.pad.rumble(GAMEPAD.rumble.fire);
          }
          this.gunFx.shot(ev.gunType, GUNS[ev.gunType].element, onModel ? tip : ev.muzzle, ev.tracers.map((t) => t.to));
        }
        if (ev.hit) {
          if (ev.entity === this.playerId) {
            if (ev.crit) this.gunCritFlash = 1;
            else this.gunHitFlash = 1;
          }
        }
        if (ev.reloadStarted && ev.entity === this.playerId) this.input.pad.rumble(GAMEPAD.rumble.reload);
      }
    }
  }

  /**
   * Feedback for one sim event (plan §1 Feedback, §4.6): sounds, sparks, damage numbers, camera
   * trauma and rumble, on the frame the event's tick ran. Hit-stop itself is the sim's.
   */
  private present(view: ReadonlySimView, e: SimEvent): void {
    const me = this.playerId;
    const pad = this.input.pad;
    switch (e.type) {
      case 'mount':
        if (e.entity === me && (e.phase === 'seated' || e.phase === 'off')) pad.rumble(RUMBLE.block);
        return;
      case 'land': {
        const k = e.entity === me ? landingJolt(e.fallSpeed) : null;
        if (k !== null) {
          this.shake(0.15 + 0.25 * k);
          pad.rumble(GAMEPAD.rumble.land, 0.6 + k);
        }
        return;
      }
      case 'hit':
        this.presentHit(view, e);
        return;
      case 'block': {
        this.fx.burst(e.pos, 'block');
        if (e.target === me) {
          pad.rumble(e.guardBreak ? RUMBLE.hurt : RUMBLE.block);
          this.shake(e.guardBreak ? TRAUMA.guardBreak : TRAUMA.block);
        }
        return;
      }
      case 'cue':
        if (e.cue === 'beanstalkReveal') {
          const at = view.locate('relic_beanstalk');
          const me = view.playerEntity(0);
          if (at && me) this.rig.yaw = Math.atan2(at.x - me.tf.pos.x, at.z - me.tf.pos.z);
        } else if (e.cue === 'tremor') this.shake(0.18);
        else if (e.cue === 'horn' || e.cue === 'bell') this.shake(0.12);
        return;
      case 'parry': {
        this.fx.burst(e.pos, 'parry');
        this.fx.ring(e.pos, 0xbfe8ff, 0.3, 2.6, 0.32);
        this.fx.ring(e.pos, 0xffffff, 0.2, 1.5, 0.18);
        const foe = e.stun ? view.get(e.attacker) : undefined;
        if (foe) this.fx.ring({ x: foe.tf.pos.x, y: foe.tf.pos.y + (foe.body?.height ?? 1.8) * 0.9, z: foe.tf.pos.z }, 0xffe27a, 0.3, 1.9, 0.4);
        if (e.target === me) {
          pad.rumble(RUMBLE.parry);
          this.shake(TRAUMA.parry);
          this.rig.kick(0, 0, 0, CAMERA_KICK.parry * motionScale(this.settings.shake));
          this.flashScreen(0.65);
          if (view.get(e.attacker)?.brain?.def === 'scrapjaw') this.rig.nudgeIn();
        }
        return;
      }
      case 'dodgePerfect': {
        const pos = e.entity === me && this.player ? this.player.root.position : view.get(e.entity)?.tf.pos;
        if (pos) this.fx.ring(pos, 0x8ff0ff, 0.4, 2.2, 0.3);
        if (e.entity === me) pad.rumble(RUMBLE.perfectDodge);
        return;
      }
      case 'outOfReach': {
        // The local player's hit did nothing from past the enemy's leash: say so (NEW-1).
        if (e.attacker !== me) return;
        const said = this.outOfReach.hit(e.target, performance.now() / 1000);
        if (said.tag) this.numbers.spawn(e.pos, 0, 'far');
        if (said.toast) this.hud.toast(said.toast, { now: true });
        return;
      }
      case 'noStamina':
        if (e.entity === me) this.hud.flashStamina();
        return;
      case 'telegraph':
        this.world.event(view, e);
        return;
      case 'death':
        if (e.entity === me) {
          pad.rumble(RUMBLE.hurt, 1.2);
          this.shake(TRAUMA.death);
        } else if (this.lastHitEnemy === e.entity) this.lastHitEnemy = null;
        return;
      case 'respawn':
        if (e.entity === me) {
          const p = view.get(e.entity);
          if (p) {
            this.target.set(p.tf.pos.x, p.tf.pos.y, p.tf.pos.z);
            this.snapCamera(p.tf.yaw);
          }
        }
        return;
      case 'edgeWarden':
        if (e.entity !== me) return;
        if (e.phase === 'appear') {
          this.hud.toast('The Edge Warden guards the edge of the world. Turn back.', { now: true });
          this.shake(0.3);
        } else if (e.phase === 'strike') this.hud.toast('The Edge Warden attacks! Head back inland.', { now: true });
        else if (e.phase === 'burn') {
          pad.rumble(RUMBLE.hurt, 0.6);
          this.shake(0.25);
        } else this.hud.toast('The Edge Warden lets you go.', { now: true });
        return;
      case 'godMode':
        if (e.entity !== me) return;
        if (e.on) this.godUsed = true;
        this.hud.toast(e.on ? "God mode: you can't die, and you have everything. Saving is off until you quit to the title." : "God mode off. Saving stays off until you quit to the title.");
        return;
      case 'travel':
      case 'portalTravel': {
        // The sim has already moved the body. Snap the camera the way a debug teleport does, or it
        // eases across the whole valley, and cover the jump with the veil until the new ground is up.
        if (e.entity !== me) return;
        if (e.type === 'portalTravel' && e.to.startsWith('dungeon:')) {
          const url = new URL(window.location.href);
          url.searchParams.set('dungeon', e.to.slice('dungeon:'.length));
          if (e.shrine) url.searchParams.set('shrine', e.shrine);
          else url.searchParams.delete('shrine');
          // The dungeon page plays the save written here.
          const enter = () => this.saveThen(true, enter, () => window.location.assign(url.toString()));
          enter();
          return;
        }
        const who = view.get(e.entity);
        if (!who) return;
        this.target.set(who.tf.pos.x, who.tf.pos.y, who.tf.pos.z);
        this.player?.root.position.copy(this.target);
        this.snapCamera(this.rig.yaw);
        if (this.mode === 'world') this.renderer.setCave(isRootdeep(who.tf.pos.x));
        if (this.stream) {
          this.groundWait = true;
          this.hud.visible = false;
          this.showGroundVeil(who.tf.pos.x, who.tf.pos.z);
        }
        return;
      }
      case 'power':
        this.world.event(view, e);
        powerFeedback(e, { mine: e.entity === me, rumble: (r) => pad.rumble(r), shake: (t) => this.shake(t) });
        return;
      case 'plunge':
        this.fx.ring({ x: e.pos.x, y: e.pos.y + 0.1, z: e.pos.z }, 0xffe2a8, 0.4, e.radius, 0.4);
        if (e.entity === me) {
          this.shake(TRAUMA.heavyHit);
          pad.rumble(RUMBLE.heavyHit);
        }
        return;
      default:
        this.presentSpell(view, e);
        return;
    }
  }

  /**
   * Spells, statuses and waves (M1b): sounds, rumble and trauma here; their world visuals in
   * WorldViews; the spell bar, banners and toasts in the HUD.
   */
  private presentSpell(view: ReadonlySimView, e: SimEvent): void {
    const me = this.playerId;
    const pad = this.input.pad;
    const qa = (kind: Parameters<typeof qaLog.add>[0]['kind'], what?: string) => QA_LOG_ENABLED && qaLog.add({ kind, tick: view.now, what });
    switch (e.type) {
      case 'emeraldTaken':
        if (e.entity === me) this.saveWanted = this.silentWellSave = true;
        return;
      case 'emeraldRay': {
        const tip = this.muzzleTmp;
        const onModel = e.entity === me && this.player?.emeraldWorld(tip);
        this.gunFx.emerald(onModel ? tip : e.from, e.to);
        return;
      }
      case 'castStart':
        qa('castStart', e.spell);
        if (e.entity === me && e.woven) {
          // Woven (plan §1): a cyan rune at the hands (its chime is the combat cues').
          const p = this.player?.root;
          if (p) this.world.spells.rune({ x: p.position.x + Math.sin(p.rotation.y) * 0.5, y: p.position.y + 1.3, z: p.position.z + Math.cos(p.rotation.y) * 0.5 });
        }
        return;
      case 'boltCharge':
        // Charged Bolt: a rune at the hands (the climbing chime is the combat cues').
        if (e.entity === me) {
          const p = this.player?.root;
          if (p) this.world.spells.rune({ x: p.position.x + Math.sin(p.rotation.y) * 0.5, y: p.position.y + 1.3, z: p.position.z + Math.cos(p.rotation.y) * 0.5 });
        }
        return;
      case 'cast':
        qa('cast', e.spell);
        if (e.entity === me) pad.rumble(RUMBLE.cast);
        return;
      case 'noMana':
        qa('noMana', e.spell);
        if (e.entity === me) this.hud.flashSpell(e.spell, 'mana');
        return;
      case 'cooldown':
        qa('cooldown', e.spell);
        if (e.entity === me) this.hud.flashSpell(e.spell, 'cooldown');
        return;
      case 'explode': {
        qa('explode', e.spell ?? undefined);
        this.world.event(view, e);
        const p = this.player?.root.position;
        const d = p ? Math.hypot(p.x - e.pos.x, p.z - e.pos.z) : BLAST_SHAKE_RANGE;
        this.shake(TRAUMA.blast * Math.max(0.25, 1 - d / BLAST_SHAKE_RANGE));
        if (e.entity === me) pad.rumble(RUMBLE.blast);
        return;
      }
      case 'nova':
        qa('nova');
        this.world.event(view, e);
        if (e.entity === me) {
          this.shake(TRAUMA.nova);
          pad.rumble(RUMBLE.nova);
        }
        return;
      case 'zap':
        qa('zap');
        this.world.event(view, e);
        if (e.entity === me) pad.rumble(RUMBLE.zap);
        return;
      case 'status': {
        qa('status', `${e.status}x${e.stacks}`);
        // A status landing reveals the type's affinity to it (plan §4.6).
        const def = enemyDef(view.get(e.entity));
        if (def) this.reveals.reveal(def.id, e.status, e.affinity);
        return;
      }
      case 'frozen':
        this.world.event(view, e);
        return;
      case 'interrupt': {
        // A ranged wind-up cut short (a Bolt, or Shock): a bright crack on the caster.
        const t = view.get(e.entity);
        const v = this.world.get(e.entity);
        if (t) {
          const pos = v?.root.position ?? t.tf.pos;
          this.fx.burst({ x: pos.x, y: pos.y + (v?.height ?? 1.8) * 0.7, z: pos.z }, 'shock');
        }
        return;
      }
      case 'blink':
        this.world.event(view, e);
        return;
      case 'wave':
        qa('wave', String(e.wave));
        // `wave` counts on through the loops (1, 2, 3, 4…).
        this.hud.waveBanner(`Wave ${e.wave}`, `${e.enemies} enemies`);
        return;
      case 'waveClear':
        qa('waveClear', String(e.wave));
        this.hud.waveBanner('Wave cleared');
        return;
      default:
        this.presentRpg(view, e);
        return;
    }
  }

  /**
   * RPG events (M3) for the local player: banners for the big moments (a quest started or done, a
   * level), feed lines for the small ones, the refusal's reason as a toast, and the autosave
   * triggers (plan §2.8).
   */
  private presentRpg(view: ReadonlySimView, e: SimEvent): void {
    if (!('entity' in e) || e.entity !== this.playerId) return;
    const hud = this.rpgHud;
    const quest = (id: string) => QUESTS[id]?.title ?? id;
    switch (e.type) {
      case 'xp':
        if (e.amount > 0) hud.feed(`+${e.amount} XP`, 'level');
        return;
      case 'levelUp':
        this.hud.waveBanner('Level up!', `Level ${e.level} · +${e.points} skill points`);
        this.hud.toast(`+${e.points} skill points: spend them on the Skills tab.`);
        hud.feed(`Reached level ${e.level}`, 'level');
        this.saveWanted = true;
        return;
      case 'itemGained':
        if (e.keepsake) {
          const def = keepsake(e.item);
          const { first, text } = e.keepsake;
          this.hud.toast(first ? `${text}. ${relicHint(this.input.pad.device, this.input.pad.style)}` : text, { rarity: def?.rarity, iconUrl: keepsakeIcon(e.item)?.png });
          return;
        }
        hud.feed(`Got ${ITEMS[e.item]?.name ?? e.item}${e.count > 1 ? ` ×${e.count}` : ''}`, 'item');
        return;
      case 'currency':
        // Sprouts from the ground pulse the counter; a chest's or a reward's gets a line too.
        if (e.amount > 0 && !view.events.some((x) => x.type === 'pickup' && x.kind === 'sprouts')) hud.feed(`+${e.amount} Sprouts`, 'item');
        return;
      case 'equip':
        hud.feed(`Equipped ${ITEMS[e.item]?.name ?? e.item}`, 'item');
        return;
      case 'bought':
        hud.feed(`Bought ${ITEMS[e.item]?.name ?? e.item} for ${e.price} Sprouts`, 'item');
        return;
      case 'mountCall':
        if (e.phase === 'coming' || e.phase === 'appeared') hud.feed('The Pepe Bull is on its way', 'item');
        else if (e.phase === 'failed') hud.feed('The Pepe Bull can\'t reach you here', 'item');
        return;
      case 'refused':
        this.rpgMenus.event(e);
        // The answer to what was just tried, in a menu or not: never held. The tabbed menu hides the HUD, so it says it itself.
        if (this.nav.top === this.gameMenu.screen) this.gameMenu.refuse(e.reason);
        else this.hud.toast(e.reason, { now: true });
        return;
      case 'notice':
        this.hud.toast(e.text, { now: true });
        return;
      case 'bark':
        this.hud.toast(`${e.speaker}: ${e.text}`, { fresh: MOMENT_SEC });
        return;
      case 'dreamStart':
        this.hud.toast('You fall asleep at the shrine, and dream.');
        return;
      case 'dreamEnd': {
        this.hud.toast(e.reason === 'hurt' ? 'The dream breaks. You wake at the shrine, whole.' : e.reason === 'lucidity' ? 'The dream fades. You wake at the shrine.' : 'You wake at the shrine.');
        // The sim has set you down at the shrine: the camera goes too, as after a fast travel.
        const who = view.get(e.entity);
        if (who) {
          this.target.set(who.tf.pos.x, who.tf.pos.y, who.tf.pos.z);
          this.player?.root.position.copy(this.target);
          this.snapCamera(this.rig.yaw);
          if (this.stream) {
            this.groundWait = true;
            this.hud.visible = false;
            this.showGroundVeil(who.tf.pos.x, who.tf.pos.z);
          }
        }
        this.saveWanted = true;
        return;
      }
      case 'shrineRest':
        this.world.event(view, e);
        hud.feed('Rested: health and tonics restored', 'info');
        this.rpgMenus.event(e);
        this.saveWanted = true;
        return;
      case 'questStarted':
        // The quest just taken is the one to show, whichever quest was being led to.
        if (e.entity === this.sim?.playerEntity(LOCAL_PLAYER)?.id) this.questLead = null;
        this.hud.waveBanner('New quest', quest(e.quest));
        hud.feed(`New quest: ${quest(e.quest)}`, 'quest');
        // A quest just taken is kept, as each step and each finish is (QA QST-12).
        this.saveWanted = true;
        return;
      case 'questStep':
        hud.feed(`Quest updated: ${quest(e.quest)}`, 'quest');
        this.saveWanted = true;
        return;
      case 'questComplete':
        this.hud.waveBanner('Quest complete', quest(e.quest));
        hud.feed(`Quest complete: ${quest(e.quest)}`, 'quest');
        this.saveWanted = true;
        return;
      case 'spellLearned':
        hud.feed(`Learned ${SPELLS[e.spell as SpellId]?.name ?? e.spell}`, 'level');
        this.hud.toast(`New spell: ${SPELLS[e.spell as SpellId]?.name ?? e.spell}`);
        return;
      case 'skillSpent':
      case 'skillsReset':
      case 'spellEquipped':
        if (e.type === 'skillSpent') hud.feed(`${SKILLS[e.skill as SkillId]?.name ?? e.skill} rank ${e.rank}`, 'level');
        else if (e.type === 'skillsReset') hud.feed(`Skills reset: ${e.refunded} points back for ${e.cost} Sprouts`, 'level');
        else hud.feed(`Slot ${e.slot + 1}: ${e.spell ? SPELLS[e.spell as SpellId]?.name ?? e.spell : 'empty'}${e.cooldown > 0 ? ` (ready in ${Math.ceil(e.cooldown / 60)} s)` : ''}`, 'info');
        // Saved like a rest, so a reload keeps it.
        this.saveWanted = true;
        return;
      case 'relicEquipped':
      case 'totemEquipped':
        // Socket changes are saved like a spell slot, so a reload keeps them.
        this.saveWanted = true;
        return;
      case 'perk': {
        // The class's own perk, as the Skills tab names it.
        const row = PERKS[e.perk as PerkId];
        const perk = row && classPerkDef(view.get(e.entity)?.progress?.class, row.branch, row.at);
        this.hud.waveBanner('Perk unlocked', perk?.name ?? e.perk);
        hud.feed(perk?.text ?? e.perk, 'level');
        return;
      }
      case 'skillPoints':
        hud.feed(`+${e.amount} skill ${e.amount === 1 ? 'point' : 'points'}`, 'level');
        this.saveWanted = true;
        return;
      default:
        return;
    }
  }

  /**
   * A hit: spark, sound, damage number, flinch, trauma and rumble, all on this frame (the M1a gate
   * checks it in the QA log: every `hit` has its spark, sound and number on the same frame).
   */
  private presentHit(view: ReadonlySimView, e: Extract<SimEvent, { type: 'hit' }>): void {
    const me = this.playerId;
    const mine = e.attacker === me || view.get(e.attacker)?.projectile?.owner === me;
    const hurt = e.target === me;
    const n = ++this.hitCount;
    const qa = (kind: 'hit' | 'spark' | 'sound' | 'number' | 'hitstop') => QA_LOG_ENABLED && qaLog.add({ kind, tick: view.now, hit: n, what: kind === 'hit' ? e.move : undefined });
    qa('hit');
    // Damage numbers and sparks take their style from the hit's affinity (plan §4.6): Weak! and Resisted.
    const style: NumberStyle = hurt ? 'hurt' : e.strike ? 'crit' : e.weakSpot || e.affinity === 'weak' ? 'weak' : e.affinity === 'resist' ? 'resist' : e.crit ? 'crit' : 'normal';
    // Spell hits (the sim names the move after the spell) spark in the spell's colour.
    const spell = e.move in SPELLS ? (e.move as SpellId) : null;
    const spellSpark: SparkStyle | null = (spell && powerSpark(spell)) || (spell === 'blast' ? 'fire' : spell === 'chainZap' ? 'shock' : spell === 'frostNova' ? 'frost' : spell ? 'arcane' : null);
    const soft = isSoftPowerHit(e.move);
    const spark: SparkStyle = e.strike ?? (style === 'normal' ? (spellSpark ?? (e.heavy ? 'heavy' : 'normal')) : style === 'weak' || style === 'resist' || !spellSpark ? style : spellSpark);
    if (this.fx.burst(e.pos, spark) > 0) qa('spark');
    if (e.strike) this.fx.strike(e.pos, e.strike);
    this.polish.hit(e, spark, soft);
    // The hit's one sound (audio/AudioManager.ts hit), on this frame.
    if (this.audio.hit(view, e, me)) qa('sound');
    if (!hurt) this.revealHit(view, e);
    this.numbers.spawn(e.pos, e.damage, style);
    qa('number');
    const hs = Math.max(view.get(e.attacker)?.combat?.hitstop ?? 0, view.get(e.target)?.combat?.hitstop ?? 0);
    if (hs > 0 || e.hitstop > 0) qa('hitstop');
    this.world.event(view, e);
    if (mine) {
      this.lastHitEnemy = e.target;
      this.lastHitAt = performance.now();
      if (!soft) {
        const feel = HIT_FEEL[hitTier(e)];
        this.shake(feel.trauma);
        this.input.pad.rumble(feel.rumble);
        // The staff's own blows also move the camera and come back up the player's arms.
        const from = e.attacker === me && !spell ? view.get(e.attacker)?.tf.pos : undefined;
        if (from) {
          const k = motionScale(this.settings.shake);
          this.rig.kick(e.pos.x - from.x, e.pos.z - from.z, feel.kick * kickScale(e.hitstop) * k, feel.fov * k);
          this.player?.strikeRecoil(e.pos, feel.recoil);
        }
        if (e.strike === 'breakCrit') this.flashScreen();
      }
    }
    if (hurt) {
      this.shake(TRAUMA.hurt);
      this.input.pad.rumble(RUMBLE.hurt);
    }
  }

  /**
   * The first hit of each damage kind on an enemy type reveals its icon (plan §4.6), and the first
   * Weak! and the first Resisted of the session each get a toast explaining them.
   */
  private revealHit(view: ReadonlySimView, e: Extract<SimEvent, { type: 'hit' }>): void {
    const def = enemyDef(view.get(e.target));
    if (!def) return;
    this.reveals.reveal(def.id, e.kind, e.affinity);
    // Warded and immune have no toast yet (the HUD hook is the hit event's `warded` flag).
    if ((e.affinity === 'weak' || e.affinity === 'resist') && this.reveals.firstToast(e.affinity)) this.hud.toast(affinityToast(def, e.kind, e.affinity), { fresh: MOMENT_SEC });
  }

  private shake(amount: number): void {
    this.rig.addTrauma(amount * motionScale(this.settings.shake));
  }

  /** A white screen flash (parry), scaled by the screen flashes setting (motion sensitivity). */
  private flashScreen(peak = 0.35): void {
    const k = motionScale(this.settings.flash);
    if (k <= 0) return;
    const el = this.screenFlash;
    el.style.setProperty('--flash-peak', String(peak * k));
    el.classList.remove('go');
    void el.offsetWidth;
    el.classList.add('go');
  }

  /** What the centre of the screen must see past: the player as drawn, and the bull under them. */
  private cameraOccluders(view: ReadonlySimView, p: Readonly<Entity>): CameraOccluder[] {
    const at = this.target;
    const r = PLAYER_BODY.radius;
    const seated = p.riding?.state === 'riding';
    // The player is round: a square turned to face the camera, so it is as wide from every side.
    const out: CameraOccluder[] = [{ x: at.x, z: at.z, yaw: this.rig.yaw, halfWidth: r, halfLength: r, top: at.y + (seated ? CAM.riderTop : CAM.footTop) }];
    const bull = p.riding ? view.get(p.riding.mount) : undefined;
    if (bull) {
      // Seated, the bull stands where the rider is drawn; the sim's own position is a tick ahead of that.
      const { x, y, z } = seated ? { x: at.x, y: bull.tf.pos.y, z: at.z } : bull.tf.pos;
      out.push({ x, z, yaw: bull.tf.yaw, halfWidth: MOUNT.bodyHalfWidth, halfLength: CAM.bullHalfLength, top: y - MOUNT.seatLift + CAM.bullTop });
    }
    return out;
  }

  /** The player's lock target's chest (interpolated with its view), or null when not locked. */
  private lockPoint(view: ReadonlySimView, p: Readonly<Entity> | undefined): THREE.Vector3 | null {
    const id = p?.combat?.lock;
    if (id === null || id === undefined) return null;
    const t = view.get(id);
    if (!t) return null;
    const v = this.world.get(id);
    const pos = v?.root.position ?? t.tf.pos;
    // A giant has a fixed lock point (expansion plan §3.3); everyone else locks at the chest.
    const fixed = enemyDef(t)?.lockPoint;
    if (fixed) {
      const yaw = v?.root.rotation.y ?? t.tf.yaw;
      const f = fixed.forward ?? 0;
      return this.lockPos.set(pos.x + Math.sin(yaw) * f, pos.y + fixed.up, pos.z + Math.cos(yaw) * f);
    }
    const h = v?.height ?? t.body?.height ?? 1.8;
    return this.lockPos.set(pos.x, pos.y + h * 0.6, pos.z);
  }

  /** World → screen pixels through the current camera. */
  private readonly project: Projector = (p) => {
    const v = this.v3.set(p.x, p.y, p.z).project(this.renderer.camera);
    const visible = v.z < 1 && Math.abs(v.x) <= 1.1 && Math.abs(v.y) <= 1.1;
    return { x: ((v.x + 1) / 2) * window.innerWidth, y: ((1 - v.y) / 2) * window.innerHeight, visible };
  };

  private hudCombat(view: ReadonlySimView, p: Readonly<Entity>): HudCombat {
    const v = p.vitals;
    const lock = p.combat?.lock ?? null;
    let enemyId = lock;
    if (enemyId === null && this.lastHitEnemy !== null && performance.now() - this.lastHitAt < ENEMY_BAR_MS) enemyId = this.lastHitEnemy;
    let enemy: HudCombat['enemy'] = null;
    const t = enemyId !== null ? view.get(enemyId) : undefined;
    // A boss has the big bar along the bottom instead (BossHud).
    if (t?.vitals && t.combat?.action?.kind !== 'dead' && !enemyDef(t)?.boss) {
      const tv = this.world.get(t.id);
      const pos = tv?.root.position ?? t.tf.pos;
      const h = tv?.height ?? t.body?.height ?? 1.8;
      const s = this.project({ x: pos.x, y: pos.y + h + 0.35, z: pos.z });
      const def = enemyDef(t);
      enemy = { ...s, name: affixName(t.brain?.affix, def?.name ?? 'Enemy'), hp: t.vitals.hp, hpMax: t.vitals.hpMax, affinities: def ? this.reveals.list(def.id) : [], statuses: hudStatuses(t) };
    }
    const lp = this.lockPoint(view, p);
    const c = p.combat;
    const a = c?.action;
    const counter = c ? counterPrompt(c, view.now) : null;
    return {
      counter: counter ? { ...counter, key: promptLabel(this.input.pad.device, this.input.pad.style, KEYS.heavy, PAD.heavy) } : null,
      player: v ? { hp: v.hp, hpMax: v.hpMax, stamina: v.stamina, staminaMax: v.staminaMax, mana: v.mana, manaMax: v.manaMax, jetFuel: isJetpack(p.progress?.equipment.charm) ? (p.loco?.jet?.fuel ?? 1) : null } : null,
      enemy,
      reticle: lp ? this.project(lp) : null,
      crosshair: this.crosshairState(view, lock),
      spells: v && c
        ? { mana: v.mana, cooldowns: c.cooldowns ?? {}, casting: a?.kind === 'cast' ? a.spell : null, woven: view.now - c.lastHitTick <= WOVEN.window, learned: this.mode === 'world' ? p.progress?.spells : undefined, loadout: p.progress?.loadout, costMult: spellCostMult(p.progress?.equipment.staff) * classSpellCost(p.progress?.class), surge: p.powers?.surge ?? 0 }
        : null,
      wave: view.wave ? { ...view.wave } : null,
      bark: this.barkPoint(view),
    };
  }

  /** The bark on screen, over its resident's head (Pacha L1). */
  private barkPoint(view: ReadonlySimView): HudCombat['bark'] {
    const b = this.barks.current(view.now);
    const e = b ? view.entities.find((x) => x.npc?.id === b.npc) : undefined;
    if (!b || !e) return null;
    const v = this.world.get(e.id);
    const pos = v?.root.position ?? e.tf.pos;
    const h = v?.height ?? e.body?.height ?? 1.8;
    return { ...this.project({ x: pos.x, y: pos.y + h + 0.3, z: pos.z }), text: b.text };
  }

  private crosshairState(view: ReadonlySimView, lock: number | null): HudCombat['crosshair'] {
    const ray = this.rig.aimRay();
    // A gun in hand has its own crosshair (the weapon bar's): one reticle on screen, not two.
    if (lock !== null || this.nav.top || !ray || this.commands.gunLayout) return 'off';
    return view.aimTarget(LOCAL_PLAYER, ray) !== null ? 'enemy' : 'free';
  }

  /** QA timing hooks (dev and QA builds): presses latched and the ticks that took them. */
  private bindQaLog(): void {
    const which = (bits: number) => (bits & BTN.heavy ? 'heavy' : bits & BTN.light ? 'light' : null);
    this.commands.onLatch = (pressed) => {
      const w = which(pressed);
      if (w) qaLog.add({ kind: 'press', what: w });
    };
    this.commands.onTake = (cmd) => {
      const w = which(cmd.pressed);
      if (w) qaLog.add({ kind: 'command', tick: this.sim?.now ?? 0, what: w });
    };
  }

  /**
   * Title and pause: a slow orbit over the yard, or over the world's player start while its cells
   * stream in (paused keeps the frozen scene, and keeps streaming around the player).
   */
  private idleFrame(dt: number): void {
    const w = this.stream;
    if (w && !this.blue && this.state !== 'playing') {
      const p = this.sim?.playerEntity(LOCAL_PLAYER);
      const start = w.start;
      if (p) w.frame({ x: p.tf.pos.x, z: p.tf.pos.z, vx: 0, vz: 0 }, this.sim!.view());
      else if (start) w.frame({ x: start.pos[0], z: start.pos[2], vx: 0, vz: 0 }, null);
    }
    if (this.state === 'paused' || this.state === 'loading') return;
    this.orbit += dt * 0.08;
    const cam = this.renderer.camera;
    const c = w?.start?.pos;
    if (w && c) {
      // Sproutvale: stand at the start and pan slowly across the valley (the start sits near the
      // south edge, so an orbit around it would mostly show the boundary cliff).
      const ground = w.heightAt(c[0], c[2]) ?? c[1];
      const a = Math.sin(this.orbit * 0.6) * 1.1;
      cam.position.set(c[0], ground + 7, c[2] - 6);
      cam.lookAt(c[0] + Math.sin(a) * 60, ground + 2, c[2] + Math.cos(a) * 60);
      this.target.set(c[0], ground, c[2]);
    } else {
      cam.position.set(Math.sin(this.orbit) * 22, 9, Math.cos(this.orbit) * 22);
      cam.lookAt(0, 1.5, 0);
      this.target.set(0, 0, 0);
    }
    this.renderer.follow(this.target);
  }

  /**
   * QA (dev and QA builds): put the player at (x, z). They are held in the air over the cell until
   * its heights are decoded, then set down on the terrain; the sim keeps them frozen until the
   * cell's colliders exist. Moves the sim entity directly: a debug cheat, not a gameplay path.
   */
  qaTeleport(x: number, z: number): boolean {
    const sim = this.sim;
    const p = sim?.playerEntity(LOCAL_PLAYER);
    const region = this.stream?.region;
    if (!sim || !p || !region) return false;
    const y = this.stream!.heightAt(x, z);
    this.placePlayer(x, y ?? region.manifest.heightRange.max + 2, z);
    this.pendingDrop = y === null ? { x, z } : null;
    return true;
  }

  private dropPending(): void {
    const d = this.pendingDrop!;
    const y = this.stream?.heightAt(d.x, d.z) ?? null;
    if (y === null) return;
    this.pendingDrop = null;
    this.placePlayer(d.x, y, d.z);
  }

  private placePlayer(x: number, y: number, z: number): void {
    // A little above the surface: the character controller settles onto it on the first tick.
    const pos = { x, y: y + 0.05, z };
    this.sim!.teleportPlayer(LOCAL_PLAYER, pos);
    this.target.set(pos.x, pos.y, pos.z);
    this.player?.root.position.copy(this.target);
    this.snapCamera(this.rig.yaw);
  }

  // --- Hub visit (src/hub/link.ts): the account, its cloud save and the way back ----------------------

  /** Settle this page's hub visit, then load the save it owns (src/save/slot.ts). Off the boot path. */
  private connectHub(): Promise<HubLink | null> {
    if (this.hubLoad) return this.hubLoad;
    // Hiding the tab, closing it or leaving the page keeps what was earned since the last autosave,
    // as Quit to title does (QA OW-014): the browser's save is written at once; an account's is
    // pushed at once on hide, and sent with keepalive on page exit (src/save/exitSave.ts).
    bindExitSave(() => this.saveOnExit(), saveSlot);
    // Another tab saved: the title shows it, a session in play asks (`onSaveSlot`). Without this event
    // the next Continue or save finds out.
    window.addEventListener('storage', (e) => {
      if (SAVED_MODE) saveSlot.storedElsewhere(e.key);
    });
    this.hubLoad = import('../hub/link')
      .then(async (m) => {
        const visit = m.pageHubVisit();
        this.hubLink = visit.link;
        visit.link.pet.say = (text) => this.tellHub(text);
        const show = () => {
          this.showHub();
          this.sayHubState();
        };
        visit.link.subscribe(show);
        show();
        const link = await visit.ready;
        await saveSlot.followHub(link);
        // Once per browser.
        if (link.status === 'connected' && saveSlot.owner() === 'account' && this.state === 'title') this.tellHub(deviceStaysOnce());
        // The title now shows that owner's save (the account's, or this browser's).
        if (this.state === 'title' && SAVED_MODE) this.readSave();
        show();
        void this.loadHubItems(link);
        void this.loadParty(link, m.cameFromPlaza());
        return link;
      })
      .catch((err: unknown) => {
        console.warn('[hub] not connected', err);
        // A visit had begun: its ticket stays in the address, and a reload tries it.
        if (saveSlot.owner() === 'pending') this.hubFailed = 'not-loaded';
        // No hub after all: the browser's own save.
        void saveSlot.followHub(null).then(() => {
          if (this.state === 'title' && SAVED_MODE) this.readSave();
        });
        return null;
      });
    return this.hubLoad;
  }

  /** The items button, their screen and what is worn (./hubItems.ts). Nothing waits for it: without it the game is as it was. */
  private async loadHubItems(link: HubLink): Promise<void> {
    if (!link.hasItems) return;
    try {
      const { HubItemsFeature } = await lazyImport(() => import('./hubItems'), { label: 'your hub items', stem: 'hubItems', offerReload: false });
      this.hubItems = new HubItemsFeature(link, {
        ui: this.menus.root,
        nav: this.nav,
        compile: this.compileLate,
        changed: () => this.showHub(),
        signIn: () => this.signIn(),
      });
      this.showHub();
    } catch (err) {
      console.warn('[items] the hub items did not load', err);
    }
  }

  /** The party of a hub account. Nothing waits for it: without it the game is as it was. */
  private async loadParty(link: HubLink, fromPlaza: boolean): Promise<void> {
    if (!link.canTravel) return;
    try {
      const { PartyFeature } = await lazyImport(() => import('./party'), { label: 'your party', stem: 'party', offerReload: false });
      this.party = new PartyFeature(link, {
        nav: this.nav, menus: this.menus.root, hud: this.hud.root, tell: (text) => this.hud.toast(text), told: () => this.hud.toastText,
        changed: () => this.showHub(), leave: () => this.leaveWithParty(),
      }, fromPlaza);
      this.showHub();
    } catch (err) {
      console.warn('[party] the party did not load', err);
    }
  }

  /** Every frame and whatever covers the game: the card waits for a quiet moment, so it must know of every fight. */
  private partyFrame(): void {
    if (!this.party) return;
    const p = this.sim?.playerEntity(LOCAL_PLAYER), { pad } = this.input;
    this.party.frame({
      title: this.nav.top === this.menus.title && !this.panels.errorOpen && !this.feedbackHold,
      playing: this.state === 'playing' && !this.groundWait && !this.enteringBlue && !this.panels.veilOpen,
      busy: !p || this.nav.open || this.panels.errorOpen || !!this.feedbackHold || this.spellWheel.open
        || p.combat?.action?.kind === 'dead' || p.combat?.lock != null || !!this.sim?.view().gearLocked(LOCAL_PLAYER),
      key: pad.device === 'touch' ? null : promptLabel(pad.device, pad.style, KEYS.pause, PAD.pause),
    });
  }

  /** "Go": to the plaza the way Return to Hub goes there. The game is held first, as it is in the pause menu. */
  private leaveWithParty(): void {
    this.pause();
    if (MODE !== 'dungeon' || !this.sim) return this.returnToHub();
    this.askLeaveRun(() => {
      this.panels.hideError();
      this.returnToHub();
    });
  }

  /**
   * Tells the other players' room where the player is, every frame and whatever covers the game, or loads
   * them the first time they can be seen.
   */
  private othersFrame(): void {
    const { state, settings: { others: company, quality } } = this;
    if (this.others) {
      this.others.frame({
        mode: this.mode, state, company, dreaming: !!this.sim?.view().dreaming, blue: !!this.blue || this.enteringBlue,
        waiting: this.groundWait, hidden: document.hidden || !!this.feedbackHold,
      }, this.sim?.playerEntity(LOCAL_PLAYER), deviceQuality(quality) === 'low' || !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData);
    } else if (this.othersLoad === 'soon' && state === 'playing' && this.mode === 'world' && company !== 'off' && this.hubLink?.seesOthers) void this.loadOthers(this.hubLink);
  }

  /** Nothing waits for them: without them the game is as it is alone. */
  private async loadOthers(link: HubLink): Promise<void> {
    this.othersLoad = 'loading';
    try {
      const [{ Others, OtherPlayers, Greeting, SocialCalls }, connect] = await Promise.all([
        lazyImport(() => import('../render/views/OtherPlayers'), { label: 'the other players', stem: 'OtherPlayers', offerReload: false }), link.realtime(),
      ]);
      const view = new OtherPlayers({ assets: this.assets, ground: this.groundAt, sink: (x, y, z, stands) => this.stream?.sinkAt(x, y, z, stands) ?? 0, compile: this.compileLate });
      this.renderer.scene.add(view.root);
      this.others = new Others(link, connect, view, ({ room }) => (this.greeting = new Greeting({
        room, view, calls: new SocialCalls(link.api, () => link.status === 'guest'), account: link.playerId, nav: this.nav, menus: this.menus.root, hud: this.hud.root,
        line: (text) => this.rpgHud.feed(text), tell: (text) => this.hud.toast(text, { now: true }), waved: () => this.player?.wave(),
      })));
      this.showHub();
    } catch (err) {
      this.othersLoad = 'failed';
      console.warn('[others] the other players did not load', err);
    }
  }

  /** Compiles what comes in late against the light where the player is now, and in the cave, which has another. */
  private readonly compileLate = async (o: THREE.Object3D): Promise<void> => void (await Promise.all([this.renderer.compile(o), this.renderer.compileFor(o, true, false)]));

  /** The ground's height, for what follows the player (null: in a room, or not loaded). */
  private readonly groundAt = (x: number, z: number): number | null => (this.blue ? null : (this.stream?.heightAt(x, z) ?? null));

  private showHub(): void {
    const link = this.hubLink;
    const owner = saveSlot.owner();
    const safe = saveSlot.safe();
    const failed = link?.failed ?? this.hubFailed;
    this.menus.setHub({
      // Before the hub module loads, a held visit is already signing in.
      status: link ? link.status : owner === 'pending' ? 'connecting' : failed ? 'error' : 'offline',
      label: [link?.accountLabel, this.hubItems?.title].filter(Boolean).join(', '),
      items: this.hubItems !== null,
      nearby: !!this.others?.session.seesOthers,
      trip: !!this.party?.trip,
      error: failed ?? link?.code ?? '',
      owner,
      sync: saveSlot.sync(),
      refusal: saveSlot.refusal(),
      blocked: !safe.here,
      signIn: link?.signInLabel ?? '',
      // While a visit settles, nobody knows yet where the save is.
      ended: owner === 'pending' ? '' : link?.endedText(safe) || (failed ? signInFailedText(failed, safe.here) : ''),
      news: [...this.hubNews, this.party?.news].filter(Boolean).join(' '),
    });
  }

  /** The end of the hub session, or a refusal, is toasted in play, once each (the title and the pause menu say it there). */
  private sayHubState(): void {
    if (this.state !== 'playing') return;
    const link = this.hubLink;
    const safe = saveSlot.safe();
    const toast = this.syncNotices.next({ owner: saveSlot.owner(), sync: saveSlot.sync(), refusal: saveSlot.refusal(), here: safe.here, ended: link?.endedText(safe) });
    if (toast) this.hud.toast(toast);
  }

  /** Something about the account that asks nothing: a line on the title, else a toast. */
  private tellHub(text: string): void {
    if (!text) return;
    if (this.state !== 'title') return this.hud.toast(text);
    this.hubNews.push(text);
    this.showHub();
  }

  /** The account's save, as it was just read or written: it may have earned Pet Scrapjaw (src/hub/scrapjawPet.ts). */
  private checkPet(save: SaveFile | null): void {
    if (saveSlot.owner() === 'account') void this.hubLink?.pet.check(save);
  }

  /** The save slot changed: the chip, a refusal's toast, and a save played on elsewhere. */
  private onSaveSlot(): void {
    this.showHub();
    this.sayHubState();
    if (!saveSlot.conflict()) return;
    // At the title nothing is in play: the title just shows the newer save.
    if (this.state === 'title' && SAVED_MODE) this.readSave();
    else if (this.state === 'playing' || this.state === 'paused') this.askSaveConflict();
    // While a session loads, its first autosave asks.
  }

  /**
   * The account's save was played on from another device or tab since this session loaded it (hub-sdk
   * 0.13.0 `onRemote`, QA OW-ON-001). Before, the next autosave wrote this stale session over it.
   * Now autosave stops and the player picks: load the newer save, or keep playing this one, which
   * then replaces it (the newer one is kept in this browser as a backup).
   */
  /** The Map tab coming up, and a blip every few letters while a dialogue line types out. */
  private menuSounds(dt: number): void {
    const map = this.nav.has(this.gameMenu.screen) && this.gameMenu.tab === 'map';
    if (map && !this.mapShown) this.audio.cue('ui_map_open');
    this.mapShown = map;
    if (!this.rpgMenus.typing) {
      this.blipIn = 0;
      return;
    }
    this.blipIn -= dt;
    if (this.blipIn > 0) return;
    this.blipIn = 0.075;
    this.audio.cue('ui_dialogue_blip');
  }

  private askSaveConflict(): void {
    if (this.conflictPanel && this.panels.errorOpen) return;
    this.holdForPanel();
    this.afterConflict = null;
    this.conflictPanel = this.panels.showChoice('This adventure was played on another device or tab since you loaded it. Load that newer save, or keep playing this one (it replaces the newer save).', [
      {
        label: 'Load the newer save',
        run: () => {
          this.panels.hideError(this.conflictPanel);
          this.conflictPanel = 0;
          const next = this.afterConflict;
          this.afterConflict = null;
          // Nothing of this session is written over the newer save; it is kept beside it as a backup.
          if (this.sim && !this.godUsed) {
            const meta = { savedAt: new Date().toISOString(), build: __BUILD_ID__, region: this.stream?.region?.manifest.id ?? this.bootSave?.region ?? 'sproutvale' };
            const dropped = this.sim.toSave(meta);
            saveSlot.keepAside(MODE === 'dungeon' ? dungeonReturnSave(dropped, this.bootSave) : dropped, false);
          }
          this.droppingSession = true;
          // A dungeon goes back to the overworld's title, which loads the newer save; the page is leaving.
          if (MODE === 'dungeon') return this.leaveDungeon(false);
          try {
            this.quitToTitle();
          } finally {
            this.droppingSession = false;
          }
          saveSlot.resolveConflict('load');
          if (next?.load) next.load();
          else if (this.bootSave) void this.play(this.bootSave);
        },
      },
      {
        label: 'Keep playing this one',
        run: () => {
          this.panels.hideError(this.conflictPanel);
          this.conflictPanel = 0;
          saveSlot.resolveConflict('keep');
          const next = this.afterConflict;
          this.afterConflict = null;
          if (next) next.keep();
          else if (this.state === 'playing' || this.state === 'paused') this.writeSaveNow();
        },
      },
    ]);
  }

  /**
   * Return to Hub (title and pause): save the game in play first, send an unsynced account save with
   * `keepalive`, then leave for the plaza at this game's ring.
   */
  private returnToHub(): void {
    const playing = !!this.sim && (this.state === 'playing' || this.state === 'paused');
    this.saveThen(playing, () => this.returnToHub(), () => void this.leaveForHub(), () => void this.leaveForHub());
  }

  private async leaveForHub(): Promise<void> {
    const link = await this.connectHub();
    await this.party?.settle();
    saveSlot.flushOnExit();
    if (link) link.exitToHub();
    else window.location.assign(`/hub/#from=sproto-open-world`); // the link module failed to load
  }

  /**
   * Sign in, or Create account (title and pause): save the game in play first, as Return to Hub does,
   * then leave for the hub's sign-in screen. A dungeon run would be lost, so it is asked about first.
   */
  private signIn(): void {
    if (MODE === 'dungeon' && this.sim) {
      return this.askLeaveRun(() => {
        this.panels.hideError();
        void this.leaveForSignIn();
      });
    }
    const playing = !!this.sim && (this.state === 'playing' || this.state === 'paused');
    this.saveThen(playing, () => this.signIn(), () => void this.leaveForSignIn(), () => void this.leaveForSignIn());
  }

  private async leaveForSignIn(): Promise<void> {
    const link = await this.connectHub();
    saveSlot.flushOnExit();
    // Back from a dungeon's page the player stands in the overworld: that run is over.
    link?.signIn(MODE === 'dungeon' ? new URL(overworldUrl(window.location.href)).search : undefined);
  }

  /** Leaving ends this dungeon run: only the player's yes does it. */
  private askLeaveRun(leave: () => void): void {
    this.panels.showChoice(LEAVE_RUN, [
      { label: 'Stay', run: () => this.panels.hideError() },
      { label: 'Leave the dungeon', run: leave },
    ], 'Leave the dungeon?');
  }

  // --- Hub feedback window (src/hub/feedback.ts) -----------------------------------------------------

  /** Install the window; the SDK itself listens for N twice from then on. */
  private loadFeedback(): Promise<boolean> {
    this.feedbackLoad ??= Promise.all([
      lazyImport(() => import('../hub/feedback'), { label: 'the feedback window', stem: 'feedback', offerReload: false }),
      import('../hub/link').then((m) => m.connectHub()).catch((err: unknown) => {
        console.warn('[hub] not connected', err);
        return null;
      }),
    ])
      .then(([m, sdk]) => {
        const ok = m.installGameFeedback(this.feedbackHost(), sdk);
        // An error from before it was here gets the window's "Something went wrong" prompt now.
        if (ok) promptFeedback();
        return ok;
      })
      .catch((err: unknown) => {
        console.warn('[feedback] not loaded', err);
        // Asked again later (N, or the next failure).
        this.feedbackLoad = null;
        return false;
      });
    return this.feedbackLoad;
  }

  /** Something stopped play (a start that failed, ground that timed out): the feedback window comes, to report it. */
  private reportFailure(err: unknown): void {
    noteFailure(err);
    // Installed already (or once it is): its "Something went wrong" prompt, for this one.
    void this.loadFeedback().then((ok) => {
      if (ok) promptFeedback();
    });
  }

  private feedbackHost(): FeedbackHost {
    return {
      snapshot: () => this.feedbackSnapshot(),
      hold: () => this.holdForFeedback(),
      release: (token) => this.releaseFeedback(token),
      renderNow: () => this.renderer.render(),
      canvas: () => this.renderer.renderer.domElement,
      onSimEvent: (fn) => {
        this.simEventHook = fn;
      },
    };
  }

  /** Freeze whatever is up (play, a menu, the title) for the feedback window. */
  private holdForFeedback(): FeedbackHold {
    const hold: FeedbackHold = { state: this.state, locked: this.input.locked };
    this.feedbackHold = hold;
    this.commands.clear();
    this.input.clearHeld();
    return hold;
  }

  /** The window closed: back to exactly what `holdForFeedback` found. */
  private releaseFeedback(token: unknown): void {
    const hold = this.feedbackHold;
    if (!hold || token !== hold) return;
    this.feedbackHold = null;
    // The window swallowed key-ups and mouse moves meant for it.
    this.input.clearHeld();
    this.input.consumeMouseDelta();
    this.commands.clear();
    this.loop.reset();
    // Play had the mouse: take it back (closing the window was a click or a key, so the browser allows it).
    if (this.state === 'playing' && hold.locked && !this.nav.open && this.input.pad.device === 'kbm') this.input.requestLock();
  }

  /** A frame while the feedback window holds the game: the scene stays put and the pad is ignored. */
  private feedbackFrame(): void {
    this.polish.mix('paused');
    this.renderer.render();
    this.input.endFrame();
  }

  /** What a feedback note says about this moment. Read only; called once, when the window opens. */
  private feedbackSnapshot(): FeedbackSnapshot {
    const r1 = (n: number) => Math.round(n * 10) / 10;
    const sim = this.sim;
    const p = sim?.playerEntity(LOCAL_PLAYER);
    const pos = p?.tf.pos;
    const prog = p?.progress;
    const region = this.stream?.region?.manifest.id ?? null;
    const place = this.mode === 'world' ? [region ?? 'sproutvale', pos ? zoneAt(pos.x, pos.z) : null, this.renderer.inCave ? 'cave' : null] : [this.mode];
    const boss = sim?.entities.find((e) => e.boss?.state === 'intro' || e.boss?.state === 'fight');
    return {
      level: place.filter(Boolean).join(' · '),
      mode: this.mode,
      ...(pos ? { position: { x: r1(pos.x), y: r1(pos.y), z: r1(pos.z) } } : {}),
      ...(sim ? { gameTime: r1(sim.now * DT) } : {}),
      ...(p
        ? {
            player: {
              hp: p.vitals ? Math.round(p.vitals.hp) : null,
              hpMax: p.vitals?.hpMax ?? null,
              mana: p.vitals ? Math.round(p.vitals.mana) : null,
              stamina: p.vitals ? Math.round(p.vitals.stamina) : null,
              action: p.combat?.action?.kind ?? null,
              locked: p.combat?.lock != null,
              riding: p.riding?.state ?? null,
              level: prog?.level ?? null,
              xp: prog?.xp ?? null,
              sprouts: prog?.sprouts ?? null,
              equipment: prog ? { ...prog.equipment } : null,
              loadout: prog ? [...prog.loadout] : null,
              tonics: prog ? prog.tonics.charges : null,
              tracked: prog?.tracked ?? null,
              lastShrine: prog?.lastShrine ?? null,
            },
          }
        : {}),
      extra: {
        screen: this.state,
        menu: this.nav.top?.el.id ?? null,
        menuTab: this.nav.has(this.gameMenu.screen) ? this.gameMenu.tab : null,
        quests: prog ? Object.entries(prog.quests).filter(([, q]) => q.status === 'active').map(([id, q]) => `${id}@${q.step}`) : [],
        boss: boss ? { def: boss.brain?.def ?? null, hp: boss.vitals ? Math.round(boss.vitals.hp) : null, phase: boss.boss?.phase ?? null } : null,
        wave: sim?.view().wave ?? null,
        tick: sim?.now ?? 0,
        hash: sim?.hash() ?? 0,
        groundWait: this.groundWait,
        device: deviceLabel(this.input.pad),
      },
    };
  }

  /** State for the QA API and the smoke test. */
  qaState(): Record<string, unknown> {
    const p = this.sim?.playerEntity(LOCAL_PLAYER);
    const top = this.nav.top?.el.id ?? null;
    return {
      state: this.state,
      screen: top,
      focused: this.nav.focused()?.textContent ?? null,
      tick: this.sim?.now ?? 0,
      hash: this.sim?.hash() ?? 0,
      device: this.input.pad.device,
      padConnected: this.input.pad.connected,
      /** Whose save is in use (device, pending or account) and its cloud state. */
      save: { owner: saveSlot.owner(), sync: saveSlot.sync() },
      hubItems: this.hubItems?.qa() ?? null,
      others: this.others?.qa() ?? null,
      player: p
        ? {
            id: p.id,
            pos: { ...p.tf.pos },
            yaw: p.tf.yaw,
            grounded: p.loco?.grounded ?? false,
            speed: p.loco?.speed ?? 0,
            action: p.combat?.action?.kind ?? null,
            riding: p.riding?.state ?? null,
            cast: p.combat?.action?.kind === 'cast' ? { ...p.combat.action } : null,
            hp: p.vitals?.hp ?? null,
            mana: p.vitals?.mana ?? null,
            manaMax: p.vitals?.manaMax ?? null,
            cooldowns: { ...(p.combat?.cooldowns ?? {}) },
            lock: p.combat?.lock ?? null,
          }
        : null,
      sandbox: WAVE_SANDBOX,
      mode: this.mode,
      cave: this.renderer.inCave,
      groundWait: this.groundWait,
      waitingForGround: this.sim?.view().waitingForGround ?? false,
      errorAction: this.panels.focusedAction,
      world: this.stream?.qa() ?? null,
      frameStats: { ...this.renderer.frameStats() },
      firstDraw: { ...this.renderer.firstDraw },
      gpuMemory: { ...this.renderer.renderer.info.memory },
      heap: (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null,
      wave: this.sim?.view().wave ?? null,
      projectiles: (this.sim?.entities ?? [])
        .filter((e) => e.projectile)
        .map((e) => ({ id: e.id, model: e.view.model, spell: e.projectile!.spell ?? null, owner: e.projectile!.owner, pos: { ...e.tf.pos }, viewShown: !!this.world.get(e.id) })),
      toast: this.hud.toastText,
      camYaw: this.rig.yaw,
      enemies: (this.sim?.entities ?? [])
        .filter((e) => e.kind === 'enemy' || e.kind === 'boss')
        .map((e) => ({
          id: e.id, def: e.brain?.def ?? null, model: e.view.model, pos: { ...e.tf.pos }, hp: e.vitals?.hp ?? null, action: e.combat?.action?.kind ?? null,
          statuses: Object.keys(e.statuses ?? {}).filter((k) => k !== 'slowAcc'), viewShown: !!this.world.get(e.id),
        })),
      staffMounted: this.player?.staffMounted ?? false,
      clips: this.player?.animator?.clipNames ?? [],
      errorOpen: this.panels.errorOpen,
      drawCalls: this.renderer.renderer.info.render.calls,
      rpg: p?.progress ? JSON.parse(JSON.stringify(p.progress)) : null,
      rpgWorld: this.sim ? JSON.parse(JSON.stringify(this.sim.view().world)) : null,
      interact: this.sim?.view().interactTarget(LOCAL_PLAYER) ?? null,
      expansion: { registered: isExpansionRegistered(), pending: this.sim?.contentPending ?? false },
      choices: this.sim?.view().dialogueChoices(LOCAL_PLAYER) ?? [],
      typing: this.rpgMenus.typing,
      feedbackHeld: this.feedbackHold !== null,
      menuTab: this.nav.has(this.gameMenu.screen) ? this.gameMenu.tab : null,
      menuPick: this.gameMenu.pending,
      hudSlots: this.hud.slotSpells,
      gearLocked: this.sim?.view().gearLocked(LOCAL_PLAYER) ?? false,
      tracker: this.rpgHud.trackerText,
      prompt: this.rpgHud.promptText,
      markerShown: this.rpgHud.markerShown,
      feed: this.rpgHud.feedText,
      saves: this.saves,
      deathShown: this.polish.deathShown,
      objects: (this.sim?.entities ?? [])
        .filter((e) => e.npc || e.interactable || e.pickup)
        .map((e) => ({ id: e.npc?.id ?? e.interactable?.id ?? null, kind: e.npc ? 'npc' : (e.interactable?.kind ?? 'pickup'), used: e.interactable?.used ?? false, pos: { ...e.tf.pos }, viewShown: !!this.world.get(e.id) })),
    };
  }
}

/** The statuses under an enemy's health bar: Frozen replaces Chill while it lasts. */
function hudStatuses(t: Readonly<Entity>): HudStatus[] {
  const s = t.statuses;
  const out: HudStatus[] = [];
  if (s?.burn) out.push({ id: 'burn', stacks: 1 });
  if (t.combat?.action?.kind === 'frozen') out.push({ id: 'frozen', stacks: 1 });
  else if (s?.chill) out.push({ id: 'chill', stacks: s.chill.stacks });
  if (s?.shock) out.push({ id: 'shock', stacks: 1 });
  return out;
}

/** Kick off physics while the shell loads; exported for main.ts. */
export function startPhysics(): Promise<void> {
  return initPhysics();
}

/**
 * The compass bar's width: 440 px, narrower on a small window so it clears the health bar (App passes
 * it to the HUD on resize). The same sum as `.compass` in styles.css.
 */
function compassWidth(): number {
  const w = window.innerWidth;
  // Narrow windows put it right of the vitals (hudCompact.css), in what is left of the top row.
  if (w <= 560) return Math.max(120, Math.min(200, w - 200));
  return Math.max(200, Math.min(440, Math.round(w * 0.6), w - 590));
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
