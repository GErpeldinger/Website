import { describe, expect, it } from 'vitest';
import type { Behaviour } from '../../../../assets/game/brain/behaviour';
import { behaviour, setup, type Setup, type Walk } from './brain_fixture';

describe('what it checks at construction', () => {
    const build =
        (...behaviours: Behaviour<Walk>[]): (() => Setup) =>
        () =>
            setup(behaviours);

    it('accepts no behaviours', () => {
        expect(build()).not.toThrow();
    });

    it('refuses a behaviour of another actor', () => {
        expect(build(behaviour('x', { actor: 'drone' }))).toThrow(
            'The behaviour "x" belongs to the drone, not to the monkey',
        );
    });

    it('refuses two behaviours with one id', () => {
        expect(build(behaviour('x'), behaviour('x'))).toThrow(
            'Two behaviours are called "x"',
        );
    });

    it.each([
        [{ priority: Number.NaN }, 'priority of "x" must be a number, got NaN'],
        [
            { priority: Infinity },
            'priority of "x" must be a number, got Infinity',
        ],
        [{ weight: 0 }, 'weight of "x" must be above 0, got 0'],
        [{ weight: Infinity }, 'weight of "x" must be above 0, got Infinity'],
        [{ cooldown: -1 }, 'cooldown of "x" must be at least 0, got -1'],
        [
            { cooldown: Number.NaN },
            'cooldown of "x" must be at least 0, got NaN',
        ],
    ])('refuses %o, a number out of its range', (numbers, message) => {
        expect(build(behaviour('x', numbers))).toThrow(`The ${message}.`);
    });

    it('accepts a zero cooldown and a negative priority', () => {
        expect(
            build(behaviour('x', { cooldown: 0, priority: -3, weight: 0.5 })),
        ).not.toThrow();
    });
});
