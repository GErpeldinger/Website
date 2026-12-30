import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import type {
    Climbing,
    Goal,
    Hold,
    Way,
} from '../../../../assets/game/physics/climb';
import { MONKEY } from '../../../../assets/game/physics/hand';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import type {
    PhysicsWorld,
    PieceSpec,
} from '../../../../assets/game/physics/world';
import { leapTo } from '../../../../assets/game/physics/strokes';
import type { Grip as Target } from '../../../../assets/game/physics/ways';
import { BY_CART, BY_PIPE, ROOFS } from './roofs';
import {
    lay,
    loosen,
    put,
    setup as openWorld,
    spec,
    TWICE,
    twice,
    withMonkey,
    type MonkeyHarness,
} from './world_fixture';

// Two lines over one another: he can stand on the upper one only.
const WALL = [
    spec(1, 500, 520, { width: 200 }),
    spec(2, 500, 460, { width: 200 }),
];

type Perches = PhysicsWorld['climb']['perches'];

// Loose, and at the other end of the road.
const away = (world: PhysicsWorld, id: number): void => {
    loosen(world, id);
    lay(world, id, { x: 900, y: 680 });
};

interface Climbs extends MonkeyHarness {
    wayTo: (goal: Goal) => Way;
    // Starts a move, and stops after so many steps, or once it is over.
    move: (step: Hold, steps?: number) => Climbing[];
    // One move after the other to the end, walking where he has to.
    go: (goal: Goal) => void;
}
const isHold = (step: Way['steps'][number]): step is Hold =>
    step.type !== 'walk' && step.type !== 'roof';

const climber = (options: Parameters<typeof withMonkey>[0] = {}): Climbs => {
    const harness = withMonkey({ specs: WALL, monkeyAt: 480, ...options });
    const { world, monkey, advance } = harness;
    advance(30);
    const wayTo = (goal: Goal): Way => {
        const way = world.climb.way(goal);
        if (!way) {
            throw new Error('He has no way there.');
        }
        return way;
    };
    const move: Climbs['move'] = (step, steps = 300) => {
        const shown: Climbing[] = [];
        world.climb.start(step);
        for (let i = 0; i < steps && world.climb.state === 'climbing'; i++) {
            advance(1);
            if (world.climb.shown) {
                shown.push(world.climb.shown);
            }
        }
        return shown;
    };
    return {
        ...harness,
        wayTo,
        move,
        go: (goal): void => {
            for (const step of wayTo(goal).steps) {
                if (isHold(step)) {
                    move(step);
                    expect(world.climb.state).toBe('done');
                } else if (step.type === 'walk') {
                    put(monkey, { x: step.x, y: monkey.position.y });
                }
            }
        },
    };
};

// By his hands from the lower line, waiting there.
const byHands = (options?: Parameters<typeof climber>[0]): Climbs => {
    const him = climber(options);
    const step = him.wayTo('rest').steps.find(isHold);
    if (step?.type !== 'leap') {
        throw new Error('He doesn’t start by a leap.');
    }
    him.move(step);
    expect(him.world.climb.state).toBe('done');
    expect(him.world.climb.shown).toBeDefined();
    return him;
};

