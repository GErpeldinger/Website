import { describe, expect, it } from 'vitest';
import type { Outcome } from '../../../../assets/game/ports/motor';
import { setup, type Harness } from './motor_fixture';

describe('losing the cigarette', () => {
    const lying = (harness: Harness): { x: number; y: number } | undefined =>
        harness.world.cigarette();

    it('drops it in front of him, answers at once, and the world says so', () => {
        const harness = setup();
        harness.frame(5);

        const lose = harness.ask({ type: 'lose', cause: 'sneeze' });

        expect(lose.outcomes).toEqual(['done']);
        expect(lying(harness)?.x).toBeGreaterThan(harness.monkey.position.x);
        expect(harness.heard('cig.lost')).toEqual([
            { cause: 'sneeze', at: expect.anything() as unknown },
        ]);
    });

    it('drops it behind him when he faces left', () => {
        const harness = setup();
        harness.ask({ type: 'face', direction: 'left' });

        harness.ask({ type: 'lose', cause: 'hit' });

        expect(lying(harness)?.x).toBeLessThan(harness.monkey.position.x);
    });

    it('fails when he has none lit', () => {
        const harness = setup();
        harness.ask({ type: 'lose', cause: 'hit' });

        const again = harness.ask({ type: 'lose', cause: 'hit' });

        expect(again.outcomes).toEqual(['failed']);
        expect(harness.heard('cig.lost')).toHaveLength(1);
    });

    it('is also a reflex’s to ask: it answers on the overlay and leaves the body’s request alone', () => {
        const harness = setup();
        harness.ask({ type: 'go', to: { x: 800 } });

        const lose = harness.ask({ type: 'lose', cause: 'hit' }, 'overlay');

        expect(lose.outcomes).toEqual(['done']);
        expect(lying(harness)).toBeDefined();
        expect(harness.motor.busy).toBe(true);
        expect(harness.monkey.destination).toBe(800);
    });

    it('fails on the overlay when he has none lit', () => {
        const harness = setup();
        harness.ask({ type: 'lose', cause: 'hit' }, 'overlay');

        const again = harness.ask({ type: 'lose', cause: 'hit' }, 'overlay');

        expect(again.outcomes).toEqual(['failed']);
    });

    it('answers before the fall is heard, so a request made on hearing it is not cut', () => {
        const harness = setup();
        const order: string[] = [];
        harness.events.on('cig.lost', () => {
            order.push('heard');
            harness.ask({ type: 'go', to: { x: 800 } });
        });

        harness.motor.perform(
            { type: 'lose', cause: 'hit' },
            () => {
                order.push('answered');
            },
            'body',
        );

        expect(order).toEqual(['answered', 'heard']);
        expect(harness.motor.busy).toBe(true);
    });

    it('shows the cigarette gone from his mouth while it lies, and back once picked up', () => {
        const harness = setup();
        harness.frame();
        expect(harness.last().cigarette).toBe('lit');

        harness.ask({ type: 'lose', cause: 'hit' });
        harness.frame();
        expect(harness.last().cigarette).toBe('lost');

        harness.ask({ type: 'pickup' });
        harness.frame();
        expect(harness.last().cigarette).toBe('unlit');

        harness.ask({ type: 'relight' });
        harness.frame();
        expect(harness.last().cigarette).toBe('lit');
    });
});

describe('finding the cigarette again', () => {
    it('picks it up from the floor: it is in his mouth, not lit', () => {
        const harness = setup();
        harness.ask({ type: 'lose', cause: 'hit' });

        const pickup = harness.ask({ type: 'pickup' });

        expect(pickup.outcomes).toEqual(['done']);
        expect(harness.heard('cig.discarded')).toEqual([]);
        expect(harness.world.cigaretteState).toBe('unlit');
        expect(harness.world.cigarette()).toBeUndefined();
    });

    it('fails to pick up or give up on one that is not on the floor', () => {
        const harness = setup();

        expect(harness.ask({ type: 'pickup' }).outcomes).toEqual(['failed']);
        expect(harness.ask({ type: 'discard' }).outcomes).toEqual(['failed']);
    });

    it('has nothing to light while it is off him', () => {
        const harness = setup();
        harness.ask({ type: 'lose', cause: 'hit' });

        const light = { type: 'pose', pose: 'light', ms: 1900 } as const;
        expect(harness.ask(light).outcomes).toEqual(['failed']);
        expect(harness.last().pose).toBe('stand');
        // Any other pose is his to take, and that one once he has it back.
        const gaze = harness.ask({ type: 'pose', pose: 'gaze', ms: 900 });
        expect(gaze.outcomes).toEqual([]);
        harness.ask({ type: 'pickup' });
        expect(harness.ask(light).outcomes).toEqual([]);
        expect(harness.last().pose).toBe('light');
    });

    it('gives up on it, which the world hears with the place it lay', () => {
        const harness = setup();
        harness.ask({ type: 'lose', cause: 'hit' });

        const discard = harness.ask({ type: 'discard' });

        expect(discard.outcomes).toEqual(['done']);
        expect(harness.world.cigaretteState).toBe('unlit');
        expect(harness.heard('cig.discarded')).toHaveLength(1);
    });

    it('lights it again, once', () => {
        const harness = setup();
        harness.ask({ type: 'lose', cause: 'hit' });
        harness.ask({ type: 'pickup' });

        expect(harness.ask({ type: 'relight' }).outcomes).toEqual(['done']);
        expect(harness.world.cigaretteState).toBe('lit');
        expect(harness.ask({ type: 'relight' }).outcomes).toEqual(['failed']);
    });

    it('carries out what is asked on hearing it lit, and answers each request once', () => {
        const harness = setup();
        harness.ask({ type: 'lose', cause: 'hit' });
        harness.ask({ type: 'pickup' });
        let walk: { outcomes: Outcome[] } | undefined;
        harness.events.on('cig.lit', () => {
            walk = harness.ask({ type: 'go', to: { x: 600 } });
        });

        const relight = harness.ask({ type: 'relight' });
        // The walk took its place before it was answered.
        expect(relight.outcomes).toEqual(['failed']);
        expect(harness.motor.busy).toBe(true);
        harness.until(() => walk?.outcomes.length === 1);

        expect(walk?.outcomes).toEqual(['done']);
        expect(relight.outcomes).toEqual(['failed']);
        expect(Math.abs(harness.monkey.position.x - 600)).toBeLessThan(11);
    });
});
