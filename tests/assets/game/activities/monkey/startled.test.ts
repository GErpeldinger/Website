import { expect, it } from 'vitest';
import startled from '../../../../../assets/game/activities/monkey/startled';
import type { GameEvents } from '../../../../../assets/game/events/game_events';
import { stage, type LiveContext, type Stage } from './stage';

const exploded: GameEvents['bomb.exploded'] = {
    id: 1,
    at: { x: 500, y: 600 },
    radius: 300,
    freed: [],
};

const blowing = (context: LiveContext): Stage => {
    const s = stage({ startled }, { context });
    s.events.emit('bomb.exploded', exploded);
    return s;
};

it('starts at a blast he sees from the background, without leaving it', () => {
    const { motor, log } = blowing({ inBackground: true });

    expect(motor.requests).toEqual([{ type: 'mood', mood: 'scared', ms: 900 }]);
    expect(motor.layers).toEqual(['overlay']);
    expect(log).toEqual(['+monkey/startled']);
});

it.each<LiveContext>([{ inBackground: false }, {}])(
    'leaves the blasts of the page to the other behaviours: %o',
    (context) => {
        expect(blowing(context).motor.requests).toEqual([]);
    },
);
