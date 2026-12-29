import { describe, expect, it } from 'vitest';
import climbUp from '../../../../../assets/game/activities/monkey/climb_up';
import flee from '../../../../../assets/game/activities/monkey/flee';
import { stage, type LiveContext, type Stage } from './stage';

const PERCH = { type: 'pose', pose: 'perch', ms: 1000 };

const letGo = (context: LiveContext): Stage => {
    const set = stage({ climb_up: climbUp, flee }, { context });
    set.events.emit('monkey.dropped', undefined);
    return set;
};

describe('the monkey let go of as he hangs', () => {
    it('climbs, and sits there as long as he has a seat', () => {
        const context: LiveContext = { hanging: true, seats: [] };
        const { motor, log } = letGo(context);
        expect(motor.requests).toEqual([{ type: 'go', to: { rest: 'near' } }]);

        context.seats = [3];
        motor.finish();
        motor.finish();
        expect(motor.requests).toEqual([
            { type: 'go', to: { rest: 'near' } },
            PERCH,
            PERCH,
        ]);

        context.seats = [];
        motor.finish();
        expect(log).toEqual(['+monkey/climb_up', '-monkey/climb_up:done']);
    });

    it('does nothing more when there is no way', () => {
        const { motor } = letGo({ hanging: true, seats: [3] });
        motor.finish('failed');
        expect(motor.requests).toEqual([{ type: 'go', to: { rest: 'near' } }]);
    });

    it('goes where the panel sends him, to the first place there is a way to', () => {
        const context: LiveContext = { seats: [] };
        const { events, motor } = stage({ climb_up: climbUp }, { context });
        const [far, near] = [
            { x: 1, y: 2 },
            { x: 3, y: 4 },
        ];
        events.emit('climb.wished', { to: [far, near, far] });
        motor.finish('failed');
        context.seats = [3];
        motor.finish();
        expect(motor.requests).toEqual([
            { type: 'go', to: { rest: far } },
            { type: 'go', to: { rest: near } },
            PERCH,
        ]);
    });

    it('goes down first for the way he is told, from where he is up there', () => {
        const to = { x: 1, y: 2 };
        const asks = (context: LiveContext, by?: string): unknown[] => {
            const { events, motor } = stage(
                { climb_up: climbUp },
                { context: { monkeyX: 480, ...context } },
            );
            events.emit('climb.wished', { to: [to], ...(by && { by }) });
            motor.finish();
            return motor.requests.slice(0, 2);
        };
        const down = { type: 'go', to: { x: 480 } };
        const up = { type: 'go', to: { rest: to, by: 'car' } };
        expect(asks({ onFloor: false }, 'car')).toEqual([down, up]);
        expect(asks({ onFloor: true }, 'car')[0]).toEqual(up);
        expect(asks({ onFloor: false })[0]).toEqual({
            type: 'go',
            to: { rest: to },
        });
    });

    it('starts again when he is let go of again', () => {
        const { events, motor } = letGo({ hanging: true });
        events.emit('monkey.dropped', undefined);
        const near = { type: 'go', to: { rest: 'near' } };
        expect(motor.cancelled).toEqual([near]);
        expect(motor.requests).toEqual([near, near]);
    });

    it('takes what is near him as he falls', () => {
        const { motor } = letGo({ hanging: false, nearHold: () => true });
        expect(motor.requests).toEqual([{ type: 'go', to: { rest: 'near' } }]);
    });

    it('only does it by his hands, or near a hold', () => {
        expect(letGo({ hanging: false }).motor.requests).toEqual([]);
        const nearHold = (): boolean => false;
        expect(letGo({ nearHold }).motor.requests).toEqual([]);
        expect(letGo({}).motor.requests).toEqual([]);
    });

    it('is cut short by what calls him', () => {
        const { events, motor } = letGo({
            hanging: true,
            pageWidth: 1000,
            monkeyX: 500,
        });
        events.emit('bomb.placed', { id: 1, at: { x: 400, y: 0 } });
        expect(motor.cancelled).toEqual([{ type: 'go', to: { rest: 'near' } }]);
    });
});
