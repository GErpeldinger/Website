import { Bodies } from 'matter-js';
import { describe, expect, it } from 'vitest';
import type { PieceSpec } from '../../../../assets/game/physics/world';
import type { Point } from '../../../../assets/game/events/game_events';
import {
    Ways,
    type Asking,
    type Goal,
    type Ledge,
    type Start,
    type Way,
} from '../../../../assets/game/physics/ways';
import { drawnAt } from '../../../../assets/game/physics/holds';
import { ledge } from './ledges_fixture';
import { homePage, type PageName } from './home_page';
import { BY_PIPE, ROOFS } from './roofs';

const PAGE = { width: 1000, floor: 700 };

const over = (ledges: Ledge[], solid = ledges): Ways =>
    new Ways(ledges, solid, PAGE);

const types = (way: Way | undefined): string[] | undefined =>
    way?.steps.map(({ type }) => type);

const floorAt = (x: number): { soles: { x: number; y: number } } => ({
    soles: { x, y: 700 },
});

const pageOf = (
    name: PageName,
): { ways: Ways; specs: PieceSpec[]; floor: number; width: number } => {
    const { bounds, specs: drawn, backdrop } = homePage(name);
    const { scale = 1 } = bounds;
    // As he sees it.
    const [width, floor] = [bounds.width / scale, bounds.floor / scale];
    const specs = drawn.map((spec) => ({
        ...spec,
        x: spec.x / scale,
        y: spec.y / scale,
        width: spec.width / scale,
        height: spec.height / scale,
    }));
    const ledges = specs.map(({ id, x, y, width, height, traits }) => ({
        id,
        width,
        traits,
        body: Bodies.rectangle(x, y, width, height, { isStatic: true }),
    }));
    return {
        ways: new Ways(ledges, ledges, { width, floor }, backdrop()),
        specs,
        width,
        floor,
    };
};

describe('the way up', () => {
    it('is none on a page with nothing to hold', () => {
        expect(over([]).find(floorAt(300), 'rest')).toBeUndefined();
        expect(over([]).perches).toEqual([]);
    });

    it('goes under the hold, leaps to it and rises onto it', () => {
        const steps = over([ledge(1, [400, 500, 200])]).find(
            floorAt(100),
            'rest',
        );
        expect(types(steps)).toEqual(['walk', 'leap', 'rise']);
        expect(steps?.steps.at(-1)).toMatchObject({ soles: { y: 500 } });
    });

    it('goes from hold to hold where there is no room to stand', () => {
        const ways = over([
            ledge(1, [400, 500, 200]),
            ledge(2, [400, 440, 200]),
            ledge(3, [400, 340, 200]),
        ]);
        const steps = ways.find(floorAt(500), 'rest');
        expect(types(steps)).toContain('leap');
        expect(types(steps)?.at(-1)).toBe('rise');
        expect(steps?.steps.at(-1)).toMatchObject({ soles: { y: 340 } });
    });

    it('is none to what is too high for a leap, nor to what is too far from the last hold', () => {
        expect(
            over([ledge(1, [400, 80, 200])]).find(floorAt(500), 'rest'),
        ).toBeUndefined();
        const ways = over([
            ledge(1, [400, 640, 200]),
            ledge(2, [400, 60, 200]),
        ]);
        expect(
            ways.find(floorAt(500), { rest: { x: 500, y: 60 } }),
        ).toBeUndefined();
    });

    it.each([
        ['level', 0, 210, true],
        ['level, too far', 0, 225, false],
        ['up', 100, 184, true],
        ['up, as far across', 100, 225, false],
        ['down', -100, 210, true],
    ])('leaps across: %s', (_, rise, gap, isWay) => {
        // The first is reached from the floor, the second only from it.
        const ways = over([
            ledge(1, [100, 480, 200]),
            ledge(3, [100, 340, 200]),
            ledge(2, [300 + gap, 340 - rise, 200]),
        ]);
        const goal = { x: 400 + gap, y: 340 - rise };
        const start = { soles: { x: 200, y: 340 } };
        expect(ways.find(start, { rest: goal }) !== undefined).toBe(isWay);
    });

    it('goes to the standing place at a point, and along it', () => {
        const ways = over([
            ledge(1, [100, 500, 200]),
            ledge(2, [500, 500, 300]),
        ]);
        const steps = ways.find(floorAt(600), { rest: { x: 780, y: 500 } });
        expect(types(steps)).toContain('rise');
        expect(steps?.steps.at(-1)).toMatchObject({ x: 780 });
        const there = ways.find(
            { soles: { x: 520, y: 500 } },
            { rest: { x: 780, y: 500 } },
        );
        expect(there?.steps).toMatchObject([{ type: 'walk', x: 780 }]);
    });

    it('is over where he already stands', () => {
        const ways = over([ledge(1, [400, 500, 200])]);
        expect(ways.find({ soles: { x: 500, y: 500 } }, 'rest')?.steps).toEqual(
            [],
        );
        expect(ways.find(floorAt(500), 'down')?.steps).toEqual([]);
    });
});

