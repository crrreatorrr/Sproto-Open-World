import { ENEMIES } from '../../src/content/enemies';
import { DROPS } from '../../src/content/loot';
import { MASTERY_MAX_RANK, MASTERY_XP, PACHA_MASTERY_MULT } from '../../src/content/mastery';
import * as pacha from '../../src/content/packs/pacha/index';
import { PACHA_CREATURE_CAMPS } from '../../src/content/packs/pacha/creatures';
import { PACHA_QUEST_DEFS, TRIAL_RANK, HEARTWOOD_RANK } from '../../src/content/packs/pacha/quests';
import { RANKS, masteryTrial, rankConstruct } from '../../src/content/packs/pacha/ranks';
import { PACHA_TRIAL_REGION } from '../../src/content/packs/pacha/trials';
import { PACHA_TOMES } from '../../src/content/packs/pacha/shop';
import { PACHA_STAFF_ITEMS } from '../../src/content/packs/pacha/staffs';
import { LEVEL_CAP, xpForLevel } from '../../src/content/progression';
import type { Effect } from '../../src/content/quests';
import type { RegionContent } from '../../src/content/world/sproutvaleContent';

/**
 * Act Two's route as a ledger (implementation plan §8 Q1): what a player earns walking Pacha's main
 * path and its side quests in order, read off the content itself, so it reruns whenever the numbers
 * change. Each step is the camps cleared on the way (once each, every kill a spell kill, as every
 * Pacha kill nearly is: they're warded), the bosses and hunts, the quests' rewards, and the caches
 * found there. Mastery XP is the kill XP ×`PACHA_MASTERY_MULT`; Sprouts are each drop table's mean.
 *
 * A trial asks for a rank (`TRIAL_RANK`, the Heartwood's 6). Reached late, the player grinds: the
 * ledger counts the clears of that land's camps it takes. Reached two or more ranks early, the
 * trial's rank stops meaning anything. The Mastery Trials are done as soon as their rank opens
 * (their Construct's kill and their reward both count). Tomes are bought as soon as they open and
 * the purse allows.
 */

export interface Step {
  id: string;
  /** What the step adds: kill XP, Mastery XP, Sprouts. */
  xp: number;
  mxp: number;
  sprouts: number;
  /** After the step. */
  level: number;
  rank: number;
  totalMxp: number;
  purse: number;
  /** A trial or the Heartwood's gate at this step: the rank it asks and the rank the player has on arriving. */
  gate?: { asks: number; had: number; grind: number };
  bought: string[];
}

const mean = (r: readonly [number, number]) => (r[0] + r[1]) / 2;
const killXp = (def: string) => ENEMIES[def]?.xp ?? 0;
const killSprouts = (def: string) => (DROPS[def] ? mean(DROPS[def].sprouts) : 0);

const camps = (land: string) => PACHA_CREATURE_CAMPS.filter((c) => c.id.startsWith(`pacha_camp_${land}_`)).flatMap((c) => c.members.map((m) => m.def));
const rewards = (quest: string): Effect[] => PACHA_QUEST_DEFS[quest]?.rewards ?? [];

/** Every chest the Pacha pack places (in Pacha and abroad, P5b's caches included once merged). */
function chests(): { id: string; sprouts: number; mxp: number }[] {
  const tables = pacha as unknown as Record<string, Partial<RegionContent> | undefined>;
  const regions = tables.PACHA_PACK_REGION ? [tables.PACHA_PACK_REGION] : [tables.PACHA_REGION, tables.PACHA_ABROAD].filter(Boolean);
  const seen = new Set<string>();
  const out: { id: string; sprouts: number; mxp: number }[] = [];
  for (const r of regions) {
    for (const c of r?.chests ?? []) {
      if (seen.has(c.chest.id)) continue;
      seen.add(c.chest.id);
      out.push({ id: c.chest.id, sprouts: c.chest.sprouts ?? 0, mxp: (c.chest as { masteryXp?: number }).masteryXp ?? 0 });
    }
  }
  return out;
}

/** A step of the route: who dies, which quests finish, which caches are found (by id test). */
interface RouteStep {
  id: string;
  kills?: string[];
  quests?: string[];
  caches?: (id: string) => boolean;
  /** The rank this step's trial asks for, and the land whose camps a player grinds for it. */
  gate?: { rank: number; land: string };
}

