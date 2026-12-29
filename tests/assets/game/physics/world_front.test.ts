import { Body } from 'matter-js';
import { describe, expect, it } from 'vitest';
import { traitsOf } from '../../../../assets/game/physics/kinds';
import { MONKEY } from '../../../../assets/game/physics/world';
import type { PieceSpec } from '../../../../assets/game/physics/bodies';
import {
    loosen,
    positionOf,
    put,
    spec,
    withMonkey,
    type MonkeyHarness,
} from './world_fixture';

// The page as it is laid out at 1280 px: a line over the name, the name, a line under it, a link.
const GREETING = 0;
const LETTERS = [1, 2, 3, 4];
const ROLE = 5;
const LINK = 6;
const PHOTO = 7;
const CARRIED = 8;
const FLOOR = 708;
const HALF = 35;
const TOPS = { greeting: 77, name: 150, role: 362, link: 422 };

const onThePage = (more: PieceSpec[] = []): MonkeyHarness =>
    withMonkey({
        bounds: { width: 1280, floor: FLOOR },
        monkeyAt: 300,
        specs: [
            spec(GREETING, 141, 98, { width: 182, height: 42 }),
            ...LETTERS.map((id) =>
                spec(id, 20 + id * 60, 195, {
                    kind: 'letter',
                    traits: traitsOf('letter', {}),
                    width: 58,
                    height: 90,
                }),
            ),
            spec(ROLE, 208, 384, { width: 316, height: 44 }),
            spec(PHOTO, 700, 300, {
                traits: traitsOf('block', { shape: 'round' }),
                width: 124,
                height: 124,
            }),
            spec(LINK, 101, 444, {
                kind: 'link',
                traits: traitsOf('link', {}),
                width: 102,
                height: 44,
            }),
            ...more,
        ],
    });

// The visitor carries him there, slowly: his soles at `soles`.
const carry = (harness: MonkeyHarness, x: number, soles: number): void => {
    const { world, monkey, advance } = harness;
    const from = monkey.position;
    world.grab(MONKEY, from);
    for (let step = 1; step <= 90; step++) {
        world.drag({
            x: from.x + ((x - from.x) * step) / 90,
            y: from.y + ((soles - HALF - from.y) * step) / 90,
        });
        advance(1);
    }
};

// ... and lets go.
const putDown = (harness: MonkeyHarness, x: number, soles: number): void => {
    carry(harness, x, soles);
    harness.advance(20);
    harness.world.release({ x: 0, y: 0 });
};

const solesOf = ({ monkey }: MonkeyHarness): number => monkey.soles.y;

