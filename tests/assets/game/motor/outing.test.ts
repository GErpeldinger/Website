import { describe, expect, it } from 'vitest';
import { MONKEY } from '../../../../assets/game/physics/world';
import type { MonkeyRequest } from '../../../../assets/game/ports/monkey';
import type { Scenery, Spot } from '../../../../assets/game/ports/scenery';
import { loosen, setup, spec, type Harness, TWICE } from './motor_fixture';

// A bench up to the right: 300 px of the road to walk from x = 500, where he gets half as big. Its
// seat is further to the left.
const benchAt = (shift = 0): Scenery => ({
    names: ['bench'],
    scale: 1,
    place: (name, height) =>
        name === 'bench' && height === 70
            ? {
                  length: 300,
                  at: (part) => ({
                      x: 500 + shift + 100 * part,
                      y: 700 - 100 * part,
                      size: 1 - part / 2,
                      z: 200 * part,
                  }),
                  rest: { x: 560 + shift, y: 580, size: 0.4, z: 240 },
                  pose: 'sit',
              }
            : undefined,
    hiddenAt: () => [],
});

interface Garden extends Harness {
    // What the background shows from now on.
    show: (next: Scenery | undefined) => void;
}

const garden = (options: Parameters<typeof setup>[0] = {}): Garden => {
    let scenery: Scenery | undefined = benchAt();
    return Object.assign(
        setup({ monkeyAt: 500, ...options, scenery: () => scenery }),
        {
            show: (next: Scenery | undefined): void => {
                scenery = next;
            },
        },
    );
};

it('goes to a place of a picture in his own px, twice as far on the page', () => {
    const { monkey, motor, carryOut, ask, until } = setup({
        monkeyAt: 700,
        bounds: TWICE,
        scenery: () => ({ ...benchAt(), scale: 2 }),
    });
    ask({ type: 'visit', place: 'bench' });
    until(() => motor.away);
    // Within 20 px of where the way leaves the road.
    expect(monkey.position.x).toBeGreaterThan(979);
    expect(monkey.position.x).toBeLessThan(1001);
    carryOut({ type: 'visit', place: 'bench' });
    expect(monkey.soles.x).toBeCloseTo(1120);
    expect(monkey.drawn).toBeCloseTo(0.8);
});

const VISIT: MonkeyRequest = { type: 'visit', place: 'bench' };

// He is on his way there, and has walked `frames` of it.
const onTheWay = (frames = 20): Garden => {
    const harness = garden();
    harness.ask(VISIT);
    harness.until(() => harness.motor.away);
    harness.frame(frames);
    return harness;
};

const seated = (): Garden => {
    const harness = garden();
    expect(harness.carryOut(VISIT)).toEqual(['done']);
    return harness;
};

// How many frames until `done`.
const frames = (harness: Harness, done: () => boolean): number => {
    let count = 0;
    harness.until(() => {
        count++;
        return done();
    });
    return count - 1;
};

