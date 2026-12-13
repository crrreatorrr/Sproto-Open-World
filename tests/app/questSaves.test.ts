import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * Every quest event asks for an autosave (QA QST-12): taking a quest was the one that didn't, so a
 * tab closed within seconds of a talk lost it. App.ts's event switch can't run without a browser, so
 * this reads each quest case's body from the source.
 */
const APP = readFileSync('src/app/App.ts', 'utf8');

/** The RPG events' switch: the one that answers a level-up. */
const RPG = APP.indexOf("case 'levelUp':");

function caseBody(event: string): string {
  expect(RPG).toBeGreaterThan(0);
  const start = APP.indexOf(`case '${event}':`, RPG);
  expect(start, event).toBeGreaterThan(0);
  const end = APP.indexOf('return;', start);
  return APP.slice(start, end);
}

describe('quest events ask for a save', () => {
  it.each(['questStarted', 'questStep', 'questComplete'])('%s sets saveWanted', (event) => {
    expect(caseBody(event)).toContain('this.saveWanted = true;');
  });
});
