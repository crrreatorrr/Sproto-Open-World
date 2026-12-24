import { describe, expect, it, vi } from 'vitest';
import { GAME_IDS } from '@metaverse/hub-sdk/core';
import { HUB_GAME_ID } from '../../src/hub/config';
import { HUB_REQUEST_TIMEOUT_MS, hubExitUrl, hubSdkOptions, startHub, trustedHubUrl, usernameFromToken, type HubApi } from '../../src/hub/link';
import { hubChipText, type HubChip } from '../../src/ui/menus';

/** The hub visit (src/hub/link.ts), as Sproto Shooter's src/hub/link.js. */

const jwt = (claims: Record<string, unknown>) => `h.${btoa(JSON.stringify(claims)).replace(/=+$/, '')}.s`;

function api(session: ReturnType<NonNullable<HubApi['getSession']>>, init: () => Promise<unknown> = () => Promise.resolve({})): HubApi & { exit: ReturnType<typeof vi.fn> } {
  return {
    init: init as HubApi['init'],
    exit: vi.fn(),
    getSession: () => session,
    loadSave: () => Promise.resolve({ data: null, updatedAt: 0 }),
    writeSave: (data) => Promise.resolve({ data, updatedAt: 1 }),
  };
}

const session = (over: Partial<{ playerId: string; game: string; token: string; expiresAt: number }> = {}) => ({
  token: jwt({ usn: 'sprout' }),
  playerId: 'p1',
  game: HUB_GAME_ID,
  ranked: false,
  expiresAt: 0,
  ...over,
}) as NonNullable<ReturnType<NonNullable<HubApi['getSession']>>>;

describe('the hub visit', () => {
  it('the vendored SDK lists this game, so a portal ticket redeems', () => {
    expect((GAME_IDS as readonly string[]).includes(HUB_GAME_ID)).toBe(true);
  });

  it('a signed-in visit is that hub account; a blank username is a hub guest', async () => {
    const { link, ready } = startHub({ api: api(session()), starting: true });
    expect(link.status).toBe('connecting');
    expect(link.settled).toBe(false);
    await ready;
    expect(link).toMatchObject({ status: 'connected', bankable: true, playerId: 'p1', accountLabel: 'sprout', settled: true });

    const guest = await startHub({ api: api(session({ token: jwt({}) })), starting: true }).ready;
    expect(guest).toMatchObject({ status: 'guest', accountLabel: 'Guest', bankable: true });
  });

  it('a guest is not shown by the random name Nakama gives a device login', async () => {
    const guest = await startHub({ api: api(session({ token: jwt({ usn: 'dHaCjjxgpx' }) })), starting: true }).ready;
    expect(guest).toMatchObject({ status: 'guest', accountLabel: 'Guest', bankable: true, playerId: 'p1' });
    for (const usn of ['abc', 'sproto_fan-01', 'a2345678901234567890']) {
      const named = await startHub({ api: api(session({ token: jwt({ usn }) })), starting: true }).ready;
      expect(named).toMatchObject({ status: 'connected', accountLabel: usn });
    }
  });

  it('no ticket and no session is standalone at once; a failed redeem or expired session plays on offline', async () => {
    const plain = startHub({ api: api(null), starting: false });
    expect(plain.link.status).toBe('offline');
    expect(plain.link.settled).toBe(true);
    expect((await plain.ready).bankable).toBe(false);

    const bad = await startHub({ api: api(null, () => Promise.reject(Object.assign(new Error('ticket_used'), { code: 'ticket_used' }))), starting: true }).ready;
    expect(bad).toMatchObject({ status: 'error', code: 'ticket_used', bankable: false });

    const expired = await startHub({ api: api(session({ expiresAt: 5 })), starting: true, now: () => 10 }).ready;
    expect(expired).toMatchObject({ status: 'error', code: 'session_expired', bankable: false });

    const otherGame = await startHub({ api: api(session({ game: 'sproto-shooter' })), starting: true }).ready;
    expect(otherGame.status).toBe('offline');
  });

  it('asks the SDK to give up on a hung hub, and a hung sign-in still settles (the title stops waiting)', async () => {
    expect(hubSdkOptions().requestTimeoutMs).toBe(HUB_REQUEST_TIMEOUT_MS);
    expect(HUB_REQUEST_TIMEOUT_MS).toBeGreaterThan(0);
    // The SDK's own timeout: init rejects with `timeout` and the visit plays on offline.
    const timeout = Object.assign(new Error('timeout'), { code: 'timeout', retryable: true });
    const slow = await startHub({ api: api(session(), () => Promise.reject(timeout)), starting: true }).ready;
    expect(slow).toMatchObject({ status: 'error', code: 'timeout', bankable: false, settled: true });

    // An init that never answers at all (no SDK timeout): the visit gives up by itself, and an
    // answer that comes after that cannot sign the page in mid-session.
    let answer!: () => void;
    const hung = api(session(), () => new Promise<void>((resolve) => (answer = resolve)));
    const visit = startHub({ api: hung, starting: true, settleTimeoutMs: 20 });
    const link = await visit.ready;
    expect(link).toMatchObject({ status: 'error', code: 'timeout', bankable: false, settled: true });
    answer();
    await new Promise((r) => setTimeout(r, 0));
    expect(link).toMatchObject({ status: 'error', bankable: false, playerId: null });
  });

  it('a dead session turns the chip to an error; other failures do not', async () => {
    const link = await startHub({ api: api(session()), starting: true }).ready;
    expect(link.noteSessionError(Object.assign(new Error('x'), { code: 'network' }))).toBe(false);
    expect(link.status).toBe('connected');
    expect(link.noteSessionError(Object.assign(new Error('x'), { code: 'session_closed' }))).toBe(true);
    expect(link).toMatchObject({ status: 'error', bankable: false });
  });

  it('keeps what the hub said on entering, which has what the account wears; only of a session that is on', async () => {
    const answer = { loadouts: { 'sproto-open-world': { pet: 'pet_kennel_pup' } } };
    const init = () => Promise.resolve(answer);
    expect((await startHub({ api: api(session(), init), starting: true }).ready).init).toBe(answer);
    expect((await startHub({ api: api(session({ expiresAt: 5 }), init), starting: true, now: () => 10 }).ready).init).toBeNull();
  });

  it('Return to Hub closes a live session through the SDK, and still leaves standalone', async () => {
    const a = api(session());
    const navigate = vi.fn();
    const link = await startHub({ api: a, starting: true, navigate }).ready;
    link.exitToHub();
    expect(a.exit).toHaveBeenCalledWith('return');
    expect(navigate).not.toHaveBeenCalled();

    const away = vi.fn();
    const solo = await startHub({ api: api(null), starting: false, navigate: away }).ready;
    solo.exitToHub();
    expect(away).toHaveBeenCalledWith('/hub/#from=sproto-open-world');
  });

  it('the hub page is the build’s own, checked like Sproto Shooter’s', () => {
    expect(trustedHubUrl(undefined)).toBe('/hub/');
    expect(trustedHubUrl('/hub')).toBe('/hub/');
    expect(trustedHubUrl('https://hub.example.com/hub/#x')).toBe('https://hub.example.com/hub/');
    expect(trustedHubUrl('http://127.0.0.1:5173/hub/')).toBe('http://127.0.0.1:5173/hub/');
    expect(() => trustedHubUrl('http://evil.example.com/hub/')).toThrow('hub_origin');
    expect(() => trustedHubUrl('//evil.example.com/')).toThrow('hub_url');
    expect(() => trustedHubUrl('https://hub.example.com/?t=abc')).toThrow('hub_url_token');
    expect(hubExitUrl('https://hub.example.com/hub/')).toBe('https://hub.example.com/hub/#from=sproto-open-world');
  });

  it('reads the username from the token', () => {
    expect(usernameFromToken(jwt({ usn: ' ken ' }))).toBe('ken');
    expect(usernameFromToken('nope')).toBe('');
    expect(usernameFromToken(undefined)).toBe('');
  });
});

