import { canWield, classOf, isClassId } from '../content/classes';
import { DUNGEONS } from '../content/dungeons/catalog';
import { isExpansionRegistered } from '../content/expansionState';
import { ITEMS, STARTING_GEAR, TONIC } from '../content/items';
import { MASTERY_MAX_RANK, MASTERY_XP } from '../content/mastery';
import { installed, isJetPart } from '../content/jetpack';
import { emptyRelics } from '../content/relics';
import { LEVEL_CAP, SKILL_IDS, SKILL_MAX_RANK, pointsForLevel } from '../content/progression';
import { QUESTS } from '../content/quests';
import { LOADOUT_SLOTS, SPELLS, type SpellId } from '../content/spells';
import { WEAPON_SLOTS, defaultAbilities, defaultAmmo } from '../sim/entity';
import { attunedSet } from '../sim/systems/loadout';
import { reconcileRelics, validRelicProgress } from '../sim/systems/relics';
import { holdsExpansionIds } from './expansionHold';
import { SAVE_SCHEMA, type SaveFile } from './schema';

/**
 * Save migrations (plan §2.8, unification plan §4.2): one step per schema version, v → v + 1.
 * Each has a fixture save and a test (tests/save). Pure.
 *
 *   v1 (M3 draft): `player.potions: number` and no `tonics`; no `tracked`; no `discoveredShrines`.
 *   v2: `player.tonics: { charges, max }`, `tracked`, `discoveredShrines`.
 *   v3 (C1): `player.loadout` (4 spell slots) and `player.skills` (the skill tree) replace
 *       `player.attrs`; `points` are skill points (2 per level-up).
 *   v4: `player.relics` (3 relic sockets, 1 totem, the keepsakes won). Old saves start empty, and
 *       reconcile hands over the keepsakes their finished quests and steps already gave.
 *   v5: `player.class` (content/classes.ts), chosen when a save is made. Every older save is a Wizard's,
 *       and a Wizard's save may leave the field out.
 *   v6 (U0): Gunslinger skills (`marksmanship`, `handling`, `logistics`), 4-slot `weapons` bar +
 *       `activeWeaponSlot`, `guns[]` stash, `ammo`, `abilities`, `dungeonProgress`, and `pepe_warrior`
 *       class alongside `wizard | soldier | pepe`.
 *   v7: `player.attuned`, the spells a shrine attuned (at most 9): the loadout's first, then the rest
 *       the save knows.
 */
type Raw = Record<string, unknown> & { schema?: unknown };

