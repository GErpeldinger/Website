import { Bodies, Body, Composite, Engine, Events, type Pair } from 'matter-js';
import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import {
    cigaretteBody,
    type PieceSpec,
} from '../../../../assets/game/physics/bodies';
import { Ledges } from '../../../../assets/game/physics/ledges';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import type { Piece } from '../../../../assets/game/physics/pieces';
import {
    CIGARETTE,
    type PhysicsWorld,
} from '../../../../assets/game/physics/world';
import {
    cigaretteAt,
    lay,
    loosen,
    place,
    positionOf,
    put,
    spec,
    withMonkey,
    type MonkeyHarness,
} from './world_fixture';

const REST = { x: 0, y: 0 };

// The visitor carries it somewhere and lets go of it there, at rest unless told how fast.
const letGoAt = (
    { world, advance }: MonkeyHarness,
    at: Point,
    velocity: Point = REST,
): void => {
    world.grab(CIGARETTE, cigaretteAt(world));
    for (let i = 0; i < 90; i++) {
        world.drag(at);
        advance(1);
    }
    world.release(velocity);
};

// The monkey, far to the left, has lost it, and it lies on the floor.
const page = (
    specs: PieceSpec[],
    options: Parameters<typeof withMonkey>[0] = {},
): MonkeyHarness => {
    const harness = withMonkey({ monkeyAt: 60, specs, ...options });
    harness.world.loseCigarette(1, 'hit');
    harness.advance(90);
    return harness;
};

// A piece 100 by 40 px at (500, 300): its top is at 280.
const block = (over: Partial<PieceSpec> = {}): PieceSpec =>
    spec(0, 500, 300, over);

// It lies flat on an edge at `top`: it is 3 px thick.
const expectOn = (world: PhysicsWorld, top: number): void => {
    expect(cigaretteAt(world).y).toBeGreaterThan(top - 2.5);
    expect(cigaretteAt(world).y).toBeLessThan(top);
};
const expectOnFloor = (world: PhysicsWorld): void => {
    expectOn(world, 700);
};

describe('his cigarette on a piece', () => {
    it('comes to lie on the top of one, and the page goes to rest', () => {
        const game = page([block()]);

        letGoAt(game, { x: 500, y: 240 });
        game.advance(120);

        expectOn(game.world, 280);
        expect(cigaretteAt(game.world).x).toBeCloseTo(500, 0);
        expect(game.world.resting).toBe(true);
    });

    it('bounces a little', () => {
        const game = page([block()]);
        letGoAt(game, { x: 500, y: 180 });

        const heights: number[] = [];
        for (let i = 0; i < 90; i++) {
            game.advance(1);
            heights.push(cigaretteAt(game.world).y);
        }

        const lowest = heights.findIndex((y) => y > 276);
        expect(Math.min(...heights.slice(lowest))).toBeLessThan(277);
        expect(Math.min(...heights.slice(lowest))).toBeGreaterThan(255);
        expectOn(game.world, 280);
    });

    it('stays on a thin text however fast it comes down', () => {
        for (const speed of [9, 14, 22, 30]) {
            const game = page([block({ height: 16, width: 500 })]);
            letGoAt(game, { x: 500, y: 60 }, { x: 0, y: speed });
            game.advance(200);

            expectOn(game.world, 292);
        }
    });

    it('is slowed by nothing but what is right under it', () => {
        const game = page([block()]);
        letGoAt(game, { x: 700, y: 200 }, { x: 0, y: 20 });
        game.advance(1);
        const { y } = cigaretteAt(game.world);
        game.advance(1);

        expect(cigaretteAt(game.world).y - y).toBeGreaterThan(15);
    });

    it('is still caught when the hand opens a little under the edge, and not lower', () => {
        const high = page([block()]);
        letGoAt(high, { x: 500, y: 286 });
        high.advance(120);
        expectOn(high.world, 280);

        const low = page([block()]);
        letGoAt(low, { x: 500, y: 294 });
        low.advance(200);
        expectOnFloor(low.world);
    });

    it('let go over a text, falls in front of it to the next edge below', () => {
        const game = page([
            block({ height: 80 }),
            spec(1, 500, 400, { width: 60 }),
        ]);

        letGoAt(game, { x: 500, y: 300 });
        game.advance(1);
        const { x } = cigaretteAt(game.world);
        game.advance(200);

        expect(cigaretteAt(game.world).x).toBeCloseTo(x, 0);
        expectOn(game.world, 380);
    });

    it('passes in front of one it meets from the side or from under', () => {
        const side = page([block({ height: 80 })]);
        letGoAt(side, { x: 420, y: 300 }, { x: 12, y: 0 });
        side.advance(8);
        expect(cigaretteAt(side.world).x).toBeGreaterThan(470);

        const under = page([block()]);
        letGoAt(under, { x: 500, y: 380 }, { x: 0, y: -14 });
        under.advance(20);
        expect(cigaretteAt(under.world).y).toBeLessThan(270);
        // What goes up through it comes down on it.
        under.advance(200);
        expectOn(under.world, 280);
    });

    it('lies across the edge between two letters', () => {
        const game = page([
            block({ width: 60, x: 470 }),
            spec(1, 530, 300, { width: 60 }),
        ]);
        letGoAt(game, { x: 500, y: 250 });
        game.advance(120);

        expectOn(game.world, 280);
        expect(cigaretteAt(game.world).x).toBeCloseTo(500, 0);
    });

    it('falls off the end of one', () => {
        const game = page([block()]);
        letGoAt(game, { x: 552, y: 270 });
        game.advance(200);

        expectOnFloor(game.world);
    });
});