describe('put down in front of the page', () => {
    it.each([1, 20, 40, 52])(
        'lands on the first edge under him, %i px down, in front of what is over it',
        (over) => {
            const harness = onThePage();
            putDown(harness, 140, TOPS.name - over);
            harness.advance(120);

            expect(solesOf(harness)).toBeCloseTo(TOPS.name, 0);
            expect(harness.monkey.grounded).toBe(true);
            expect(harness.world.seats).not.toEqual([]);
            expect(harness.events('item.freed')).toEqual([]);
        },
    );

    it.each([5, 10, 18])(
        'takes the edge that is %i px over his soles',
        (under) => {
            const harness = onThePage();
            putDown(harness, 140, TOPS.name + under);
            harness.advance(120);

            expect(solesOf(harness)).toBeCloseTo(TOPS.name, 0);
        },
    );

    it.each([-12, -6, 10, 19])(
        'takes it too when his hands hold the one over it, %i px over the edge',
        (over) => {
            const harness = onThePage();
            const { world, monkey, events, advance } = harness;
            carry(harness, 140, TOPS.name + 40);
            advance(70);
            // Up again, slowly, until they close on the greeting.
            for (let y = 155; y > TOPS.name - HALF - over; y--) {
                world.drag({ x: 140, y });
                advance(4);
            }
            advance(30);
            expect(world.hang).toBe('hanging');
            expect(monkey.soles.y).toBeCloseTo(TOPS.name - over, -1);
            world.release({ x: 0, y: 0 });
            advance(5);
            expect(world.hang).toBe('done');
            advance(120);

            expect(solesOf(harness)).toBeCloseTo(TOPS.name, 0);
            expect(events('item.freed')).toEqual([]);
        },
    );

    it.each([5, 0, -5, -10])(
        'stands on it with a piece in his hands, %i px over it',
        (over) => {
            const harness = onThePage([spec(CARRIED, 900, 600)]);
            const { world, advance } = harness;
            loosen(world, CARRIED);
            advance(90);
            world.take(CARRIED);
            carry(harness, 140, TOPS.name - over);
            advance(20);
            world.carry(CARRIED, { x: 140, y: 50 });
            world.release({ x: 0, y: 0 });
            advance(120);

            expect(solesOf(harness)).toBeCloseTo(TOPS.name, 0);
        },
    );

    it.each([-50, -40, 0, 30, 40, 50])(
        'stands on the photo too, %i px off its middle',
        (off) => {
            for (const under of [-3, 3, 9]) {
                const harness = onThePage();
                putDown(harness, 700 + off, 238 + under);
                harness.advance(150);

                expect(solesOf(harness)).toBeCloseTo(238, 0);
            }
        },
    );

    it('does the same taken from the background', () => {
        for (const over of [20, 5, -5]) {
            const harness = onThePage();
            harness.monkey.recede({ x: 300, y: 600 }, 0.4);
            harness.advance(5);
            putDown(harness, 140, TOPS.name - over);
            harness.advance(150);

            expect(solesOf(harness)).toBeCloseTo(TOPS.name, 0);
        }
    });

    it.each([10, 22, 30, 50])(
        'lands on his feet though he turned in the hand, %i px over the edge',
        (over) => {
            for (const spin of [-0.08, 0.08]) {
                const harness = onThePage();
                carry(harness, 140, TOPS.name - over);
                harness.advance(20);
                Body.setAngularVelocity(harness.monkey.body, spin);
                harness.world.release({ x: 0, y: 0 });
                for (let step = 0; step < 150; step++) {
                    harness.advance(1);
                    expect(Math.abs(harness.monkey.angle)).toBeLessThan(0.2);
                }

                expect(solesOf(harness)).toBeCloseTo(TOPS.name, 0);
                expect(harness.monkey.position.x).toBeCloseTo(140, -1);
            }
        },
    );

    it('goes past the one he is in front of, and lands on the next', () => {
        const harness = onThePage();
        putDown(harness, 140, TOPS.name + 40);
        harness.advance(120);

        expect(solesOf(harness)).toBeCloseTo(TOPS.role, 0);
    });

    it('stays there, still, until something calls him, and the page rests', () => {
        const harness = onThePage();
        putDown(harness, 101, TOPS.link - 35);
        harness.advance(600);

        expect(solesOf(harness)).toBeCloseTo(TOPS.link, 0);
        expect(harness.world.resting).toBe(true);
    });

    it('finds solid again what he has parted from', () => {
        const harness = onThePage();
        const { monkey, advance } = harness;
        putDown(harness, 140, TOPS.name - 20);
        advance(60);

        put(monkey, { x: 141, y: 20 });
        advance(60);

        expect(solesOf(harness)).toBeCloseTo(TOPS.greeting, 0);
    });
});

describe('walking up on the page', () => {
    it('passes in front of what is in his way, and stays on what bears him', () => {
        const harness = onThePage();
        const { monkey, advance } = harness;
        // On the end of the name, out from under the greeting.
        put(monkey, { x: 262, y: TOPS.name - HALF });
        advance(10);
        monkey.goTo(80, 3);
        for (let step = 0; step < 58; step++) {
            advance(1);
            expect(solesOf(harness)).toBeCloseTo(TOPS.name, 0);
        }

        expect(monkey.position.x).toBeLessThan(100);
        expect(harness.events('item.freed')).toEqual([]);
    });
});