describe('the title’s hub chip', () => {
  const chip = (over: Partial<HubChip>): HubChip => ({ status: 'connected', label: 'sprout', error: '', owner: 'account', sync: 'synced', ...over });
  it('says who is signed in and where the save lives', () => {
    expect(hubChipText(chip({}))).toBe('sprout · save in the cloud');
    expect(hubChipText(chip({ status: 'guest', label: 'Guest', sync: 'syncing' }))).toBe('Guest · syncing your save…');
    expect(hubChipText(chip({ status: 'offline', owner: 'device', sync: 'local' }))).toBe('Not signed in · saves on this browser');
    expect(hubChipText(chip({ status: 'connecting', owner: 'pending' }))).toBe('Signing in to the hub…');
    expect(hubChipText(chip({ status: 'error', error: 'ticket_used', owner: 'device', sync: 'local' }))).toBe('Hub: ticket_used · saves on this browser');
    expect(hubChipText(chip({ status: 'error', error: 'timeout', owner: 'device', sync: 'local' }))).toBe('Hub: no answer · saves on this browser');
  });
});

describe('the line to the other players', () => {
  /** What the SDK's sockets do is its own business: here they only say where they would go. */
  class Socket {
    static opened: string[] = [];
    constructor(url: string) {
      Socket.opened.push(url);
    }
    close() {}
    send() {}
  }
  const visit = async (over: object = {}, s = session()) => startHub({ api: Object.assign(api(s), over), starting: true }).ready;

  it('is there with a live session on a hub that has the room, and else there is nothing', async () => {
    const supports = (feature: string) => feature === 'openworld.v1';
    expect((await visit({ supports })).seesOthers).toBe(true);
    // SDK 0.16.1, and a hub without the room.
    expect((await visit()).seesOthers).toBe(false);
    expect((await visit({ supports: () => false })).seesOthers).toBe(false);
    // No visit, and one that has ended: earning has stopped, and so has this.
    expect((await startHub({ api: Object.assign(api(null), { supports }), starting: false }).ready).seesOthers).toBe(false);
    const link = await visit({ supports });
    link.noteSessionState({ status: 'ended', savesContinue: true });
    expect([link.bankable, link.seesOthers]).toEqual([true, false]);
  });

  it('opens with the session of the player this page plays for, and with no other', async () => {
    vi.stubGlobal('WebSocket', Socket);
    let now = session();
    const link = await visit({ supports: () => true, getSession: () => now }), connect = await link.realtime();
    const line = connect()!;
    expect([line.state, Socket.opened]).toEqual(['idle', []]);
    void line.connect().catch(() => {});
    await vi.waitFor(() => expect(Socket.opened).toHaveLength(1));
    // The game's own server, which is not always this page's (VITE_NAKAMA_URL).
    expect(Socket.opened[0]).toMatch(/^ws:\/\/127\.0\.0\.1:7350\/ws\?/);
    line.disconnect();
    now = session({ playerId: 'p2' });
    expect([link.seesOthers, connect()]).toEqual([false, null]);
    vi.unstubAllGlobals();
  });
});