describe('the shape it lies on', () => {
    it('is the drawn text, not the box around it', () => {
        const game = page([block({ ink: { top: -6, bottom: 10 } })]);
        letGoAt(game, { x: 500, y: 270 });
        game.advance(120);

        expectOn(game.world, 294);
    });

    it('turns with the piece: upside down, the bottom of the text is on top', () => {
        const game = page([block({ ink: { top: -6, bottom: 10 } })]);
        const { world, advance } = game;
        loosen(world, 0);
        lay(world, 0, { x: 500, y: 680 }, Math.PI);
        advance(60);
        letGoAt(game, { x: 500, y: 630 });
        advance(120);

        expectOn(world, positionOf(world, 0).y - 10);
    });

    it('is a disc for a round piece: steady at the top, but it rolls off the side', () => {
        const traits = traitsOf('block', { shape: 'round' });
        const photo = block({ traits, width: 124, height: 124, y: 300 });
        const top = page([photo]);
        letGoAt(top, { x: 500, y: 225 });
        top.advance(120);
        expectOn(top.world, 239);
        expect(top.world.resting).toBe(true);

        const side = page([photo]);
        letGoAt(side, { x: 552, y: 225 });
        side.advance(240);
        expectOnFloor(side.world);
    });
});

describe('it weighs nothing', () => {
    it('neither frees a pinned piece, nor nudges it, nor says it was hit', () => {
        const game = page([block()]);
        letGoAt(game, { x: 500, y: 30 }, { x: 0, y: 30 });
        game.advance(200);

        expectOn(game.world, 280);
        for (const name of [
            'item.freed',
            'item.bumped',
            'item.hit',
            'monkey.hit',
        ] as const) {
            expect(game.events(name)).toEqual([]);
        }
    });

    it('does not move a loose one at all', () => {
        const letter = block({
            width: 30,
            traits: traitsOf('letter', {}),
        });
        const game = page([letter]);
        const { world, advance } = game;
        loosen(world, 0);
        advance(200);
        const before = place(world, 0);
        letGoAt(game, { x: 500, y: 500 }, { x: 0, y: 30 });
        advance(200);

        expectOn(world, 660);
        expect(place(world, 0).dx).toBeCloseTo(before.dx, 6);
        expect(place(world, 0).dy).toBeCloseTo(before.dy, 6);
        expect(place(world, 0).angle).toBeCloseTo(before.angle, 6);
    });
});