describe('going down from the page', () => {
    it.each(['stepDown', 'hangFor'] as const)(
        'goes from edge to edge (%s)',
        (way) => {
            const harness = onThePage();
            const { world, monkey, advance } = harness;
            putDown(harness, 101, TOPS.name - 20);
            advance(60);
            const stops: number[] = [];
            for (let level = 0; level < 5 && !monkey.onFloor; level++) {
                if (way === 'hangFor' && world.edgeBelow) {
                    world.hangFor(100);
                } else {
                    world.stepDown();
                }
                advance(90);
                stops.push(Math.round(solesOf(harness)));
            }

            expect(stops).toEqual([TOPS.role, TOPS.link, FLOOR]);
            expect(harness.events('item.freed')).toEqual([]);
        },
    );

    it('lands on the next line though it is a little less than his height under his hands', () => {
        const harness = onThePage();
        const { world, monkey, advance } = harness;
        put(monkey, { x: 141, y: TOPS.greeting - HALF });
        advance(20);
        world.hangFor(100);
        advance(120);

        expect(world.hang).toBe('done');
        expect(solesOf(harness)).toBeCloseTo(TOPS.name, 0);
    });

    it('lands on the first line under him when a blast takes him from there, up over them all', () => {
        const harness = onThePage();
        const { world, monkey, advance } = harness;
        put(monkey, { x: 101, y: TOPS.role - HALF });
        advance(30);
        world.hangFor(2000);
        advance(20);
        monkey.struck();
        put(monkey, { x: 141, y: 20 }, { x: 0, y: -3 });
        advance(120);

        expect(solesOf(harness)).toBeCloseTo(TOPS.greeting, 0);
    });

    it.each([
        [5, 'on'],
        [11, 'on'],
        [16, 'past'],
    ])(
        'lets go of an edge by himself with his soles %i px under the next: he is %s it',
        (under, where) => {
            // By his hands, his soles are 79 px under what he holds.
            const top = 100 + 79 - under;
            const { world, monkey, advance } = withMonkey({
                bounds: { width: 1280, floor: FLOOR },
                specs: [
                    spec(1, 300, 110, { width: 200, height: 20 }),
                    spec(2, 300, top + 22, { width: 200, height: 44 }),
                ],
            });
            put(monkey, { x: 300, y: 100 - HALF });
            advance(20);
            world.hangFor(300);
            advance(180);

            expect(monkey.soles.y).toBeCloseTo(where === 'on' ? top : FLOOR, 0);
        },
    );

    it('is not put back on the line he leaves when his hands let go of the one over it', () => {
        const { world, monkey, advance } = onThePage();
        put(monkey, { x: 141, y: TOPS.name - HALF });
        advance(20);
        world.hangFor(100);
        let last = 0;
        for (let step = 0; step < 40; step++) {
            advance(1);
            // His swing takes him up by a hair.
            expect(monkey.soles.y).toBeGreaterThan(last - 1);
            last = monkey.soles.y;
        }
        expect(world.hang).toBe('done');
    });

    it.each([-10, -3, 0, 0.5, 2, 3, 4, 5, 8])(
        'stays on the name wherever he is put down along it, %f px over its top',
        (over) => {
            for (let x = 65; x <= 275; x += 7) {
                const harness = onThePage();
                const { monkey, advance } = harness;
                carry(harness, x, TOPS.name - over);
                // The hand has him lean, one time in two.
                Body.setAngle(monkey.body, (x % 2) * 0.6);
                advance(1);
                harness.world.release({ x: 0, y: 0 });
                advance(90);
                expect(monkey.soles.y, String(x)).toBeCloseTo(TOPS.name, -1);
            }
        },
    );

    it('does not roll off the name when he still turns in the hand', () => {
        for (const over of [0, 6]) {
            const harness = onThePage();
            const { monkey, advance } = harness;
            carry(harness, 160, TOPS.name - over);
            Body.setAngle(monkey.body, -1.2);
            Body.setAngularVelocity(monkey.body, -0.14);
            harness.world.release({ x: 0, y: 0 });
            advance(90);
            expect(monkey.soles.y).toBeCloseTo(TOPS.name, -1);
            expect(Math.abs(monkey.position.x - 160)).toBeLessThan(12);
        }
    });

    it('gives up on an edge he can hang from once he has landed', () => {
        const { world, monkey, advance } = onThePage();
        put(monkey, { x: 141, y: TOPS.name - HALF });
        advance(20);
        // At the end of the line, his hands pass no edge on the way.
        world.hangFor(100);
        advance(120);
        expect(['done', 'failed']).toContain(world.hang);
        expect(monkey.grounded).toBe(true);
        expect(monkey.leaving).toBe(false);
    });

    it('gets out by himself of where he can only jam, in front of what holds him', () => {
        const harness = onThePage();
        const { world, monkey, advance } = harness;
        const [, , third = 3] = LETTERS;
        const { x } = positionOf(world, third);
        loosen(world, third);
        world.take(third);
        put(monkey, { x, y: 170 });
        monkey.body.angle = 0;
        advance(150);

        expect(solesOf(harness)).toBeGreaterThanOrEqual(TOPS.role - 1);
        expect(monkey.grounded).toBe(true);
    });
});

