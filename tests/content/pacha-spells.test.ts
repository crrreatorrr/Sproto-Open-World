import { describe, expect, it } from 'vitest';
import { ENEMY_ELEMENTS } from '../../src/content/elements';
import { ENEMIES } from '../../src/content/enemies';
import { ITEMS } from '../../src/content/items';
import { DROPS, MERCHANTS } from '../../src/content/loot';
import { masteryFlag } from '../../src/content/mastery';
import { PACHA_LESSON_ENEMIES, sigilConstruct, sigilItem } from '../../src/content/packs/pacha/lessons';
import { GRAND_WIZARD, PACHA_TOMES } from '../../src/content/packs/pacha/shop';
import { PACHA_SPELLS, PACHA_SPELL_IDS } from '../../src/content/packs/pacha/spells';
import { STAT_SCALE, spellReach, spellStats } from '../../src/content/spellStats';
import { SPELLS } from '../../src/content/spells';

/** Pacha's spells and the Spellbook (expansion plan §6.5; implementation plan P2). */

describe("Pacha's spells", () => {
  it('there are eight, and each joined the spell table', () => {
    expect(PACHA_SPELL_IDS).toHaveLength(8);
    for (const id of PACHA_SPELL_IDS) expect(SPELLS[id]).toBe(PACHA_SPELLS[id as keyof typeof PACHA_SPELLS]);
  });

  it('every Pacha spell passes the stat test', () => {
    for (const id of PACHA_SPELL_IDS) {
      const d = SPELLS[id];
      expect(d.category.kind, id).toBeTruthy();
      expect(d.element, id).toBeTruthy();
      expect(d.fx, id).toBeTruthy();
      // The card's stats, and the numbers behind them before the card clamps them: each 0–100.
      const s = spellStats(id);
      const reach = spellReach(id);
      const raw = {
        rating: d.category.rating,
        mana: (d.cost / STAT_SCALE.mana) * 100,
        speed: 100 - (d.release - STAT_SCALE.fastRelease) * STAT_SCALE.perTick,
        range: reach === null ? 0 : (reach / STAT_SCALE.range) * 100,
        cooldown: (d.cooldown / 60 / STAT_SCALE.cooldown) * 100,
      };
      for (const [stat, n] of [...Object.entries(raw), ['card rating', s.rating], ['card mana', s.mana ?? 0], ['card speed', s.speed], ['card range', s.range ?? 0], ['card cooldown', s.cooldown]] as const) {
        expect(n, `${id} ${stat}`).toBeGreaterThanOrEqual(0);
        expect(n, `${id} ${stat}`).toBeLessThanOrEqual(100);
      }
      expect(d.wovenRelease, id).toBeLessThanOrEqual(d.release);
    }
  });

  it('a spell that reaches out shows its reach; Petal Ward works on you', () => {
    expect(spellReach('emberfall')).toBe(20);
    expect(spellReach('moonstep')).toBe(7);
    expect(spellReach('iceLance')).toBe(30);
    expect(spellReach('petalWard')).toBeNull();
  });
});

describe('the Spellbook', () => {
  const shop = MERCHANTS[GRAND_WIZARD];

  it('sells one tome of each Pacha spell, each priced in Sprouts', () => {
    expect(shop).toBeDefined();
    expect(Object.keys(shop.stock).sort()).toEqual(PACHA_TOMES.map((t) => t.tome).sort());
    expect(PACHA_TOMES.map((t) => t.spell).sort()).toEqual([...PACHA_SPELL_IDS].sort());
    for (const t of PACHA_TOMES) {
      expect(ITEMS[t.tome]?.teaches, t.tome).toBe(t.spell);
      expect(ITEMS[t.tome].price, t.tome).toBe(t.price);
      expect(shop.stock[t.tome]).toBe(1);
    }
  });

  it('each tome opens at a Mastery rank, and dearer spells never open sooner', () => {
    const byPrice = [...PACHA_TOMES].sort((a, b) => a.price - b.price);
    for (let i = 0; i < byPrice.length; i++) {
      const t = byPrice[i];
      expect(t.rank).toBeGreaterThanOrEqual(2);
      expect(t.rank).toBeLessThanOrEqual(10);
      expect(shop.after?.[t.tome], t.tome).toBe(masteryFlag(t.rank));
      if (i > 0) expect(t.rank, t.tome).toBeGreaterThanOrEqual(byPrice[i - 1].rank);
    }
    // Far past today's shop: the village's Seeker Swarm tome is 150.
    expect(byPrice[0].price).toBeGreaterThan(ITEMS.tome_seeker_swarm.price!);
  });

  it("the shop's best spells open at mastery.7–10", () => {
    // The best: the two dearest, and the strongest at its job.
    const byPrice = [...PACHA_TOMES].sort((a, b) => b.price - a.price);
    const best = new Set([byPrice[0].spell, byPrice[1].spell]);
    const strongest = [...PACHA_SPELL_IDS].sort((a, b) => SPELLS[b].category.rating - SPELLS[a].category.rating)[0];
    best.add(strongest as (typeof byPrice)[number]['spell']);
    const gate = (spell: string) => shop.after![PACHA_TOMES.find((t) => t.spell === spell)!.tome];
    for (const spell of best) expect(['mastery.7', 'mastery.8', 'mastery.9', 'mastery.10'], spell).toContain(gate(spell));
    // And nothing else waits that long.
    for (const t of PACHA_TOMES) if (!best.has(t.spell)) expect(t.rank, t.spell).toBeLessThan(7);
  });
});

describe('the lessons', () => {
  const lessons = ['light', 'embers', 'frost', 'storms', 'weaving'] as const;

  it('five Sigil Constructs, immune to every hit, each dropping its sigil', () => {
    expect(Object.keys(PACHA_LESSON_ENEMIES).sort()).toEqual(lessons.map(sigilConstruct).sort());
    for (const lesson of lessons) {
      const d = ENEMIES[sigilConstruct(lesson)];
      expect(d.sigil).toBe(lesson);
      expect(d.profile.damage).toEqual({ physical: 'immune', arcane: 'immune' });
      // Batch 5's one Sigil Construct model draws all five (content/creatureModels.ts).
      expect(d.model).toBe('sigil_construct');
      expect(d.placeholder).toBeDefined();
      expect(d.dummy && d.breakable).toBeTruthy();
      expect(ENEMY_ELEMENTS).toHaveProperty(d.id);
      expect(DROPS[d.id].items).toEqual([{ item: sigilItem(lesson), chance: 1 }]);
      expect(ITEMS[sigilItem(lesson)].kind).toBe('quest');
    }
  });

  it("each construct lets in only the status its answer needs", () => {
    const status = (l: (typeof lessons)[number]) => ENEMIES[sigilConstruct(l)].profile.status;
    expect(status('light')).toEqual({ burn: 'immune', chill: 'immune', shock: 'immune' });
    expect(status('embers').burn).toBe('normal');
    expect(status('frost').chill).toBe('weak');
    expect(status('storms').shock).toBe('normal');
    expect(status('weaving')).toEqual({ burn: 'immune', chill: 'immune', shock: 'immune' });
  });
});
