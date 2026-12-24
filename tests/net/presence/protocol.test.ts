import { describe, expect, it } from 'vitest';
import {
  ANIM, animShown, classAt, HIDE, labelOf, poseOf, readGreeted, readHello, readMoves, readNear, readOut, retryAfterError, retryAfterOut, retryDelay, yawByte, yawOf,
  type PoseSource,
} from '../../../src/net/presence/protocol';
import { goodMessage, userId } from './pretendRoom';

/** The samples both sides test (message format version 1, chapter 9). */
const GOOD = [[25600, 1350, 5800, 64, 2], [419200, 0, 9600, 0, 0], [550400, 4000, 6800, 255, 5]];
const WRONG = [[1, 2, 3, 4], [1.5, 0, 0, 0, 0], ['1', 0, 0, 0, 0], [600000, 0, 0, 0, 0], [0, 30001, 0, 0, 0], [0, 0, 0, 256, 0], [0, 0, 0, 0, 0, 0], 1, null, {}, []];

const standing = (extra: Partial<PoseSource> = {}, x = 256, y = 13.5, z = 58, yaw = 0): PoseSource => ({ tf: { pos: { x, y, z }, yaw }, loco: { grounded: true, speed: 0 }, ...extra });

describe('a position from the room', () => {
  it('is read when it is good, and left out alone when it is wrong', () => {
    const rows = [...GOOD, ...WRONG].map((p, i) => (Array.isArray(p) ? [i, ...p] : p));
    expect(readMoves({ t: 81400, p: rows })).toEqual({ t: 81400, rows: GOOD.map((pose, slot) => ({ slot, pose })) });
    const add = [...GOOD, ...WRONG].map((p, i) => ({ s: i, u: userId(i), c: 2, p }));
    expect(readNear({ t: 1, add })!.add.map((e) => e.pose)).toEqual(GOOD);
  });

  it('may hold an animation this game does not know: the person stands, or runs when they move', () => {
    expect(readMoves({ t: 1, p: [[3, 0, 0, 0, 0, 6]] })!.rows).toHaveLength(1);
    expect(animShown(6, 0)).toBe(ANIM.idle);
    expect(animShown(6, 0.3)).toBe(ANIM.idle);
    expect(animShown(6, 2)).toBe(ANIM.run);
    expect(animShown(ANIM.fly, 0)).toBe(ANIM.fly);
  });
});

describe('the messages of the room', () => {
  it('reads who came near and who left', () => {
    expect(readNear({ t: 81200, all: 1, del: [9, 120, 'x'], add: [{ s: 17, u: userId(1), c: 2, p: GOOD[0], n: 'Kenji', later: 1 }], more: true })).toEqual({
      t: 81200, all: true, del: [9], add: [{ slot: 17, u: userId(1), c: 2, pose: GOOD[0], name: 'Kenji' }],
    });
    expect(readNear({ t: 5 })).toEqual({ t: 5, all: false, del: [], add: [] });
  });

  it('leaves out a single entry it cannot use, and a name that is not one', () => {
    const e = { s: 17, u: userId(1), c: 2, p: GOOD[0] };
    const add = [e, { ...e, s: 120 }, { ...e, s: '4' }, { ...e, u: 'me' }, { ...e, u: undefined }, { ...e, c: -1 }, { ...e, p: undefined }, null, 'x', [e]];
    expect(readNear({ t: 1, add })!.add).toHaveLength(1);
    for (const n of ['', '   ', '<b>x</b>', 'x'.repeat(25), 'émile', 7]) expect(readNear({ t: 1, add: [{ ...e, n }] })!.add).toEqual([{ slot: 17, u: userId(1), c: 2, pose: GOOD[0] }]);
    expect(readNear({ t: 1, add: [{ ...e, n: 'a_b-c. D9' }] })!.add[0].name).toBe('a_b-c. D9');
  });

  it('drops a message of the wrong shape as a whole', () => {
    for (const v of [null, undefined, 3, 'x', [], {}, { t: -1 }, { t: 1.5 }, { t: '1' }, { t: 1, add: {} }, { t: 1, del: 4 }]) expect(readNear(v), JSON.stringify(v)).toBeNull();
    for (const v of [null, [], {}, { t: 1 }, { t: 1, p: {} }, { p: [] }]) expect(readMoves(v), JSON.stringify(v)).toBeNull();
    for (const v of [null, [], {}, { from: 120 }, { from: 3, to: 120 }, { from: 3, to: '4' }]) expect(readGreeted(v), JSON.stringify(v)).toBeNull();
    for (const v of [null, [], {}, { v: 1 }, { v: '1', you: 3 }, { v: 1, you: 120 }]) expect(readHello(v), JSON.stringify(v)).toBeNull();
    for (const v of [null, [], {}, { v: 1, reason: 4 }]) expect(readOut(v), JSON.stringify(v)).toBeNull();
  });

  it('reads the hello, the wave and the goodbye', () => {
    expect(readHello({ v: 1, you: 4 })).toEqual({ v: 1, you: 4 });
    // A newer room may write the rest in another way: its number is enough to leave.
    expect(readHello({ v: 2 })!.v).toBe(2);
    expect(readGreeted({ from: 17, to: 4 })).toEqual({ from: 17, to: 4 });
    expect(readGreeted({ from: 17 })).toEqual({ from: 17 });
    expect(readOut({ v: 1, reason: 'replaced' })).toBe('replaced');
  });
});