describe('climbing', () => {
    it('goes from hold to hold, to the top, and nothing moves', () => {
        const him = climber();
        const { world, monkey, events, go } = him;
        go('rest');
        // Still, on his feet, and his hands open.
        expect(monkey.body.velocity).toEqual({ x: 0, y: 0 });
        expect(world.holdAt).toBeUndefined();
        him.advance(20);
        expect(events('monkey.slipped')).toEqual([]);
        expect(world.climb.shown).toBeUndefined();
        expect(world.holdAt).toBeUndefined();
        expect(monkey.hanging).toBe(false);
        expect(monkey.grounded).toBe(true);
        expect(monkey.soles.y).toBeCloseTo(440, 0);
        expect(events('item.freed')).toEqual([]);
        // He is there: nothing is left to do.
        expect(him.wayTo('rest').steps).toEqual([]);
    });

    it('comes down again', () => {
        const him = climber();
        him.go('rest');
        him.go('down');
        him.advance(60);
        expect(him.monkey.onFloor).toBe(true);
        expect(him.events('monkey.landed').length).toBeLessThan(2);
    });

    it('shows him over an edge as he pulls himself up, else at arm’s length', () => {
        const him = climber();
        const poses = him
            .wayTo('rest')
            .steps.filter(isHold)
            .map((step) => {
                const shown = him.move(step);
                return [
                    step.type,
                    [...new Set(shown.map(({ pose }) => pose))].join(),
                ];
            });
        expect(poses).toContainEqual(['leap', 'climb']);
        expect(poses).toContainEqual(['rise', 'pullup']);
    });

    it('has his body where his arms are, and his hands on the edge', () => {
        const him = byHands();
        const { posture } = him.world.climb.shown ?? {};
        expect(posture?.hands.map(({ y }) => Math.round(y))).toEqual([
            500, 500,
        ]);
        expect(him.monkey.position.y).toBeCloseTo(posture?.at.y ?? 0, 0);
        expect(him.monkey.hanging).toBe(true);
        expect(him.world.climb.canHold).toBe(true);
        expect(him.world.climb.isNearHold).toBe(false);
    });

    it('starts from where he is, and makes up for it soon', () => {
        const him = climber();
        const [step] = him.wayTo('rest').steps.filter(isHold);
        if (!step) {
            throw new Error('He has nothing to climb.');
        }
        const aside = (after: number): number => {
            const [from, there] = [climber({ monkeyAt: 486 }), climber()];
            const at = (one: Climbs): number => {
                one.move(step, after);
                return one.monkey.position.x;
            };
            put(from.monkey, { x: 490, y: there.monkey.position.y });
            // Its move is worked out from where he stands: what is left of it is his own swing.
            return at(from) - at(there);
        };
        expect(aside(1)).toBeGreaterThan(5);
        expect(Math.abs(aside(200))).toBeLessThan(0.5);
    });

    it('is upright again as he goes', () => {
        const him = climber();
        const [step] = him.wayTo('rest').steps.filter(isHold);
        if (step) {
            him.move(step);
        }
        expect(Math.abs(him.monkey.angle)).toBeLessThan(0.01);
    });
});

// Two long lines he can go along, 60 px over one another.
const LINES = [
    spec(1, 500, 520, { width: 600 }),
    spec(2, 500, 460, { width: 600 }),
];
// Its top is at 20 px over its middle, and nowhere else.
const disc = (id: number, x: number, y: number): PieceSpec =>
    spec(id, x, y, {
        width: 40,
        traits: { ...traitsOf('block', {}), round: true },
    });
const target = (id: number, x: number, y: number): Target => ({
    id,
    at: { x, y },
    hands: [
        { x: x - 18, y },
        { x: x + 18, y },
    ],
});
const reach = (id: number, x: number, y: number): Hold => ({
    type: 'reach',
    to: target(id, x, y),
    seconds: 1,
});

