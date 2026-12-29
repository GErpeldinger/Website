import { describe, expect, it } from 'vitest';
import {
    between,
    mix,
    PACES,
    partsOf,
    pointAt,
    type Leg,
    type Stage,
} from '../../../../assets/game/physics/roof_legs';
import type {
    Deep,
    Roof,
    WayLink,
} from '../../../../assets/game/ports/scenery';
import { byCart, byPipe, further } from './roofs';
import { drawn, point } from './sampled';

const legOf = (roof: Roof, index: number): Leg => {
    const leg = partsOf(roof)[index];
    if (!leg) {
        throw new Error('There is no such part.');
    }
    return leg;
};

const postureOf = ({ posture }: Stage): NonNullable<Stage['posture']> => {
    if (!posture) {
        throw new Error('He walks.');
    }
    return posture;
};

// All along a part: how he is, and how far.
const settled = ({ steps, at }: Leg): object => ({
    walk: steps('walk'),
    run: steps('run'),
    chase: steps('chase'),
    ...drawn((part) => postureOf(at(part)), 16),
    far: Array.from({ length: 17 }, (_, step) =>
        Math.round(at(step / 16).soles.z),
    ).join(' '),
});

describe('a point of a line', () => {
    const line: Deep[] = [
        { x: 0, y: 0, z: 10 },
        { x: 100, y: 50, z: 10 },
        { x: 200, y: 50, z: 30 },
    ];

    it('is on the part that is at that x, or at its nearest end', () => {
        expect(pointAt(line, 50)).toEqual({ x: 50, y: 25, z: 10 });
        expect(pointAt(line, 100)).toEqual({ x: 100, y: 50, z: 10 });
        expect(pointAt(line, 150)).toEqual({ x: 150, y: 50, z: 20 });
        expect(pointAt(line, -20)).toEqual(line[0]);
        expect(pointAt(line, 900)).toEqual(line[2]);
        expect(pointAt([], 5)).toEqual({ x: 5, y: Infinity, z: 0 });
    });

    it('is the first one where the line goes straight away', () => {
        const away = [
            { x: 7, y: 1, z: 0 },
            { x: 7, y: 3, z: 9 },
        ];
        expect(pointAt(away, 7)).toEqual({ x: 7, y: 1, z: 0 });
    });

    it('goes from one to another', () => {
        expect(mix(10, 20, 0.2)).toBe(12);
        expect(
            between({ x: 0, y: 4, z: 8 }, { x: 2, y: 8, z: 0 }, 0.5),
        ).toEqual({ x: 1, y: 6, z: 4 });
    });
});

