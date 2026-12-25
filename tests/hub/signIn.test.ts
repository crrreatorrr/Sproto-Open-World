import { afterEach, describe, expect, it, vi } from 'vitest';
import { HubSdkError, SESSION_ENDED_TEXT, beginHubVisit, type HubSessionState } from '@metaverse/hub-sdk/core';
import { HUB_GAME_ID } from '../../src/hub/config';
import { CREATE_ACCOUNT_LABEL, SIGN_IN_LABEL, beginPageVisit, startHub, type HubApi, type HubLink } from '../../src/hub/link';
import { ENDED_KEPT_NOWHERE, ENDED_NOT_IN_ACCOUNT } from '../../src/hub/sessionEnd';
import { signInFailedText } from '../../src/hub/signInFailed';

/**
 * Signing in from the game, one that fails, and how a session ends (src/hub/link.ts), on a stand-in for
 * the SDK's calls. accountVisit.test.ts runs the same on the real SDK.
 */
vi.mock('@metaverse/hub-sdk/core', async (original) => ({ ...(await original<object>()), beginHubVisit: vi.fn(() => ({ kind: 'none' })) }));

const jwt = (claims: object) => `h.${btoa(JSON.stringify(claims)).replace(/=+$/, '')}.s`;
const LIVE: HubSessionState = { status: 'live' };
const EXPIRED: HubSessionState = { status: 'ended', reason: 'expired', savesContinue: true };
const SIGNED_OUT: HubSessionState = { status: 'ended', reason: 'signed_out', savesContinue: false };
const GONE_AT_LOAD: HubSessionState = { ...SIGNED_OUT, atLoad: true };

function sdk(opts: { usn?: string; guest?: boolean; state?: HubSessionState; session?: boolean } = {}) {
  let state = opts.state ?? LIVE;
  let tell = (_: HubSessionState) => {};
  const init = { items: ['pet_starter'], account: { guest: opts.guest ?? false } };
  const signIn = vi.fn();
  const api = {
    init: async () => init,
    exit: vi.fn(),
    getSession: () => (opts.session === false ? null : { token: jwt({ usn: opts.usn ?? 'sprout' }), playerId: 'p1', game: HUB_GAME_ID, ranked: false, expiresAt: 0 }),
    loadSave: async () => ({ data: null, updatedAt: 0 }),
    writeSave: async (data: unknown) => ({ data, updatedAt: 1 }),
    signIn, sessionState: () => state, onSessionState: (fn: typeof tell) => ((tell = fn), () => {}),
  } as unknown as HubApi;
  return { api, init, signIn, end: (to: HubSessionState) => tell((state = to)) };
}
const connect = (api: HubApi): Promise<HubLink> => startHub({ api, starting: true, navigate: () => {} }).ready;
/** The save is where the SDK's words say: this browser keeps it, and the account gets it. */
const SAFE = { here: true, cloud: true };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the sign-in button', () => {
  it('is there for a player without an account, says Create account to a guest, and is gone for an account', async () => {
    expect((await connect(sdk({ session: false, state: { status: 'none' } }).api)).signInLabel).toBe(SIGN_IN_LABEL);
    expect((await connect(sdk({ guest: true }).api)).signInLabel).toBe(CREATE_ACCOUNT_LABEL);
    const link = await connect(sdk().api);
    expect(link.signInLabel).toBe('');
    expect(link.init?.items).toEqual(['pet_starter']);
  });

  it('is not there while the visit is still settling', () => {
    expect(startHub({ api: sdk().api, starting: true }).link.signInLabel).toBe('');
  });

  it('the hub’s word on a guest counts, whatever the name looks like', async () => {
    expect(await connect(sdk({ usn: 'dreamer12', guest: true }).api)).toMatchObject({ status: 'guest', accountLabel: 'Guest' });
  });

  it('leaves for this game, with another address to come back to only when one is given', async () => {
    const { api, signIn } = sdk({ session: false });
    const link = await connect(api);
    link.signIn();
    link.signIn('?seed=3');
    expect(signIn.mock.calls).toEqual([[HUB_GAME_ID, undefined], [HUB_GAME_ID, { search: '?seed=3' }]]);
  });

  it('Back from the sign-in screen: a page out of the browser’s cache loads again', async () => {
    const shown: ((e: { persisted: boolean }) => void)[] = [];
    const reload = vi.fn();
    vi.stubGlobal('window', { location: { reload }, addEventListener: (type: string, fn: (typeof shown)[number]) => void (type === 'pageshow' && shown.push(fn)) });
    const link = await connect(sdk({ session: false }).api);
    expect(shown).toEqual([]);
    link.signIn();
    shown.forEach((fn) => fn({ persisted: false }));
    expect(reload).not.toHaveBeenCalled();
    shown.forEach((fn) => fn({ persisted: true }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('the page’s visit begins with this game and the hub’s own address', () => {
    beginPageVisit();
    expect(beginHubVisit).toHaveBeenCalledWith(HUB_GAME_ID, { hubUrl: '/hub/' });
  });
});

describe('a sign-in that fails while the page loads', () => {
  const failing = (err: unknown, starting = true): Promise<HubLink> => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    return startHub({ api: { ...sdk({ session: false }).api, init: () => Promise.reject(err) }, starting, navigate: () => {} }).ready;
  };

  it.each([
    ['refused', new HubSdkError('ticket_used', 'used', 401)], ['refused', new HubSdkError('auth_failed', 'no', 401)],
    ['no-answer', new TypeError('Failed to fetch')], ['no-answer', new HubSdkError('timeout', 'slow')], ['no-answer', new HubSdkError('rpc_failed', 'down', 500)],
  ])('is known as %s after %s, and offers Sign in', async (failed, err) => {
    expect(await failing(err)).toMatchObject({ failed, status: 'error', bankable: false, playerId: null, signInLabel: SIGN_IN_LABEL });
  });

  it('a hub that never answers, and one that did not when the session had to be renewed', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const hung = { ...sdk().api, init: () => new Promise<never>(() => {}) };
    expect(await startHub({ api: hung, starting: true, settleTimeoutMs: 5 }).ready).toMatchObject({ failed: 'no-answer', signInLabel: SIGN_IN_LABEL });
    const { api } = sdk();
    const old = { ...api, getSession: () => ({ ...api.getSession!()!, expiresAt: 5 }) };
    expect(await startHub({ api: old, starting: true, now: () => 10 }).ready).toMatchObject({ failed: 'no-answer' });
  });

  it('is not said of a page without a visit, of one that worked, nor of a session that ends later', async () => {
    expect((await failing(new TypeError('Failed to fetch'), false)).failed).toBeNull();
    const { api, end } = sdk();
    const link = await connect(api);
    end(SIGNED_OUT);
    expect(link).toMatchObject({ status: 'error', failed: null });
  });

  it('the words name what went wrong, where the play goes, and what helps', () => {
    expect(signInFailedText('refused', true)).toBe('The sign-in did not work. You are playing without your account: what you play now stays on this browser. Sign in to try again.');
    expect(signInFailedText('no-answer', true)).toMatch(/^The hub did not answer\..*Sign in to try again\.$/);
    // Without the hub's code there is no button for it.
    expect(signInFailedText('not-loaded', true)).toMatch(/^The sign-in did not work\..*Reload the page to try again\.$/);
    for (const why of ['refused', 'no-answer', 'not-loaded'] as const) {
      expect(signInFailedText(why, false)).toMatch(/keeps no progress/);
      expect(signInFailedText(why, false)).not.toMatch(/stays on this browser/);
    }
  });
});

