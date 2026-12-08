import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DIALOGUE } from '../../src/content/dialogue';
import { BARK_SHOW_S } from '../../src/content/life';
import { NPCS } from '../../src/content/npcs';
import { TICK_HZ } from '../../src/content/tuning';
import { BarkBubbles } from '../../src/ui/barkBubble';

/** The bark bubble (`ui_bark_bubble`, Pacha L1): which resident's line is over its head, and for how long. */
describe('the bark bubble', () => {
  beforeAll(() => {
    NPCS.test_bubble = { id: 'test_bubble', name: 'Bubble', model: 'npc_test_bubble', dialogue: 'test_bubble_talk', body: { radius: 0.4, height: 1.8 }, bark: 'bark' };
    DIALOGUE.test_bubble_talk = { id: 'test_bubble_talk', entry: [{ node: 'bark' }], nodes: { bark: { speaker: 'Bubble', text: 'Mind the hens.' } } };
  });
  afterAll(() => {
    delete NPCS.test_bubble;
    delete DIALOGUE.test_bubble_talk;
  });

  it('shows the line for BARK_SHOW_S, then goes', () => {
    const b = new BarkBubbles();
    expect(b.current(0)).toBeNull();
    b.event({ type: 'npcBark', npc: 'test_bubble', node: 'bark' }, 100);
    expect(b.current(100)).toEqual({ npc: 'test_bubble', text: 'Mind the hens.' });
    expect(b.current(100 + BARK_SHOW_S * TICK_HZ - 1)).not.toBeNull();
    expect(b.current(100 + BARK_SHOW_S * TICK_HZ)).toBeNull();
    // A rewound clock (a new world) shows nothing old.
    expect(b.current(50)).toBeNull();
  });

  it('a line it cannot find, and other events, show nothing', () => {
    const b = new BarkBubbles();
    b.event({ type: 'npcBark', npc: 'test_bubble', node: 'missing' }, 0);
    b.event({ type: 'bark', entity: 1, speaker: 'Boss', text: 'Grr.' }, 0);
    expect(b.current(1)).toBeNull();
  });
});