describe('a move', () => {
    it('takes as many steps as its stroke', () => {
        const him = climber();
        const [step] = him.wayTo('rest').steps.filter(isHold);
        if (step?.type !== 'leap') {
            throw new Error('He doesn’t start by a leap.');
        }
        const stroke = leapTo(him.monkey.position, step.to, 0);
        expect(him.move(step)).toHaveLength(stroke?.steps ?? 0);
    });

    // The hand that is the first off what it holds.
    const firstHand = (him: Climbs, step: Hold): string => {
        const shown = him.move(step).map(({ posture }) => posture.hands);
        const from = shown[0];
        const off = shown
            .map((hands) =>
                hands.map((hand, side) =>
                    Math.hypot(
                        hand.x - (from?.[side as 0 | 1].x ?? 0),
                        hand.y - (from?.[side as 0 | 1].y ?? 0),
                    ),
                ),
            )
            .find((each) => Math.max(...each) > 3);
        const [left = 0, right = 0] = off ?? [];
        return left > right ? 'left' : 'right';
    };

    it('starts by the hand on the side he goes to, or by each in turn', () => {
        const him = byHands({ specs: LINES });
        const x = Math.round(him.monkey.position.x);
        const hands = [
            reach(2, x, 440),
            reach(1, x, 500),
            reach(1, x + 60, 500),
            reach(2, x + 60, 440),
            reach(2, x + 120, 440),
            reach(2, x + 60, 440),
            reach(2, x, 440),
            reach(1, x, 500),
        ].map((step) => firstHand(him, step));
        // Up, down, aside, up, aside, back, further, down: down is up the other way round, from the last hand to the first.
        expect(hands).toEqual([
            'left',
            'left',
            'right',
            'left',
            'right',
            'left',
            'left',
            'left',
        ]);
    });

    it('is by each hand in turn when it goes as far up as aside', () => {
        const him = climber({
            specs: [disc(1, 300, 520), disc(2, 360, 460)],
            monkeyAt: 300,
        });
        him.move({ ...reach(1, 300, 500), type: 'leap' } as Hold);
        expect(him.world.climb.state).toBe('done');
        expect(firstHand(him, reach(2, 360, 440))).toBe('left');
        expect(firstHand(him, reach(1, 300, 500))).toBe('left');
    });

    it('starts from where he swings, and makes up for it in its first third', () => {
        const step: Hold = {
            type: 'rise',
            soles: { x: 480, y: 440 },
            seconds: 1,
        };
        const rising = (off: number): Climbing[] => {
            const him = byHands();
            him.move(reach(2, 480, 440));
            const { x, y } = him.monkey.position;
            put(him.monkey, { x: x + off, y: y + off / 2 });
            return him.move(step);
        };
        const [straight, aside] = [rising(0), rising(10)];
        const left = [0, 4, 9, 14, 19, 24].map((at) => {
            const [from, to] = [straight, aside].map(
                (shown) => shown[at]?.posture.at ?? { x: 0, y: 0 },
            ) as [Point, Point];
            return [to.x - from.x, to.y - from.y].map(
                (by) => Math.round(by * 10) / 10,
            );
        });
        expect(left).toMatchInlineSnapshot(`
          [
            [
              9.5,
              4.7,
            ],
            [
              7.5,
              3.7,
            ],
            [
              4.9,
              2.5,
            ],
            [
              2.4,
              1.2,
            ],
            [
              0,
              0,
            ],
            [
              0,
              0,
            ],
          ]
        `);
    });

    it('takes his spin away at once', () => {
        const him = byHands();
        Body.setAngularVelocity(him.monkey.body, 0.3);
        him.advance(1);
        expect(Math.abs(him.monkey.body.angularVelocity)).toBeLessThan(0.02);
    });

    it('out of the picture ends on his feet, where he was to land', () => {
        for (const taken of [true, false]) {
            const him = climber();
            put(him.monkey, { x: 480, y: 420 });
            him.move({
                type: 'out',
                to: target(2, 480, 440),
                soles: { x: 480, y: 440 },
                taken,
                seconds: 1,
            });
            expect(him.world.climb.state).toBe('done');
            expect(him.monkey.hanging).toBe(false);
            expect(him.monkey.soles.x).toBeCloseTo(480, 0);
            expect(him.monkey.soles.y).toBe(439.5);
        }
    });

    it('through the air is by neither hand, whatever comes of what he has left', () => {
        const him = byHands({
            specs: [WALL[0], spec(2, 500, 400, { width: 200 })] as PieceSpec[],
        });
        him.world.climb.start({
            ...reach(2, 480, 380),
            type: 'spring',
        } as Hold);
        him.advance(20);
        expect(him.world.climb.state).toBe('climbing');
        expect(him.world.holdAt).toBeUndefined();
        away(him.world, 1);
        him.advance(2);
        expect(him.world.climb.state).toBe('climbing');
        him.advance(60);
        expect(him.world.climb.state).toBe('done');
        expect(him.world.holdAt?.y).toBeCloseTo(380, 0);
    });
});

