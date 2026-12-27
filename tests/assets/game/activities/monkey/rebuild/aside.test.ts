import { expect, it, vi } from 'vitest';
import { hiding } from '../../../../../../assets/game/activities/monkey/rebuild/aside';
import { pieces } from '../stage';

it('shows the world as it is now without the pieces left for the end, and speaks as before', () => {
    const say = vi.fn(() => true);
    let loosePieces = pieces(10, 20, 30);
    const act = hiding(
        {
            say,
            emit: () => undefined,
            context: () => ({
                actor: 'monkey',
                now: 5,
                monkeyX: 7,
                loosePieces,
            }),
        },
        ({ loosePieces: all = [] }) => all.filter(({ x }) => x === 20),
    );

    expect(act.context()).toEqual({
        actor: 'monkey',
        now: 5,
        monkeyX: 7,
        loosePieces: [loosePieces[0], loosePieces[2]],
    });
    loosePieces = pieces(20, 40);
    expect(act.context().loosePieces).toEqual([loosePieces[1]]);
    expect(act.say('done', undefined, { force: true })).toBe(true);
    expect(say).toHaveBeenCalledExactlyOnceWith('done', undefined, {
        force: true,
    });
});

it('shows no piece when none is known', () => {
    const act = hiding(
        {
            say: () => true,
            emit: () => undefined,
            context: () => ({ actor: 'monkey', now: 0 }),
        },
        () => [],
    );

    expect(act.context().loosePieces).toEqual([]);
});
