import { expect, it } from 'vitest';
import {
    FINALE,
    HURRY,
    LAZY,
    gone,
    catchesIn,
    isAskedFor,
    hasWork,
    isHurrying,
    isLazy,
    isRebuilding,
    piecesOut,
    placeOf,
    REBUILD,
    turnOf,
    wishOf,
} from '../../../../../../assets/game/activities/monkey/rebuild/state';
import type { RebuildWish } from '../../../../../../assets/game/events/game_events';
import type { Context } from '../../../../../../assets/game/brain/behaviour';
import { piece } from '../stage';

const now = { actor: 'monkey', now: 0 };

it('knows the slow rebuild from the hurried one by the running behaviours', () => {
    expect(LAZY).toBe('monkey/lazy_rebuild');
    expect(HURRY).toBe('monkey/hurry');
    expect(isLazy({ ...now, running: [HURRY, LAZY] })).toBe(true);
    expect(isLazy({ ...now, running: [HURRY] })).toBe(false);
    expect(isHurrying({ ...now, running: [LAZY, HURRY] })).toBe(true);
    expect(isHurrying({ ...now, running: [LAZY] })).toBe(false);
});

it('says neither when it is not told what runs', () => {
    expect(isLazy(now)).toBe(false);
    expect(isHurrying(now)).toBe(false);
});

it('has work when a piece lies about or is in his hands, and not otherwise', () => {
    expect(hasWork(now)).toBe(false);
    expect(hasWork({ ...now, loosePieces: [] })).toBe(false);
    expect(hasWork({ ...now, loosePieces: [piece(0, 1)] })).toBe(true);
    expect(hasWork({ ...now, carrying: [] })).toBe(false);
    expect(hasWork({ ...now, carrying: [0] })).toBe(true);
});

it('is rebuilding while any of the three rebuilds runs', () => {
    expect(REBUILD).toBe('monkey/rebuild');
    expect(isRebuilding({ ...now, running: [REBUILD] })).toBe(true);
    expect(isRebuilding({ ...now, running: ['monkey/flee', LAZY] })).toBe(true);
    expect(isRebuilding({ ...now, running: [HURRY] })).toBe(true);
    expect(FINALE).toBe('monkey/finale');
    expect(isRebuilding({ ...now, running: [FINALE] })).toBe(true);
    expect(isRebuilding({ ...now, running: ['monkey/flee'] })).toBe(false);
    expect(isRebuilding({ ...now, running: [] })).toBe(false);
    expect(isRebuilding(now)).toBe(false);
});

it('knows a rebuild the visitor asked for from his own', () => {
    expect(isAskedFor({ ...now, running: [REBUILD] })).toBe(true);
    expect(isAskedFor({ ...now, running: ['monkey/flee', HURRY] })).toBe(true);
    expect(isAskedFor({ ...now, running: [LAZY, FINALE] })).toBe(false);
    expect(isAskedFor(now)).toBe(false);
});

it('counts the catches from the last rebuild the visitor asked for', () => {
    expect(
        catchesIn({ ...now, caughtSince: { [REBUILD]: 5, [HURRY]: 2 } }),
    ).toBe(2);
    expect(catchesIn({ ...now, caughtSince: { [REBUILD]: 1 } })).toBe(1);
    expect(catchesIn({ ...now, caughtSince: { [HURRY]: 0 } })).toBe(0);
    expect(catchesIn(now)).toBe(Infinity);
});

it('counts every piece away from home, in the air and in a hand included', () => {
    expect(piecesOut(now)).toBe(0);
    expect(piecesOut({ ...now, pieceHeld: false })).toBe(0);
    expect(
        piecesOut({
            ...now,
            loosePieces: [piece(1, 1), piece(2, 1)],
            flyingPieces: [3, 4, 5],
            carrying: [0, 6],
            pieceHeld: true,
        }),
    ).toBe(8);
});

it('takes the turn of the hurried rebuilds together, the first being 0', () => {
    const turn = (starts: Record<string, number>): number =>
        turnOf({ ...now, starts });

    expect(turnOf(now)).toBe(0);
    expect(turn({ [REBUILD]: 1, [LAZY]: 5 })).toBe(0);
    expect(turn({ [HURRY]: 2 })).toBe(1);
    expect(turn({ [REBUILD]: 3, [HURRY]: 2 })).toBe(4);
});

it('reads what the director asked for in the request, and in nothing else', () => {
    const wish = { finale: 'bow' } as const;

    expect(
        wishOf({
            ...now,
            trigger: { name: 'rebuild.requested', payload: wish },
        }),
    ).toBe(wish);
    expect(
        wishOf({
            ...now,
            trigger: { name: 'monkey.landed', payload: { speed: 1 } },
        }),
    ).toBeUndefined();
    expect(wishOf(now)).toBeUndefined();
});

it('places a rebuild by the page’s seed and its turn, or by those of the one replayed', () => {
    const own = { ...now, seed: 0.25, starts: { [REBUILD]: 3 } };
    const place = (payload?: RebuildWish): unknown =>
        placeOf({ ...own, trigger: { name: 'rebuild.requested', payload } });

    expect(placeOf(now)).toEqual({ seed: 0, turn: 0 });
    expect(place()).toEqual({ seed: 0.25, turn: 2 });
    expect(place({ seed: 42 })).toEqual({ seed: 42, turn: 2 });
    expect(place({ count: 0 })).toEqual({ seed: 0.25, turn: 0 });
});

it('counts those of some pieces that are home, or on their way', () => {
    const count = (over: Partial<Context>): number =>
        gone([1, 2, 3], { ...now, ...over });

    expect(count({})).toBe(3);
    expect(count({ carrying: [1, 9], flyingPieces: [2] })).toBe(2);
    expect(count({ loosePieces: [piece(2, 0), piece(3, 0)] })).toBe(1);
});