describe('waiting by his hands', () => {
    it('is still, and he comes back there when something nudges him', () => {
        const him = byHands();
        const { x, y } = him.monkey.position;
        him.advance(50);
        expect(him.monkey.position.x).toBeCloseTo(x, 1);
        expect(him.monkey.position.y).toBeCloseTo(y, 1);
        put(him.monkey, { x: x + 4, y: y + 3 });
        him.advance(3);
        expect(him.monkey.position.x).toBeCloseTo(x, 1);
        expect(him.monkey.position.y).toBeCloseTo(y, 1);
    });

    it('is not for long: he lets go', () => {
        const him = byHands();
        him.advance(150);
        expect(him.world.climb.shown).toBeDefined();
        him.advance(1);
        expect(him.world.climb.shown).toBeUndefined();
        expect(him.world.climb.state).toBe('failed');
        expect(him.monkey.hanging).toBe(false);
    });

    it('starts again with each move', () => {
        const him = byHands();
        him.advance(140);
        const [step] = him.wayTo('rest').steps.filter(isHold);
        if (step) {
            him.move(step);
        }
        expect(him.world.climb.state).toBe('done');
    });

    it('goes on from there, and not from the road', () => {
        const him = byHands();
        const [first] = him.wayTo('rest').steps;
        expect(first?.type).not.toBe('leap');
        expect(first?.type).not.toBe('walk');
    });

    it('can end by a drop: his landing is no fall', () => {
        const him = byHands();
        him.world.climb.start({ type: 'drop', soles: undefined, seconds: 1 });
        expect(him.world.climb.state).toBe('done');
        expect(him.world.climb.shown).toBeUndefined();
        expect(him.monkey.leaping).toBe(true);
        him.advance(90);
        expect(him.monkey.onFloor).toBe(true);
    });

    it('can be stopped, and stopping is nothing when he doesn’t climb', () => {
        const him = byHands();
        him.world.climb.stop();
        expect(him.world.climb.state).toBe('failed');
        expect(him.world.holdAt).toBeUndefined();
        const other = climber();
        other.go('rest');
        other.world.climb.stop();
        expect(other.world.climb.state).toBe('done');
    });
});

describe('a climb that can’t go on', () => {
    // In the middle of the pull-up onto the upper line.
    const rising = (): Climbs => {
        const him = climber();
        for (const step of him.wayTo('rest').steps.filter(isHold)) {
            him.move(step, step.type === 'rise' ? 5 : undefined);
            if (step.type === 'rise') {
                break;
            }
        }
        expect(him.world.climb.state).toBe('climbing');
        return him;
    };

    it.each<[string, (him: Climbs) => void]>([
        [
            'what he holds comes loose and moves',
            ({ world }): void => {
                loosen(world, 2, { x: 3, y: 0 });
            },
        ],
        [
            'nothing weighs anything',
            ({ world }): void => {
                world.setZeroGravity(true);
            },
        ],
        [
            'the visitor takes him',
            ({ world, monkey }): void => {
                world.grab(MONKEY, monkey.position);
            },
        ],
        [
            'something else takes him off',
            ({ monkey }): void => {
                monkey.hang(false);
            },
        ],
    ])('fails when %s', (_why, happens) => {
        const him = rising();
        happens(him);
        him.advance(8);
        expect(him.world.climb.state).toBe('failed');
        expect(him.world.climb.shown).toBeUndefined();
    });

    it('fails with nothing in his hands to go on from', () => {
        const him = climber();
        const to = byHands().world.climb.way('rest')?.steps.find(isHold);
        if (to) {
            him.world.climb.start(to);
        }
        expect(him.world.climb.state).toBe('failed');
        expect(him.world.climb.shown).toBeUndefined();
        expect(him.monkey.hanging).toBe(false);
    });

    it('in the middle of a leap, leaves him in the air', () => {
        const him = climber();
        const [step] = him.wayTo('rest').steps.filter(isHold);
        if (step) {
            him.move(step, 20);
        }
        expect(him.world.holdAt).toBeUndefined();
        away(him.world, 1);
        him.advance(1);
        expect(him.world.climb.state).toBe('failed');
        expect(him.monkey.hanging).toBe(false);
    });

    it('leaves him hanging for a moment from what he still holds', () => {
        const him = byHands();
        him.move(reach(2, 480, 440), 3);
        away(him.world, 2);
        him.advance(1);
        expect(him.world.climb.state).toBe('failed');
        expect(him.monkey.hanging).toBe(true);
        expect(him.world.holdAt?.y).toBeCloseTo(500, 0);
        him.advance(60);
        expect(him.monkey.hanging).toBe(false);
        expect(him.world.holdAt).toBeUndefined();
    });

    it('is over when what he still holds goes, on his way to another hold', () => {
        const him = byHands();
        him.move(reach(2, 480, 440), 3);
        away(him.world, 1);
        him.advance(1);
        expect(him.world.climb.state).toBe('failed');
    });

    it('keeps the page awake, though he only bends his knees at first', () => {
        const him = climber();
        him.advance(100);
        expect(him.world.resting).toBe(true);
        const [step] = him.wayTo('rest').steps.filter(isHold);
        him.move(step ?? reach(1, 480, 500), 1);
        expect(him.world.resting).toBe(false);
    });

    it('says why he didn’t get there', () => {
        const { world, events } = climber();
        world.climb.lose('blocked');
        expect(events('go.failed')).toEqual([{ reason: 'blocked' }]);
    });
});

