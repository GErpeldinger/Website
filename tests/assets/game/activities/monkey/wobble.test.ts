import { describe, expect, it } from 'vitest';
import wobble from '../../../../../assets/game/activities/monkey/wobble';
import type { ContextFields } from '../../../../../assets/game/brain/behaviour';
import { knowing } from './acting';
import { stage } from './stage';

const bump = (context: Partial<ContextFields>): unknown[] => {
    const { events, motor } = stage({ wobble }, { context });
    events.emit('item.bumped', {
        id: 3,
        kind: 'link',
        velocity: { x: 0, y: 0 },
    });
    expect(motor.layers.every((layer) => layer === 'overlay')).toBe(true);
    return [...motor.requests];
};

describe('a knock on what he sits on', () => {
    it('scares him for a moment', () => {
        expect(bump({ perched: true, seats: [2, 3] })).toEqual([
            { type: 'mood', mood: 'scared', ms: 700 },
        ]);
    });

    it('is nothing on another piece, nor when he is on his feet', () => {
        expect(bump({ perched: true, seats: [2] })).toEqual([]);
        expect(bump({ perched: true })).toEqual([]);
        expect(bump({ perched: false, seats: [3] })).toEqual([]);
        expect(bump({ seats: [3] })).toEqual([]);
        expect(wobble.canStart(knowing({ perched: true }))).toBe(false);
    });
});