describe('in front of it all', () => {
    // Thrown after one or the other, he must find the page solid.
    const thrownFrom = (before: (harness: MonkeyHarness) => void): number => {
        const harness = onThePage();
        const { world, monkey, advance } = harness;
        carry(harness, 101, TOPS.link + 44 + HALF);
        for (let step = 0; step < 90 && world.hang !== 'hanging'; step++) {
            advance(1);
        }
        expect(world.hang).toBe('hanging');
        before(harness);
        world.release({ x: 0, y: -14 });
        put(monkey, { x: 141, y: 20 });
        advance(60);
        return solesOf(harness);
    };

    it('is no longer once thrown on the step his hands close', () => {
        expect(thrownFrom(() => undefined)).toBeCloseTo(TOPS.greeting, 0);
    });

    it('is no longer once a blast has thrown him from the hand', () => {
        expect(
            thrownFrom(({ monkey, advance }) => {
                advance(2);
                monkey.struck();
                advance(1);
            }),
        ).toBeCloseTo(TOPS.greeting, 0);
    });
});

describe('the tops of the letters, a little uneven', () => {
    it.each([1, -1])('are walked over, never off them (going %i)', (way) => {
        const heights = [90, 91.4, 90.6, 97, 90];
        const harness = withMonkey({
            bounds: { width: 1280, floor: FLOOR },
            specs: heights.map((height, id) =>
                spec(id, 80 + id * 60, 240 - height / 2, {
                    kind: 'letter',
                    traits: traitsOf('letter', {}),
                    width: 58,
                    height,
                }),
            ),
        });
        const { monkey, events, advance } = harness;
        put(monkey, { x: way > 0 ? 80 : 320, y: 150 - HALF });
        advance(20);
        monkey.goTo(way > 0 ? 320 : 80, 3);
        let highest = Infinity;
        let lowest = 0;
        for (let step = 0; step < 76; step++) {
            advance(1);
            highest = Math.min(highest, solesOf(harness));
            lowest = Math.max(lowest, solesOf(harness));
        }

        expect(way * monkey.position.x).toBeGreaterThan(way > 0 ? 280 : -120);
        expect(highest).toBeGreaterThan(140);
        expect(lowest).toBeLessThan(152);
        expect(events('item.freed')).toEqual([]);
    });
});