// Each step of it, where it takes him, and how long it all takes.
const told = (way: Way | undefined): string | undefined => {
    const at = ({ x, y }: Point): string => `${x.toFixed(0)},${y.toFixed(0)}`;
    const where = (step: Way['steps'][number]): string => {
        switch (step.type) {
            case 'walk':
                return step.x.toFixed(0);
            case 'roof':
                return `${step.id} to ${step.part.toFixed(2)}`;
            case 'drop':
            case 'rise':
                return step.soles ? at(step.soles) : 'down';
            default:
                return at(step.to.at);
        }
    };
    return (
        way &&
        [
            ...way.steps.map((step) => `${step.type} ${where(step)}`),
            `${way.seconds.toFixed(3)} s`,
        ].join(' > ')
    );
};

describe('the way from the air', () => {
    // 700 px wide, so that only how high he is matters: he catches it by his hands, or lands on it.
    const from = (y: number, top: number): string | undefined =>
        told(
            over([ledge(1, [100, top, 700])]).find(
                { middle: { x: 450, y } },
                'rest',
            ),
        );

    it('is by what is within his reach, his legs with room under it', () => {
        expect({
            'over his head': from(400, 350),
            'as far over it as he reaches': from(400, 300),
            further: from(400, 299),
            'at his middle': from(400, 400),
            'just over his middle': from(400, 399),
            'under his feet': from(400, 470),
            'as far under them as he reaches': from(400, 500),
            'too far under them': from(400, 501),
            'with just room for his legs': from(650, 621),
            'with none': from(650, 622),
            'too low for that, over his middle': from(640, 625),
        }).toMatchSnapshot();
    });

    it('is as long as what he reaches for is far from his body', () => {
        const aside = (x: number, y: number): string | undefined =>
            told(
                over([ledge(1, [500, 400, 200])]).find(
                    { middle: { x, y } },
                    'rest',
                ),
            );
        expect({
            'beside him': aside(440, 380),
            'as far as he reaches': aside(428, 400),
            'too far': aside(427, 400),
            'on his other side': aside(772, 400),
            'too far there': aside(773, 400),
            'aside and over him': aside(450, 470),
        }).toMatchSnapshot();
    });

    it('is something to take only when he is off the floor', () => {
        const ways = over([ledge(1, [400, 600, 200])]);
        expect(ways.isNear({ x: 500, y: 650 })).toBe(true);
        expect(ways.isNear({ x: 500, y: 658 })).toBe(true);
        expect(ways.isNear({ x: 500, y: 659 })).toBe(false);
        expect(ways.isNear({ x: 200, y: 600 })).toBe(false);
    });

    it('needs room for his legs under what leans: he can’t stand on it', () => {
        const leaning = ledge(1, [400, 500, 200], { angle: 0.1 });
        const isNear = (room: number): boolean =>
            new Ways([leaning], [leaning], {
                width: 1000,
                floor: drawnAt(leaning, 500) + room,
            }).isNear({ x: 500, y: 520 });
        expect(isNear(79)).toBe(true);
        expect(isNear(78)).toBe(false);
    });

    it('is never by a roof of the picture', () => {
        const ways = new Ways([], [], PAGE, { roofs: ROOFS });
        expect(ways.isNear({ x: 400, y: 380 })).toBe(false);
        expect(
            ways.find({ middle: { x: 400, y: 380 } }, 'down'),
        ).toBeUndefined();
    });
});

