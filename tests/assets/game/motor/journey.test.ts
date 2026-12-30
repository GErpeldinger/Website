import { describe, expect, it } from 'vitest';
import { MONKEY } from '../../../../assets/game/physics/hand';
import { homePage, type PageName } from '../physics/home_page';
import { loosen, put, setup, spec, type Harness } from './motor_fixture';

const PAGES: PageName[] = ['desktop', 'phone', 'small'];

const onPage = (name: PageName): Harness =>
    setup({ ...homePage(name), monkeyAt: 200 });

// He stands on the dot of an i as well as he can, and slides off it onto the letters beside.
const isOnDot = (name: PageName, { x, y }: { x: number; y: number }): boolean =>
    homePage(name).specs.some(
        (piece) =>
            piece.traits.round &&
            piece.x === x &&
            Math.abs(piece.y - piece.height / 2 - y) < 0.1,
    );
const SLIDE = 7;

// Two lines over one another: he stands on the upper one only.
const wall = [
    spec(1, 500, 520, { width: 200 }),
    spec(2, 500, 460, { width: 200 }),
];

// Climbing, and `frames` further once it is past what `when` says.
const midway = (
    when: (harness: Harness) => boolean,
): Harness & {
    outcomes: string[];
} => {
    const harness = setup({ specs: wall, monkeyAt: 480 });
    const { outcomes } = harness.ask({ type: 'go', to: { rest: 'near' } });
    harness.until(() => when(harness), 600);
    expect(outcomes).toEqual([]);
    return Object.assign(harness, { outcomes });
};

const isLeaping = ({ monkey, world }: Harness): boolean =>
    world.climb.state === 'climbing' &&
    world.holdAt === undefined &&
    monkey.position.y < 640;
const isHolding = ({ world }: Harness): boolean => world.holdAt !== undefined;

