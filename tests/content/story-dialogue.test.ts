import { describe, expect, it } from 'vitest';
import { DIALOGUE } from '../../src/content/dialogue';
import { ITEMS } from '../../src/content/items';
import { NPCS } from '../../src/content/npcs';
import { OBJECTS } from '../../src/content/objects';
import { SKYFIRE_END_CARD } from '../../src/content/packs/c6';
import { SCRAPJAW_END_CARD } from '../../src/content/packs/m5';
import { QUESTS } from '../../src/content/quests';
import { RELIC_COPY } from '../../src/content/relicCopy';
import { BOSS_BARKS, inspectLine } from '../../src/content/story';
import { SPROUTVALE_CONTENT } from '../../src/content/world/sproutvaleContent';

const BANNED = /\b(robot|robots|simulation|program|maker|egregore|printer)\b/i;

describe('approved story dialogue', () => {
  it('does not start Scrapjaw when Thornwood ends', () => {
    expect(QUESTS.q_thornwood.rewards.some((fx) => 'startQuest' in fx && fx.startQuest === 'q_scrapjaw')).toBe(false);
    expect(DIALOGUE.captain_agent.nodes.after.do?.some((fx) => 'startQuest' in fx)).toBeFalsy();
    const offer = DIALOGUE.captain_agent.nodes.scrapjaw_offer;
    expect(offer.choices?.some((c) => c.text === "I'll go to the quarry." && c.do?.some((fx) => 'startQuest' in fx && fx.startQuest === 'q_scrapjaw'))).toBe(true);
  });

  it('replaces both thank-you end cards and keeps the button', () => {
    expect(SCRAPJAW_END_CARD.text).toBe('Scrapjaw is beaten and Sproutvale sleeps easy. The ground may have more to say.');
    expect(SKYFIRE_END_CARD.text).toBe('The Drake is down and the Orchard breathes again. Sproutvale owes you a harvest. The north is quieter than it was.');
    expect(`${SCRAPJAW_END_CARD.text} ${SKYFIRE_END_CARD.text}`.toLowerCase()).not.toContain('thank you for playing');
  });

  it('plays the porch fork after Skyfire, and staying can still become going', () => {
    const fork = DIALOGUE.elder_pepe.nodes.a12_fork;
    expect(fork.text).toBe('Blue sky, full barns and no smoke. Best harvest I can remember.');
    expect(fork.choices?.map((c) => c.text)).toEqual([
      'Stay. The valley is enough.',
      "You can't remember another because they were the same.",
      'The north pass is open. I have to see.',
    ]);
    expect(DIALOGUE.elder_pepe.nodes.wall_home.choices?.some((c) => c.do?.some((fx) => 'setFlag' in fx && fx.setFlag === 'wall.go'))).toBe(true);
    const rules = DIALOGUE.elder_pepe.entry.map((r) => r.node);
    expect(rules.indexOf('a12_return')).toBeLessThan(rules.indexOf('a12_fork'));
    expect(rules.indexOf('a12_fork')).toBeLessThan(rules.indexOf('a12_after'));
  });

  it('places Nobu at the root arch and the north pass, and does not make him a giver', () => {
    expect(NPCS.nobu.name).toBe('Nobu');
    expect(NPCS.nobu_pass.name).toBe('Nobu');
    expect(NPCS.nobu.dialogue).toBe('nobu');
    expect(NPCS.nobu_pass.dialogue).toBe('nobu_pass');
    expect(SPROUTVALE_CONTENT.npcs.some((n) => n.id === 'nobu' && n.pos[2] > 350)).toBe(true);
    expect(SPROUTVALE_CONTENT.npcs.some((n) => n.id === 'nobu_pass' && n.pos[2] > 470)).toBe(true);
    expect(Object.values(QUESTS).some((q) => q.giver === 'nobu' || q.giver === 'nobu_pass')).toBe(false);
    expect(DIALOGUE.nobu.nodes.greet.text).toContain('thin place');
    expect(DIALOGUE.nobu.nodes.door.text).toBe('No mark. That is how you know it is a door.');
    expect(DIALOGUE.nobu_pass.nodes.beyond.text).toContain('We are not done walking.');
    const push = DIALOGUE.nobu_pass.nodes.push.choices?.find((c) => c.text === 'Push.');
    expect(push?.do).toEqual([{ setFlag: 'wall.opened' }, { give: 'rim_moss' }]);
  });

  it('awards Rim-Moss as knowledge beside the shipped gear, not instead of it', () => {
    expect(ITEMS.rim_moss).toMatchObject({ name: 'Rim-Moss', kind: 'quest', blurb: 'It only greens when the valley is behind you.' });
    expect(QUESTS.q_skyfire.rewards.some((fx) => 'give' in fx && fx.give === 'charm_skyfire_heart')).toBe(true);
    expect(RELIC_COPY.relic_drakeplume.flavour).toContain('foot of the Wall');
    expect(RELIC_COPY.totem_seekers_lantern.flavour).toContain('pass that was never a mountain');
  });

  it('has inspect notes for the named shrines, the lens, and the relic chests', () => {
    expect(inspectLine('shrine_first_light', {})).toContain('almost sure');
    expect(inspectLine('shrine_first_light', { 'wake.deja': 1 })).toContain('remembers a hand');
    expect(inspectLine('shrine_watchtower', {})).toContain('far north');
    expect(inspectLine('mill_lens', {})).toContain('watching the north');
    expect(inspectLine('relic_rootarch', {})).toContain('leave a door');
    expect(inspectLine('still_cone', {})).toContain('too still');
    expect(OBJECTS.still_cone.name).toBe('Still Cone');
  });

  it('barks once per named villain and never names a maker', () => {
    expect(Object.keys(BOSS_BARKS).sort()).toEqual([
      'big_coin', 'bramble_colossus', 'burrowmother', 'gatekeeper', 'hollow_giant', 'scrapjaw', 'skyfire_drake',
    ]);
    const said = [
      ...Object.values(BOSS_BARKS).map((b) => b.text),
      ...Object.values(DIALOGUE).flatMap((g) => Object.values(g.nodes).map((n) => n.text)),
      ...Object.values(RELIC_COPY).map((c) => c.flavour),
      ITEMS.rim_moss.blurb,
    ];
    const hits = said.filter((t) => BANNED.test(t));
    expect(hits).toEqual([]);
  });
});