describe('when what holds it goes', () => {
    const onIt = (specs = [block()]): MonkeyHarness => {
        const game = page(specs);
        letGoAt(game, { x: 500, y: 250 });
        game.advance(120);
        expectOn(game.world, 280);
        return game;
    };

    it('falls once a piece is freed and falls away', () => {
        const { world, advance } = onIt();
        loosen(world, 0, { x: 14, y: 6 });
        advance(200);

        expect(cigaretteAt(world).y).toBeGreaterThan(640);
    });

    it('rides on the one the visitor slides gently', () => {
        const { world, advance } = onIt();
        world.grab(0, { x: 500, y: 300 });
        for (let i = 1; i <= 100; i++) {
            world.drag({ x: 500 + i, y: 300 });
            advance(1);
        }
        advance(30);

        expect(cigaretteAt(world).x).toBeGreaterThan(560);
        expect(cigaretteAt(world).y).toBeLessThan(positionOf(world, 0).y - 15);
    });

    it('falls from the one the monkey takes, or sends home', () => {
        const { world, advance } = onIt();
        loosen(world, 0);
        world.take(0);
        advance(120);

        expectOnFloor(world);
    });

    it('falls in front of a piece that comes home where it lies, then lies on the next edge', () => {
        const game = page([
            block({ height: 60 }),
            spec(1, 500, 349, { height: 40 }),
        ]);
        const { world, advance } = game;
        loosen(world, 0);
        lay(world, 0, { x: 800, y: 680 });
        letGoAt(game, { x: 500, y: 310 });
        advance(120);
        // On the lower one, whose top is a hair above the bottom of the other.
        expectOn(world, 329);

        world.restore(0);
        advance(5);
        // It lies in the overlap of the two: neither holds it.
        advance(200);
        expectOnFloor(world);
    });

    it('is pushed through no side of the page by one planted over it', () => {
        const { world, advance } = onIt([block({ x: 30 }), spec(1, 500, 300)]);
        letGoAt({ world, advance } as MonkeyHarness, { x: 4, y: 250 });
        advance(60);
        loosen(world, 1);
        world.take(1);
        world.plant(1, -1);
        advance(240);

        expect(cigaretteAt(world).x).toBeGreaterThan(0);
        expect(cigaretteAt(world).y).toBeLessThan(700);
    });
});

describe('what never holds it', () => {
    it('is any piece while the visitor has it: it passes in front of the loose ones too', () => {
        const game = page([block()]);
        const { world, advance } = game;
        loosen(world, 0);
        advance(200);
        world.grab(CIGARETTE, cigaretteAt(world));
        for (let i = 0; i < 90; i++) {
            world.drag({ x: 500, y: 680 });
            advance(1);
        }

        expect(cigaretteAt(world).y).toBeCloseTo(680, 0);
        expect(cigaretteAt(world).x).toBeCloseTo(500, 0);
    });

    it('is any piece in zero gravity: it floats up in front of them', () => {
        const game = page([block()]);
        const { world, advance } = game;
        world.setZeroGravity(true);
        advance(4000);

        expect(cigaretteAt(world).y).toBeLessThan(10);
        expect(world.resting).toBe(true);
    });

    it('is a piece that falls on it: it stays on the floor behind', () => {
        const game = page([block()]);
        const { world, advance } = game;
        letGoAt(game, { x: 500, y: 690 });
        advance(60);
        loosen(world, 0);
        advance(200);

        expectOnFloor(world);
        expect(positionOf(world, 0).y).toBeCloseTo(680, 0);
        expect(world.resting).toBe(true);
    });

    it('is a piece that turns over with it', () => {
        const game = page([block()]);
        const { world, advance } = game;
        loosen(world, 0);
        lay(world, 0, { x: 500, y: 640 });
        letGoAt(game, { x: 500, y: 590 });
        advance(60);
        world.take(0);
        world.carry(0, { x: 500, y: 640 }, Math.PI / 2);
        world.letGo(0);
        advance(240);

        expect(cigaretteAt(world).y).toBeGreaterThan(640);
        expect(world.resting).toBe(true);
    });
});

describe('how high it lies', () => {
    const on = (specs: PieceSpec[], x = 500): boolean => {
        const game = page(specs);
        letGoAt(game, { x, y: (specs[0]?.y ?? 0) - 60 });
        game.advance(120);
        return game.world.quarry.isOutOfReach;
    };

    it('is out of his reach where nothing leads to it', () => {
        expect(on([block({ y: 610 })])).toBe(false);
        expect(on([block({ y: 150 })])).toBe(true);
    });

    it('is within it when his arm gets there', () => {
        expect(on([block({ y: 625 })])).toBe(false);
    });

    it('is within it on a tall piece that lies on the floor: he throws that home', () => {
        const game = page([block({ height: 200, y: 200 })]);
        loosen(game.world, 0);
        game.advance(200);
        letGoAt(game, { x: 500, y: 450 });
        game.advance(120);

        expectOn(game.world, 500);
        expect(game.world.quarry.isOutOfReach).toBe(false);
    });

    it('is within it while he is up there beside it: the 8 s start once he has left', () => {
        const game = page([block()]);
        letGoAt(game, { x: 500, y: 250 });
        game.advance(60 * 7);
        put(game.monkey, { x: 530, y: 240 });
        game.advance(60 * 9);
        expect(game.world.quarry.isOutOfReach).toBe(false);
        expect(game.events('cig.withheld')).toEqual([]);

        put(game.monkey, { x: 900, y: 665 });
        game.advance(60 * 7);
        expect(game.world.quarry.isOutOfReach).toBe(true);
        expect(game.events('cig.withheld')).toEqual([]);
        game.advance(60 * 2);
        expect(game.events('cig.withheld')).toHaveLength(1);
    });

    it('brings super-monkey after 8 s of it', () => {
        const game = page([block()]);
        letGoAt(game, { x: 500, y: 250 });
        game.advance(60 * 7);
        expect(game.events('cig.withheld')).toEqual([]);
        game.advance(60 * 2);

        expect(game.events('cig.withheld')).toHaveLength(1);
    });
});

