import { it } from 'vitest';
import { play } from './playthroughStory';

/**
 * The whole game as one save, played by commands as the Soldier (tests/sim/playthroughStory.ts). One
 * file per class, so the two run side by side.
 */
it('a soldier: a new game to the end of the Pacha story, every quest done', async () => {
  const r = await play('soldier');
  console.log(`soldier\n  ${r.marks.join('\n  ')}`);
  r.w.dispose();
}, 900_000);