describe('the way to what lies on the page', () => {
    const reach = (
        point: Point,
        x = 100,
        ...ledges: Ledge[]
    ): string | undefined =>
        told(over(ledges).find(floorAt(x), { reach: point }));

    it('ends beside it, as far as his arm goes', () => {
        const edge = ledge(1, [400, 500, 200]);
        expect({
            'on the road, on his right': reach({ x: 500, y: 690 }),
            'on his left': reach({ x: 500, y: 690 }, 900),
            'beside him already': reach({ x: 500, y: 690 }, 465),
            'under his hand': reach({ x: 500, y: 620 }, 500),
            'too high for it': reach({ x: 500, y: 590 }, 500),
            'on an edge': reach({ x: 500, y: 490 }, 500, edge),
            'past its end': reach({ x: 620, y: 490 }, 500, edge),
            'as far past it as he takes': reach({ x: 637, y: 490 }, 500, edge),
            'too far past it': reach({ x: 638, y: 490 }, 500, edge),
            'past its other end': reach({ x: 363, y: 490 }, 500, edge),
            'too far past that': reach({ x: 362, y: 490 }, 500, edge),
        }).toMatchSnapshot();
    });

    it('is by his hands where he can’t stand', () => {
        const [upper, lower] = [
            ledge(2, [400, 440, 200]),
            ledge(1, [400, 500, 200]),
        ];
        const under = (y: number): string | undefined =>
            told(
                over([lower, upper]).find(
                    { id: 1, hands: { x: 500, y: 500 } },
                    { reach: { x: 500, y } },
                ),
            );
        expect({
            'as far over his head as it goes': under(479),
            'too far over it': under(478),
            'as low as it goes': under(604),
            'too low for it': under(605),
        }).toMatchSnapshot();
    });

    it('ends on a letter by his hands, not in the gap before it', () => {
        const word = over([
            ledge(1, [250, 500, 100]),
            ledge(2, [350, 500, 100]),
        ]);
        const ends = (start: Start, reach: Point): number | undefined => {
            const step = word.find(start, { reach })?.steps.at(-1);
            return step?.type === 'reach' ? step.to.at.x : undefined;
        };
        const hanging = (x: number, reach: number): number | undefined =>
            ends({ id: 2, hands: { x, y: 500 } }, { x: reach, y: 590 });
        expect({
            'too far across from the end of his': hanging(368, 314),
            'too far across from all of his': hanging(430, 314),
            'near enough from the end of his': hanging(430, 325),
            'on his': hanging(430, 380),
        }).toEqual({
            'too far across from the end of his': 314,
            'too far across from all of his': 314,
            'near enough from the end of his': 368,
            'on his': 420,
        });
        // On his feet, he stands between two as well as anywhere.
        expect(
            word.find(
                { soles: { x: 430, y: 500 } },
                { reach: { x: 314, y: 490 } },
            )?.steps,
        ).toMatchObject([{ type: 'walk', x: 354 }]);
    });

    it('starts from past the end of what he stands on', () => {
        const ways = over([ledge(1, [400, 500, 200])]);
        const from = (
            x: number,
            y = 500,
            to = { x: 590, y: 490 },
        ): string | undefined =>
            told(ways.find({ soles: { x, y } }, { reach: to }));
        expect({
            'half of him': from(600),
            'all of him': from(627),
            'no more': from(628),
            'a little over it': from(500, 494),
            'too far over it': from(500, 493),
            'a little under it': from(500, 506),
            'too far under it': from(500, 507),
        }).toMatchSnapshot();
        // On two at once, it is the one right under him.
        const two = over([
            ledge(1, [400, 500, 200]),
            ledge(2, [605, 503, 200]),
        ]);
        expect(
            told(
                two.find(
                    { soles: { x: 585, y: 500 } },
                    { reach: { x: 590, y: 490 } },
                ),
            ),
        ).toBe('0.000 s');
        expect(
            told(
                two.find(
                    { soles: { x: 620, y: 500 } },
                    { reach: { x: 660, y: 490 } },
                ),
            ),
        ).toBe('0.000 s');
    });

    it('is never from a roof: that is far behind it', () => {
        const ways = new Ways([], [], PAGE, { roofs: ROOFS });
        expect(
            ways.find({ roof: BY_PIPE, part: 4 }, { reach: { x: 400, y: 380 } })
                ?.steps[0]?.type,
        ).toBeUndefined();
        expect(
            ways.find(floorAt(300), { reach: { x: 400, y: 380 } }),
        ).toBeUndefined();
    });
});

