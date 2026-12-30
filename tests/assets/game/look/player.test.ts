import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import { playerOf, type Player } from '../../../../assets/game/look/player';

const near = ({ x, y }: Point): unknown => ({
    x: expect.closeTo(x, 1) as number,
    y: expect.closeTo(y, 1) as number,
});
const lengths = ({ arms }: Player): number[] =>
    arms.map(
        ([shoulder, elbow, hand]) =>
            Math.hypot(elbow.x - shoulder.x, elbow.y - shoulder.y) +
            Math.hypot(hand.x - elbow.x, hand.y - elbow.y),
    );

describe('the one who plays the cards', () => {
    it('sits straight in the middle of a closed row, a hand on each end', () => {
        const { seat, turn, arms } = playerOf({ from: -48, to: 48 });

        expect([seat, turn]).toEqual([0, 0]);
        // In his art, 56 px wide: his shoulders, and a little past the ends of the row.
        expect(arms[0][0]).toEqual({ x: 15, y: 43 });
        expect(arms[1][0]).toEqual({ x: 41, y: 43 });
        expect(arms[0][2]).toEqual({ x: 28 - 51, y: 67 });
        expect(arms[1][2]).toEqual({ x: 28 + 51, y: 67 });
    });

    it('has his elbows out, the same on both sides', () => {
        const { arms } = playerOf({ from: -48, to: 48 });
        const [left, right] = [arms[0][1], arms[1][1]];

        expect(left.x + right.x).toBeCloseTo(56);
        expect(left.y).toBeCloseTo(right.y);
        // Over the straight line from his shoulder to his hand, and nearer the hand.
        expect(left).toEqual(near({ x: -11.5, y: 53.2 }));
    });

    it('leans to the side the row opens to, his shoulders with him', () => {
        const { seat, turn, arms } = playerOf({ from: -112, to: 64 });

        expect(seat).toBeCloseTo(-13.2);
        expect(turn).toBeCloseTo(-10.08);
        // Turned round his seat.
        expect(arms[0][0]).toEqual(near({ x: -0.96, y: 45.5 }));
        expect(arms[1][0]).toEqual(near({ x: 24.6, y: 41 }));
        expect(arms[0][2]).toEqual({ x: 28 - 115, y: 67 });
    });

    it('has arms as long as it takes, and never shorter than they are', () => {
        for (const length of lengths(playerOf({ from: -20, to: 20 }))) {
            expect(length).toBeGreaterThan(40);
        }
        const [left] = lengths(playerOf({ from: -140, to: 140 }));
        expect(left).toBeGreaterThan(140 + 3 - 13);
        expect(left).toBeLessThan((140 + 3 - 13) * 1.1);
    });
});
