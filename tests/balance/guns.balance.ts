import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLASS_IDS, CLASSES, type ClassId } from '../../src/content/classes';
import { kitFor, pachaArena, pachaFight, type PachaResult } from './pachaBot';

/**
 * Guns against the regions (D-1: ENM-03, BOSS-05). Every class, each with the weapon it has at that
 * point of the game, against Act One's camps and bosses and against today's duel bosses: time to
 * kill and DPS, so the Soldier's guns can be held to the casters' band. The gun classes hold the
 * Toy MG (the starter) in Act One and the Raygun (Moonward's place) from level 14 up, as the Pacha
 * bot does; the bot aims at the target's chest as a player does.
 *
 * Run with `npm run test:balance`. `BALANCE_OUT=<file>` writes every row as JSON.
 */
const SEEDS = [1, 2, 3, 4, 5];

interface Fight { id: string; kind: 'camp' | 'boss'; defs: string[]; level: number }

/** Act One: the starter camps and the first bosses, at the level a player meets them. */
const ACT_ONE: Fight[] = [
  { id: '3x grunt', kind: 'camp', defs: ['grunt', 'grunt', 'grunt'], level: 3 },
  { id: '2x slinger + brute', kind: 'camp', defs: ['slinger', 'slinger', 'brute'], level: 5 },
  { id: 'gatekeeper', kind: 'boss', defs: ['gatekeeper'], level: 5 },
  // (Scrapjaw needs his sealed arena to fight: boss-arena.test.ts covers him.)
  { id: 'hollow_giant', kind: 'boss', defs: ['hollow_giant'], level: 8 },
  { id: 'old_mortar', kind: 'boss', defs: ['old_mortar'], level: 8 },
  { id: 'duel_obama', kind: 'boss', defs: ['duel_obama'], level: 14 },
];

const FIGHTS: Fight[] = [
  ...ACT_ONE,
  // Today's regions, as pacha.balance.ts's comparison runs them (a copy: importing that file would run it).
  ...([['snowburrow', 10], ['rime_hawk', 11], ['whisper_wraith', 13], ['floret_sprout', 14], ['glowie_agent', 18]] as const).map(([d, l]): Fight => ({ id: `3x ${d}`, kind: 'camp', defs: [d, d, d], level: l })),
  ...([['choir_wraith', 14], ['old_hoarfrost', 15], ['broccoli_head', 18], ['glowie', 22], ['blue_monster', 24], ['hex_sahil', 26], ['mega_tinubu', 28], ['sproto_beast', 30]] as const).map(([d, l]): Fight => ({ id: d, kind: 'boss', defs: [d], level: l })),
];

/** The weapon a class has in hand at a level: the starters in Act One, the epic from level 14. */
function weaponAt(cls: ClassId, level: number): string {
  // `BALANCE_LATE_GUN` swaps the Raygun for another late gun (Big Bullets, the Duck Gun) to compare them.
  if (CLASSES[cls].weapon === 'gun') return level >= 14 ? (process.env.BALANCE_LATE_GUN ?? 'gun_raygun') : 'gun_mg';
  if (cls === 'pepe_warrior') return level >= 14 ? 'staff_fighters_might' : 'staff_sproto';
  return level >= 14 ? 'staff_moonward' : 'staff_sproto';
}

export interface GunRow { fight: string; kind: Fight['kind']; cls: ClassId; level: number; weapon: string; wins: number; seeds: number; seconds: number; dps: number }

async function run(f: Fight, cls: ClassId): Promise<GunRow> {
  const kit = kitFor(cls, f.level, 1, weaponAt(cls, f.level));
  const rs: PachaResult[] = [];
  for (const seed of SEEDS) {
    const a = await pachaArena(seed, kit, f.defs, 'yard');
    rs.push(pachaFight(a, f.kind === 'camp' ? 180 : 300));
    a.w.dispose();
  }
  const won = rs.filter((r) => r.won);
  const pool = won.length ? won : rs;
  const mean = (k: 'seconds' | 'dps') => pool.reduce((n, r) => n + r[k], 0) / pool.length;
  return { fight: f.id, kind: f.kind, cls, level: f.level, weapon: kit.weapon, wins: won.length, seeds: rs.length, seconds: mean('seconds'), dps: mean('dps') };
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

describe('guns against the regions (D-1)', () => {
  it("each class's time to kill on Act One and today's camps and bosses", async () => {
    const rows: GunRow[] = [];
    for (const f of FIGHTS) for (const cls of CLASS_IDS) rows.push(await run(f, cls));
    const fmt = (r: GunRow) => `${r.fight.padEnd(20)} ${r.cls.padEnd(12)} L${String(r.level).padEnd(2)} ${r.weapon.padEnd(20)} ${r.wins}/${r.seeds} ttk ${r.seconds.toFixed(1).padStart(6)} s  dps ${r.dps.toFixed(0).padStart(5)}`;
    console.log(rows.map(fmt).join('\n'));
    if (process.env.BALANCE_OUT) writeFileSync(process.env.BALANCE_OUT, JSON.stringify(rows, null, 1));
    // The Soldier's median boss DPS sits in the staff classes' band: no more than twice theirs (BOSS-05
    // found it seven to twelve times), and not under half of it.
    const bossDps = (cls: ClassId) => median(rows.filter((r) => r.kind === 'boss' && r.cls === cls).map((r) => r.dps));
    const staff = Math.max(bossDps('wizard'), bossDps('pepe_warrior'));
    console.log(`median boss dps: ${CLASS_IDS.map((c) => `${c} ${bossDps(c).toFixed(0)}`).join(', ')}`);
    expect(bossDps('soldier')).toBeLessThanOrEqual(2 * staff);
    expect(bossDps('soldier')).toBeGreaterThanOrEqual(0.5 * Math.min(bossDps('wizard'), bossDps('pepe_warrior')));
  }, 3_600_000);
});
