import { describe, expect, it } from 'vitest';
import { BANNER_SEC, Notices, TOAST_SEC, type NoticeView } from '../../src/ui/notices';

/** What the screen shows: the banner up or not, and the toast on screen. */
function screen(oneAtATime = false) {
  const s = { banner: null as string | null, toast: null as string | null, banners: 0 };
  const view: NoticeView = {
    showToast: (t) => (s.toast = t.text),
    hideToast: () => (s.toast = null),
    showBanner: (title) => {
      s.banner = title;
      s.banners++;
    },
    hideBanner: () => (s.banner = null),
  };
  return { s, n: new Notices(view, () => oneAtATime) };
}

describe('the banner and the toasts', () => {
  it('toasts queue, one at a time, each for a few seconds', () => {
    const { s, n } = screen();
    n.toast({ text: 'one' });
    n.toast({ text: 'two' });
    n.toast({ text: 'two' });
    expect(s.toast).toBe('one');
    n.tick(TOAST_SEC + 0.01);
    expect(s.toast).toBe('two');
    n.tick(TOAST_SEC + 0.01);
    expect(s.toast).toBeNull();
    expect(n.toastText).toBeNull();
  });

  // QST-07: Wake Up's reward levels you up as the shrine menu opens, and its banner and toast played
  // under the menu.
  it('a full menu holds the banner and the toasts, and they show when it closes', () => {
    const { s, n } = screen();
    n.banner('Level up!', 'Level 2');
    n.toast({ text: '+2 skill points: spend them on the Skills tab.' });
    n.hold(true);
    expect(s.banner).toBeNull();
    expect(s.toast).toBeNull();
    n.toast({ text: 'Quest complete' });
    // Time passes under the menu: nothing is used up.
    n.tick(30);
    expect(s.toast).toBeNull();
    n.hold(false);
    expect(s.banner).toBe('Level up!');
    expect(s.toast).toBe('+2 skill points: spend them on the Skills tab.');
    n.tick(TOAST_SEC + 0.01);
    expect(s.toast).toBe('Quest complete');
  });

  it('a banner that came in under the menu plays once it closes; one long played out does not come back', () => {
    const { s, n } = screen();
    n.hold(true);
    n.banner('Quest complete');
    expect(s.banner).toBeNull();
    n.hold(false);
    expect(s.banner).toBe('Quest complete');
    n.tick(BANNER_SEC + 0.1);
    const before = s.banners;
    n.hold(true);
    n.hold(false);
    expect(s.banners).toBe(before);
  });

  it("the answer to something done in the menu (a refusal) shows at once all the same", () => {
    const { s, n } = screen();
    n.hold(true);
    n.toast({ text: 'Level up toast' });
    n.toast({ text: 'Not enough Sprouts.', now: true });
    expect(s.toast).toBe('Not enough Sprouts.');
    n.tick(TOAST_SEC + 0.01);
    // The held one still waits for the menu.
    expect(s.toast).toBeNull();
    n.hold(false);
    expect(s.toast).toBe('Level up toast');
  });

  // NEW-4 / PLAY-11: "That attack can't be blocked" showed once the boss was dead, and "Sound muted"
  // stayed up with the sound back on.
  it('an answer or a warning shows at once, and the reward it cut short plays again after', () => {
    const { s, n } = screen();
    n.toast({ text: '+2 skill points' });
    n.toast({ text: 'New spell: Blast' });
    n.tick(1);
    n.toast({ text: "That attack can't be blocked.", now: true });
    expect(s.toast).toBe("That attack can't be blocked.");
    n.tick(TOAST_SEC + 0.01);
    expect(s.toast).toBe('+2 skill points');
    n.tick(TOAST_SEC + 0.01);
    expect(s.toast).toBe('New spell: Blast');
  });

  it('a newer answer replaces the last one, which does not come back', () => {
    const { s, n } = screen();
    n.toast({ text: 'Sound muted (M to unmute)', now: true });
    n.tick(0.5);
    n.toast({ text: 'Sound on', now: true });
    expect(s.toast).toBe('Sound on');
    n.tick(TOAST_SEC + 0.01);
    expect(s.toast).toBeNull();
  });

  it('a line about the moment is dropped once it is late; a reward waits as long as it takes', () => {
    const { s, n } = screen();
    n.toast({ text: 'Relic won' });
    n.toast({ text: 'Scrapjaw: Mine!', fresh: 3 });
    n.toast({ text: '+2 skill points' });
    for (let i = 0; i < 51; i++) n.tick(0.1);
    expect(s.toast).toBe('+2 skill points');
    n.toast({ text: 'Scrapjaw: Again!', fresh: 3 });
    n.tick(TOAST_SEC - 1);
    n.tick(1);
    expect(s.toast).toBeNull();
    n.toast({ text: 'Scrapjaw: Now!', fresh: 3 });
    expect(s.toast).toBe('Scrapjaw: Now!');
  });

  it('clears everything for a new session', () => {
    const { s, n } = screen();
    n.banner('Wave 1');
    n.toast({ text: 'a' });
    n.toast({ text: 'b' });
    n.clear();
    expect(s).toMatchObject({ banner: null, toast: null });
    n.tick(TOAST_SEC + 0.01);
    expect(s.toast).toBeNull();
  });
});

