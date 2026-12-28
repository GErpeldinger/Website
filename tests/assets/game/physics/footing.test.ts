import { describe, expect, it } from 'vitest';
import { hasWayDown, type Box } from '../../../../assets/game/physics/footing';

// He is 40 by 70: standing at x 100 with his soles at 300, he takes 80 to 120 and 230 to 300.
const box = (
    left: number,
    right: number,
    top: number,
    bottom: number,
): Box => ({ left, right, top, bottom });
const LINE = box(0, 400, 300, 400);
const LEFT = box(0, 75, 200, 300);
const RIGHT = box(125, 400, 200, 300);
const onTheLine = (...others: Box[]): boolean =>
    hasWayDown(100, 300, [LINE, ...others]);

describe('a way down from where he stands', () => {
    it('is there on top of a line, with nothing beside him', () => {
        expect(onTheLine()).toBe(true);
    });

    it('is there with a side open, whichever', () => {
        expect(onTheLine(LEFT)).toBe(true);
        expect(onTheLine(RIGHT)).toBe(true);
    });

    it('is not in a hole he fits in, closed on both sides', () => {
        expect(onTheLine(LEFT, RIGHT)).toBe(false);
    });

    it('is not in a hole wide enough to walk about in, wherever he stands in it', () => {
        const far = box(300, 400, 200, 300);
        for (const x of [100, 200, 280]) {
            expect(hasWayDown(x, 300, [LINE, LEFT, far])).toBe(false);
        }
    });

    it('is not where a piece covers him, even with nothing else around', () => {
        expect(onTheLine(box(90, 110, 240, 260))).toBe(false);
    });

    it('is not where a piece on one side overlaps him, but for his rounded corners', () => {
        expect(onTheLine(box(0, 86, 160, 240))).toBe(true);
        expect(onTheLine(box(0, 86.1, 160, 240))).toBe(false);
        expect(onTheLine(box(114, 400, 160, 240))).toBe(true);
        expect(onTheLine(box(113.9, 400, 160, 240))).toBe(false);
    });

    it('is not where what is on both sides leaves him less than his width', () => {
        const narrow = [box(0, 81, 200, 320), box(120, 400, 200, 320)];
        expect(hasWayDown(100, 300, narrow)).toBe(false);
    });

    it('is not closed by what is over his head or under his soles', () => {
        expect(onTheLine(box(0, 75, 130, 230), RIGHT)).toBe(true);
        expect(onTheLine(box(0, 75, 130, 230.1), RIGHT)).toBe(false);
        // What he sinks into, or climbs with his rounded corners.
        expect(onTheLine(box(0, 75, 294, 400), RIGHT)).toBe(true);
        expect(onTheLine(box(0, 75, 293.9, 400), RIGHT)).toBe(false);
    });

    it('is not where his head is out of the page', () => {
        const on = (top: number): Box[] => [box(0, 400, top, 400)];
        expect(hasWayDown(100, 64, on(64))).toBe(true);
        expect(hasWayDown(100, 63.9, on(63.9))).toBe(false);
    });

    it.each([
        ['next to the piece on his left', [box(115, 400, 300, 400)], true],
        ['too narrow for him there', [box(114.9, 400, 300, 400)], false],
        ['next to the one on his right', [box(0, 85, 300, 400)], true],
        ['too narrow for him here', [box(0, 85.1, 300, 400)], false],
    ])('is by a gap in what he stands on, %s', (_where, under, way) => {
        expect(hasWayDown(100, 300, [LEFT, RIGHT, ...under])).toBe(way);
    });

    it('is by a gap between two of the pieces he stands on', () => {
        const wide = [box(0, 20, 200, 300), box(380, 400, 200, 300)];
        const gap = (left: number, right: number): boolean =>
            hasWayDown(50, 300, [
                ...wide,
                box(0, left, 300, 400),
                box(right, 400, 300, 400),
            ]);
        expect(gap(180, 220)).toBe(true);
        expect(gap(180, 219.9)).toBe(false);
    });

    it('is there though the edge he walks off rounds under him', () => {
        // (500.3 + 20) - 20 is a hair less than 500.3, and (0.7 - 20) + 20 a hair more than 0.7.
        const line = box(0.7, 500.3, 300, 400);
        const wall = (left: number, right: number): Box =>
            box(left, right, 200, 300);
        expect(hasWayDown(400, 300, [line, wall(0.7, 100)])).toBe(true);
        expect(hasWayDown(100, 300, [line, wall(400, 500.3)])).toBe(true);
    });

    it('is by a gap a 64th of a pixel narrower than he is, and no less', () => {
        const wide = [box(0, 20, 200, 300), box(380, 400, 200, 300)];
        for (const x of [50, 350]) {
            const gap = (width: number): boolean =>
                hasWayDown(x, 300, [
                    ...wide,
                    box(0, 180, 300, 400),
                    box(180 + width, 400, 300, 400),
                ]);
            expect(gap(40 - 1 / 64)).toBe(true);
            expect(gap(40 - 1 / 32)).toBe(false);
        }
    });

    it('is not past a gap that leads nowhere: he falls in it first', () => {
        // Above a line with two gaps, the first over another line.
        const holes = [
            box(-100, 0, 200, 300),
            box(400, 500, 200, 300),
            box(0, 80, 300, 400),
            box(130, 200, 300, 400),
            box(250, 400, 300, 400),
            box(0, 180, 430, 500),
        ];
        expect(hasWayDown(30, 300, holes)).toBe(false);
        expect(hasWayDown(300, 300, holes)).toBe(true);
        expect(hasWayDown(165, 300, holes)).toBe(true);
    });

    it('is not past one on his left either', () => {
        const holes = [
            box(0, 150, 300, 400),
            box(200, 270, 300, 400),
            box(320, 400, 300, 400),
            box(400, 500, 200, 300),
            box(220, 400, 430, 500),
        ];
        expect(hasWayDown(370, 300, holes)).toBe(false);
        expect(hasWayDown(235, 300, holes)).toBe(true);
    });

    it('is straight down where something loose holds him, whatever is further on', () => {
        // Over a closed hole, the line open on its left, then on its right.
        const hole = (left: number, right: number): Box[] => [
            box(left, 70, 300, 400),
            box(130, right, 300, 400),
            box(0, 200, 400, 500),
        ];
        expect(hasWayDown(100, 300, [...hole(0, 400), RIGHT])).toBe(false);
        expect(hasWayDown(100, 300, [...hole(-200, 200), LEFT])).toBe(false);
        expect(hasWayDown(100, 300, [])).toBe(true);
    });

    it('is there where he stands at the very edge of it', () => {
        expect(hasWayDown(420, 300, [LINE, LEFT])).toBe(true);
        expect(hasWayDown(-20, 300, [LINE, RIGHT])).toBe(true);
    });

    it('is not hidden by what is over the gap, higher than his head', () => {
        const wall = box(460, 600, 200, 300);
        expect(onTheLine(LEFT, wall, box(300, 500, 0, 200))).toBe(true);
    });

    it('is not off a step of 6 px: he walks on over it, up or down', () => {
        // The step is lower: what is just over his head at the end of it is beside him.
        const down = box(400, 600, 306, 400);
        const ceiling = (bottom: number): Box => box(470, 700, 0, bottom);
        expect(onTheLine(LEFT, down, ceiling(233))).toBe(false);
        expect(onTheLine(LEFT, down, ceiling(230))).toBe(true);
        // It is higher, and leads to a wall.
        const wall = box(500, 600, 200, 300);
        expect(onTheLine(LEFT, box(400, 600, 294, 400), wall)).toBe(false);
    });

    it('goes on from where that gap leads, to the floor or to a hole below', () => {
        const under = box(125, 400, 300, 400);
        const lower = box(0, 400, 400, 500);
        const walls = [LEFT, RIGHT, box(0, 75, 300, 400), under];
        expect(hasWayDown(100, 300, walls)).toBe(true);
        expect(hasWayDown(100, 300, [...walls, lower])).toBe(false);
        // Below, one side is open.
        expect(hasWayDown(100, 300, [LEFT, RIGHT, under, lower])).toBe(true);
    });

    it('is looked for from where he stands on a loose piece too, over the hole', () => {
        expect(hasWayDown(100, 280, [LINE, LEFT, RIGHT])).toBe(false);
    });
});