const STEPS: Record<number, (s: Raw) => Raw> = {
  1: (s) => {
    const player = { ...(s.player as Record<string, unknown>) };
    const potions = typeof player.potions === 'number' ? player.potions : 3;
    delete player.potions;
    player.tonics = { charges: potions, max: Math.max(3, potions) };
    player.tracked ??= null;
    player.discoveredShrines ??= player.lastShrine ? [player.lastShrine] : [];
    return { ...s, schema: 2, player };
  },
  2: (s) => {
    const player = { ...(s.player as Record<string, unknown>) };
    // The loadout: every known spell in the slot it was fixed to before C1.
    const V2_SLOTS = ['bolt', 'blast', 'frostNova', 'chainZap'];
    const known = Array.isArray(player.spells) ? player.spells : [];
    player.loadout = V2_SLOTS.map((id) => (known.includes(id) ? id : null));
    // Attributes become skills rank for point; anything over the rank cap comes back as points.
    const attrs = (player.attrs && typeof player.attrs === 'object' ? player.attrs : {}) as Record<string, unknown>;
    const rank = (k: string) => (typeof attrs[k] === 'number' && Number.isFinite(attrs[k]) ? Math.max(0, Math.floor(attrs[k] as number)) : 0);
    const from = { spellPower: rank('arcana'), protection: 0, focus: 0, attack: rank('might'), defense: rank('vitality'), stamina: rank('endurance') };
    const skills = Object.fromEntries(Object.entries(from).map(([k, v]) => [k, Math.min(SKILL_MAX_RANK, v)]));
    const spent = Object.values(skills).reduce((a, b) => a + b, 0);
    delete player.attrs;
    player.skills = skills;
    // Nobody loses points: total points become the new rate's 2 per level-up.
    const level = typeof player.level === 'number' ? player.level : 1;
    const oldTotal = Object.values(from).reduce((a, b) => a + b, 0) + (typeof player.points === 'number' ? player.points : 0);
    player.points = Math.max(pointsForLevel(level), oldTotal) - spent;
    return { ...s, schema: 3, player };
  },
  3: (s) => {
    const player = { ...(s.player as Record<string, unknown>) };
    player.relics = emptyRelics();
    return { ...s, schema: 4, player };
  },
  // Nothing to add: a save without a class is a Wizard's.
  4: (s) => ({ ...s, schema: 5 }),
  5: (s) => {
    const player = { ...(s.player as Record<string, unknown>) };
    const skills = isTable(player.skills) ? { ...player.skills } : {};
    skills.marksmanship ??= 0;
    skills.handling ??= 0;
    skills.logistics ??= 0;
    player.skills = skills;
    const eq = isTable(player.equipment) ? player.equipment : {};
    const staff = typeof eq.staff === 'string' ? eq.staff : null;
    player.weapons ??= [staff, null, null, null];
    player.activeWeaponSlot ??= 0;
    player.guns ??= [];
    player.ammo ??= defaultAmmo();
    player.abilities ??= defaultAbilities();
    player.dungeonProgress ??= {};
    return { ...s, schema: 6, player };
  },
  6: (s) => {
    const player = { ...(s.player as Record<string, unknown>) };
    const known = Array.isArray(player.spells) ? (player.spells as SpellId[]) : [];
    const loadout = Array.isArray(player.loadout) ? (player.loadout as (SpellId | null)[]) : [];
    player.attuned = attunedSet(undefined, known, loadout);
    return { ...s, schema: 7, player };
  },
};

export class SaveError extends Error {}

/** Bring any known older save up to SAVE_SCHEMA. Throws SaveError for unknown or newer versions. */
export function migrate(raw: unknown): SaveFile {
  if (!raw || typeof raw !== 'object') throw new SaveError('not an object');
  let s = raw as Raw;
  if (typeof s.schema !== 'number' || !Number.isInteger(s.schema) || s.schema < 1) throw new SaveError('no schema version');
  if (s.schema > SAVE_SCHEMA) throw new SaveError(`made by a newer build (schema ${s.schema})`);
  while ((s.schema as number) < SAVE_SCHEMA) {
    const step = STEPS[s.schema as number];
    if (!step) throw new SaveError(`no migration from schema ${s.schema}`);
    s = step(s);
  }
  const valid = validate(retireGunfire(s));
  // A save naming content the base game doesn't have, before the expansion has loaded, is kept as it
  // is: those ids may be the expansion's. Once it is registered, the same save migrates in full.
  return holdsExpansionIds(valid) ? bound(valid, true) : bound(reconcile(valid));
}

/**
 * Gunfire was a spell until guns got their own trigger; it is gone from the spell table, so a save
 * that names it would not validate. The Soldier, who had it in the Arcane Bolt's place, gets the
 * bolt back; anyone else just loses it.
 */
function retireGunfire(s: Raw): Raw {
  const p = s.player;
  if (!isTable(p) || !Array.isArray(p.spells) || !p.spells.includes('gunfire')) return s;
  const to = p.class === 'soldier' && !p.spells.includes('bolt') ? 'bolt' : null;
  const swap = (id: unknown): unknown => (id === 'gunfire' ? to : id);
  const spells = [...new Set(p.spells.map(swap).filter((id) => id !== null))];
  const loadout = Array.isArray(p.loadout) ? p.loadout.map(swap) : p.loadout;
  return { ...s, player: { ...p, spells, loadout } };
}

