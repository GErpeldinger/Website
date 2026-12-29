import { describe, expect, it } from 'vitest';
import perch from '../../../../../assets/game/activities/monkey/perch';
import smoke from '../../../../../assets/game/activities/monkey/smoke';
import watch_squirrel from '../../../../../assets/game/activities/monkey/watch_squirrel';
import { knowing } from './acting';
import { stage, type LiveContext } from './stage';

const idle: LiveContext = {
    grounded: true,
    free: true,
    inBackground: false,
    zeroGravity: false,
    hasCigarette: true,
    monkeyX: 400,
    roll: 0.1,
};
const passing = (x: number): { at: { x: number; y: number } } => ({
    at: { x, y: 600 },
});

describe('the monkey who sees the squirrel', () => {
    it.each([
        [399, 'left'],
        [400, 'right'],
    ])('turns to it, at %d, and has a word', (x, direction) => {
        const { events, motor, log, advance } = stage(
            { watch_squirrel },
            { context: idle },
        );

        events.emit('squirrel.passing', passing(x));

        expect(motor.requests).toEqual([{ type: 'face', direction }]);
        motor.finish();
        expect(log).toEqual(['+monkey/watch_squirrel', 'squirrel']);
        advance(3499);
        expect(log).toHaveLength(2);
        advance(1);
        expect(log[2]).toBe('-monkey/watch_squirrel:done');
    });

    it('takes the idle turn from smoking', () => {
        const { events, motor, advance } = stage(
            { smoke, watch_squirrel },
            { context: idle },
        );
        advance(5000);

        events.emit('squirrel.passing', passing(0));

        expect(motor.requests.at(-1)).toEqual({
            type: 'face',
            direction: 'left',
        });
    });

    it('stays seated on a piece, and turns to it from there', () => {
        const { events, motor, advance } = stage(
            { perch, watch_squirrel },
            { context: { ...idle, seats: [3] } },
        );
        advance(5000);
        expect(motor.requests.at(-1)).toMatchObject({ pose: 'perch' });

        events.emit('squirrel.passing', passing(0));
        expect(motor.requests.at(-1)).toEqual({
            type: 'face',
            direction: 'left',
        });
        motor.finish();

        expect(motor.requests.at(-1)).toEqual({
            type: 'pose',
            pose: 'perch',
            ms: 3500,
        });
    });

    it('mostly says nothing', () => {
        const { events, motor, log } = stage(
            { watch_squirrel },
            { context: { ...idle, roll: 0.33 } },
        );

        events.emit('squirrel.passing', passing(0));
        motor.finish();

        expect(log).toEqual(['+monkey/watch_squirrel']);
    });

    it.each<[string, LiveContext]>([
        ['half of the time', { roll: 0.5 }],
        ['when nobody drew', { roll: undefined }],
        ['off the ground', { grounded: false }],
        ['held', { free: false }],
        ['in zero gravity', { zeroGravity: true }],
        ['at work', { running: ['monkey/rebuild'] }],
        ['when he sits there himself', { inBackground: true }],
    ])('leaves it alone %s', (_when, over) => {
        const { events, log } = stage(
            { watch_squirrel },
            { context: { ...idle, ...over } },
        );

        events.emit('squirrel.passing', passing(0));

        expect(log).toEqual([]);
    });

    it('needs one to look at, and to know where he is', () => {
        expect(watch_squirrel.canStart(knowing(idle))).toBe(false);
        const { events, motor } = stage(
            { watch_squirrel },
            { context: { ...idle, monkeyX: undefined } },
        );
        events.emit('squirrel.passing', passing(0));
        expect(motor.requests).toEqual([]);
    });
});
