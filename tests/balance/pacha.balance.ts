import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLASS_IDS, type ClassId } from '../../src/content/classes';
import { PACHA_CREATURE_CAMPS } from '../../src/content/packs/pacha/creatures';
import { PACHA_TRIAL_REGION } from '../../src/content/packs/pacha/trials';
import { kitFor, pachaArena, pachaFight, spellsAtRank, weaponFor, type Kit, type PachaResult } from './pachaBot';

/**
 * Pacha's balance run (implementation plan §8 Q1): every class, at Magic Mastery 1 and 10, at
 * levels 20, 25 and 30, against Pacha's fifteen camps, the four Wardens, the Unsung, the three Lucid
 * Hunts and the eight Rank Constructs; then each fight at the rank and level it opens at; then
 * today's regions with the same bot, for comparison. Five seeds each.
 *
 * Run with `npm run test:balance` (not part of `npm test`). Set `BALANCE_OUT=<file>` to write every
 * result as JSON (the report in docs/qa/ is written from it).
 */
const SEEDS = [1, 2, 3, 4, 5];
const LEVELS = [20, 25, 30];
const MASTERY = [1, 10];

interface Fight {
  id: string;
  kind: 'camp' | 'warden' | 'unsung' | 'hunt' | 'rank' | 'today-camp' | 'today-boss';
  defs: string[];
  /** Summons that come back while the fight lasts; the first def is then the fight, and the bot focuses it. */
  summons?: string[];
  /** The Mastery rank and level it opens at (the trial's rank; Pacha's band). */
  rank: number;
  level: number;
}

/** The Nightmare Sprouts the Unsung's fight places (trials.ts). */
const SPROUTS = (PACHA_TRIAL_REGION.enemies ?? []).filter((e) => e.def === 'nightmare_sprout').map((e) => e.def);

const LAND_RANK: Record<string, [number, number]> = { glade: [2, 20], spellcourt: [2, 20], embers: [2, 21], frost: [3, 23], storms: [4, 25], library: [5, 26] };

export const PACHA_FIGHTS: Fight[] = [
  ...PACHA_CREATURE_CAMPS.map((c): Fight => {
    const land = c.id.split('_')[2];
    const [rank, level] = LAND_RANK[land];
    return { id: c.id.replace('pacha_camp_', ''), kind: 'camp', defs: c.members.map((m) => m.def), rank, level };
  }),
  { id: 'thrice_burnt', kind: 'warden', defs: ['thrice_burnt'], rank: 2, level: 21 },
  { id: 'old_winterbloom', kind: 'warden', defs: ['old_winterbloom'], rank: 3, level: 23 },
  { id: 'stormherd', kind: 'warden', defs: ['stormherd'], rank: 4, level: 25 },
  { id: 'unwritten', kind: 'warden', defs: ['unwritten'], rank: 5, level: 26 },
  // The Unsung as placed, with its Nightmare Sprouts coming back while it stands; and alone, the
  // fight the bot can be judged on (it can't weave for mana under the Sprouts, a player's skill).
  { id: 'unsung', kind: 'unsung', defs: ['unsung', ...SPROUTS], summons: ['nightmare_sprout'], rank: 6, level: 28 },
  { id: 'unsung_alone', kind: 'unsung', defs: ['unsung'], rank: 6, level: 28 },
  { id: 'nightcap', kind: 'hunt', defs: ['nightcap'], rank: 2, level: 22 },
  { id: 'spark_of_the_herd', kind: 'hunt', defs: ['spark_of_the_herd'], rank: 4, level: 25 },
  { id: 'ink_tyrant', kind: 'hunt', defs: ['ink_tyrant'], rank: 5, level: 26 },
  ...[3, 4, 5, 6, 7, 8, 9, 10].map((n): Fight => ({ id: `rank_construct_${n}`, kind: 'rank', defs: [`rank_construct_${n}`], rank: n, level: 18 + n })),
];

/** Today's regions at the same band and just below it: camps of three, and the bosses from level 14 up. */
export const TODAY_FIGHTS: Fight[] = [
  ...([['snowburrow', 10], ['rime_hawk', 11], ['whisper_wraith', 13], ['floret_sprout', 14], ['glowie_agent', 18]] as const).map(([d, l]): Fight => ({ id: `3x ${d}`, kind: 'today-camp', defs: [d, d, d], rank: 1, level: l })),
  ...([['choir_wraith', 14], ['old_hoarfrost', 15], ['broccoli_head', 18], ['glowie', 22], ['blue_monster', 24], ['hex_sahil', 26], ['mega_tinubu', 28], ['sproto_beast', 30]] as const).map(([d, l]): Fight => ({ id: d, kind: 'today-boss', defs: [d], rank: 1, level: l })),
];

