import { describe, expect, it } from 'vitest';
import comments from '../../../../../assets/game/activities/monkey/comments';
import flee from '../../../../../assets/game/activities/monkey/flee';
import { acting, knowing, play } from './acting';
import { grabbed, stage, type LiveContext, type Stage } from './stage';

const world = { pageWidth: 1000, monkeyX: 500 };

const bomb = ({ events }: Stage, x: number): void => {
    events.emit('bomb.placed', { id: 1, at: { x, y: 700 } });
};

// A bomb falls at `x`, in that world.
const fleeing = (x: number, context: LiveContext = world): Stage => {
    const s = stage({ flee, comments }, { context });
    bomb(s, x);
    return s;
};

describe('the monkey fleeing a bomb', () => {
    it('shouts, then runs to the far side of the page, away from the bomb', () => {
        const { motor, log } = fleeing(300);

        expect(log).toEqual(['+monkey/flee', 'run']);
        expect(motor.requests).toEqual([
            { type: 'go', to: { x: 960 }, pace: 'run', flees: true },
        ]);
        expect(motor.layers).toEqual(['body']);

        motor.finish();
        expect(log.at(-1)).toBe('-monkey/flee:done');
    });

    it('runs left when the bomb is on his right', () => {
        expect(fleeing(700).motor.requests).toEqual([
            { type: 'go', to: { x: 40 }, pace: 'run', flees: true },
        ]);
    });

    it('stops clear of a notch', () => {
        const notched = { ...world, pageInset: 47 };

        expect(fleeing(700, notched).motor.requests).toMatchObject([
            { to: { x: 87 } },
        ]);
        expect(fleeing(300, notched).motor.requests).toMatchObject([
            { to: { x: 913 } },
        ]);
    });

    it('stops where he is whole when he is bigger', () => {
        const big = { ...world, pageInset: 47, monkeyScale: 1.5 };

        expect(fleeing(700, big).motor.requests).toMatchObject([
            { to: { x: 107 } },
        ]);
        expect(fleeing(300, big).motor.requests).toMatchObject([
            { to: { x: 893 } },
        ]);
    });

    it.each([
        { monkeyX: 400, x: 960 },
        { monkeyX: 500, x: 40 },
        { monkeyX: 600, x: 40 },
    ])(
        'takes the longer way when the bomb is level with him: from $monkeyX to $x',
        ({ monkeyX, x }) => {
            const { motor } = fleeing(monkeyX, { pageWidth: 1000, monkeyX });

            expect(motor.requests).toEqual([
                { type: 'go', to: { x }, pace: 'run', flees: true },
            ]);
        },
    );

    it('ends when the walk is blocked, without trying again', () => {
        const { motor, log } = fleeing(300);

        motor.finish('failed');

        expect(log.at(-1)).toBe('-monkey/flee:done');
        expect(motor.requests).toHaveLength(1);
    });

    it('shouts even right after another line', () => {
        const s = stage({ flee, comments }, { context: world });
        s.events.emit('item.grabbed', grabbed);

        bomb(s, 300);

        expect(s.log).toContain('run');
    });

    it('still comments on a grab while he runs', () => {
        const { events, advance, log } = fleeing(300);
        advance(1700);

        events.emit('item.grabbed', grabbed);

        expect(log.filter((entry) => !entry.startsWith('-'))).toEqual([
            '+monkey/flee',
            'run',
            '+monkey/comments#0',
            'grab',
        ]);
    });

    it('does nothing when run without a bomb to flee', () => {
        const act = acting(world);

        expect(play(flee.run(knowing(world), act)).asked).toEqual([]);
        expect(act.say).not.toHaveBeenCalled();
    });

    it('does not start in the background, where no blast reaches him', () => {
        const flees = (inBackground: boolean): number =>
            fleeing(300, { ...world, inBackground }).motor.requests.length;

        expect(flees(true)).toBe(0);
        expect(flees(false)).toBe(1);
    });

    it('does not start without knowing the page and where he stands', () => {
        for (const context of [{ pageWidth: 1000 }, { monkeyX: 500 }, {}]) {
            expect(fleeing(300, context).motor.requests).toEqual([]);
        }
        expect(flee.canStart(knowing(world))).toBe(false);
    });
});
