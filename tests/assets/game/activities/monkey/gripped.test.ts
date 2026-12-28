import { describe, expect, it } from 'vitest';
import gripped from '../../../../../assets/game/activities/monkey/gripped';
import { knowing } from './acting';
import { stage } from './stage';

describe('the monkey holding on to an edge', () => {
    it('says so, scared, when the visitor drags him', () => {
        const { events, motor, log } = stage({ gripped });

        events.emit('monkey.gripped', { id: 3, by: 'drag' });

        expect(log).toEqual(['+monkey/gripped', 'gripped']);
        expect(motor.requests).toEqual([
            { type: 'mood', mood: 'scared', ms: 3000 },
        ]);
        expect(motor.layers).toEqual(['overlay']);
    });

    it('says nothing when he goes down by it himself', () => {
        const { events, log } = stage({ gripped });

        events.emit('monkey.gripped', { id: 3, by: 'fall' });

        expect(log).toEqual([]);
        expect(gripped.canStart(knowing())).toBe(false);
    });
});