const isTable = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** A finite number, zero or more (JSON can spell Infinity as 1e999). */
const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isCount = (v: unknown): v is number => isAmount(v) && Number.isInteger(v);

/** Shape check: a save that would crash the game is treated as damaged. */
function validate(s: Raw): SaveFile {
  const p = s.player as Record<string, unknown> | undefined;
  const w = s.world as Record<string, unknown> | undefined;
  const ok =
    !!p && !!w && isCount(p.level) && p.level >= 1 && p.level <= LEVEL_CAP && isAmount(p.xp) && isAmount(p.sprouts) &&
    isCount(p.points) &&
    validSkills(p.skills) && validSpells(p.spells) && validLoadout(p.loadout, p.spells) && isTable(p.equipment) &&
    validWeapons(p.weapons) && validActiveWeaponSlot(p.activeWeaponSlot) && validGuns(p.guns) &&
    validAmmo(p.ammo) && validAbilities(p.abilities) && validDungeonProgress(p.dungeonProgress) &&
    isTable(p.inventory) && Object.values(p.inventory).every(isCount) && isTable(p.quests) &&
    (p.jetParts === undefined || (isTable(p.jetParts) && Object.values(p.jetParts).every(isCount))) &&
    isTable(p.tonics) && isCount(p.tonics.charges) && isCount(p.tonics.max) && (p.tonics.owed === undefined || isCount(p.tonics.owed)) &&
    Array.isArray(p.discoveredShrines) &&
    validRelicProgress(p.relics) && (p.class === undefined || isClassId(p.class)) &&
    isTable(w.flags) && Array.isArray(w.openedChests) && Array.isArray(w.killedUniques);
  if (!ok) throw new SaveError('missing fields');
  return s as unknown as SaveFile;
}

/** Every known spell is one the game has; until the expansion has loaded, one it may have (Pacha's: expansionHold.ts holds the save). */
const validSpells = (v: unknown): boolean => Array.isArray(v) && v.every((x) => typeof x === 'string' && (Object.hasOwn(SPELLS, x) || !isExpansionRegistered()));

/**
 * A sound save can still outlive the content it names. What the game no longer has is let go, gear
 * that isn't owned comes off, and a quest that changed resumes where it can: the save plays on.
 */
function reconcile(s: SaveFile): SaveFile {
  const p = s.player;
  const inventory = Object.fromEntries(Object.entries(p.inventory).filter(([id]) => Object.hasOwn(ITEMS, id)));
  const owned = (id: string | null | undefined, kind: string): id is string => !!id && Object.hasOwn(ITEMS, id) && ITEMS[id].kind === kind && inventory[id] > 0;
  const worn = (id: string, kind: string, starter: string): string => {
    if (owned(id, kind)) return id;
    inventory[starter] = Math.max(1, inventory[starter] ?? 0);
    return starter;
  };
  // Any class can wield any owned staff or gun; unowned or unknown weapons fall back to the class starter.
  const weapon = (id: string): string => {
    const starter = classOf(p.class).startWeapon;
    if (owned(id, 'staff') && canWield(p.class, ITEMS[id])) return id;
    inventory[starter] = Math.max(1, inventory[starter] ?? 0);
    return starter;
  };
  const equipment = {
    staff: weapon(p.equipment.staff),
    robe: worn(p.equipment.robe, 'robe', STARTING_GEAR.robe),
    charm: owned(p.equipment.charm, 'charm') ? p.equipment.charm : null,
  };
  const guns = p.guns ?? [];
  const gunUids = new Set(guns.map((g) => g.uid));
  const activeWeaponSlot = p.activeWeaponSlot ?? 0;
  const weapons = (p.weapons ?? [equipment.staff, null, null, null]).map((slot) => {
    if (slot === null) return null;
    if (gunUids.has(slot)) return slot;
    return owned(slot, 'staff') && canWield(p.class, ITEMS[slot]) ? slot : null;
  });
  if (weapons[activeWeaponSlot] === null) weapons[activeWeaponSlot] = equipment.staff;
  else if (!gunUids.has(weapons[activeWeaponSlot]!)) equipment.staff = weapons[activeWeaponSlot]!;
  const quests: SaveFile['player']['quests'] = {};
  for (const [id, q] of Object.entries(p.quests)) {
    if (!isTable(q) || !Object.hasOwn(QUESTS, id)) continue;
    const steps = QUESTS[id].steps;
    const step = Math.min(isCount(q.step) ? q.step : 0, steps.length - 1);
    const size = steps[step].objectives.length;
    const fits = step === q.step && Array.isArray(q.progress) && q.progress.length === size && q.progress.every(isAmount);
    quests[id] = q.status !== 'active' || fits ? q : { ...q, step, progress: new Array<number>(size).fill(0) };
  }
  const tracked = p.tracked && quests[p.tracked]?.status === 'active' ? p.tracked : null;
  // Keepsakes come from step onComplete, quest rewards and world flags (bonus feats, the mill lever),
  // which never fire again for finished work: a save from before v4 (or before a keepsake was added to
  // a step, or with a bonus flag set before the relics read it) is handed what it already won.
  const relics = reconcileRelics(p.relics ?? emptyRelics(), quests, s.world.flags);
  const attuned = attunedSet(p.attuned, p.spells, p.loadout);
  // Jetpack parts the game no longer has are let go; a count past a part's room is cut to it.
  const jetParts = p.jetParts && Object.fromEntries(Object.keys(p.jetParts).filter(isJetPart).map((id) => [id, installed(p.jetParts, id)]));
  return { ...s, player: { ...p, inventory, equipment, weapons, activeWeaponSlot, guns, quests, tracked, relics, attuned, ...(jetParts ? { jetParts } : {}) } };
}


