import { describe, expect, it } from 'vitest';
import slipped from '../../../../../assets/game/activities/monkey/slipped';
import { knowing } from './acting';
import { stage } from './stage';

describe('the edge leaving his hands', () => {
    it.each(['pulled', 'broke', 'hit', 'gone'] as const)(
        'opens his fingers, over the line (%s)',
        (cause) => {
            const { events, motor, log } = stage({ slipped });

            events.emit('monkey.slipped', { cause });

            expect(log).toEqual(['+monkey/slipped', 'slipped']);
            expect(motor.requests).toEqual([
                { type: 'pose', pose: 'slip', ms: 200 },
            ]);
            expect(motor.layers).toEqual(['overlay']);
        },
    );

    it('is nothing next to the bomb that did it', () => {
        const { events, log } = stage({ slipped });

        events.emit('monkey.slipped', { cause: 'blast' });

        expect(log).toEqual([]);
        expect(slipped.canStart(knowing())).toBe(false);
    });
});
