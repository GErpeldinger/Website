import { describe, expect, it } from 'vitest';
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

describe('passing through the loose pieces', () => {
    const oneLoose = (): Harness => setup({ specs: pieces, loose: [1] });
    // Its home is over his head: on the floor, it would close in on him.
    const carryingUp = (): Harness =>
        carrying({ specs: [spec(1, 600, 500), spec(2, 200, 300)] });

    it.each<[string, () => Harness, MonkeyRequest]>([
        ['a carry', oneLoose, { type: 'carry', piece: 1 }],
        ['a place', carryingUp, { type: 'place', piece: 1 }],
        ['a walk told to', oneLoose, { type: 'walk', x: 400, through: true }],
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

        harness.ask({ type: 'walk', x: 600 });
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

        harness.ask({ type: 'walk', x: 100 });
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