/**
 * The most a save may hold (QA OW-018). Play never comes near these; a hand-edited save, or a cloud
 * save from a tampered client, is held to them on load instead of carrying 1e15 Sprouts or 9999
 * tonics, or lists long enough to slow every lookup the sim makes in them.
 */
export const SAVE_LIMITS = Object.freeze({
  sprouts: 999_999_999,
  xp: 999_999_999,
  /** Tonic charges: the base flask, the most any charm adds, and the flask upgrade (read live: the expansion's charms count once loaded). */
  get tonics(): number {
    return TONIC.charges + Math.max(0, ...Object.values(ITEMS).map((d) => d.charm?.tonicCharges ?? 0)) + 1;
  },
  /** One item's count. */
  stack: 9_999,
  /** One ammo reserve, or one magazine. */
  ammo: 9_999,
  /** Guns in the procedural stash. */
  guns: 64,
  /** Found shrines, opened chests, killed uniques: each list. */
  ids: 1_024,
  /** A shrine, chest, unique or flag name. */
  idLength: 128,
  /** World flags. */
  flags: 1_024,
  /** A flag's value, either way (flags count rests, buys and stages). */
  flagValue: 1_000_000_000,
  /** A dungeon's best time in 60 Hz ticks: a day. */
  ticks: 60 * 60 * 60 * 24,
});

const upTo = (n: number, max: number): number => Math.min(n, max);
const isName = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= SAVE_LIMITS.idLength;
/** Names only, each once, at most `SAVE_LIMITS.ids` of them (first kept). Garbage is let go. */
const names = (v: readonly unknown[]): string[] => [...new Set(v.filter(isName))].slice(0, SAVE_LIMITS.ids);
const objectiveTarget = (o: { kind: string; count?: number }): number => (o.kind === 'kill' || o.kind === 'collect' || o.kind === 'feat' ? o.count ?? 1 : 1);

/**
 * Magic Mastery (optional, no schema bump, like `attuned`): a rank 1–10, its XP, and no more unspent
 * points than its ranks gave. Anything else is let go, and the save loads at rank 1.
 */