describe('the ledges themselves', () => {
    const alone = Engine.create();
    const space = alone.world;
    const body = Bodies.rectangle(500, 300, 100, 40);
    const piece = { id: 0, body, taken: false } as Piece;
    const cigarette = Bodies.rectangle(500, 100, 12, 3);
    function* exposed(): Generator<Piece> {
        yield piece;
    }

    it('are in the page only while the cigarette can lie on them', () => {
        const ledges = new Ledges(alone, {
            specs: [block()],
            pieces: { exposed },
            scale: 1,
        });

        ledges.follow(cigarette);
        ledges.follow(cigarette);
        expect(space.bodies).toHaveLength(1);
        expect(space.bodies[0]?.position).toEqual(body.position);
        expect(space.bodies[0]?.isStatic).toBe(true);

        ledges.follow(undefined);
        expect(space.bodies).toEqual([]);
    });

    it('go as fast as the piece, and at rest when they come', () => {
        const ledges = new Ledges(alone, {
            specs: [block()],
            pieces: { exposed },
            scale: 1,
        });
        ledges.follow(cigarette);
        const [ledge] = space.bodies;
        expect(ledge?.velocity).toEqual({ x: 0, y: 0 });
        expect(ledge?.angularVelocity).toBe(0);

        Body.setPosition(body, { x: 503, y: 298 });
        Body.setAngle(body, 0.1);
        ledges.follow(cigarette);

        expect(ledge?.velocity.x).toBeCloseTo(3);
        expect(ledge?.velocity.y).toBeCloseTo(-2);
        expect(ledge?.angularVelocity).toBeCloseTo(0.1);
        expect(ledge?.angle).toBeCloseTo(0.1);
        ledges.follow(undefined);
    });
});