describe('the pose the game sends', () => {
  it('is whole centimetres and one of 256 directions', () => {
    expect(poseOf(standing({}, 256.004, 13.5, 58.006, Math.PI / 2))).toEqual([25600, 1350, 5801, 64, 0]);
    expect([0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI * 2 - 0.001, -Math.PI * 4].map(yawByte)).toEqual([0, 64, 128, 192, 0, 0]);
    for (let b = 0; b < 256; b++) expect(yawByte(yawOf(b))).toBe(b);
  });

  it('is never sent from outside the box, nor written as minus zero', () => {
    expect(poseOf(standing({}, 5899))).toBeNull();
    expect(poseOf(standing({}, 0, 301))).toBeNull();
    expect(poseOf(standing({}, NaN))).toBeNull();
    expect(JSON.stringify(poseOf(standing({}, -0.001, -0.002, -0.001)))).toBe('[0,0,0,0,0]');
    expect(Object.is(poseOf(standing({}, -0.001))![0], 0)).toBe(true);
  });

  it('says what the legs do, the first line that fits', () => {
    const anim = (extra: Partial<PoseSource>) => poseOf(standing(extra))![4];
    expect(anim({ riding: { state: 'riding' }, loco: { grounded: false, speed: 9 } })).toBe(4);
    expect(anim({ riding: { state: 'riding', flight: {} } })).toBe(5);
    expect(anim({ riding: { state: 'mounting' } })).toBe(0);
    expect(anim({ loco: { grounded: false, speed: 9 } })).toBe(3);
    expect(anim({ loco: { grounded: true, speed: 0.29 } })).toBe(0);
    expect(anim({ loco: { grounded: true, speed: 0.3 } })).toBe(1);
    expect(anim({ loco: { grounded: true, speed: 2.59 } })).toBe(1);
    expect(anim({ loco: { grounded: true, speed: 2.6 } })).toBe(2);
  });
});

/** The pretended room stands for the real one in ./room.test.ts, so it must be as strict. */
describe('what the room takes', () => {
  it('knows the good and the wrong samples', () => {
    for (const p of GOOD) expect(goodMessage(1, JSON.stringify(p)), JSON.stringify(p)).toBe(true);
    expect(goodMessage(1, HIDE)).toBe(true);
    for (const p of [...WRONG, [0, 0, 0, 0, 6]]) expect(goodMessage(1, JSON.stringify(p)), JSON.stringify(p)).toBe(false);
    expect(goodMessage(1, '')).toBe(false);
    expect(goodMessage(2, '{"class":2,"show":0,"slow":0}')).toBe(true);
    for (const s of ['{"class":4,"show":0,"slow":0}', '{"class":1}', '{"class":1,"show":true,"slow":0}']) expect(goodMessage(2, s), s).toBe(false);
    expect(goodMessage(3, '{"to":17}')).toBe(true);
    for (const s of ['{"to":120}', '{"to":"4"}']) expect(goodMessage(3, s), s).toBe(false);
    expect(goodMessage(4, '{}')).toBe(true);
  });
});

describe('the class', () => {
  it('stands over a stranger, and the name over a friend', () => {
    expect([0, 1, 2, 3].map((c) => labelOf(c))).toEqual(['Wizard Sproto', 'Soldier Sproto', 'Pepe Warrior', 'Pepe']);
    expect(labelOf(1, 'Kenji')).toBe('Kenji');
  });

  it('that this game does not know gets the first body and the name Sproto', () => {
    expect(classAt(4)).toBe('wizard');
    expect(labelOf(4)).toBe('Sproto');
  });
});

describe('trying again', () => {
  it('goes by the code of a join that failed', () => {
    const table: Record<string, string[]> = {
      never: ['unauthorized', 'wrong_scope', 'session_closed', 'bad_json', 'wrong_game', 'version_mismatch', 'no_session',
        'match_rejected:unauthorized', 'match_rejected:wrong_scope', 'match_rejected:wrong_game', 'match_rejected:session_closed', 'match_rejected:version_mismatch'],
      minute: ['rate_limited', 'rooms_full', 'rpc_failed', 'timeout', 'rt_timeout', 'rt_connect_failed', 'rt_disconnected', 'rt_closed', 'match_not_found', 'match_rejected:full', 'match_rejected:try_later'],
      five: ['unsupported', 'match_rejected:unsupported', 'match_rejected:rejected', 'something_new', ''],
    };
    for (const [retry, codes] of Object.entries(table)) for (const code of codes) expect(retryAfterError(code), code).toBe(retry);
  });

  it('goes by the reason the room gave', () => {
    expect(['replaced', 'session_closed', 'off', 'restart', 'full', 'flood', 'idle', 'something_new'].map(retryAfterOut)).toEqual(['never', 'never', 'five', 'minute', 'minute', 'minute', 'playing', 'minute']);
  });

  it('spreads the wait', () => {
    expect([retryDelay('minute', 0), retryDelay('minute', 1), retryDelay('five', 0), retryDelay('five', 1)]).toEqual([60_000, 90_000, 300_000, 360_000]);
  });
});