function boundMastery(v: unknown): SaveFile['player']['mastery'] {
  if (!isTable(v) || !isCount(v.rank) || v.rank < 1 || v.rank > MASTERY_MAX_RANK || !isAmount(v.xp) || !isCount(v.points)) return undefined;
  return { rank: v.rank, xp: upTo(v.xp, MASTERY_XP[MASTERY_MAX_RANK - 1]), points: upTo(v.points, v.rank - 1) };
}

/**
 * Hold a sound save to SAVE_LIMITS (after reconcile, so only content the game has is left to bound).
 * Amounts are clamped, lists filtered to what they may hold and cut to length: the save plays on.
 * `held` (a save naming content not loaded yet): what depends on that content is left as it is.
 */
function bound(s: SaveFile, held = false): SaveFile {
  const p = s.player;
  const spent = SKILL_IDS.reduce((a, k) => a + p.skills[k], 0);
  const tonicCap = held ? Infinity : SAVE_LIMITS.tonics;
  const tonicMax = upTo(p.tonics.max, tonicCap);
  const tonics = { ...p.tonics, max: tonicMax, charges: upTo(p.tonics.charges, tonicMax) };
  // A debt is charges a smaller flask took: never more than the biggest flask holds.
  if (tonics.owed !== undefined) tonics.owed = upTo(tonics.owed, tonicCap);
  const inventory = Object.fromEntries(Object.entries(p.inventory).map(([id, n]) => [id, upTo(n, SAVE_LIMITS.stack)]));
  const a = p.ammo;
  const ammo = a && { ...a, light: upTo(a.light, SAVE_LIMITS.ammo), shells: upTo(a.shells, SAVE_LIMITS.ammo), sniper: upTo(a.sniper, SAVE_LIMITS.ammo), rockets: upTo(a.rockets, SAVE_LIMITS.ammo) };
  const guns = p.guns?.slice(0, SAVE_LIMITS.guns).map((g) => ({ ...g, level: upTo(g.level, LEVEL_CAP), ammoInMag: upTo(g.ammoInMag, SAVE_LIMITS.ammo) }));
  // Never validated before v6 grew it; the sim repairs a bad entry, but not a list that isn't one.
  const mags = Array.isArray(p.mags)
    ? p.mags.slice(0, WEAPON_SLOTS).map((m) => (isTable(m) && typeof m.id === 'string' && typeof m.n === 'number' && Number.isFinite(m.n)
      ? { id: m.id, n: Math.max(0, upTo(Math.floor(m.n), SAVE_LIMITS.ammo)) }
      : null))
    : p.mags === undefined ? undefined : [];
  const dungeonProgress = p.dungeonProgress && Object.fromEntries(Object.entries(p.dungeonProgress)
    .filter(([id]) => Object.hasOwn(DUNGEONS, id))
    .map(([id, d]) => [id, d.bestTimeTicks === undefined ? d : { ...d, bestTimeTicks: upTo(d.bestTimeTicks, SAVE_LIMITS.ticks) }]));
  const quests = Object.fromEntries(Object.entries(p.quests).map(([id, q]) => {
    if (q.status !== 'active' || !Array.isArray(q.progress) || !Object.hasOwn(QUESTS, id)) return [id, q];
    const objectives = QUESTS[id].steps[q.step]?.objectives ?? [];
    return [id, { ...q, progress: q.progress.map((n, i) => (objectives[i] ? upTo(n, objectiveTarget(objectives[i])) : n)) }];
  }));
  const { mastery: _m, lastOverworldShrine: _w, dropsTaken: _t, ...rest } = p;
  void _m;
  void _w;
  void _t;
  const mastery = boundMastery(p.mastery);
  const player = {
    ...rest,
    ...(mastery ? { mastery } : {}),
    // The Waystone's way back (optional, like `mastery`): a shrine's name, or nothing.
    ...(isName(p.lastOverworldShrine) ? { lastOverworldShrine: p.lastOverworldShrine } : {}),
    // The camps whose `dropOnce` items were taken (optional, like `mastery`): a list of names, held like the others.
    ...(Array.isArray(p.dropsTaken) ? { dropsTaken: names(p.dropsTaken) } : {}),
    xp: upTo(p.xp, SAVE_LIMITS.xp),
    sprouts: upTo(p.sprouts, SAVE_LIMITS.sprouts),
    // No more points than ranks left to buy: every rank costs one, and a respec gives them all back.
    points: upTo(p.points, Math.max(0, SKILL_IDS.length * SKILL_MAX_RANK - spent)),
    tonics,
    inventory,
    spells: [...new Set(p.spells)],
    lastShrine: isName(p.lastShrine) ? p.lastShrine : null,
    discoveredShrines: names(p.discoveredShrines),
    quests,
    ...(ammo ? { ammo } : {}),
    ...(guns ? { guns } : {}),
    ...(mags ? { mags } : {}),
    ...(dungeonProgress ? { dungeonProgress } : {}),
  };
  const flags: Record<string, number> = {};
  let kept = 0;
  for (const [k, v] of Object.entries(s.world.flags)) {
    if (kept >= SAVE_LIMITS.flags) break;
    if (!isName(k) || typeof v !== 'number' || !Number.isFinite(v)) continue;
    flags[k] = Math.max(-SAVE_LIMITS.flagValue, upTo(v, SAVE_LIMITS.flagValue));
    kept++;
  }
  const world = { ...s.world, flags, openedChests: names(s.world.openedChests), killedUniques: names(s.world.killedUniques) };
  return { ...s, player, world };
}