// The engine's contacts are told by hand here, to set each of their numbers.
describe('a contact', () => {
    // The ledge of a piece, 100 by 40 px at (500, 300): its top is at 280. `lower` is another under it.
    const contact = (
        pieces = [block()],
        taken = false,
        scale = 1,
    ): {
        ledges: Ledges;
        cigarette: Body;
        meet: (
            pair?: { depth?: number; up?: number; swapped?: boolean },
            which?: number,
        ) => Pair;
        tell: (
            name: 'collisionStart' | 'collisionActive',
            pairs: Pair[],
        ) => void;
        follow: () => void;
    } => {
        const engine = Engine.create();
        const all = pieces.map(
            ({ id, x, y, width, height }) =>
                ({
                    id,
                    taken,
                    body: Bodies.rectangle(x, y, width, height),
                }) as Piece,
        );
        const ledges = new Ledges(engine, {
            specs: pieces,
            pieces: {
                *exposed(): Generator<Piece> {
                    yield* all;
                },
            },
            scale,
        });
        const cigarette = Bodies.rectangle(500, 279, 12, 3);
        ledges.follow(cigarette);
        return {
            ledges,
            cigarette,
            meet: (
                { depth = 1, up = 1, swapped = false } = {},
                which = 0,
            ): Pair => {
                const ledge = engine.world.bodies[which];
                return {
                    bodyA: swapped ? cigarette : ledge,
                    bodyB: swapped ? ledge : cigarette,
                    isSensor: false,
                    collision: {
                        depth,
                        normal: { x: 0, y: swapped ? -up : up },
                    },
                } as unknown as Pair;
            },
            tell: (name, pairs): void => {
                Events.trigger(engine, name, { pairs });
            },
            follow: (): void => {
                ledges.follow(cigarette);
            },
        };
    };

    it.each([false, true])(
        'holds it from under, whichever of the two comes first (%s)',
        (swapped) => {
            const { ledges, meet, tell } = contact();
            const pair = meet({ swapped });
            tell('collisionStart', [pair]);

            expect(pair.isSensor).toBe(false);
            expect(ledges.holder?.id).toBe(0);
        },
    );

    it.each([
        { up: 0.7, swapped: false, front: false },
        { up: 0.69, swapped: false, front: true },
        { up: 0.7, swapped: true, front: false },
        { up: 0.69, swapped: true, front: true },
        { up: 0, swapped: false, front: true },
        { up: -1, swapped: false, front: true },
        { up: -1, swapped: true, front: true },
    ])(
        'is passed in front of ($front) when it pushes up by $up (swapped: $swapped)',
        ({ up, swapped, front }) => {
            const { ledges, meet, tell } = contact();
            const pair = meet({ up, swapped });
            tell('collisionStart', [pair]);

            expect(pair.isSensor).toBe(front);
            expect(ledges.holder === undefined).toBe(front);
        },
    );

    it('is too deep over 10 px as it starts, and at no depth once it lasts', () => {
        const { meet, tell } = contact();
        const sensor = (
            name: Parameters<typeof tell>[0],
            depth: number,
        ): boolean => {
            const pair = meet({ depth });
            tell(name, [pair]);
            return pair.isSensor;
        };

        expect(sensor('collisionStart', 10)).toBe(false);
        expect(sensor('collisionStart', 10.1)).toBe(true);
        expect(sensor('collisionActive', 30)).toBe(false);
    });

    // The one it passes in front of goes from 510 to 610: its ends are 5 px from its middle, or 10 of a big one.
    it.each([
        { x: 500, held: true },
        { x: 513, held: true },
        { x: 530, held: false },
        { x: 607, held: true },
        { x: 517, scale: 2, held: true },
        { x: 530, scale: 2, held: false },
        { x: 603, scale: 2, held: true },
    ])(
        'holds it ($held) at $x, unless it is all in front of another',
        ({ x, held, scale }) => {
            const { cigarette, ledges, meet, tell } = contact(
                [block(), spec(1, 560, 300)],
                false,
                scale,
            );
            Body.setPosition(cigarette, { x, y: 281 });
            const pair = meet({}, 0);
            tell('collisionStart', [pair, meet({ up: 0 }, 1)]);

            expect(pair.isSensor).toBe(!held);
            expect(ledges.holder?.id).toBe(held ? 0 : undefined);
        },
    );

    it('is made with none of the pieces the monkey has', () => {
        const { meet } = contact([block()], true);

        expect((meet() as { bodyA?: Body }).bodyA).toBeUndefined();
    });

    // How it turns, or goes down, in the step after it touched a ledge, or nothing.
    const after = (
        { angle = 0, spin = 0, speed = 0 },
        touches = true,
    ): { spin: number; speed: number } => {
        const { cigarette, meet, tell, follow } = contact();
        Body.setAngle(cigarette, angle);
        Body.setVelocity(cigarette, { x: 0, y: speed });
        if (touches) {
            tell('collisionStart', [meet()]);
        }
        Body.setVelocity(cigarette, { x: 0, y: 0 });
        Body.setAngularVelocity(cigarette, spin);
        follow();
        return {
            spin: cigarette.angularVelocity,
            speed: cigarette.velocity.y,
        };
    };

    it('slows its spin to 0.15 a step, which the air doesn’t', () => {
        expect(after({ spin: 0.4 }).spin).toBeCloseTo(0.15);
        expect(after({ spin: -0.4 }).spin).toBeCloseTo(-0.15);
        expect(after({ spin: 0.1 }).spin).toBeCloseTo(0.1);
        expect(after({ spin: 0.4 }, false).spin).toBeCloseTo(0.4);
    });

    it('tips it over when it stands on its end, the way it turns already', () => {
        const up = Math.PI / 2;
        expect(after({ angle: up }).spin).toBeCloseTo(0.05);
        expect(after({ angle: up, spin: -0.04 }).spin).toBeCloseTo(-0.05);
        expect(after({ angle: up, spin: -0.06 }).spin).toBeCloseTo(-0.06);
        expect(after({ angle: up, spin: 0.1 }).spin).toBeCloseTo(0.1);
        expect(after({ angle: up, spin: 0.4 }).spin).toBeCloseTo(0.15);
        expect(after({ angle: 1.1 }).spin).toBe(0);
        expect(after({ angle: Math.asin(0.9) }).spin).toBe(0);
        expect(after({ angle: 1.2 }).spin).toBeCloseTo(0.05);
    });

    it('sends it back up with 0.35 of its speed, 8 at most, once it came down faster than 4', () => {
        expect(after({ speed: 4 }).speed).toBeCloseTo(0);
        expect(after({ speed: 5 }).speed).toBeCloseTo(-1.75);
        expect(after({ speed: 20 }).speed).toBeCloseTo(-2.8);
    });

    it('is slowed to 8 px a step before an edge this step would reach, and only then', () => {
        const falling = (
            x: number,
            y: number,
            vx: number,
            vy: number,
        ): number => {
            const { cigarette, follow } = contact();
            Body.setPosition(cigarette, { x, y });
            Body.setVelocity(cigarette, { x: vx, y: vy });
            follow();
            return cigarette.velocity.y;
        };

        expect(falling(500, 270, 0, 20)).toBeCloseTo(8);
        expect(falling(500, 270, 0, 12)).toBeCloseTo(8);
        expect(falling(500, 280, 0, 20)).toBeCloseTo(8);
        // Slow, it isn't sped up.
        expect(falling(500, 276, 0, 5)).toBeCloseTo(5);
        // Not there yet, beside it, over its text, or thrown into it from beside.
        expect(falling(500, 250, 0, 20)).toBeCloseTo(20);
        expect(falling(600, 270, 0, 20)).toBeCloseTo(20);
        expect(falling(500, 285, 0, 20)).toBeCloseTo(20);
        expect(falling(440, 270, 25, 20)).toBeCloseTo(8);
    });
});

