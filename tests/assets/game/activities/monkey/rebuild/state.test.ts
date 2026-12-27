import { expect, it } from 'vitest';
import {
    FINALE,
    HURRY,
    LAZY,
    hasWork,
    isHurrying,
    isLazy,
    isRebuilding,
    piecesOut,
    REBUILD,
    turnOf,
    wishOf,
} from '../../../../../../assets/game/activities/monkey/rebuild/state';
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
    expect(hasWork({ ...now, carrying: 0 })).toBe(true);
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

it('counts every piece away from home, in the air and in a hand included', () => {
    expect(piecesOut(now)).toBe(0);
    expect(piecesOut({ ...now, pieceHeld: false })).toBe(0);
    expect(
        piecesOut({
            ...now,
            loosePieces: [piece(1, 1), piece(2, 1)],
            flyingPieces: [3, 4, 5],
            carrying: 0,
            pieceHeld: true,
        }),
    ).toBe(7);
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
