import { describe, expect, it } from 'vitest';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import type { MonkeyRequest } from '../../../../assets/game/ports/monkey';
import type { Outcome } from '../../../../assets/game/ports/motor';
import { carrying, pieces, setup } from './motor_fixture';

describe('passing through the loose pieces', () => {
    const LOOSE = 8;
    const solid = (monkey: MonkeyBody): boolean =>
        ((monkey.body.collisionFilter.mask ?? 0) & LOOSE) === LOOSE;

    it('does so while a carry walks, and no longer once it is done', () => {
        const harness = setup({ specs: pieces, loose: [1] });
        expect(solid(harness.monkey)).toBe(true);

        const carry = harness.ask({ type: 'carry', piece: 1 });
        harness.frame(5);
        expect(solid(harness.monkey)).toBe(false);
        harness.until(() => carry.outcomes.length > 0);

        expect(carry.outcomes).toEqual(['done']);
        harness.frame(2);
        expect(solid(harness.monkey)).toBe(true);
    });

    it('does so while a place walks, and no longer once it is done', () => {
        const harness = carrying();

        const place = harness.ask({ type: 'place', piece: 1 });
        harness.frame(5);
        expect(solid(harness.monkey)).toBe(false);
        harness.until(() => place.outcomes.length > 0);

        expect(place.outcomes).toEqual(['done']);
        harness.frame(2);
        expect(solid(harness.monkey)).toBe(true);
    });

    it.each<MonkeyRequest>([
        { type: 'strain', piece: 1, lifts: 1, angle: 0.1, ms: 300 },
        { type: 'drag', piece: 1 },
    ])('does so on the way to a $type, and stops dead if cut', (request) => {
        const harness = setup({ specs: pieces, loose: [1] });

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

    it('does so on a walk told to, and no longer once it is done', () => {
        const harness = setup({ specs: pieces });

        const walk = harness.ask({ type: 'walk', x: 400, through: true });
        harness.frame(5);
        expect(solid(harness.monkey)).toBe(false);
        harness.until(() => walk.outcomes.length > 0);

        expect(walk.outcomes).toEqual(['done']);
        harness.frame(2);
        expect(solid(harness.monkey)).toBe(true);
    });

    it('is given back when the request is cut short', () => {
        const harness = setup({ specs: pieces, loose: [1] });
        const carry = harness.ask({ type: 'carry', piece: 1 });
        harness.frame(5);

        carry.task.cancel();
        harness.frame(2);

        expect(solid(harness.monkey)).toBe(true);
    });

    it('is given back when another request replaces it', () => {
        const harness = setup({ specs: pieces, loose: [1] });
        harness.ask({ type: 'carry', piece: 1 });
        harness.frame(5);

        harness.ask({ type: 'walk', x: 100 });
        harness.frame(2);

        expect(solid(harness.monkey)).toBe(true);
    });

    it('is given back when the request fails', () => {
        const harness = setup({ specs: pieces, loose: [1] });
        const carry = harness.ask({ type: 'carry', piece: 1 });
        harness.frame(5);

        harness.world.restore(1);
        harness.frame(2);

        expect(carry.outcomes).toEqual(['failed']);
        expect(solid(harness.monkey)).toBe(true);
    });

    it('leaves the new body alone when the page is measured again on the way', () => {
        const harness = setup({ specs: pieces, loose: [1] });
        const carry = harness.ask({ type: 'carry', piece: 1 });
        harness.frame(5);

        harness.rebuild();
        harness.frame(2);

        expect(carry.outcomes).toEqual(['failed']);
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
