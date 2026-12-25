import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHubSdk } from '@metaverse/hub-sdk/core';
import { refusalOf, REPORT_REASONS, SocialCalls, type SocialApi } from '../../src/hub/social';
import { userId } from '../net/presence/pretendRoom';
import { SocialHub } from './socialHub';

/** Asking, blocking and reporting (src/hub/social.ts) against a pretended hub. */

const YOU = userId(2);
const open = (hub: SocialApi | null, guest = false) => new SocialCalls(hub, () => guest);

afterEach(() => vi.restoreAllMocks());

describe('the hub calls about another player', () => {
  it('sends the user id and a fixed reason, and nothing else', async () => {
    const hub = new SocialHub(), calls = open(hub);
    expect(await calls.befriend(YOU)).toEqual({ ok: true, friends: false });
    expect(await calls.block(YOU)).toEqual({ ok: true });
    for (const { reason } of REPORT_REASONS) expect(await calls.report(YOU, reason)).toEqual({ ok: true });
    expect(hub.calls).toEqual([
      { id: 'friends.add', body: { userId: YOU } },
      { id: 'friends.block', body: { userId: YOU } },
      ...['harassment', 'hate', 'sexual', 'spam', 'cheating', 'name', 'other'].map((reason) => ({ id: 'social.report', body: { userId: YOU, reason } })),
    ]);
  });

  it('says that they are friends only when the hub does', async () => {
    const hub = new SocialHub();
    hub.asking.add(YOU);
    expect(await open(hub).befriend(YOU)).toEqual({ ok: true, friends: true });
    // An older hub answers without a state.
    expect(await open({ supports: () => true, rpc: async () => ({}) }).befriend(YOU)).toEqual({ ok: true, friends: false });
    expect(await open({ supports: () => true, rpc: async () => null }).befriend(YOU)).toEqual({ ok: true, friends: false });
  });

  it('sends nothing for a guest who asks to be friends, but blocks and reports for one', async () => {
    const hub = new SocialHub(), calls = open(hub, true);
    expect(await calls.befriend(YOU)).toEqual({ ok: false, why: 'guest' });
    expect(hub.calls).toEqual([]);
    expect((await calls.block(YOU)).ok).toBe(true);
    expect((await calls.report(YOU, 'spam')).ok).toBe(true);
  });

  it('sends nothing without a visit, on a hub without the feature, or with no hub at all', async () => {
    const off = { ok: false, why: 'off' };
    expect(await open(null).block(YOU)).toEqual(off);
    const hub = new SocialHub();
    hub.on = false;
    expect(await open(hub).report(YOU, 'hate')).toEqual(off);
    expect(hub.calls).toEqual([]);
    // The SDK itself, without a visit.
    const store = { getItem: () => null, setItem() {}, removeItem() {} };
    const sdk = createHubSdk({ serverUrl: 'https://hub.invalid', hubUrl: 'https://hub.invalid', local: store, session: store, readHash: () => '' } as Parameters<typeof createHubSdk>[0]) as SocialApi;
    const rpc = vi.spyOn(sdk as Required<SocialApi>, 'rpc');
    expect(await open(sdk).block(YOU)).toEqual(off);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('sends nothing once the visit is over, whoever noticed', async () => {
    const hub = new SocialHub(), calls = open(hub);
    hub.trouble = { code: 'session_closed', status: 401 };
    expect(await calls.block(YOU)).toEqual({ ok: false, why: 'ended' });
    expect(calls.ended).toBe(true);
    expect(await calls.block(YOU)).toEqual({ ok: false, why: 'ended' });
    expect(hub.calls).toHaveLength(1);
    const other = new SocialHub();
    other.session = 'ended';
    expect(await open(other).befriend(YOU)).toEqual({ ok: false, why: 'ended' });
    expect(other.calls).toEqual([]);
  });

  it('tells a refusal from a call nobody answered', async () => {
    const why = async (trouble: SocialHub['trouble']) => {
      const hub = new SocialHub();
      hub.trouble = trouble;
      const answer = await open(hub).block(YOU);
      return answer.ok ? 'ok' : answer.why;
    };
    for (const code of ['session_closed', 'no_session', 'unauthorized', 'session_expired', 'session_superseded', 'not_game_session']) expect(await why({ code })).toBe('ended');
    expect(await why({ code: 'not_found' })).toBe('gone');
    expect(await why({ code: 'blocks_full' })).toBe('blocks-full');
    expect(await why({ code: 'maintenance', status: 503 })).toBe('later');
    expect(await why({ code: 'something_new' })).toBe('refused');
    expect(await why({ code: 'constructor' })).toBe('refused');
    // Perhaps it was done.
    expect(await why('offline')).toBe('unknown');
    expect(await why('silent')).toBe('unknown');
    expect(await why('broken')).toBe('unknown');
    expect(await why({ code: 'bad_gateway', status: 502 })).toBe('unknown');
    expect(refusalOf(undefined)).toEqual({ ok: false, why: 'unknown' });
  });

  it('hands on when it can be tried again, if the hub says so', async () => {
    const hub = new SocialHub(), at = Date.now() + 60_000;
    hub.trouble = { code: 'rate_limited', status: 429, retryAt: at };
    expect(await open(hub).report(YOU, 'spam')).toEqual({ ok: false, why: 'limit', retryAt: at });
    hub.trouble = { code: 'rate_limited' };
    expect(await open(hub).report(YOU, 'spam')).toEqual({ ok: false, why: 'limit' });
  });

  it('logs nothing', async () => {
    const said = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    for (const trouble of ['offline', 'silent', 'broken', { code: 'muted' }] as const) {
      const hub = new SocialHub();
      hub.trouble = trouble;
      await open(hub).block(YOU);
      await open(hub).befriend(YOU);
      await open(hub).report(YOU, 'other');
    }
    for (const spy of said) expect(spy).not.toHaveBeenCalled();
  });
});
