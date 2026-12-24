import { afterEach, describe, expect, it, vi } from 'vitest';
import { HUB_GAME_ID } from '../../src/hub/config';
import { CREATE_ACCOUNT_LABEL, SIGN_IN_LABEL, beginPageVisit, startHub, type HubApi, type HubLink } from '../../src/hub/link';
import { ENDED_KEPT_NOWHERE, ENDED_NOT_IN_ACCOUNT, type HubSessionState } from '../../src/hub/sdkNext';

/**
 * Signing in from the game, and how a session ends (src/hub/link.ts), on a stand-in for SDK 0.17.0:
 * the vendored 0.16.1 has neither. accountVisit.test.ts runs the same on the real one.
 */
const next = vi.hoisted(() => ({ beginHubVisit: null as null | ReturnType<typeof vi.fn>, ended: null as null | (Record<'saved' | 'device', string> & { loaded?: string }) }));
vi.mock('@metaverse/hub-sdk/core', async (original) => {
  const m = await original<object>();
  return {
    ...m,
    get beginHubVisit() {
      return next.beginHubVisit ?? undefined;
    },
    get SESSION_ENDED_TEXT() {
      return next.ended ?? undefined;
    },
  };
});

const jwt = (claims: object) => `h.${btoa(JSON.stringify(claims)).replace(/=+$/, '')}.s`;
const LIVE: HubSessionState = { status: 'live' };
const EXPIRED: HubSessionState = { status: 'ended', savesContinue: true };
const SIGNED_OUT: HubSessionState = { status: 'ended', savesContinue: false };
const GONE_AT_LOAD: HubSessionState = { ...SIGNED_OUT, atLoad: true };

/** With `v17` the SDK has the members of 0.17.0. */
function sdk(opts: { v17?: boolean; usn?: string; guest?: boolean; state?: HubSessionState; session?: boolean } = {}) {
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
    ...(opts.v17 === false ? {} : { signIn, sessionState: () => state, onSessionState: (fn: typeof tell) => ((tell = fn), () => {}) }),
  } as unknown as HubApi;
  next.beginHubVisit = opts.v17 === false ? null : vi.fn();
  next.ended = opts.v17 === false ? null : { saved: 'ended, saved', device: 'ended, on this device', loaded: 'ended before this page' };
  return { api, init, signIn, end: (to: HubSessionState) => tell((state = to)) };
}
const connect = (api: HubApi): Promise<HubLink> => startHub({ api, starting: true, navigate: () => {} }).ready;
/** The save is where the SDK's words say: this browser keeps it, and the account gets it. */
const SAFE = { here: true, cloud: true };
const closed = () => Object.assign(new Error('session_closed'), { code: 'session_closed' });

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

  it('is never there with an SDK that cannot bring the player back (0.16.1)', async () => {
    expect((await connect(sdk({ v17: false, session: false }).api)).signInLabel).toBe('');
    expect((await connect(sdk({ v17: false, usn: '' }).api)).signInLabel).toBe('');
    expect([(await connect(sdk({ v17: false }).api)).signsIn, (await connect(sdk().api)).signsIn]).toEqual([false, true]);
    // Half of it is not enough.
    const { api } = sdk({ session: false });
    next.beginHubVisit = null;
    expect((await connect(api)).signInLabel).toBe('');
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

  it('the page’s visit begins with this game and the hub’s own address; without the call nothing happens', () => {
    sdk();
    beginPageVisit();
    expect(next.beginHubVisit).toHaveBeenCalledWith(HUB_GAME_ID, { hubUrl: '/hub/' });
    next.beginHubVisit = null;
    expect(() => beginPageVisit()).not.toThrow();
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
    expect(link.endedText(SAFE)).toBe('ended, saved');
    expect(seen).toHaveBeenCalled();
    // A refusal of the economy a moment before or after it does not stop the saves.
    expect(link.noteSessionError(closed())).toBe(false);
    expect(link.bankable).toBe(true);
  });

  it('a refused call that comes before the SDK’s word on it does not stop the saves either', async () => {
    const link = await connect(sdk().api);
    expect(link.noteSessionError(closed())).toBe(false);
    expect(link).toMatchObject({ status: 'connected', bankable: true });
  });

  it('signed out: the cloud save stops, and the page is still that account’s', async () => {
    const { api, end } = sdk();
    const link = await connect(api);
    end(SIGNED_OUT);
    expect(link).toMatchObject({ status: 'error', bankable: false, playerId: 'p1', code: 'session_closed', signInLabel: SIGN_IN_LABEL });
    expect(link.endedText(SAFE)).toBe('ended, on this device');
    expect(link.noteSessionError(closed())).toBe(true);
  });

  it('a page that loads after the login is gone says so, and plays as without an account', async () => {
    const { api } = sdk({ session: false, state: GONE_AT_LOAD });
    const over = { status: 'offline', bankable: false, playerId: null, signInLabel: SIGN_IN_LABEL };
    // Not the words of a sign-out on an open page: this page's progress goes to no account later.
    const link = await connect(api);
    expect(link).toMatchObject(over);
    expect(link.endedText(SAFE)).toBe('ended before this page');
    // An SDK that has no words of its own for it.
    next.ended = { saved: 'ended, saved', device: 'ended, on this device' };
    expect(link.endedText(SAFE)).toBe('ended, on this device');
  });

  it('the words never say more than is true: not “saved” before the account has it, not “on this device” where nothing is stored', async () => {
    const words = async (state: HubSessionState, here: boolean, cloud: boolean) => (await connect(sdk({ state }).api)).endedText({ here, cloud });
    expect(await words(EXPIRED, true, false)).toBe(ENDED_NOT_IN_ACCOUNT);
    expect(await words(EXPIRED, false, false)).toBe(ENDED_KEPT_NOWHERE);
    // The account has it: a browser that stores nothing does not matter.
    expect(await words(EXPIRED, false, true)).toBe('ended, saved');
    for (const cloud of [true, false]) {
      expect(await words(SIGNED_OUT, true, cloud)).toBe('ended, on this device');
      expect(await words(SIGNED_OUT, false, cloud)).toBe(ENDED_KEPT_NOWHERE);
      expect(await words(GONE_AT_LOAD, false, cloud)).toBe(ENDED_KEPT_NOWHERE);
    }
    expect(await words(LIVE, false, false)).toBe('');
    expect(ENDED_NOT_IN_ACCOUNT + ENDED_KEPT_NOWHERE).not.toMatch(/progress is saved\. Sign|kept on this device/);
  });

  it('a session that had ended before a reload is told at once', async () => {
    const link = await connect(sdk({ state: EXPIRED }).api);
    expect(link.bankable).toBe(true);
    expect(link.endedText(SAFE)).toBe('ended, saved');
  });

  it('with SDK 0.16.1 a dead session is an error, as before', async () => {
    const link = await connect(sdk({ v17: false }).api);
    expect(link.noteSessionError(new Error('save_too_large'))).toBe(false);
    expect(link.noteSessionError(closed())).toBe(true);
    expect(link).toMatchObject({ status: 'error', bankable: false, signInLabel: '' });
    expect(link.endedText(SAFE)).toBe('');
  });
});