// PLAY-10: in a small window the banner printed over the toast.
describe('one place for the banner and the toasts (a small window)', () => {
  it('the banner plays first and the toast follows, in full', () => {
    const { s, n } = screen(true);
    n.banner('Level up!');
    n.toast({ text: '+2 skill points' });
    expect(s).toMatchObject({ banner: 'Level up!', toast: null });
    n.tick(BANNER_SEC + 0.01);
    expect(s).toMatchObject({ banner: null, toast: '+2 skill points' });
    n.tick(TOAST_SEC - 0.1);
    expect(s.toast).toBe('+2 skill points');
  });

  it('a banner takes the place of a toast, which plays again after it', () => {
    const { s, n } = screen(true);
    n.toast({ text: 'New spell: Blast' });
    n.tick(1);
    n.banner('Quest complete');
    expect(s).toMatchObject({ banner: 'Quest complete', toast: null });
    n.tick(BANNER_SEC + 0.01);
    expect(s).toMatchObject({ banner: null, toast: 'New spell: Blast' });
  });

  it('a warning shows at once, and the banner plays again after it', () => {
    const { s, n } = screen(true);
    n.banner('Quest complete');
    n.tick(0.5);
    n.toast({ text: "That attack can't be blocked.", now: true });
    expect(s).toMatchObject({ banner: null, toast: "That attack can't be blocked." });
    n.tick(TOAST_SEC + 0.01);
    expect(s).toMatchObject({ banner: 'Quest complete', toast: null });
  });

  it('a banner waits for a warning already up', () => {
    const { s, n } = screen(true);
    n.toast({ text: 'Dodge it!', now: true });
    n.banner('Wave 2');
    expect(s).toMatchObject({ banner: null, toast: 'Dodge it!' });
    n.tick(TOAST_SEC + 0.01);
    expect(s).toMatchObject({ banner: 'Wave 2', toast: null });
  });

  it("they wait for a boss's name, and a warning takes it down", () => {
    const { s, n } = screen(true);
    let up = true;
    n.toast({ text: 'Relic won' });
    n.cover(3, () => (up = false));
    n.banner('Quest complete');
    expect(s).toMatchObject({ banner: null, toast: null });
    n.tick(3.01);
    expect(s).toMatchObject({ banner: 'Quest complete', toast: null });
    n.tick(BANNER_SEC + 0.01);
    expect(s.toast).toBe('Relic won');
    n.cover(3, () => (up = false));
    n.toast({ text: 'Dodge it!', now: true });
    expect(s.toast).toBe('Dodge it!');
    expect(up).toBe(false);
  });

  it('with room for both, they show together', () => {
    const { s, n } = screen();
    n.banner('Level up!');
    n.toast({ text: '+2 skill points' });
    expect(s).toMatchObject({ banner: 'Level up!', toast: '+2 skill points' });
  });
});
