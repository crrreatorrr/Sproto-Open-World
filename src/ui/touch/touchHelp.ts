/** What Settings → Controls says to a player on touch (the README's Touch table, in short). Names in `<>` are the buttons' own words (touchLayout.ts). */
export const TOUCH_HELP: readonly [what: string, how: string][] = [
  ['Move, sprint', 'Put the left thumb down on the left and push. Past the ring\'s rim you sprint.'],
  ['Look, aim', 'Drag anywhere else. Dragging on <Attack> or <Fire> aims while you fight.'],
  ['Staff', '<Attack>, <Heavy> (hold to charge) and <Block> (hold to keep the guard up).'],
  ['Gun', '<Fire>, <Zoom>, <Melee> and <Reload>.'],
  ['Dodge, jump', '<Dodge> and <Jump>, with any weapon.'],
  ['Enemies', '<Lock> keeps one in view. Swipe sideways for the next one.'],
  ['Spells, weapons', 'Tap the spell or the weapon itself.'],
  ['Talk, open', 'Tap the words that come up beside someone or something.'],
  ['The bull', '<Bull> calls it. In the saddle: <Gallop>, <Charge>, and three quick taps on <Jump> to take off.'],
  ['Rarer moves', '<More> opens them.'],
  ['Map, quests, gear', '<Menu>, at the top right.'],
];

/** The rows of the Controls table for a finger, above those for the keyboard and the gamepad. */
export function touchHelp(): HTMLElement[] {
  const cell = (cls: string, text: string): HTMLElement => {
    const d = document.createElement('div');
    d.className = cls;
    d.textContent = text;
    return d;
  };
  return [
    cell('th touch-head', 'On the screen'),
    ...TOUCH_HELP.flatMap(([what, how]) => [cell('td label', what), cell('td touch-how', how.replace(/[<>]/g, ''))]),
    cell('th section', 'With a keyboard or a gamepad'),
  ];
}
