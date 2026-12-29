import { describe, expect, it, vi } from 'vitest';
import type { MonkeyRequest } from '../../../../assets/game/ports/monkey';
import type { Outcome } from '../../../../assets/game/ports/motor';
import {
    carrying,
    pieces,
    setup,
    solid,
    spec,
    underway,
    type Harness,
} from './motor_fixture';
import { ROOFS } from '../physics/roofs';

describe('passing through the loose pieces', () => {
    const oneLoose = (): Harness => setup({ specs: pieces, loose: [1] });
    // Its home is over his head: on the floor, it would close in on him.
    const carryingUp = (): Harness =>
        carrying({ specs: [spec(1, 600, 500), spec(2, 200, 300)] });

    it.each<[string, () => Harness, MonkeyRequest]>([
        ['a carry', oneLoose, { type: 'carry', piece: 1 }],
        ['a place', carryingUp, { type: 'place', piece: 1 }],
        [
            'a walk told to',
            oneLoose,
            { type: 'go', to: { x: 400 }, through: true },
        ],
    ])(
        'does so while %s walks, and no longer once it is done',
        (_what, scene, request) => {
            const harness = scene();
            harness.frame();
            expect(solid(harness.monkey)).toBe(true);

            const { outcomes } = harness.ask(request);
            harness.frame(5);
            expect(solid(harness.monkey)).toBe(false);
            harness.until(() => outcomes.length > 0);

            expect(outcomes).toEqual(['done']);
            harness.frame(2);
            expect(solid(harness.monkey)).toBe(true);
        },
    );

    it.each<MonkeyRequest>([
        { type: 'strain', piece: 1, lifts: 1, angle: 0.1, ms: 300 },
        { type: 'drag', piece: 1 },
    ])('does so on the way to a $type, and stops dead if cut', (request) => {
        const harness = oneLoose();

        const { task } = harness.ask(request);
        harness.frame(5);
        expect(solid(harness.monkey)).toBe(false);
        expect(harness.monkey.destination).toBeDefined();
        task.cancel();
        harness.frame(2);

        expect(harness.monkey.destination).toBeUndefined();
        expect(solid(harness.monkey)).toBe(true);
    });

    it('keeps every collision on a plain walk', () => {
        const harness = setup({ specs: pieces });

        harness.ask({ type: 'go', to: { x: 600 } });
        harness.frame(5);

        expect(solid(harness.monkey)).toBe(true);
    });

    // He is on his way to piece 1.
    const carryStarted = (): ReturnType<typeof underway> =>
        underway(oneLoose(), { type: 'carry', piece: 1 }, 5);

    it('is given back when the request is cut short', () => {
        const { harness, task } = carryStarted();

        task.cancel();
        harness.frame(2);

        expect(solid(harness.monkey)).toBe(true);
    });

    it('is given back when another request replaces it', () => {
        const { harness } = carryStarted();

        harness.ask({ type: 'go', to: { x: 100 } });
        harness.frame(2);

        expect(solid(harness.monkey)).toBe(true);
    });

    it('is given back when the request fails', () => {
        const { harness, outcomes } = carryStarted();

        harness.world.restore(1);
        harness.frame(2);

        expect(outcomes).toEqual(['failed']);
        expect(solid(harness.monkey)).toBe(true);
    });

    it('leaves the new body alone when the page is measured again on the way', () => {
        const { harness, outcomes } = carryStarted();

        harness.rebuild();
        harness.frame(2);

        expect(outcomes).toEqual(['failed']);
        expect(solid(harness.monkey)).toBe(true);
    });
});

describe('a request nobody knows', () => {
    it('fails, since the director sends free JSON', () => {
        const { motor } = setup();
        const outcomes: Outcome[] = [];

        motor.perform(
            { type: 'dance' } as unknown as MonkeyRequest,
            (outcome) => outcomes.push(outcome),
            'body',
        );

        expect(outcomes).toEqual(['failed']);
    });
});

describe('going somewhere', () => {
    it.each([
        ['a place', { rest: 'near' }, 'rest'],
        ['a point', { rest: { x: 1, y: 2 } }, { rest: { x: 1, y: 2 } }],
    ] as const)('is to %s, as it is now', (_, to, goal) => {
        const { world, ask, frame } = setup();
        const way = vi.spyOn(world.climb, 'way');
        ask({ type: 'go', to });
        frame();
        expect(way.mock.calls[0]?.[0]).toEqual(goal);
    });

    it.each([
        [undefined, false],
        ['walk', false],
        ['run', true],
    ] as const)('is in a hurry or not: %s', (pace, hurries) => {
        const { world, ask, frame } = setup();
        const way = vi.spyOn(world.climb, 'way');
        ask({ type: 'go', to: { rest: 'near' }, ...(pace && { pace }) });
        frame();
        expect(way.mock.calls[0]?.[1]).toMatchObject({ hurries });
    });

    it('to his cigarette leaves him by his hands there, elsewhere it does not', () => {
        const settles = (to: 'cigarette' | { rest: 'near' }): boolean => {
            const { world, ask, frame } = setup();
            world.loseCigarette(1, 'hit');
            frame(200);
            vi.spyOn(world.climb, 'way').mockReturnValue({
                steps: [],
                seconds: 0,
            });
            const stop = vi.spyOn(world.climb, 'stop');
            const { outcomes } = ask({ type: 'go', to });
            frame();
            expect(outcomes).toEqual(['done']);
            return stop.mock.calls.length > 0;
        };
        expect(settles({ rest: 'near' })).toBe(true);
        expect(settles('cigarette')).toBe(false);
    });
});

describe('from a roof of the picture', () => {
    const onRoof = (): Harness => {
        const harness = setup({
            monkeyAt: 200,
            backdrop: () => ({ roofs: ROOFS, texts: [] }),
        });
        const { climb } = harness.world;
        const roof = climb.perches.find(({ far }) => far === true);
        expect(harness.motor.onRoof).toBe(false);
        expect(
            harness.carryOut(
                {
                    type: 'go',
                    to: { rest: { x: roof?.x ?? 0, y: roof?.y ?? 0 } },
                },
                3000,
            ),
        ).toEqual(['done']);
        expect(harness.motor.onRoof).toBe(true);
        return harness;
    };

    it('he goes on without coming back first, unless it is to the road', () => {
        const stays = onRoof();
        expect(
            stays.carryOut({ type: 'go', to: { rest: { x: 0, y: -900 } } }),
        ).toEqual(['failed']);
        expect(stays.motor.away).toBe(true);

        const comes = onRoof();
        expect(comes.carryOut({ type: 'go', to: { x: 300 } }, 3000)).toEqual([
            'done',
        ]);
        expect(comes.motor.away).toBe(false);
    });

    it('he comes back for anything else', () => {
        const harness = onRoof();
        harness.carryOut({ type: 'jump', vx: 0, vy: -5, reach: 10 }, 3000);
        expect(harness.motor.away).toBe(false);
    });
});
