import { describe, expect, it } from 'vitest';
import {
    hiddenAt,
    roadBoxesIn,
    thingsBy,
    type RoadBox,
} from '../../../../assets/game/projection/road_boxes';
import { box, sceneWith, thing, VIEW } from './deep_scene';

const near = (x: number, y: number, z?: number): object => ({
    x: expect.closeTo(x) as number,
    y: expect.closeTo(y) as number,
    ...(z !== undefined && { z: expect.closeTo(z) as number }),
});
// Drawn at the road, but its foot a metre over the floor: it is seen the same from half as far again, where it
// is on the floor. From 600 to 700, 1 m high, and 50 px deep as it is drawn.
const drawn = box(1, 1, 5, 2, 2, 5.5);
const boxesOf = (...shapes: Parameters<typeof box>[]): RoadBox[] =>
    roadBoxesIn(
        [thing('meter', { shapes: shapes.map((each) => box(...each)) })],
        sceneWith(),
        VIEW,
    );
const [body] = roadBoxesIn(
    [thing('meter', { shapes: [drawn] })],
    sceneWith(),
    VIEW,
) as [RoadBox];

describe('a box by the road', () => {
    it('stands on the floor where it is seen the same', () => {
        expect(body).toEqual([
            [
                [near(650, 700, 250), near(650, 700, 325)],
                [near(650, 550, 250), near(650, 550, 325)],
                [near(800, 700, 250), near(800, 700, 325)],
                [near(800, 550, 250), near(800, 550, 325)],
            ],
        ]);
    });

    it('is its body and its lid, both as far, and nothing else of it', () => {
        const [both] = roadBoxesIn(
            [
                thing('meter', {
                    shapes: [
                        drawn,
                        { kind: 'line', role: 'edge', points: [[0, 0, 5]] },
                        box(0.9, 2, 5, 2.1, 2.1, 5.5),
                    ],
                }),
            ],
            sceneWith(),
            VIEW,
        );
        expect(both).toHaveLength(2);
        expect(both?.[0]).toEqual(body[0]);
        expect(both?.[1]?.[0]?.[0]).toEqual(near(635, 550, 250));
    });

    it('takes the floor it stands on', () => {
        const [taken, ...others] = thingsBy([body], VIEW);
        expect(others).toEqual([]);
        expect(taken?.takes).toEqual({
            left: expect.closeTo(650) as number,
            right: expect.closeTo(800) as number,
            top: expect.closeTo(250) as number,
            bottom: expect.closeTo(325) as number,
        });
        expect(thingsBy([body, body], VIEW)).toHaveLength(2);
        expect(thingsBy([], VIEW)).toEqual([]);
    });
});

describe('what the boxes hide', () => {
    const sidesOf = (z: number, boxes = [body]): number[] =>
        hiddenAt(boxes, z, VIEW).flatMap((outline) => [
            Math.min(...outline.map(({ x }) => x)),
            Math.min(...outline.map(({ y }) => y)),
            Math.max(...outline.map(({ x }) => x)),
            Math.max(...outline.map(({ y }) => y)),
        ]);
    const closeTo = (...values: number[]): number[] =>
        values.map((value) => expect.closeTo(value) as number);

    it('is nothing of who is in front of them', () => {
        expect(hiddenAt([body], 0, VIEW)).toEqual([]);
        expect(hiddenAt([body], 249, VIEW)).toEqual([]);
        const front = body[0]?.[0]?.[0].z ?? 0;
        expect(hiddenAt([body], front, VIEW)).toEqual([]);
        expect(hiddenAt([body], front + 0.01, VIEW)).toHaveLength(1);
        expect(hiddenAt([], 900, VIEW)).toEqual([]);
    });

    it('is all that is drawn of them, their side with it, for who is behind', () => {
        // Its back is seen 500 / 825 as big, over its front and on its left.
        const whole = closeTo(590.909, 490.909, 700, 600);
        expect(sidesOf(326)).toEqual(whole);
        expect(sidesOf(900)).toEqual(whole);
    });

    it('is what is nearer than him, for who is beside', () => {
        const back = 500 / 787.5;
        expect(sidesOf(287.5)).toEqual(
            closeTo(500 + 150 * back, 400 + 150 * back, 700, 600),
        );
    });

    it('is an outline for each that stands apart', () => {
        const boxes = boxesOf([1, 1, 5, 2, 2, 5.5]).concat(
            boxesOf([-2, 1, 5, -1, 2, 5.5]),
        );
        expect(hiddenAt(boxes, 900, VIEW)).toHaveLength(2);
        // Of one farther than him, nothing.
        const farther = boxesOf([-2, 1, 6, -1, 2, 6.5]);
        expect(hiddenAt([body, ...farther], 326, VIEW)).toHaveLength(1);
    });
});