describe('what he can climb', () => {
    it('is worked out again when something has moved, and only then', () => {
        const { world, advance } = climber();
        const { climb } = world;
        const { version, perches } = climb;
        expect(perches).toHaveLength(1);
        advance(5);
        expect(climb.version).toBe(version);
        expect(climb.perches).toBe(perches);
        away(world, 2);
        expect(climb.version).toBe(version + 1);
    });

    it('is worked out again when one is put back badly', () => {
        const { world, advance } = climber();
        const { version } = world.climb;
        away(world, 2);
        advance(60);
        expect(world.send(2, 'arc', { lean: 0.3 })).toBe(true);
        advance(200);
        // As many pieces as at first, at the same places.
        expect(world.piece(2)?.pinned).toBe(true);
        expect(world.climb.version).toBe(version + 1);
    });

    it('is worked out again when the picture has changed', () => {
        let backdrop = {};
        const { world } = climber({ backdrop: () => backdrop });
        const { version } = world.climb;
        expect(world.climb.version).toBe(version);
        backdrop = {};
        expect(world.climb.version).toBe(version + 1);
    });

    it('is still open as long as what his hands need hangs there', () => {
        const { world, wayTo } = climber();
        const { steps } = wayTo('rest');
        expect(world.climb.isOpen(steps)).toBe(true);
        expect(world.climb.isOpen([])).toBe(true);
        away(world, 1);
        expect(world.climb.isOpen(steps)).toBe(false);
    });

    it('is open still when it has not moved by more than 3 px', () => {
        const { climb } = climber({ specs: [disc(1, 300, 520)] }).world;
        const open = (id: number, y: number): boolean =>
            climb.isOpen([reach(id, 300, y)]);
        expect([497, 500, 503].every((y) => open(1, y))).toBe(true);
        expect([496.9, 503.1].some((y) => open(1, y))).toBe(false);
        expect(open(3, 500)).toBe(false);
    });

    it('is the same from a point of the road, at a run', () => {
        const { world } = climber({ monkeyAt: 100 });
        const near = world.climb.wayFrom(480, 'rest');
        const far = world.climb.wayFrom(100, 'rest');
        expect(near?.steps.at(-1)?.type).toBe('rise');
        expect(far?.seconds).toBeGreaterThan(near?.seconds ?? Infinity);
        const none = withMonkey({ specs: [] }).world.climb;
        expect(none.wayFrom(480, 'rest')).toBeUndefined();
    });

    it('is up on a piece that hangs, not on the road nor on a loose one', () => {
        const { world, monkey, advance } = climber();
        expect(world.climb.isUp).toBe(false);
        put(monkey, { x: 500, y: 424 });
        advance(30);
        expect(world.climb.isUp).toBe(true);
        loosen(world, 1);
        lay(world, 1, { x: 850, y: 680 });
        put(monkey, { x: 850, y: 620 });
        advance(60);
        expect(monkey.onFloor).toBe(false);
        expect(monkey.grounded).toBe(true);
        expect(world.climb.isUp).toBe(false);
        expect(openWorld({ specs: WALL }).world.climb.isUp).toBe(false);
    });

    it('goes no further along what he stands on than its end', () => {
        const { world, monkey, advance } = climber();
        expect(world.climb.alongFooting(900)).toBe(900);
        put(monkey, { x: 500, y: 424 });
        advance(30);
        expect(world.climb.alongFooting(900)).toBe(587);
        expect(openWorld({ specs: WALL }).world.climb.alongFooting(900)).toBe(
            900,
        );
    });

    it('is near his hands in the air only', () => {
        const { world, monkey } = climber();
        const { climb } = world;
        expect(climb.isNearHold).toBe(false);
        expect(climb.canSnatch).toBe(false);
        put(monkey, { x: 480, y: 560 }, { x: 0, y: 3 });
        expect(climb.isNearHold).toBe(true);
        expect(climb.canSnatch).toBe(true);
        expect(climb.canHold).toBe(true);
        expect(climb.way('rest')?.steps[0]?.type).toBe('leap');
        put(monkey, { x: 100, y: 400 }, { x: 0, y: 3 });
        expect(climb.canHold).toBe(false);
        put(monkey, { x: 480, y: 560 });
        monkey.recede({ x: 480, y: 560 }, 0.5);
        expect(climb.isNearHold).toBe(false);
        // Out of the picture, he has to grow back first.
        monkey.comeForward();
        put(monkey, { x: 480, y: 560 }, { x: 0, y: 3 });
        expect(climb.isNearHold).toBe(false);
    });

    it('is not looked for from the floor, whatever a bomb frees', () => {
        const { world } = climber();
        const { version } = world.climb;
        for (const id of [1, 2]) {
            loosen(world, id);
            expect(world.climb.isNearHold).toBe(false);
        }
        expect(world.climb.version).toBe(version + 1);
    });

    it('is nothing where nothing weighs anything, nor for nobody', () => {
        const { world, monkey, advance } = climber();
        world.setZeroGravity(true);
        advance(1);
        put(monkey, { x: 480, y: 560 });
        expect(world.climb.isNearHold).toBe(false);
    });

    it('is fewer things under reduced motion', () => {
        const high = [spec(1, 500, 490, { width: 200 })];
        expect(climber({ specs: high }).world.climb.way('rest')).toBeDefined();
        expect(
            climber({ specs: high, tall: false }).world.climb.way('rest'),
        ).toBeUndefined();
    });

    it('depends on how he feels', () => {
        expect(climber({ random: () => 0.25 }).world.climb.mood()).toBe(1.25);
    });
});

