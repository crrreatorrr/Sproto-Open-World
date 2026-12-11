import { it } from 'vitest';
import { play } from './playthroughStory';

/**
 * The whole game as one save, played by commands as the Wizard (tests/sim/playthroughStory.ts). One
 * file per class, so the two run side by side.
 */
it('a wizard: a new game to the end of the Pacha story, every quest done', async () => {
  const r = await play('wizard');
  console.log(`wizard\n  ${r.marks.join('\n  ')}`);
  r.w.dispose();
}, 900_000);
