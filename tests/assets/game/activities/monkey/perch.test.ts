import { describe, expect, it } from 'vitest';
import flee from '../../../../../assets/game/activities/monkey/flee';
import perch from '../../../../../assets/game/activities/monkey/perch';
import smoke from '../../../../../assets/game/activities/monkey/smoke';
import { knowing } from './acting';
import { stage, type LiveContext } from './stage';

const PERCH = { type: 'pose', pose: 'perch', ms: 1000 };

describe('the monkey up on a piece', () => {
    it('sits on its edge once he has been idle for 5 seconds, rather than smoking on his feet', () => {
        const { motor, advance, log } = stage(
            { perch, smoke },
            { context: { seats: [3, 3] } },
        );
        advance(4999);
        expect(motor.requests).toEqual([]);

        advance(1);

        expect(log).toEqual(['+monkey/perch']);
        expect(motor.requests).toEqual([PERCH]);
        expect(motor.layers).toEqual(['body']);
    });

    it('stays as long as he has a seat', () => {
        const context: LiveContext = { seats: [3, 4] };
        const { motor, advance, log } = stage({ perch }, { context });
        advance(5000);
        motor.finish();
        motor.finish();
        expect(motor.requests).toEqual([PERCH, PERCH, PERCH]);

        context.seats = [];
        motor.finish();

        expect(motor.requests).toHaveLength(3);
        expect(log).toEqual(['+monkey/perch', '-monkey/perch:done']);
    });

    it('smokes on his feet without a seat', () => {
        const { advance, log } = stage(
            { perch, smoke },
            { context: { seats: [] } },
        );
        advance(5000);
        expect(log).toEqual(['+monkey/smoke']);
        expect(perch.canStart(knowing())).toBe(false);
    });

    it('stops when what he sits on is not known any more', () => {
        const context: LiveContext = { seats: [3] };
        const { motor, advance } = stage({ perch }, { context });
        advance(5000);
        delete context.seats;
        motor.finish();
        expect(motor.requests).toHaveLength(1);
    });

    it('gives way to what calls him', () => {
        const { events, motor, advance, log } = stage(
            { perch, flee },
            { context: { pageWidth: 1000, monkeyX: 500, seats: [3] } },
        );
        advance(5000);
        events.emit('bomb.placed', { id: 1, at: { x: 400, y: 0 } });
        expect(motor.cancelled).toEqual([PERCH]);
        expect(log).toContain('-monkey/perch:interrupted');
    });
});