describe('the way to where he can stay', () => {
    // What stands on it leaves him two places there, one on each side.
    const split = [ledge(1, [300, 500, 400]), ledge(2, [460, 400, 60, 100])];
    const from = (x: number, goal: Goal): string | undefined =>
        told(over(split).find({ soles: { x, y: 500 } }, goal));

    it('is to the nearest of the places of an edge', () => {
        expect({
            left: from(420, 'rest'),
            right: from(560, 'rest'),
            'the one he is told, from the other side': from(330, {
                rest: { x: 600, y: 500 },
            }),
            'near the end of one': from(330, { rest: { x: 727, y: 500 } }),
            'too far from it': from(330, { rest: { x: 780, y: 500 } }),
            'just over it': from(330, { rest: { x: 600, y: 460 } }),
            'too far over it': from(330, { rest: { x: 600, y: 459 } }),
        }).toMatchSnapshot();
    });

    it('is the one nearest to the point he is told, though it takes longer', () => {
        const ways = over([
            ledge(1, [400, 500, 100]),
            ledge(2, [510, 480, 100]),
        ]);
        const to = (x: number, y: number): string | undefined =>
            told(ways.find(floorAt(450), { rest: { x, y } }));
        expect({
            one: to(470, 500),
            other: to(530, 480),
            between: to(505, 482),
            // Not worth the time it takes to be 4 px nearer.
            'just nearer to the other': to(507, 490),
        }).toMatchSnapshot();
    });

    it('is no lower than his feet as he hangs, when there is one', () => {
        // Nowhere to stand on what he holds: there is something right over it.
        const held = ledge(1, [400, 300, 200]);
        const blocks = ledge(9, [380, 240, 240, 30]);
        const hang = (...ledges: Ledge[]): string | undefined =>
            told(
                over([held, ...ledges], [held, blocks, ...ledges]).find(
                    { id: 1, hands: { x: 500, y: 300 } },
                    'rest',
                ),
            );
        const further = ledge(3, [180, 250, 100]);
        expect({
            'at his feet': hang(further, ledge(2, [640, 379, 200])),
            'under them': hang(further, ledge(2, [640, 380, 200])),
            'with nothing else': hang(ledge(2, [640, 380, 200])),
        }).toMatchSnapshot();
    });

    it('is the first of two as good, and the same each time', () => {
        const ways = over([
            ledge(1, [200, 520, 200]),
            ledge(2, [600, 520, 200]),
        ]);
        expect(told(ways.find(floorAt(500), 'rest'))).toMatchInlineSnapshot(
            `"walk 441 > leap 382,520 > rise 382,520 > 2.969 s"`,
        );
        const both = over([
            ledge(1, [200, 520, 200]),
            ledge(2, [600, 520, 200]),
            ledge(3, [400, 400, 200]),
        ]);
        expect(
            told(both.find(floorAt(500), { rest: { x: 500, y: 400 } })),
        ).toMatchInlineSnapshot(
            `"walk 441 > leap 382,520 > spring 418,400 > rise 418,400 > walk 500 > 5.018 s"`,
        );
    });

    it('is the first of two as near to the point he is told', () => {
        const ways = over([
            ledge(1, [290, 520, 200]),
            ledge(2, [510, 520, 200]),
        ]);
        expect(
            told(ways.find(floorAt(500), { rest: { x: 500, y: 520 } })),
        ).toMatchInlineSnapshot(`"leap 472,520 > rise 472,520 > 2.520 s"`);
    });

    it('is down by no leap, if he can', () => {
        const ways = over([
            ledge(1, [400, 400, 200]),
            ledge(2, [560, 330, 200]),
        ]);
        const down = (x: number, y: number): string | undefined =>
            told(ways.find({ soles: { x, y } }, 'down'));
        expect({ high: down(700, 330), low: down(500, 400) }).toMatchSnapshot();
        // Hanging lower first would be quicker, but for the leap.
        const far = over([
            ledge(1, [400, 360, 200]),
            ledge(2, [640, 490, 200]),
        ]);
        expect(
            told(far.find({ soles: { x: 545, y: 360 } }, 'down')),
        ).toMatchInlineSnapshot(`"lower 545,360 > drop down > 4.235 s"`);
        // Nor by one after a few steps.
        const lower = over([
            ledge(1, [270, 460, 240]),
            ledge(2, [520, 490, 50]),
            ledge(3, [500, 430, 100]),
        ]);
        expect(
            told(lower.find({ soles: { x: 390, y: 460 } }, 'down')),
        ).toMatchInlineSnapshot(
            `"lower 390,460 > reach 441,460 > reach 492,460 > reach 538,490 > drop down > 3.326 s"`,
        );
        // Elsewhere, a leap is as good as anything.
        const near = over([
            ledge(1, [400, 400, 200]),
            ledge(2, [400, 330, 200, 20]),
        ]);
        expect(
            told(
                near.find(
                    { soles: { x: 500, y: 400 } },
                    { rest: { x: 500, y: 330 } },
                ),
            ),
        ).toMatchInlineSnapshot(`"leap 500,330 > rise 500,330 > 1.801 s"`);
    });

    it('is down one line after the other: he lands on the next', () => {
        const ways = over([
            ledge(1, [400, 300, 200]),
            ledge(2, [400, 400, 200]),
        ]);
        expect(
            told(ways.find({ soles: { x: 500, y: 300 } }, 'down')),
        ).toMatchInlineSnapshot(
            `"lower 500,300 > reach 500,400 > drop down > 5.002 s"`,
        );
    });

    it('starts up there from a piece that hangs only', () => {
        const ways = over([ledge(1, [400, 500, 200])]);
        expect(ways.isUpOn({ x: 500, y: 500 })).toBe(true);
        expect(ways.isUpOn({ x: 500, y: 450 })).toBe(false);
        expect(ways.isUpOn({ x: 500, y: 700 })).toBe(false);
    });

    it('is along what he stands on, to its end', () => {
        const ways = over([ledge(1, [400, 500, 200])]);
        const from = (x: number, y: number, to: number): number =>
            ways.alongFooting({ x, y }, to);
        expect(from(500, 500, 560)).toBe(560);
        expect(from(500, 500, 900)).toBe(587);
        expect(from(500, 500, 100)).toBe(413);
        // Nothing he knows of holds him there.
        expect(from(500, 450, 900)).toBe(500);
        expect(from(500, 700, 900)).toBe(900);
        expect(from(500, 700, 1200)).toBe(980);
    });

    it('is from what he holds, as it hangs, or from the bare hold', () => {
        const ways = over([
            ledge(1, [400, 400, 200]),
            ledge(2, [700, 400, 200]),
        ]);
        const hang = (id: number, x: number): string | undefined =>
            told(ways.find({ id, hands: { x, y: 400 } }, 'rest'));
        expect({
            'its edge': hang(1, 500),
            'near its end': hang(1, 408),
            'as near as he takes': hang(1, 405),
            'past it': hang(1, 404),
            'another one': hang(2, 800),
            'the edge of something else': hang(3, 440),
        }).toMatchSnapshot();
    });
});