describe('a climb', () => {
    it.each(PAGES)(
        'ends on his feet on every place there is, and frees nothing (%s)',
        (name) => {
            const { perches } = onPage(name).world.climb;
            expect(perches.length).toBeGreaterThan(1);
            for (const to of perches) {
                const { world, monkey, carryOut, heard } = onPage(name);
                expect(
                    carryOut({ type: 'go', to: { rest: to } }, 3000),
                ).toEqual(['done']);
                expect(monkey.grounded).toBe(true);
                // On the roof he is smaller, about his middle.
                const soles = monkey.position.y + 35 * monkey.drawn;
                expect(soles).toBeCloseTo(to.y, -0.5);
                expect(Math.abs(monkey.position.x - to.x)).toBeLessThan(12);
                expect(heard('item.freed')).toEqual([]);
                expect(heard('monkey.hit')).toEqual([]);
                expect(
                    world.seats.length > 0 ||
                        to.far === true ||
                        isOnDot(name, to),
                ).toBe(true);
            }
        },
    );

    it.each(PAGES)(
        'goes from each place to the next without going down to the road (%s)',
        (name) => {
            const places = onPage(name).world.climb.perches.filter(
                ({ far }) => far !== true,
            );
            for (const [index, from] of places.entries()) {
                const to = places[(index + 1) % places.length];
                const { monkey, ask, frame, until, heard } = onPage(name);
                put(monkey, { x: from.x, y: from.y - 35 * monkey.scale });
                frame(30);
                const { outcomes } = ask({
                    type: 'go',
                    to: { rest: to ?? from },
                    pace: 'run',
                });
                const wasOnRoad: boolean[] = [];
                until(() => {
                    wasOnRoad.push(monkey.onFloor);
                    return outcomes.length > 0;
                }, 3000);
                expect(wasOnRoad).not.toContain(true);
                expect(outcomes).toEqual(['done']);
                const off = Math.abs(monkey.soles.y - (to ?? from).y);
                const byDot = [from, to ?? from].some((at) =>
                    isOnDot(name, at),
                );
                expect(off).toBeLessThan(byDot ? SLIDE : 1);
                expect(heard('item.freed')).toEqual([]);
                expect(heard('monkey.hit')).toEqual([]);
            }
        },
    );

    it('goes up by his hands, which stay on the edges, without a jump in his place', () => {
        const { ask, frame, monkey, last, world } = setup({
            specs: wall,
            monkeyAt: 480,
        });
        const { outcomes } = ask({ type: 'go', to: { rest: 'near' } });
        const poses = new Set<string>();
        let before = monkey.position;
        for (let i = 0; i < 900 && outcomes.length === 0; i++) {
            frame();
            const { x, y } = monkey.position;
            expect(Math.hypot(x - before.x, y - before.y)).toBeLessThan(17);
            before = { x, y };
            poses.add(last().pose);
            if (world.climb.shown && isHolding({ world } as Harness)) {
                const { hands } = world.climb.shown.posture;
                expect(Math.min(...hands.map((hand) => hand.y))).toBeLessThan(
                    520,
                );
            }
        }
        expect(outcomes).toEqual(['done']);
        expect(poses).toContain('climb');
        expect(poses).toContain('pullup');
        expect(last().limbs).toBeUndefined();
    });

    it('fails at once with nothing to climb', () => {
        expect(
            setup().carryOut({ type: 'go', to: { rest: 'near' } }, 1),
        ).toEqual(['failed']);
    });

    it('fails with his hands full', () => {
        const { carryOut } = setup({
            specs: [...wall, spec(3, 600, 680)],
            loose: [3],
            monkeyAt: 530,
        });
        expect(carryOut({ type: 'carry', piece: 3 })).toEqual(['done']);
        expect(carryOut({ type: 'go', to: { rest: 'near' } }, 1)).toEqual([
            'failed',
        ]);
    });

    it.each([
        ['in the middle of a leap', isLeaping],
        ['by his hands', isHolding],
    ])('leaves him to the visitor who takes him %s', (_, when) => {
        const harness = midway(when);
        harness.world.grab(MONKEY, harness.monkey.position);
        harness.frame(2);
        expect(harness.outcomes).toEqual(['failed']);
        expect(harness.world.climb.state).toBe('failed');
        expect(harness.last().limbs).toBeUndefined();
        harness.world.drag({ x: 200, y: 400 });
        harness.frame(60);
        harness.world.release({ x: 0, y: 0 });
        harness.until(() => harness.monkey.onFloor, 300);
        expect(harness.monkey.onFloor).toBe(true);
    });

    it.each([
        ['in the middle of a leap', isLeaping],
        ['by his hands', isHolding],
    ])('ends as gravity goes %s', (_, when) => {
        const harness = midway(when);
        harness.world.setZeroGravity(true);
        harness.frame(2);
        expect(harness.outcomes).toEqual(['failed']);
        expect(harness.monkey.hanging).toBe(false);
    });

    it('takes him down with the piece he holds', () => {
        const harness = midway(isHolding);
        for (const id of [1, 2]) {
            loosen(harness.world, id);
        }
        harness.until(
            () => harness.monkey.onFloor && harness.monkey.grounded,
            400,
        );
        expect(harness.outcomes).toEqual(['failed']);
        expect(harness.monkey.onFloor).toBe(true);
        expect(harness.monkey.hanging).toBe(false);
        harness.until(() => harness.world.resting, 600);
        expect(harness.world.resting).toBe(true);
    });

    it('is thrown by a blast', () => {
        const harness = midway(isLeaping);
        harness.world.placeBomb({ x: 440, y: 540 });
        harness.until(() => harness.outcomes.length > 0, 200);
        expect(harness.outcomes).toEqual(['failed']);
        expect(harness.monkey.hanging).toBe(false);
    });

    it.each([
        ['in the middle of a leap', isLeaping],
        ['by his hands', isHolding],
    ])('lets go when it is cut short %s', (_, when) => {
        const harness = setup({ specs: wall, monkeyAt: 480 });
        const { task } = harness.ask({ type: 'go', to: { rest: 'near' } });
        harness.until(() => when(harness), 600);
        task.cancel();
        expect(harness.monkey.hanging).toBe(false);
        expect(harness.last().limbs).toBeUndefined();
        harness.until(
            () => harness.monkey.onFloor && harness.monkey.grounded,
            200,
        );
        expect(harness.monkey.onFloor).toBe(true);
    });

    it('goes on from the edge the visitor let go of him at', () => {
        const harness = setup({ specs: wall, monkeyAt: 480 });
        const { world, monkey, frame } = harness;
        put(monkey, { x: 500, y: 580 });
        world.grab(MONKEY, { x: 500, y: 580 });
        for (let y = 580; y > 540; y -= 2) {
            world.drag({ x: 500, y });
            frame();
        }
        frame(20);
        expect(monkey.hanging).toBe(true);
        world.release({ x: 0, y: 0 });
        expect(monkey.hanging).toBe(true);
        expect(
            harness.carryOut({ type: 'go', to: { rest: 'near' } }, 900),
        ).toEqual(['done']);
        expect(monkey.soles.y).toBeCloseTo(440, 0);
    });
});

describe('the way down', () => {
    it.each(PAGES)(
        'is by his hands, or a hop, at a calm pace, from every place there is (%s)',
        (name) => {
            for (const to of onPage(name).world.climb.perches) {
                const harness = onPage(name);
                const { monkey, carryOut, heard, shown } = harness;
                expect(
                    carryOut({ type: 'go', to: { rest: to } }, 3000),
                ).toEqual(['done']);
                expect(carryOut({ type: 'go', to: { x: to.x } }, 3000)).toEqual(
                    ['done'],
                );
                expect(monkey.onFloor).toBe(true);
                // From the bonnet of the car, a hop will do.
                expect(
                    to.far === true ||
                        to.y > 670 ||
                        shown.some(({ pose }) => pose === 'pullup'),
                ).toBe(true);
                expect(heard('monkey.hit'), JSON.stringify(to)).toEqual([]);
                expect(heard('item.freed')).toEqual([]);
            }
        },
    );

    it('is a hang and a drop in a hurry', () => {
        const harness = setup({ specs: [spec(1, 500, 300)] });
        put(harness.monkey, { x: 500, y: 244 });
        harness.frame(20);
        expect(
            harness.carryOut({ type: 'go', to: { x: 500 }, pace: 'run' }),
        ).toEqual(['done']);
        expect(harness.shown.some(({ pose }) => pose === 'hang')).toBe(true);
        expect(harness.shown.some(({ pose }) => pose === 'pullup')).toBe(false);
    });
});