describe('a way onto a roof', () => {
    const inPicture = (): Climbs =>
        climber({ backdrop: () => ({ roofs: ROOFS }) });

    it('says what he steps on, part by part', () => {
        const { world, events } = inPicture();
        for (const part of [1, 2, 3, 4, 5]) {
            world.climb.passed({ id: BY_CART, part });
        }
        world.climb.passed({ id: 'none', part: 2 });
        expect(events('monkey.stepped')).toEqual([
            { on: 'cart' },
            { on: 'barn' },
        ]);
    });

    it('is another one the next time, if there is', () => {
        const { world } = inPicture();
        const seconds = (): number =>
            world.climb.way({ rest: { x: 330, y: 433 }, by: 'barn 1' })
                ?.seconds ?? 0;
        const before = seconds();
        expect(before).toBeGreaterThan(0);
        world.climb.passed({ id: BY_PIPE, part: 2 });
        expect(seconds()).toBe(before);
        world.climb.passed({ id: BY_PIPE, part: 1 });
        expect(seconds()).toBeGreaterThan(before);
    });

    it('is told at a run from the road, whoever asks', () => {
        const { world, monkey } = inPicture();
        const goal = { rest: { x: 330, y: 433 } };
        const { x } = monkey.position;
        const from = world.climb.wayFrom(x, goal)?.seconds ?? 0;
        expect(from).toBeCloseTo(
            world.climb.way(goal, { hurries: true })?.seconds ?? 0,
            1,
        );
        expect(world.climb.way(goal)?.seconds).toBeGreaterThan(from + 1);
    });

    it('goes on from where he is on it', () => {
        const { world } = inPicture();
        const way = world.climb.way('down', {}, { roof: BY_PIPE, part: 3 });
        expect(way?.steps[0]).toMatchObject({ type: 'roof', part: 0 });
    });
});