describe('the way to where he is told to stand', () => {
    const cards = [ledge(1, [300, 500, 44]), ledge(2, [344, 500, 44])];
    const from = (x: number, y: number, on = 420): string | undefined =>
        told(over(cards).find(floorAt(on), { stand: { x, y } }));

    it('ends on his feet at that very point, whatever he covers there', () => {
        const way = over([...cards, ledge(3, [250, 440, 300, 40])]).find(
            floorAt(420),
            { stand: { x: 344, y: 500 } },
        );
        expect(way).toBeDefined();
        expect(from(344, 500)).toMatchSnapshot();
    });

    it('is within 10 px of it, across and up', () => {
        expect(from(344, 510)).toBeDefined();
        expect(from(344, 490)).toBeDefined();
        expect(from(344, 511)).toBeUndefined();
        expect(from(344, 489)).toBeUndefined();
        // He stands no further than 375 there.
        expect(from(385, 500)).toBeDefined();
        expect(from(386, 500)).toBeUndefined();
    });

    it('takes no roof of the picture for it, nor the road', () => {
        const roofs = new Ways([], [], PAGE, { roofs: ROOFS });
        for (const { x, y } of roofs.perches) {
            expect(
                roofs.find(floorAt(300), { stand: { x, y } }),
            ).toBeUndefined();
        }
    });
});

describe('where he can stay', () => {
    it('is each place he can get to, the nearest to the middle of the road first', () => {
        const places = over([
            ledge(1, [150, 560, 200]),
            ledge(2, [760, 560, 200]),
            ledge(3, [550, 560, 200]),
            ledge(4, [500, 100, 200]),
        ]).perches;
        expect(places.map(({ x, y }) => [x, y])).toEqual([
            [650, 560],
            [250, 560],
            [860, 560],
        ]);
    });

    it('is worked out once, however often it is asked for', () => {
        const ways = over([ledge(1, [400, 500, 200])]);
        expect(ways.perches).toBe(ways.perches);
    });
});

describe('where he can stay with no hold to it', () => {
    it('is there all the same, by a drop from over it', () => {
        // A letter whose ink is far under its top: his hands don’t find it.
        const low = ledge(2, [400, 560, 200], {
            ink: { top: 10, bottom: 18 },
        });
        const { perches } = over([ledge(1, [400, 440, 200]), low]);
        expect(perches.map(({ y }) => y)).toContain(560);
    });
});