describe('going to a place of the background', () => {
    it('is walking to where the way leaves the road, then along it, getting smaller', () => {
        const harness = garden({ monkeyAt: 300 });
        const { motor, monkey, last } = harness;
        const { outcomes } = harness.ask(VISIT);
        harness.frame(10);
        expect(motor.away).toBe(false);
        expect(last()).toMatchObject({ gait: 'walk', behind: false });
        expect(monkey.position.y).toBeCloseTo(665, 0);

        harness.until(() => motor.away);
        expect(motor.seated).toBe(false);
        expect(monkey.position.x).toBeGreaterThan(485);
        expect(monkey.position.x).toBeLessThan(515);
        harness.frame(29);

        // 30 frames of 5 px, half of the 300.
        expect(last()).toMatchObject({
            pose: 'stand',
            gait: 'walk',
            facing: 'right',
            behind: true,
        });
        expect(monkey.position.x).toBeCloseTo(550);
        expect(monkey.position.y).toBeCloseTo(650 - 35 * 0.75);
        expect(monkey.size).toBeCloseTo(0.75);
        expect(outcomes).toEqual([]);
    });

    it('leaves the road from where he stands, and is on the way soon after', () => {
        const harness = garden({ monkeyAt: 508 });
        harness.ask(VISIT);
        harness.until(() => harness.motor.away);
        const first = harness.monkey.position.x;
        expect(first).toBeCloseTo(508 + 100 / 60 - 8 / 9, 0);

        harness.frame(8);

        // 9 frames in: 15% of the way.
        expect(harness.monkey.position.x).toBeCloseTo(515);
    });

    it('ends seated, facing us, still', () => {
        const { motor, monkey, last } = seated();

        expect(last()).toMatchObject({
            pose: 'sit',
            gait: undefined,
            behind: true,
        });
        expect(motor.away).toBe(true);
        expect(motor.seated).toBe(true);
        expect(motor.busy).toBe(false);
        // His soles hang under the seat, as far as he is small.
        expect(monkey.position.x).toBeCloseTo(560);
        expect(monkey.position.y).toBeCloseTo(580 + (17 - 35) * 0.4);
        expect(monkey.size).toBeCloseTo(0.4);
    });

    it('hops onto the seat, and is on it in a quarter of a second', () => {
        const harness = garden();
        harness.ask(VISIT);
        harness.until(() => harness.last().pose === 'sit');
        const spent = frames(harness, () => !harness.motor.busy);
        // 260 ms.
        expect(spent).toBe(16);

        const again = garden();
        again.ask(VISIT);
        again.until(() => again.last().pose === 'sit');
        again.frame(7);
        // Half of the way up to it, and over it.
        const size = 0.45;
        const lift = 14 - 8.5;
        expect(again.monkey.position.x).toBeCloseTo(580, -0.5);
        expect(again.monkey.position.y).toBeCloseTo(
            590 - (35 + lift) * size,
            0,
        );
    });

    it('faces right on a way that goes straight ahead', () => {
        const harness = garden();
        const bench = benchAt().place('bench', 70);
        harness.show({
            names: ['bench'],
            scale: 1,
            place: () =>
                bench && {
                    ...bench,
                    at: (): Spot => ({ x: 500, y: 700, size: 1, z: 0 }),
                },
            hiddenAt: () => [],
        });
        harness.ask({ type: 'face', direction: 'left' });
        harness.ask(VISIT);
        harness.until(() => harness.motor.away);

        expect(harness.last().facing).toBe('right');
    });

    it('can be done at a run', () => {
        const harness = garden();
        harness.ask({ ...VISIT, pace: 'run' });
        harness.until(() => harness.motor.away);
        expect(harness.last().gait).toBe('run');
        harness.frame(9);

        expect(harness.monkey.position.x).toBeCloseTo(550);
    });

    it('fails where there is no such place, before he leaves the road', () => {
        const harness = garden();

        expect(harness.carryOut({ type: 'visit', place: 'moon' })).toEqual([
            'failed',
        ]);
        expect(harness.motor.away).toBe(false);
        expect(setup().carryOut(VISIT)).toEqual(['failed']);
    });

    it('fails when the background goes while he walks to it', () => {
        const harness = garden({ monkeyAt: 300 });
        const { outcomes } = harness.ask(VISIT);
        harness.frame(5);
        harness.show(undefined);
        harness.frame(5);

        expect(outcomes).toEqual(['failed']);
        expect(harness.monkey.heading).toBe(0);
    });

    it('fails when nothing weighs anything: he would float away', () => {
        const harness = garden();
        harness.world.setZeroGravity(true);

        expect(harness.carryOut(VISIT)).toEqual(['failed']);
        expect(harness.motor.away).toBe(false);
    });

    it('fails when he cannot get to the road’s end of the way', () => {
        const wall = spec(1, 500, 560, { width: 40, height: 280 });
        const harness = garden({ monkeyAt: 300, specs: [wall] });
        harness.show(benchAt(300));

        expect(harness.carryOut(VISIT)).toEqual(['failed']);
        expect(harness.motor.away).toBe(false);
    });

    it('may go on while a bomb burns: he gets further from it', () => {
        const harness = garden();
        harness.ask(VISIT);
        harness.until(() => harness.motor.away);
        harness.world.placeBomb({ x: 900, y: 600 });
        harness.frame(75);

        expect(harness.last().pose).toBe('sit');
        expect(harness.world.bombs()).toHaveLength(1);
    });

    it('goes on from where he is when he is sent there again', () => {
        const harness = onTheWay();
        const { x } = harness.monkey.position;
        harness.ask(VISIT);
        harness.frame();

        expect(harness.motor.away).toBe(true);
        expect(harness.monkey.position.x).toBeGreaterThan(x);
        expect(harness.monkey.position.x).toBeLessThan(x + 5);
        const there = seated();
        expect(there.carryOut(VISIT)).toEqual(['done']);
        expect(there.last().pose).toBe('sit');
    });

    it('comes back to the road first for another place', () => {
        const harness = seated();
        const bench = benchAt();
        harness.show({
            names: ['bench', 'step'],
            scale: 1,
            place: (name) =>
                name === 'step'
                    ? benchAt(-200).place('bench', 70)
                    : bench.place(name, 70),
            hiddenAt: () => [],
        });

        harness.ask({ type: 'visit', place: 'step' });
        harness.until(() => !harness.motor.away);
        expect(harness.monkey.position.x).toBeCloseTo(500, 0);
        harness.until(() => !harness.motor.busy);

        expect(harness.monkey.position.x).toBeCloseTo(360);
    });
});