describe('on a page twice as big, for one twice as big', () => {
    const big = (): Climbs =>
        climber({ specs: twice(WALL), bounds: TWICE, monkeyAt: 960 });

    it('is the same way, by the same moves', () => {
        const [his, other] = [climber(), big()].map((him) =>
            him.wayTo('rest'),
        ) as [Way, Way];
        expect(other.steps.map(({ type }) => type)).toEqual(
            his.steps.map(({ type }) => type),
        );
        expect(other.seconds).toBeCloseTo(his.seconds, 1);
        const [last] = other.steps.slice(-1);
        expect(last).toMatchObject({ type: expect.any(String) as string });
    });

    it('takes him there, and down again', () => {
        const him = big();
        him.go('rest');
        him.advance(20);
        expect(him.monkey.soles.y).toBeCloseTo(880, 0);
        expect(him.world.allHome()).toBe(true);
        expect(him.world.climb.isUp).toBe(true);
        // Along what he stands on, to its end.
        const small = climber();
        small.go('rest');
        const end = small.world.climb.alongFooting(5000);
        expect(him.world.climb.alongFooting(5000)).toBeCloseTo(2 * end, 0);
        expect(him.world.climb.alongFooting(2 * end - 20)).toBeCloseTo(
            2 * end - 20,
            0,
        );
        him.go('down');
        him.advance(60);
        expect(him.monkey.onFloor).toBe(true);
    });

    it('has his body and his hands where they are, twice as far, step by step', () => {
        const seen = (him: Climbs, by: number): number[][] => {
            const step = him.wayTo('rest').steps.find(isHold);
            if (!step) {
                throw new Error('He has nothing to hold.');
            }
            him.world.climb.start(step);
            return Array.from({ length: 200 }, () => {
                him.advance(1);
                const { x, y } = him.monkey.position;
                const at = him.world.holdAt ?? { x: 0, y: 0 };
                return [x, y, at.x, at.y].map((one) => one / by);
            });
        };
        const his = seen(climber(), 1);
        const other = seen(big(), 2);
        for (const [i, at] of his.entries()) {
            for (const [j, one] of at.entries()) {
                expect(other[i]?.[j]).toBeCloseTo(one, 0);
            }
        }
    });

    it('has the same places, twice as far', () => {
        const [his, other] = [climber(), big()].map(
            ({ world }) => world.climb.perches,
        ) as [Perches, Perches];
        expect(other).toHaveLength(his.length);
        for (const [i, { x, y, from, to }] of his.entries()) {
            expect(other[i]?.x).toBeCloseTo(2 * x, 0);
            expect(other[i]?.y).toBeCloseTo(2 * y, 0);
            expect(other[i]?.from).toBeCloseTo(2 * from, 0);
            expect(other[i]?.to).toBeCloseTo(2 * to, 0);
        }
    });

    it('is near something to hold from twice as far, and goes on from there', () => {
        const him = big();
        put(him.monkey, { x: 960, y: 2 * 500 + 88 });
        expect(him.world.climb.isNearHold).toBe(true);
        expect(him.world.climb.way('rest')).toBeDefined();
        expect(him.world.climb.wayFrom(960, 'rest')?.seconds).toBeCloseTo(
            climber().world.climb.wayFrom(480, 'rest')?.seconds ?? 0,
            1,
        );
    });
});
