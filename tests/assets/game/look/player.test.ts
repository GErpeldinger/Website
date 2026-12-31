import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import { playerOf } from '../../../../assets/game/look/player';

const near = ({ x, y }: Point): unknown => ({
    x: expect.closeTo(x, 1) as number,
    y: expect.closeTo(y, 1) as number,
});

describe('the one who plays the cards', () => {
    it('sits straight in the middle of a closed row, a palm past each end', () => {
        const { seat, turn, hands } = playerOf({ from: -48, to: 48 });

        expect([seat, turn]).toEqual([0, 0]);
        expect(hands).toEqual([
            { x: 28 - 51, y: 66 },
            { x: 28 + 51, y: 66 },
        ]);
    });

    it('leans to the side the row opens to', () => {
        const { seat, turn } = playerOf({ from: -112, to: 64 });

        expect(seat).toBeCloseTo(-19.2);
        expect(turn).toBeCloseTo(-10.08);
    });

    it('keeps his palms on the ends as he leans, whatever turns him', () => {
        const { seat, turn, hands } = playerOf({ from: -112, to: 64 });
        const angle = (turn * Math.PI) / 180;
        // What the stylesheet does to him: a turn round his seat, then the slide.
        const drawn = hands.map(({ x, y }) => ({
            x:
                28 +
                seat +
                (x - 28) * Math.cos(angle) -
                (y - 60) * Math.sin(angle),
            y: 60 + (x - 28) * Math.sin(angle) + (y - 60) * Math.cos(angle),
        }));

        expect(drawn).toEqual([
            near({ x: 28 - 115, y: 66 }),
            near({ x: 28 + 67, y: 66 }),
        ]);
        expect(hands[0].y).not.toBeCloseTo(66);
    });
});
