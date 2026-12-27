import { expect, it } from 'vitest';
import { hiding } from '../../../../../../assets/game/activities/monkey/rebuild/aside';
import { acting } from '../acting';
import { piece, pieces } from '../stage';

it('shows the world as it is now without the pieces left for the end, and speaks as before', () => {
    const world = { now: 5, monkeyX: 7, loosePieces: pieces(10, 20, 30) };
    const whole = acting(world);
    const act = hiding(whole, ({ loosePieces = [] }) =>
        loosePieces.filter(({ x }) => x === 20),
    );

    expect(act.context()).toEqual({
        actor: 'monkey',
        now: 5,
        monkeyX: 7,
        loosePieces: [piece(0, 10), piece(2, 30)],
    });
    world.loosePieces = pieces(20, 40);
    expect(act.context().loosePieces).toEqual([piece(1, 40)]);
    expect(act.say('done', undefined, { force: true })).toBe(true);
    expect(whole.say).toHaveBeenCalledExactlyOnceWith('done', undefined, {
        force: true,
    });
});

it('shows no piece when none is known', () => {
    const act = hiding(acting(), () => []);

    expect(act.context().loosePieces).toEqual([]);
});