describe('the way onto a roof of the picture', () => {
    const ways = new Ways([ledge(1, [100, 560, 200])], [], PAGE, {
        roofs: ROOFS,
    });
    // The middle of the first one, as it is seen on the page.
    const ON_BARN = { x: 433, y: 400 };

    it('is from the road, or from a part of the way', () => {
        const from = (start: Start, asking: Asking = {}): string | undefined =>
            told(
                ways.find(start, { rest: ON_BARN }, { tall: true, ...asking }),
            );
        expect({
            'from the road': from(floorAt(300)),
            'at a run': from(floorAt(300), { hurries: true }),
            'on his way': from({ roof: BY_PIPE, part: 1.5 }),
            'on his way, at a run': from(
                { roof: BY_PIPE, part: 1.5 },
                { hurries: true },
            ),
            'on it, at its eave': from({ roof: BY_PIPE, part: 3 }),
            'on it': from({ roof: BY_PIPE, part: 3.8 }),
            'at a run on it': from(
                { roof: BY_PIPE, part: 3.8 },
                { hurries: true },
            ),
            'of a roof that is not there': from({ roof: 'none', part: 1 }),
        }).toMatchSnapshot();
    });

    it('is by the way he is told', () => {
        const by = (way?: string): string | undefined =>
            told(
                ways.find(
                    floorAt(500),
                    { rest: ON_BARN, by: way },
                    { tall: true },
                ),
            );
        expect(by('barn 1')).toBe(by());
        expect(by('cart')).toBeUndefined();
    });

    it('is another one than the last time, when there are two', () => {
        const [barn] = ROOFS.all;
        const two = new Ways([], [], PAGE, {
            roofs: {
                eye: ROOFS.eye,
                all: barn ? [barn, { ...barn, by: 'barn 2' }] : [],
            },
        });
        const after = (last?: string): unknown =>
            two
                .find(floorAt(300), { rest: ON_BARN }, { tall: true, last })
                ?.steps.find(({ type }) => type === 'roof');
        expect(after()).toMatchObject({ id: BY_PIPE });
        expect(after('barn 1')).toMatchObject({ id: 'barn by barn 2' });
        expect(after('barn 2')).toMatchObject({ id: BY_PIPE });
    });

    it('is one of the places he can go to, once', () => {
        expect(
            ways.perches.map(({ x, y, far, by }) => [
                Math.round(x),
                Math.round(y),
                far,
                by,
            ]),
        ).toMatchInlineSnapshot(`
          [
            [
              200,
              560,
              undefined,
              undefined,
            ],
            [
              432,
              400,
              true,
              [
                "barn 1",
              ],
            ],
            [
              719,
              450,
              true,
              [
                "cart",
              ],
            ],
            [
              819,
              438,
              true,
              [
                "cart",
              ],
            ],
          ]
        `);
    });
});

describe('the way over the home page', () => {
    it.each<PageName>(['desktop', 'phone', 'small'])(
        'leads from the floor to the name, and back down (%s)',
        (name) => {
            const { ways, specs, floor, width } = pageOf(name);
            const tops = specs
                .filter(({ kind }) => kind === 'letter')
                .map(({ y, height }) => y - height / 2);
            const onName = ways.perches.filter(({ y }) =>
                tops.some((top) => Math.abs(top - y) < 1),
            );
            expect(onName.length).toBeGreaterThan(0);
            for (const perch of ways.perches) {
                const start = { soles: { x: width / 2, y: floor } };
                expect(
                    ways.find(start, { rest: perch }, { tall: true }),
                ).toBeDefined();
                // From the roof, he goes back the way he came.
                if (perch.far) {
                    continue;
                }
                const down = types(ways.find({ soles: perch }, 'down'));
                expect(down?.at(0)).toMatch(/walk|lower|drop/);
                expect(down).toContain('drop');
            }
        },
    );

    it.each<PageName>(['desktop', 'phone', 'small'])(
        'leads from every piece to a standing place (%s)',
        (name) => {
            const { ways, specs } = pageOf(name);
            for (const { id, x, y, height } of specs) {
                const hands = { x, y: y - height / 2 };
                expect(
                    ways.find({ id, hands }, 'rest'),
                    `from ${String(id)}`,
                ).toBeDefined();
            }
        },
    );
});