describe('the parts of a way onto a roof', () => {
    it('are two for a pipe and for a leap, one for the others, and worked out once', () => {
        expect(partsOf(byPipe)).toHaveLength(2);
        expect(partsOf(byCart)).toHaveLength(4);
        expect(partsOf(further)).toHaveLength(6);
        expect(partsOf(byCart)).toBe(partsOf(byCart));
    });

    it.each([
        ['byPipe', byPipe],
        ['byCart', byCart],
        ['further', further],
    ])('follow one another without a jolt (%s)', (_name, roof) => {
        const legs = partsOf(roof);
        let { soles } = legs[0]?.at(0) ?? { soles: roof.foot };
        expect(soles).toEqual(roof.foot);
        for (const { at } of legs) {
            const next = at(0).soles;
            expect(Math.hypot(next.x - soles.x, next.y - soles.y)).toBeLessThan(
                1,
            );
            expect(next.z).toBeCloseTo(soles.z);
            ({ soles } = at(1));
        }
        const { x, y, z } = roof.links.at(-1)?.to ?? roof.foot;
        expect(soles.x).toBeCloseTo(x);
        expect(Math.abs(soles.y - y)).toBeLessThan(1);
        expect(soles.z).toBeCloseTo(z);
    });

    it('say what of the scene he is on at the end of a hop and of a leap', () => {
        expect(partsOf(byCart).map(({ on }) => on)).toEqual([
            'cart',
            undefined,
            undefined,
            'barn',
        ]);
        expect(partsOf(byPipe).map(({ on }) => on)).toEqual([
            undefined,
            undefined,
        ]);
    });

    it('are as long as their paces say', () => {
        // Along a wall of 230 px, less him with both arms up.
        expect(legOf(byPipe, 0).steps('walk')).toBeCloseTo((230 - 79) / 2.4);
        expect(legOf(byPipe, 0).steps('run')).toBeCloseTo((230 - 79) / 5);
        const [walk, run] = [
            legOf(byPipe, 1).steps('walk'),
            legOf(byPipe, 1).steps('run'),
        ];
        expect(run / walk).toBeCloseTo(PACES.run.move);
        // 186 px along the roof, then 220 away from us.
        expect(legOf(further, 4).steps('walk')).toBeCloseTo(186 / 3);
        expect(legOf(further, 5).steps('walk')).toBeCloseTo(
            (200 + Math.hypot(8, 10, 20)) / 5,
        );
        // No faster in the air when he hurries.
        expect(legOf(byCart, 0).steps('run')).toBe(
            legOf(byCart, 0).steps('walk'),
        );
        expect(legOf(byCart, 2).steps('run')).toBe(
            legOf(byCart, 2).steps('walk'),
        );
    });

    it('have him hold on to a pipe, and not walk', () => {
        expect(legOf(byPipe, 0).at(0.5).walks).toBe(false);
    });

    it('have him walk along an edge, from point to point', () => {
        const edge = legOf(further, 4);
        expect(edge.at(0.5)).toEqual({
            soles: { x: 883, y: 480, z: 600 },
            walks: true,
        });
        const bent: Roof = {
            ...byPipe,
            links: [
                {
                    kind: 'walk',
                    line: [
                        { x: 0, y: 0, z: 0 },
                        { x: 30, y: 0, z: 0 },
                        { x: 30, y: 0, z: 0 },
                        { x: 30, y: 10, z: 0 },
                    ],
                    to: { x: 30, y: 10, z: 0 },
                },
            ],
        };
        const { at, steps } = legOf(bent, 0);
        expect(at(0.75).soles).toEqual({ x: 30, y: 0, z: 0 });
        expect(at(0.875).soles).toEqual({ x: 30, y: 5, z: 0 });
        expect(at(1).soles).toEqual({ x: 30, y: 10, z: 0 });
        expect(steps('walk')).toBeCloseTo(40 / 3);
    });

    it('are over at once where the line is a point, or no line at all', () => {
        const nowhere = (line: Deep[]): Leg =>
            legOf(
                {
                    ...byPipe,
                    links: [{ kind: 'walk', line, to: byPipe.foot }],
                },
                0,
            );
        expect(nowhere([byPipe.foot, byPipe.foot]).steps('run')).toBe(1);
        expect(nowhere([byPipe.foot, byPipe.foot]).at(1).soles).toEqual(
            byPipe.foot,
        );
        expect(nowhere([]).at(0.5).soles).toEqual({ x: 0, y: 0, z: 0 });
    });

    it('go slower away from us than along the page', () => {
        const along = (...line: Deep[]): number =>
            legOf(
                { ...byPipe, links: [{ kind: 'walk', line, to: byPipe.foot }] },
                0,
            ).steps('walk');
        const [start, aside, away] = [
            { x: 0, y: 0, z: 0 },
            { x: 30, y: 0, z: 0 },
            { x: 30, y: 0, z: 100 },
        ];
        expect(along(start, aside, away)).toBeCloseTo(130 / 5);
        expect(along(start, { x: 100, y: 0, z: 100 })).toBeCloseTo(
            Math.hypot(100, 100) / 3,
        );
    });

    it('go as far as the edge while his hands reach for it', () => {
        const line = byPipe.line.map((at) => ({ ...at, z: 540 }));
        const [link] = byPipe.links;
        const roof: Roof = {
            ...byPipe,
            line,
            links:
                link?.kind === 'pipe'
                    ? [{ ...link, line, to: { ...link.to, z: 540 } }]
                    : [],
        };
        const far = [0, 0.1, 0.2, 0.3, 1].map((part) =>
            Math.round(legOf(roof, 1).at(part).soles.z),
        );
        expect(far).toMatchInlineSnapshot(`
          [
            500,
            515,
            530,
            540,
            540,
          ]
        `);
    });

    it('take an edge first by the hand on the side of its nearer end, the left one from its middle', () => {
        const first = (x: number, ...line: Deep[]): 'left' | 'right' => {
            const to = { x, y: 460, z: 500 };
            const pipe = [
                { x, y: 700, z: 500 },
                { x, y: 470, z: 500 },
            ];
            const { at } = legOf(
                { ...byPipe, line, links: [{ kind: 'pipe', pipe, line, to }] },
                1,
            );
            // The first one on its hold.
            const parts = Array.from({ length: 100 }, (_, part) => part / 100);
            const [left = 1, right = 1] = ([-10, 10] as const).map(
                (side, hand) =>
                    parts.find((part) => {
                        const it = postureOf(at(part)).hands[hand as 0 | 1];
                        return Math.hypot(it.x - x - side, it.y - 460) < 1;
                    }),
            );
            return left < right ? 'left' : 'right';
        };
        const at = (x: number): Deep => ({ x, y: 460, z: 500 });
        expect(first(400, at(200), at(600))).toBe('left');
        expect(first(224, at(200), at(210), at(600))).toBe('left');
        expect(first(576, at(200), at(600))).toBe('right');
    });

    it('put him there when a leap is too high for him, rather than leave him out of it', () => {
        const link: WayLink = {
            kind: 'leap',
            line: byCart.line,
            to: { x: 790, y: 200, z: 600 },
            on: 'barn',
        };
        const legs = partsOf({ ...byCart, links: [link] });
        expect(legs.map(({ at }) => at(0.5))).toEqual([
            { soles: byCart.foot, walks: true },
            { soles: link.to, walks: true },
        ]);
        expect(legs.map(({ steps }) => steps('walk'))).toEqual([1, 1]);
    });

    it('hold an edge as it is drawn, both hands on it', () => {
        const { hands } = postureOf(legOf(byPipe, 1).at(0.6));
        for (const { x, y } of hands) {
            expect(y).toBeCloseTo(pointAt(byPipe.line, x).y);
        }
        expect(hands[1].x - hands[0].x).toBeCloseTo(20);
    });

    it('hold an edge that goes away at one point of it', () => {
        const to = { x: 224, y: 480, z: 500 };
        const line = [
            { x: 224, y: 480, z: 500 },
            { x: 224, y: 420, z: 900 },
        ];
        const pipe = [
            { x: 210, y: 700, z: 500 },
            { x: 210, y: 490, z: 500 },
        ];
        const roof: Roof = {
            ...byPipe,
            links: [{ kind: 'pipe', pipe, line, to }],
        };
        const { hands } = postureOf(legOf(roof, 1).at(0.6));
        expect(hands.map(point)).toEqual(['214,480', '234,480']);
    });

    // The owner has seen and kept these.
    it.each([
        ['up a pipe', byPipe, 0],
        ['from the pipe onto the edge', byPipe, 1],
        ['a hop', byCart, 0],
        ['a leap', byCart, 2],
        ['onto the edge he took', byCart, 3],
    ])('are as they are settled: %s', (_name, roof, index) => {
        expect(settled(legOf(roof, index))).toMatchSnapshot();
    });

    it('takes the edge by the hand on the side it goes to', () => {
        const mirrored = (at: Deep): Deep => ({ ...at, x: 800 - at.x });
        const link = byPipe.links[0];
        if (link?.kind !== 'pipe') {
            throw new Error('It is no pipe.');
        }
        const line = link.line.map(mirrored).reverse();
        const right = legOf(
            {
                ...byPipe,
                links: [
                    {
                        kind: 'pipe',
                        pipe: link.pipe.map(mirrored),
                        line,
                        to: mirrored(link.to),
                    },
                ],
            },
            1,
        );
        const [one, other] = [
            postureOf(legOf(byPipe, 1).at(0.1)).hands,
            postureOf(right.at(0.1)).hands,
        ];
        expect(800 - other[1].x).toBeCloseTo(one[0].x);
        expect(other[1].y).toBeCloseTo(one[0].y);
    });
});