// The cigarette and one piece, fixed and leaning, in an engine of their own.
describe('a leaning piece', () => {
    // 300 by 40 px at (500, 300): it is let go right over it, `along` px from its middle.
    const letGoOn = (
        degrees: number,
        along: number,
    ): { cigarette: Body; ledges: Ledges; over: () => number } => {
        const engine = Engine.create();
        const angle = (degrees * Math.PI) / 180;
        const body = Bodies.rectangle(500, 300, 300, 40, {
            isStatic: true,
            angle,
        });
        const ledges = new Ledges(engine, {
            specs: [block({ width: 300 })],
            pieces: {
                *exposed(): Generator<Piece> {
                    yield { id: 0, taken: false, body } as Piece;
                },
            },
            scale: 1,
        });
        const cigarette = cigaretteBody(
            {
                x: 500 + along * Math.cos(angle),
                y: 300 + along * Math.sin(angle) - 20 / Math.cos(angle) - 10,
            },
            1,
        );
        Composite.add(engine.world, cigarette);
        for (let i = 0; i < 240; i++) {
            ledges.follow(cigarette);
            Engine.update(engine, 1000 / 60);
        }
        // How far it is from the line through the middle of the piece.
        const over = (): number =>
            Math.cos(angle) * (300 - cigarette.position.y) +
            Math.sin(angle) * (cigarette.position.x - 500);
        return { cigarette, ledges, over };
    };

    it.each([10, 15, -15])(
        'holds it at both ends, at %d degrees',
        (degrees) => {
            for (const along of [-130, -60, 0, 60, 130]) {
                const { ledges, over } = letGoOn(degrees, along);

                expect(ledges.holder?.id).toBe(0);
                expect(over()).toBeGreaterThan(20);
                expect(over()).toBeLessThan(23);
            }
        },
    );

    it('lets it slide down a steep one, still on it, and off its low end', () => {
        const high = letGoOn(30, -130);
        // It landed at 387.
        expect(high.cigarette.position.x).toBeGreaterThan(405);
        expect(high.over()).toBeCloseTo(22, 0);

        const low = letGoOn(30, 130);
        expect(low.ledges.holder).toBeUndefined();
    });

    it('holds nothing from 45 degrees on', () => {
        const { ledges, cigarette } = letGoOn(50, 0);

        expect(ledges.holder).toBeUndefined();
        expect(cigarette.position.y).toBeGreaterThan(500);
    });
});

describe('the seam between a tall letter and a small one', () => {
    it('holds it, wherever the hand opens near it', () => {
        // Letters of a phone, 6 px apart in height, that meet at x = 500.
        const letters = [
            spec(0, 484, 300, {
                width: 32,
                height: 36,
                ink: { top: -18, bottom: 18 },
            }),
            spec(1, 514, 300, {
                width: 28,
                height: 36,
                ink: { top: -12, bottom: 18 },
            }),
        ];
        for (let x = 494; x <= 506; x++) {
            const game = page(letters);
            letGoAt(game, { x, y: 275 });
            game.advance(200);

            expect(cigaretteAt(game.world).y).toBeLessThan(290);
        }
    });
});