const LANDS = ['embers', 'frost', 'storms', 'library'] as const;
const VERSE: Record<(typeof LANDS)[number], keyof typeof TRIAL_RANK> = { embers: 'embers', frost: 'frost', storms: 'storms', library: 'bells' };
const WARDEN: Record<(typeof LANDS)[number], string> = { embers: 'thrice_burnt', frost: 'old_winterbloom', storms: 'stormherd', library: 'unwritten' };
const QUEST: Record<(typeof LANDS)[number], string> = { embers: 'q_trial_embers', frost: 'q_trial_frost', storms: 'q_trial_storms', library: 'q_trial_bells' };
const GROVE_LAND: Record<(typeof LANDS)[number], string> = { embers: 'emberbloom', frost: 'rimepetal', storms: 'stormthistle', library: 'library' };

/** Act Two in order: the Glade, the lessons, the four lands with a hunt where it lies, the Heartwood, then the side quests. */
export const ROUTE: readonly RouteStep[] = [
  { id: 'Waking in Pacha', quests: ['q_waking_in_pacha'] },
  { id: 'Glade and Spellcourt camps, the Ropes of Magic', kills: [...camps('glade'), ...camps('spellcourt')], quests: ['q_ropes_of_magic'] },
  { id: "The Wizard's Gifts", quests: ['q_wizards_gifts'], caches: (id) => id.includes('glade') || id === 'cache_ley_sproutvale_1' },
  { id: 'Hunt: Nightcap (Glade)', kills: ['nightcap'] },
  ...LANDS.flatMap((land): RouteStep[] => [
    {
      id: `Trial of ${VERSE[land][0].toUpperCase()}${VERSE[land].slice(1)}: camps, ${WARDEN[land]}`,
      kills: [...camps(land), ...(land === 'storms' ? ['conductor_totem', 'conductor_totem'] : []), WARDEN[land]],
      quests: [QUEST[land]],
      caches: (id) => id.includes(GROVE_LAND[land]) || id.includes(land),
      gate: { rank: TRIAL_RANK[VERSE[land]], land },
    },
    ...(land === 'library' ? [{ id: 'Hunts: Ink Tyrant (Library), then Spark of the Herd (Storms)', kills: ['ink_tyrant', 'spark_of_the_herd'], quests: ['q_lucid_hunts'] }] : []),
  ]),
  // The Unsung and one wave of its Nightmare Sprouts (they come back while it stands: a player who
  // stays to farm them earns more).
  { id: 'The Unsung (Heartwood)', kills: ['unsung', ...(PACHA_TRIAL_REGION.enemies ?? []).filter((e) => e.def === 'nightmare_sprout').map((e) => e.def)], quests: ['q_the_unsung', 'q_last_verse'], gate: { rank: HEARTWOOD_RANK, land: 'library' } },
  { id: 'Side quests: Lost Pages, Ley Lines, Dream Secrets, Pip', quests: ['q_lost_pages', 'q_ley_lines', 'q_dream_secrets', 'q_pips_echo'], caches: () => true },
];

export interface RouteOpts {
  table?: readonly number[];
  mult?: number;
  /** Sprouts the player walks in with. */
  purse?: number;
  /** Level on arrival. */
  level?: number;
  /** Fennel's two staffs are bought too, when their rank opens. */
  fennel?: boolean;
}

const levelOf = (xp: number) => {
  let l = 1;
  while (l < LEVEL_CAP && xp >= xpForLevel(l + 1)) l++;
  return l;
};