/** Every skill present, an integer rank 0–10. */
function validSkills(v: unknown): boolean {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return SKILL_IDS.every((k) => typeof s[k] === 'number' && Number.isInteger(s[k]) && (s[k] as number) >= 0 && (s[k] as number) <= SKILL_MAX_RANK);
}

/** Four slots, each null or a known spell, no spell twice. */
function validLoadout(v: unknown, spells: unknown): boolean {
  if (!Array.isArray(v) || v.length !== LOADOUT_SLOTS || !Array.isArray(spells)) return false;
  const used = v.filter((x) => x !== null);
  return used.every((x) => typeof x === 'string' && spells.includes(x)) && new Set(used).size === used.length;
}

/** Four weapon bar slots, each null or a string id/uid. */
function validWeapons(v: unknown): boolean {
  return Array.isArray(v) && v.length === WEAPON_SLOTS && v.every((x) => x === null || typeof x === 'string');
}

/** Active weapon bar index: integer 0..3. */
function validActiveWeaponSlot(v: unknown): boolean {
  return isCount(v) && v < WEAPON_SLOTS;
}

/** Procedural gun stash entries. */
function validGuns(v: unknown): boolean {
  if (!Array.isArray(v)) return false;
  return v.every((g) =>
    isTable(g) &&
    typeof g.uid === 'string' &&
    typeof g.seed === 'number' && Number.isFinite(g.seed) &&
    isCount(g.level) &&
    typeof g.type === 'string' &&
    typeof g.quality === 'string' &&
    (g.element === null || typeof g.element === 'string') &&
    isTable(g.parts) && Object.values(g.parts).every((x) => typeof x === 'string') &&
    (g.wacky === null || typeof g.wacky === 'string') &&
    isCount(g.ammoInMag),
  );
}

/** Ammo reserves table. */
function validAmmo(v: unknown): boolean {
  return isTable(v) && isCount(v.light) && isCount(v.shells) && isCount(v.sniper) && isCount(v.rockets);
}

/** Movement ability unlock flags. */
function validAbilities(v: unknown): boolean {
  return isTable(v) &&
    typeof v.slide === 'boolean' &&
    typeof v.dash === 'boolean' &&
    typeof v.doubleJump === 'boolean' &&
    typeof v.grapple === 'boolean';
}

/** Dungeon clear state map. */
function validDungeonProgress(v: unknown): boolean {
  return isTable(v) && Object.values(v).every((d) =>
    isTable(d) &&
    typeof d.cleared === 'boolean' &&
    (d.bestTimeTicks === undefined || isCount(d.bestTimeTicks)),
  );
}