describe('coming back', () => {
    it('is what a request that needs him on the road starts with, by the way he came', () => {
        const harness = seated();
        const { motor, monkey, last } = harness;
        const { outcomes } = harness.ask({ type: 'go', to: { x: 300 } });
        harness.frame(16);
        expect(last()).toMatchObject({
            pose: 'stand',
            gait: 'run',
            facing: 'left',
            behind: true,
        });
        harness.until(() => !motor.away);

        expect(monkey.away).toBe(false);
        expect(monkey.position.x).toBeCloseTo(500, 0);
        expect(monkey.size).toBe(1);
        harness.until(() => outcomes.length > 0);
        expect(outcomes).toEqual(['done']);
        expect(monkey.position.x).toBeLessThan(311);
        expect(last().behind).toBe(false);
    });

    it('is at the pace of the request, and at a run without one', () => {
        const back = (request: MonkeyRequest): number => {
            const harness = seated();
            harness.ask(request);
            return frames(harness, () => !harness.motor.away);
        };
        const run = back({ type: 'stand' });

        expect(back({ type: 'go', to: { x: 500 }, pace: 'run' })).toBe(run);
        expect(back({ type: 'go', to: { x: 500 }, pace: 'chase' })).toBe(run);
        // 60 frames of 5 px, or 20 of 15 px.
        expect(back({ type: 'go', to: { x: 500 }, pace: 'walk' })).toBe(
            run + 40,
        );
    });

    it.each<MonkeyRequest>([
        { type: 'face', direction: 'left' },
        { type: 'stop' },
        { type: 'pose', pose: 'smoke' },
        { type: 'mood', mood: 'scared' },
        { type: 'lose', cause: 'hit' },
        { type: 'relight' },
    ])('is not needed to $type', (request) => {
        const harness = seated();
        harness.ask(request);
        harness.frame(60);

        expect(harness.motor.away).toBe(true);
        expect(harness.last().pose).toBe('sit');
    });

    it('is not needed to come in by a side, which puts him on the page', () => {
        const harness = seated();
        harness.ask({ type: 'enter', from: 'left' });
        harness.frame(2);

        expect(harness.motor.away).toBe(false);
        expect(harness.monkey.position.x).toBeLessThan(100);
    });

    it('cuts what it leads to when something else is asked', () => {
        const harness = seated();
        const walk = harness.ask({ type: 'go', to: { x: 300 } });
        harness.until(() => !harness.motor.away);
        harness.frame(5);
        expect(harness.monkey.heading).toBe(-1);

        walk.task.cancel();

        expect(harness.monkey.heading).toBe(0);
    });

    it.each([
        ['on the way back', 25],
        ['as he gets up', 5],
    ])(
        'goes on by itself once nothing else is asked, cut %s',
        (_when, after) => {
            const harness = seated();
            const walk = harness.ask({ type: 'go', to: { x: 300 } });
            harness.frame(after);
            walk.task.cancel();
            // What he can do there holds him for as long as it lasts, and no longer.
            const mood = harness.ask({ type: 'mood', mood: 'cross', ms: 300 });
            harness.frame();
            const { x } = harness.monkey.position;
            harness.frame(10);
            expect(harness.monkey.position.x).toBe(x);
            expect(harness.last().gait).toBeUndefined();
            expect(harness.motor.busy).toBe(true);

            harness.until(() => !harness.motor.away, 90);

            expect(mood.outcomes).toEqual(['done']);
            expect(harness.motor.away).toBe(false);
            expect(harness.monkey.position.x).toBeCloseTo(500, 0);
            harness.until(() => !harness.motor.busy);
            expect(harness.monkey.size).toBe(1);
            expect(walk.outcomes).toEqual([]);
        },
    );

    it('is no rest any more, from the moment he gets up', () => {
        const harness = seated();
        harness.ask({ type: 'stand' });

        harness.frame(1);
        expect(harness.motor).toMatchObject({ away: true, seated: false });

        harness.until(() => !harness.motor.away);
        expect(harness.motor.seated).toBe(false);
    });

    it('is what he does when he is cut on his way there', () => {
        const harness = onTheWay();
        harness.ask({ type: 'stop' });
        expect(harness.motor.busy).toBe(true);
        harness.until(() => !harness.motor.busy);

        expect(harness.motor.away).toBe(false);
        expect(harness.monkey.position.x).toBeCloseTo(500, 0);
    });

    it('waits in the garden while a bomb burns, then goes on', () => {
        const harness = seated();
        harness.ask({ type: 'go', to: { x: 300 } });
        harness.frame(25);
        harness.world.placeBomb({ x: 480, y: 600 });
        harness.frame();
        const { x } = harness.monkey.position;
        harness.frame(60);
        expect(harness.monkey.position.x).toBe(x);
        expect(harness.last()).toMatchObject({ gait: undefined, behind: true });

        harness.until(() => harness.world.bombs().length === 0);
        expect(harness.motor.away).toBe(true);
        harness.until(() => !harness.motor.busy);
        expect(harness.heard('monkey.blasted')).toEqual([]);
        expect(harness.monkey.position.x).toBeLessThan(311);
    });

    it('waits for the bomb at the very end of the way too', () => {
        const harness = seated();
        harness.ask({ type: 'go', to: { x: 300 } });
        harness.until(() => harness.monkey.size === 1);
        expect(harness.motor.away).toBe(true);
        harness.world.placeBomb({ x: 480, y: 600 });
        harness.frame(30);

        expect(harness.motor.away).toBe(true);
    });

    it('is not waiting for a bomb once he is taken from there', () => {
        const harness = seated();
        const { outcomes } = harness.ask({ type: 'go', to: { x: 560 } });
        harness.world.placeBomb({ x: 900, y: 600 });
        harness.frame(20);
        harness.monkey.comeForward();
        harness.until(() => outcomes.length > 0, 60);

        expect(outcomes).toEqual(['done']);
        expect(harness.world.bombs()).toHaveLength(1);
    });

    it('takes a pace the director left empty for none', () => {
        const none = { pace: null } as unknown as object;
        const harness = garden();
        expect(harness.carryOut({ ...VISIT, ...none })).toEqual(['done']);
        const walk: MonkeyRequest = { type: 'go', to: { x: 300 }, ...none };

        expect(harness.carryOut(walk)).toEqual(['done']);
        expect(harness.monkey.position.x).toBeLessThan(311);
    });

    it('gives the answer of what it leads to, whatever its kind', () => {
        const harness = seated();

        expect(harness.carryOut({ type: 'carry', piece: 9 })).toEqual([
            'failed',
        ]);
        expect(harness.motor.away).toBe(false);
    });
});