export interface Row {
  fight: string;
  kind: Fight['kind'];
  scenario: 'grid' | 'schedule' | 'today';
  cls: ClassId;
  level: number;
  mastery: number;
  weapon: string;
  wins: number;
  deaths: number;
  seeds: number;
  /** Means over the seeds that were won (all seeds if none). */
  seconds: number;
  dps: number;
  masteryXp: number;
  tonics: number;
}

const limitFor = (f: Fight) => (f.kind === 'camp' || f.kind === 'rank' || f.kind === 'today-camp' ? 180 : 300);

async function run(f: Fight, kit: Kit, scenario: Row['scenario'], where: 'pacha' | 'yard'): Promise<Row> {
  const rs: PachaResult[] = [];
  for (const seed of SEEDS) {
    const a = await pachaArena(seed, kit, f.defs, where, f.summons);
    rs.push(pachaFight(a, limitFor(f), { focus: !!f.summons || f.kind === 'unsung' }));
    a.w.dispose();
  }
  const won = rs.filter((r) => r.won);
  const pool = won.length ? won : rs;
  const mean = (k: keyof PachaResult) => pool.reduce((n, r) => n + (r[k] as number), 0) / pool.length;
  return {
    fight: f.id, kind: f.kind, scenario, cls: kit.cls, level: kit.level, mastery: kit.mastery, weapon: kit.weapon,
    wins: won.length, deaths: rs.filter((r) => r.died).length, seeds: rs.length,
    seconds: mean('seconds'), dps: mean('dps'), masteryXp: mean('masteryXp'), tonics: mean('tonics'),
  };
}

const rows: Row[] = [];
const fmt = (r: Row) => `${r.fight.padEnd(22)} ${r.cls.padEnd(12)} L${r.level} M${String(r.mastery).padEnd(2)} ${r.wins}/${r.seeds} ttk ${r.seconds.toFixed(1).padStart(6)} s  dps ${r.dps.toFixed(0).padStart(4)}  tonics ${r.tonics.toFixed(1)}`;

describe('Pacha balance (plan §8 Q1)', () => {
  it('the grid: every class at Mastery 1 and 10, levels 20, 25, 30, every Pacha fight', async () => {
    for (const f of PACHA_FIGHTS) {
      for (const cls of CLASS_IDS) {
        for (const m of MASTERY) {
          for (const level of LEVELS) rows.push(await run(f, kitFor(cls, level, m), 'grid', 'pacha'));
        }
      }
    }
    const top = rows.filter((r) => r.scenario === 'grid' && r.level === 30 && r.mastery === 10);
    console.log(top.map(fmt).join('\n'));
    // A Mastery 10 Wizard at level 30 is the strongest Pacha's tuned for: it must clear every fight
    // (the Unsung judged alone; with its Sprouts it is reported, see the report).
    for (const r of top.filter((x) => x.cls === 'wizard' && x.fight !== 'unsung')) expect(r.wins, r.fight).toBeGreaterThanOrEqual(4);
  }, 1_800_000);

  it('on schedule: each fight at the rank and level it opens at, with what the shop has sold by then', async () => {
    const at = rows.length;
    for (const f of PACHA_FIGHTS) {
      for (const cls of CLASS_IDS) {
        // The Heartwood Staff is the Unsung's reward: it is met with the staff of rank 5.
        const kit: Kit = { cls, level: f.level, mastery: f.rank, weapon: weaponFor(cls, f.kind === 'unsung' ? 5 : f.rank), spells: spellsAtRank(f.rank) };
        rows.push(await run(f, kit, 'schedule', 'pacha'));
      }
    }
    const mine = rows.slice(at);
    console.log(mine.map(fmt).join('\n'));
    // The Wizard, the class Pacha is built round, wins every fight it is sent to on schedule but the
    // Unsung, which a rank-6 caster can't outlast on mana (reported; the owner playtests it).
    for (const r of mine.filter((x) => x.cls === 'wizard' && x.kind !== 'unsung')) expect(r.wins, r.fight).toBeGreaterThanOrEqual(3);
  }, 1_800_000);

  it("today's regions: the same bot and kits at Mastery 1, at each fight's own level", async () => {
    const at = rows.length;
    for (const f of TODAY_FIGHTS) {
      for (const cls of CLASS_IDS) rows.push(await run(f, kitFor(cls, Math.max(5, f.level), 1), 'today', 'yard'));
    }
    console.log(rows.slice(at).map(fmt).join('\n'));
    if (process.env.BALANCE_OUT) writeFileSync(process.env.BALANCE_OUT, JSON.stringify(rows, null, 1));
  }, 1_800_000);
});