describe('the end of a session', () => {
  it('run out: still this account, still saving, with the hub’s words and a Sign in', async () => {
    const { api, end } = sdk();
    const link = await connect(api);
    const seen = vi.fn();
    link.subscribe(seen);
    end(EXPIRED);
    expect(link).toMatchObject({ status: 'connected', bankable: true, playerId: 'p1', signInLabel: SIGN_IN_LABEL });
    expect(link.endedText(SAFE)).toBe(SESSION_ENDED_TEXT.saved);
    expect(seen).toHaveBeenCalled();
  });

  it('signed out: the cloud save stops, and the page is still that account’s', async () => {
    const { api, end } = sdk();
    const link = await connect(api);
    end(SIGNED_OUT);
    expect(link).toMatchObject({ status: 'error', bankable: false, playerId: 'p1', code: 'session_closed', signInLabel: SIGN_IN_LABEL });
    expect(link.endedText(SAFE)).toBe(SESSION_ENDED_TEXT.device);
  });

  it('a page that loads after the login is gone says so, and plays as without an account', async () => {
    const { api } = sdk({ session: false, state: GONE_AT_LOAD });
    const over = { status: 'offline', bankable: false, playerId: null, signInLabel: SIGN_IN_LABEL };
    // Not the words of a sign-out on an open page: this page's progress goes to no account later.
    const link = await connect(api);
    expect(link).toMatchObject(over);
    expect(link.endedText(SAFE)).toBe(SESSION_ENDED_TEXT.loaded);
  });

  it('the words never say more than is true: not “saved” before the account has it, not “on this device” where nothing is stored', async () => {
    const words = async (state: HubSessionState, here: boolean, cloud: boolean) => (await connect(sdk({ state }).api)).endedText({ here, cloud });
    expect(await words(EXPIRED, true, false)).toBe(ENDED_NOT_IN_ACCOUNT);
    expect(await words(EXPIRED, false, false)).toBe(ENDED_KEPT_NOWHERE);
    // The account has it: a browser that stores nothing does not matter.
    expect(await words(EXPIRED, false, true)).toBe(SESSION_ENDED_TEXT.saved);
    for (const cloud of [true, false]) {
      expect(await words(SIGNED_OUT, true, cloud)).toBe(SESSION_ENDED_TEXT.device);
      expect(await words(SIGNED_OUT, false, cloud)).toBe(ENDED_KEPT_NOWHERE);
      expect(await words(GONE_AT_LOAD, false, cloud)).toBe(ENDED_KEPT_NOWHERE);
    }
    expect(await words(LIVE, false, false)).toBe('');
    expect(ENDED_NOT_IN_ACCOUNT + ENDED_KEPT_NOWHERE).not.toMatch(/progress is saved\. Sign|kept on this device/);
  });

  it('a session that had ended before a reload is told at once', async () => {
    const link = await connect(sdk({ state: EXPIRED }).api);
    expect(link.bankable).toBe(true);
    expect(link.endedText(SAFE)).toBe(SESSION_ENDED_TEXT.saved);
  });
});