describe('what is in front of him there', () => {
    // A box in front of what is 50 px behind the road or farther, across these px of the page.
    const boxAt = (left: number, right: number): Scenery => ({
        ...benchAt(),
        hiddenAt: (z) =>
            z >= 50
                ? [
                      [
                          { x: left, y: 0 },
                          { x: right, y: 0 },
                          { x: right, y: 800 },
                          { x: left, y: 800 },
                      ],
                  ]
                : [],
    });

    it('is cut out of him, from his middle and in his own px', () => {
        const harness = seated();
        expect(harness.last().cut).toEqual([]);
        harness.show(boxAt(560, 580));
        harness.frame();
        const { x, y } = harness.monkey.position;
        const [left, right] = [(560 - x) / 0.4, (580 - x) / 0.4];
        const [top, bottom] = [-y / 0.4, (800 - y) / 0.4];
        const near = (at: number, down: number): object => ({
            x: expect.closeTo(at) as number,
            y: expect.closeTo(down) as number,
        });
        expect(harness.last().cut).toEqual([
            [
                near(left, top),
                near(right, top),
                near(right, bottom),
                near(left, bottom),
            ],
        ]);
    });

    it('is none on the road, nor nearer than it', () => {
        const harness = garden();
        harness.show(boxAt(0, 999));
        harness.frame();
        expect(harness.last().cut).toBeUndefined();
        harness.ask(VISIT);
        harness.until(() => harness.motor.away);
        expect(harness.last().cut).toEqual([]);
        harness.until(() => harness.last().pose === 'sit');
        expect(harness.last().cut).toHaveLength(1);
    });

    it('does not keep him out of sight while a bomb burns', () => {
        const harness = seated();
        harness.show(boxAt(530, 999));
        harness.ask({ type: 'go', to: { x: 300 } });
        harness.world.placeBomb({ x: 900, y: 600 });
        harness.frame(60);
        // He came back up to where a side of him shows, and waits there.
        const { x } = harness.monkey.position;
        expect(harness.motor.away).toBe(true);
        expect(x).toBeLessThan(530 + 20);
        expect(x).toBeGreaterThan(530);
        harness.frame(10);
        expect(harness.monkey.position.x).toBe(x);
        expect(harness.world.bombs()).toHaveLength(1);
    });
});

