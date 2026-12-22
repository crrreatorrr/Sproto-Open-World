import { describe, expect, it } from 'vitest';
import { ITEMS } from '../../src/content/items';
import { STARWEAVE_CHARMS } from '../../src/content/packs/pacha/secrets';

/** Reward charms in the order the story and its regions give them (QA BOSS-Q04). The pedlar's cheap common ones are left out. */
const ORDER = [
  'charm_quick_step', 'charm_second_wind', 'charm_iron_root', 'charm_spark_catcher', 'charm_scholars_knot', 'itm_tollys_tuning_fork',
  'itm_still_mind_charm', 'itm_wool_charm', 'itm_splash_charm', 'itm_junos_crampons', 'charm_ember_heart', 'charm_seam_lamp', 'charm_drake_scale',
  'charm_skyfire_heart', ...STARWEAVE_CHARMS, 'itm_echo_charm',
];
/** Every effect as "more is better". */
const worth = (id: string): Record<string, number> => {
  const c = ITEMS[id].charm!;
  return {
    woven: c.wovenBonus ?? 0, defense: c.defense ?? 1, roll: 1 - (c.dodgeStamina ?? 1), manaPerHit: c.manaPerHit ?? 0,
    manaPerWoven: c.manaPerWoven ?? 0, tonics: c.tonicCharges ?? 0, burn: c.burnOnParry ? 1 : 0,
  };
};

describe('charms', () => {
  it('no later charm is weaker than one the player had before it', () => {
    ORDER.forEach((late, i) => {
      for (const early of ORDER.slice(0, i)) {
        const a = worth(early), b = worth(late);
        const keys = Object.keys(a);
        const weaker = keys.every((k) => b[k] <= a[k]) && keys.some((k) => b[k] < a[k]);
        expect(weaker, `${late} is weaker than ${early}`).toBe(false);
      }
    });
  });

  it('says the numbers it has', () => {
    for (const id of ORDER) {
      const c = ITEMS[id].charm!;
      const says = (n: number, unit = '%') => expect(ITEMS[id].blurb, id).toContain(`${Math.round(n)}${unit}`);
      if (c.wovenBonus) says(c.wovenBonus * 100);
      if (c.defense) says((c.defense - 1) * 100);
      if (c.dodgeStamina) says((1 - c.dodgeStamina) * 100);
      if (c.manaPerHit) says(c.manaPerHit, ' mana');
    }
  });
});
