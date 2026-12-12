import { describe, expect, it } from 'vitest';
import { BANNER_SEC, Notices, TOAST_SEC, type NoticeView } from '../../src/ui/notices';

/** What the screen shows: the banner up or not, and the toast on screen. */
function screen() {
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
  return { s, n: new Notices(view) };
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