describe('while he is there', () => {
    it('follows the picture as it moves', () => {
        const harness = seated();
        harness.show(benchAt(-80));
        harness.frame();

        expect(harness.monkey.position.x).toBeCloseTo(480);
        expect(harness.last().pose).toBe('sit');
    });

    it('stays there when the page is measured again', () => {
        const harness = seated();
        const before = harness.monkey.position;
        harness.rebuild();
        expect(harness.monkey.away).toBe(false);
        harness.frame();

        expect(harness.motor.away).toBe(true);
        expect(harness.monkey.away).toBe(true);
        expect(harness.monkey.position).toEqual(before);
        // The new body is his from now on: taken, he is out of there.
        harness.monkey.comeForward();
        harness.frame();
        expect(harness.motor.away).toBe(false);
    });

    it.each([
        ['seated', seated],
        ['on the way', onTheWay],
    ])('is taken by the hand, %s, and falls to the road', (_where, there) => {
        const harness = there();
        harness.world.grab(MONKEY, harness.monkey.position);
        harness.motor.perform(
            { type: 'mood', mood: 'cross', ms: 100 },
            () => undefined,
            'overlay',
        );
        expect(harness.last()).toMatchObject({ behind: false, held: true });
        expect(harness.last().pose).not.toBe('sit');
        harness.frame();
        expect(harness.motor.away).toBe(false);

        harness.world.release({ x: 0, y: 0 });
        harness.frame(90);
        expect(harness.monkey.position.y).toBeCloseTo(665, 0);
        expect(harness.monkey.size).toBe(1);
        expect(harness.last().pose).toBe('stand');
    });

    it('fails to get there when he is taken on the way', () => {
        const harness = garden();
        const { outcomes } = harness.ask(VISIT);
        harness.until(() => harness.motor.away);
        harness.monkey.comeForward();
        harness.frame();

        expect(outcomes).toEqual(['failed']);
    });

    it('falls from where he was when the picture goes', () => {
        const harness = seated();
        harness.show(undefined);
        harness.frame();
        expect(harness.motor.away).toBe(false);
        expect(harness.monkey.away).toBe(false);
        expect(harness.last()).toMatchObject({ pose: 'stand', behind: false });
        expect(harness.monkey.position.x).toBeCloseTo(560);

        harness.frame(90);
        expect(harness.monkey.position.y).toBeCloseTo(665, 0);
    });

    it('comes out in front of a piece that lies where the way ends, and moves it not', () => {
        const harness = garden({ specs: [spec(1, 760, 680)] });
        harness.carryOut(VISIT);
        loosen(harness.world, 1);
        harness.world.take(1);
        harness.world.carry(1, { x: 500, y: 680 });
        harness.world.letGo(1);
        harness.frame(30);
        const before = harness.at(1);

        harness.carryOut({ type: 'go', to: { x: 300 } });

        expect(harness.monkey.position.x).toBeLessThan(311);
        expect(harness.at(1).x).toBeCloseTo(before.x, 0);
    });
});

describe('a place that is no roof', () => {
    it('is told apart from one, and he comes back from it to go anywhere', () => {
        const harness = seated();
        expect(harness.motor.onRoof).toBe(false);
        harness.carryOut({ type: 'go', to: { rest: 'near' } });
        expect(harness.motor.away).toBe(false);
    });
});
