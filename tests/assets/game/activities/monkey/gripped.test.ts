import { describe, expect, it } from 'vitest';
import gripped from '../../../../../assets/game/activities/monkey/gripped';
import { knowing } from './acting';
import { stage, type LiveContext } from './stage';

describe('the monkey holding on to an edge', () => {
    it('says so, scared, when the visitor drags him', () => {
        const { events, motor, log } = stage({ gripped });

        events.emit('monkey.gripped', { id: 3, by: 'drag' });

        expect(log).toEqual(['+monkey/gripped', 'gripped']);
        const scared = { type: 'mood', mood: 'scared', ms: 300 };
        expect(motor.requests).toEqual([scared]);
        expect(motor.layers).toEqual(['overlay']);
        for (let look = 0; look < 10; look++) {
            motor.finish();
        }
        expect(motor.requests).toEqual(
            Array.from({ length: 10 }, () => scared),
        );
    });

    it('is no longer scared once he sits', () => {
        const context: LiveContext = { perched: true };
        const { events, motor } = stage({ gripped }, { context });
        events.emit('monkey.gripped', { id: 3, by: 'drag' });
        context.perched = false;
        motor.finish();
        expect(motor.requests).toHaveLength(2);
        context.perched = true;
        motor.finish();
        expect(motor.requests).toHaveLength(2);
    });

    it('says nothing when he goes down by it himself', () => {
        const { events, log } = stage({ gripped });

        events.emit('monkey.gripped', { id: 3, by: 'fall' });

        expect(log).toEqual([]);
        expect(gripped.canStart(knowing())).toBe(false);
    });
});