/** Walk the route. Afterwards, `grindToTen` is how many clears of a Library camp (the richest) rank 10 still needs. */
export function walkRoute(o: RouteOpts = {}): { steps: Step[]; grindToTen: number; campMxp: number } {
  const table = o.table ?? MASTERY_XP;
  const mult = o.mult ?? PACHA_MASTERY_MULT;
  const rankOf = (m: number) => {
    let r = 1;
    while (r < MASTERY_MAX_RANK && m >= table[r]) r++;
    return r;
  };
  const all = chests();
  const taken = new Set<string>();
  const doneTrials = new Set<number>();
  const shop = [
    ...PACHA_TOMES.map((t) => ({ id: t.tome, rank: t.rank, price: t.price })),
    ...(o.fennel ? Object.values(PACHA_STAFF_ITEMS).filter((s) => s.price).map((s) => ({ id: s.id, rank: s.id.endsWith('_7') ? 7 : 9, price: s.price! })) : []),
  ];
  const owned = new Set<string>();
  let xp = xpForLevel(o.level ?? 20);
  let mxp = 0;
  let purse = o.purse ?? 0;
  const steps: Step[] = [];
  const richest = PACHA_CREATURE_CAMPS.map((c) => c.members.reduce((n, m) => n + killXp(m.def), 0)).reduce((a, b) => Math.max(a, b), 0);

  const apply = (e: Effect, acc: { xp: number; mxp: number; sprouts: number }) => {
    if ('xp' in e) acc.xp += e.xp;
    if ('currency' in e) acc.sprouts += e.currency;
    if ('masteryXp' in e) acc.mxp += e.masteryXp;
    if ('masteryRank' in e) acc.mxp += Math.max(0, table[Math.min(MASTERY_MAX_RANK, e.masteryRank) - 1] - (mxp + acc.mxp));
  };

  for (const s of ROUTE) {
    const acc = { xp: 0, mxp: 0, sprouts: 0 };
    let gate: Step['gate'];
    if (s.gate) {
      const had = rankOf(mxp);
      let grind = 0;
      // Short of the rank: clear this land's camps again until it's reached.
      const clear = camps(s.gate.land);
      const clearMxp = clear.reduce((n, d) => n + killXp(d) * mult, 0);
      while (rankOf(mxp + acc.mxp) < s.gate.rank && clearMxp > 0 && grind < 200) {
        grind++;
        acc.mxp += clearMxp;
        acc.xp += clear.reduce((n, d) => n + killXp(d), 0);
        acc.sprouts += clear.reduce((n, d) => n + killSprouts(d), 0);
      }
      gate = { asks: s.gate.rank, had, grind };
    }
    for (const d of s.kills ?? []) {
      acc.xp += killXp(d);
      acc.mxp += killXp(d) * mult;
      acc.sprouts += killSprouts(d);
    }
    for (const q of s.quests ?? []) for (const e of rewards(q)) apply(e, acc);
    for (const c of all) {
      if (taken.has(c.id) || !s.caches?.(c.id)) continue;
      taken.add(c.id);
      acc.sprouts += c.sprouts;
      acc.mxp += c.mxp;
    }
    // Mastery Trials as their ranks open (a rank they pay for can open the next).
    let opened = true;
    while (opened) {
      opened = false;
      for (const n of RANKS) {
        if (doneTrials.has(n) || rankOf(mxp + acc.mxp) < n) continue;
        doneTrials.add(n);
        opened = true;
        acc.xp += killXp(rankConstruct(n));
        acc.mxp += killXp(rankConstruct(n)) * mult;
        for (const e of rewards(masteryTrial(n))) apply(e, acc);
      }
    }
    xp += acc.xp;
    mxp += acc.mxp;
    purse += acc.sprouts;
    const rank = rankOf(mxp);
    const bought: string[] = [];
    for (const item of shop) {
      if (owned.has(item.id) || item.rank > rank || purse < item.price) continue;
      owned.add(item.id);
      purse -= item.price;
      bought.push(item.id);
    }
    steps.push({ id: s.id, xp: acc.xp, mxp: acc.mxp, sprouts: acc.sprouts, level: levelOf(xp), rank, totalMxp: mxp, purse, gate, bought });
  }
  const campMxp = richest * mult;
  const short = Math.max(0, table[MASTERY_MAX_RANK - 1] - mxp);
  return { steps, grindToTen: campMxp > 0 ? Math.ceil(short / campMxp) : 0, campMxp };
}

/** The whole shop's price, and Fennel's two staffs'. */
export const SHOP_TOTAL = PACHA_TOMES.reduce((n, t) => n + t.price, 0);
export const FENNEL_TOTAL = Object.values(PACHA_STAFF_ITEMS).reduce((n, s) => n + (s.price ?? 0), 0);
