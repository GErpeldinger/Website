import { describe, expect, it } from 'vitest';
import { arcHeight, arcTime } from '../../../../assets/game/physics/arc';
import {
    rollAt,
    rollTime,
    rollTurns,
} from '../../../../assets/game/physics/roll';

const from = { x: 100, y: 680 };
const at = (across: number): { x: number; y: number } => ({
    x: from.x + across,
    y: 300,
});
const HOP = arcTime(680, 300);

describe('rolling home', () => {
    it.each([2000, -2000])(
        'keeps 600 px per second, along the floor then in the air (%d px)',
        (across) => {
            const home = at(across);
            const time = rollTime(from, home);

            expect(time).toBeCloseTo(2000 / 0.6, 6);
            const leaves = time - HOP;
            for (const ms of [0, leaves / 2, leaves - 1]) {
                expect(rollAt(from, home, ms).y).toBe(680);
                expect(rollAt(from, home, ms).part).toBeCloseTo(ms / time, 6);
            }
            expect(rollAt(from, home, leaves)).toEqual({
                part: 1 - (0.6 * HOP) / 2000,
                y: expect.closeTo(680, 6) as number,
            });
            const inAir = rollAt(from, home, leaves + 300);
            expect(inAir.part).toBeCloseTo((leaves + 300) / time, 6);
            expect(inAir.y).toBeCloseTo(arcHeight(680, 300, 300), 6);
            expect(rollAt(from, home, time).part).toBeCloseTo(1, 6);
        },
    );

    it('is on the floor, exactly, until it leaves', () => {
        const start = { x: 100, y: 607 };

        expect(rollAt(start, at(300), 250)).toEqual({ part: 0.5, y: 607 });
    });

    it('rolls half of a short way at least', () => {
        const home = at(300);

        expect(rollTime(from, home)).toBeCloseTo(150 / 0.6 + HOP, 6);
        expect(rollAt(from, home, 125)).toEqual({ part: 0.25, y: 680 });
        expect(rollAt(from, home, 250 + HOP / 2).part).toBeCloseTo(0.75, 6);
    });
});

describe('its turns', () => {
    const TURN = 2 * Math.PI;

    it.each([
        // As many as the floor gives, to the nearest that ends upright.
        [2, 0, 2],
        [1.4, 0, 1],
        [1.6, 0, 2],
        // It already leans that way, or the other.
        [1.4, 0.3, 2],
        [1.6, -0.3, 1],
        // One turn rather than none, unless its lean does for it.
        [0.3, 0, 1],
        [0.3, -0.2, 0],
    ])('%d turns of way, leaning by %d: %d', (way, lean, turns) => {
        expect(rollTurns(way * TURN * 50, 50, lean * TURN)).toBeCloseTo(turns);
    });
});
