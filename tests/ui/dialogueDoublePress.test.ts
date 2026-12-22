import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UiAction } from '../../src/sim/commands';
import type { MenuNav, Screen } from '../../src/ui/MenuNav';
import { RpgMenus, type RpgSource } from '../../src/ui/rpgMenus';

/** Just enough DOM for the dialogue screen: elements hold children, text and click handlers. */
interface FakeEl { textContent: string; children: FakeEl[]; click(): void; className: string }
function fakeEl(): FakeEl {
  const clicks: (() => void)[] = [];
  const e = {
    className: '', textContent: '', dataset: {}, children: [] as FakeEl[],
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    append: (...c: FakeEl[]) => void e.children.push(...c),
    appendChild: (c: FakeEl) => void e.children.push(c),
    replaceChildren: (...c: FakeEl[]) => void (e.children = c),
    addEventListener: (_: string, f: () => void) => void clicks.push(f),
    click: () => clicks.forEach((f) => f()),
  };
  return e;
}
const find = (e: FakeEl, cls: string): FakeEl[] => [...(e.className.split(' ').includes(cls) ? [e] : []), ...e.children.flatMap((c) => find(c, cls))];

/** A talk with Elder Pepe: `press` is the pad's A on the focused choice, `frame` one rendered frame. */
function talk() {
  const sent: UiAction[] = [];
  const progress = { dialogue: { npc: 'elder_pepe', node: 'intro' } as { npc: string; node: string } | null, quests: {}, inventory: {} };
  let choices: { index: number; text: string }[] = [];
  const nav = { top: undefined as Screen | undefined, refresh() { this.top?.render?.(); }, focus() {} };
  const src = {
    view: () => null, player: () => ({ progress }), choices: () => choices, send: (a: UiAction) => void sent.push(a), interactGlyph: () => 'F', openMenu() {},
  } as unknown as RpgSource;
  const menus = new RpgMenus(fakeEl() as unknown as HTMLElement, nav as unknown as MenuNav, src);
  menus.opened(menus.dialogue);
  nav.top = menus.dialogue;
  nav.refresh();
  menus.frame(1 / 60);
  return {
    menus, sent,
    press: () => find(menus.dialogue.el as unknown as FakeEl, 'choice')[0].click(),
    frame: (n = 1) => { for (let i = 0; i < n; i++) menus.frame(1 / 60); },
    goTo: (node: string, c: string[]) => {
      progress.dialogue = { npc: 'elder_pepe', node };
      choices = c.map((text, index) => ({ index, text }));
    },
  };
}

describe('pressing on through a talk (QA PLAY-17)', () => {
  beforeEach(() => void vi.stubGlobal('document', { createElement: fakeEl }));
  afterEach(() => vi.unstubAllGlobals());

  it('a choice pressed soon after the last line is taken once the line has changed', () => {
    const t = talk();
    t.press(); // finish the typing
    t.press(); // continue
    expect(t.sent).toHaveLength(1);
    t.goTo('intro2', ["I'm on it.", 'Not yet.']);
    t.frame(6);
    t.press(); // finish the new line's typing
    t.frame(6);
    t.press(); // 0.2 s after the last choice
    expect(t.sent).toEqual([{ kind: 'dialogueChoose', choice: 0 }, { kind: 'dialogueChoose', choice: 0 }]);
  });

  it('a double press never answers the next line: before it shows it waits, after it only ends the typing', () => {
    const t = talk();
    t.press();
    t.press();
    t.press(); // the sim has not moved yet
    expect(t.sent).toHaveLength(1);
    t.goTo('intro2', ["I'm on it.", 'Not yet.']);
    t.press(); // the sim has moved, the screen still shows the old line
    t.menus.interactPressed();
    expect(t.sent).toHaveLength(1);
    t.frame();
    t.press(); // the new line is typing
    expect(t.sent).toHaveLength(1);
    expect(t.menus.typing).toBe(false);
  });

  it("a refusal still ends the wait, and so does time when the sim doesn't answer", () => {
    const t = talk();
    t.press();
    t.press();
    t.menus.event({ type: 'refused', entity: 0, action: 'interact', reason: 'No.' } as never);
    t.press();
    expect(t.sent).toHaveLength(2);
    t.frame(30);
    t.press();
    expect(t.sent).toHaveLength(2);
    t.frame(10);
    t.press();
    expect(t.sent).toHaveLength(3);
  });
});
