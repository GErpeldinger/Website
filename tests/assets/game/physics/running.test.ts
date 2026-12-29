import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import type { Grip } from '../../../../assets/game/physics/rails';
import {
    bearing,
    ON_FEET,
    OVER,
    type Running,
} from '../../../../assets/game/physics/running';
import { pullUp } from '../../../../assets/game/physics/strokes';

const gripAt = (id: number, y: number): Grip => ({
    id,
    at: { x: 0, y },
    hands: [
        { x: -18, y },
        { x: 18, y },
    ],
});
const [low, high] = [gripAt(1, 100), gripAt(2, 40)];
const bears = (
    type: Running['type'],
    part: number,
    at: Point,
    over: Partial<Running> = {},
): number | undefined =>
    bearing(
        {
            type,
            stroke: pullUp(low, { x: 0, y: 0 }, 0),
            done: 0,
            off: { x: 0, y: 0 },
            from: low,
            to: high,
            ...over,
        },
        part,
        at,
    )?.id;

describe('what his weight is on', () => {
    it('is nothing in a leap until he is there', () => {
        for (const type of ['leap', 'spring'] as const) {
            expect(bears(type, 0.9, { x: 0, y: 60 })).toBeUndefined();
            expect(bears(type, 1, { x: 0, y: 60 })).toBe(2);
        }
    });

    it('is the higher hold as soon as his arms reach it', () => {
        expect(bears('reach', 0.2, { x: 0, y: 106 })).toBe(2);
        expect(bears('reach', 0.2, { x: 0, y: 107 })).toBe(1);
        const down = { from: high, to: low };
        expect(bears('reach', 0.2, { x: 0, y: 106 }, down)).toBe(2);
        expect(bears('reach', 0.2, { x: 0, y: 107 }, down)).toBe(1);
        const level = { from: low, to: gripAt(3, 100) };
        expect(bears('reach', 0.2, { x: 0, y: 140 }, level)).toBe(3);
    });

    it('is the one he goes to at the end, or the only one there is', () => {
        expect(bears('reach', 1, { x: 0, y: 400 })).toBe(2);
        const [alone, there] = [{ to: undefined }, { from: undefined }];
        expect(bears('rise', 0.5, { x: 0, y: 400 }, alone)).toBe(1);
        expect(bears('rise', 1, { x: 0, y: 400 }, alone)).toBe(1);
        expect(bears('lower', 0.5, { x: 0, y: 400 }, there)).toBe(2);
    });
});

it('tells which moves go over an edge, and which end on his feet', () => {
    expect([...OVER]).toEqual(['rise', 'lower', 'out']);
    expect([...ON_FEET]).toEqual(['rise', 'drop', 'out']);
});
