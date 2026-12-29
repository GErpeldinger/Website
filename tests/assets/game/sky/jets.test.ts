import { describe, expect, it, vi, type Mock } from 'vitest';
import type { PlanesOptions } from '../../../../assets/game/sky/crossing';
import {
    jetPass,
    placeOf,
    type Pass,
    type Turn,
} from '../../../../assets/game/sky/flight';
import { jets } from '../../../../assets/game/sky/jets';
import { pass } from '../clock/pass';
import { openSky, sky, startOf, starts, type Sky } from './sky_fixture';

// With no chance in it: the first after 3 minutes, and the next 5 minutes after it.
const FIRST = 180_000;

interface Setup extends Omit<Sky, 'planes'> {
    passing: Mock;
    stop: () => void;
    planes: () => HTMLElement[];
}

const setup = (over?: Partial<PlanesOptions>, isDay = true): Setup => {
    const opened = openSky(over);
    return {
        ...opened,
        passing: opened.heard('jet.passing'),
        stop: jets({ ...opened.options, isDay: () => isDay }),
        planes: () => opened.planes('jet'),
    };
};

// The first pass of a page's seed that has as many jets.
const passOf = (count: number): Pass & Turn => {
    for (let turn = 0; ; turn++) {
        const found = jetPass(sky, { seed: 0, turn });
        if (found.jets.length === count) {
            return { ...found, seed: 0, turn };
        }
    }
};

describe('a pair of jets', () => {
    const {
        jets: [leader, second],
        over,
        seed,
        turn,
    } = passOf(2);
    const fly = (): Setup => {
        const flying = setup();
        flying.events.emit('plane.wished', { kind: 'jet', seed, turn });
        return flying;
    };

    it('comes together, the second a moment later', () => {
        const { planes } = fly();

        expect(starts(planes())).toEqual([
            startOf(leader),
            second && startOf(second),
        ]);
        expect(planes().map(({ style }) => style.animationDelay)).toEqual([
            '0ms',
            '130ms',
        ]);
        expect(planes()[0]?.querySelector('svg .airframe')).not.toBeNull();
    });

    it('is told of once, as the first is over the page, and there', () => {
        const { clock, passing } = fly();

        pass(clock, Math.floor(leader.ms * over));
        expect(passing).not.toHaveBeenCalled();
        pass(clock, 1);
        expect(passing).toHaveBeenCalledExactlyOnceWith(
            { at: placeOf(leader, over) },
            'game',
        );
        pass(clock, 5000);
        expect(passing).toHaveBeenCalledTimes(1);
    });

    it('leaves nothing behind, each gone at the end of its way', () => {
        const { clock, planes } = fly();

        pass(clock, leader.ms - 1);
        expect(planes()).toHaveLength(2);
        pass(clock, 1);
        expect(planes()).toHaveLength(1);
        pass(clock, 129);
        expect(planes()).toHaveLength(1);
        pass(clock, 1);
        expect(planes()).toHaveLength(0);
    });

    it('gives way to the next, and no longer tells', () => {
        const { events, clock, passing, planes } = fly();
        const { turn: alone } = passOf(1);

        events.emit('plane.wished', { kind: 'jet', seed, turn: alone });

        expect(planes()).toHaveLength(1);
        pass(clock, 5000);
        expect(passing).toHaveBeenCalledTimes(1);
    });
});

describe('when they fly', () => {
    it('is not in the first minutes, and then rarely', () => {
        const { clock, planes } = setup();

        pass(clock, FIRST - 1);
        expect(planes()).toHaveLength(0);
        pass(clock, 1);
        expect(planes().length).toBeGreaterThan(0);
        pass(clock, 5000);
        expect(planes()).toHaveLength(0);
        expect(clock.next()).toBe(FIRST + 300_000);
    });

    it('is by day only', () => {
        const { clock, events, passing, planes } = setup({}, false);

        pass(clock, FIRST);
        events.emit('plane.wished', { kind: 'jet' });

        expect(planes()).toHaveLength(0);
        pass(clock, 5000);
        expect(passing).not.toHaveBeenCalled();
    });

    it.each<[string, Partial<PlanesOptions>]>([
        ['on a calm game', { still: true }],
        ['on a page without a sky', { air: null }],
    ])('is never %s, and no chance is drawn', (_, over) => {
        const random = vi.fn(() => 0);
        const { clock, events, planes, stop } = setup({ random, ...over });

        events.emit('plane.wished', { kind: 'jet' });

        expect(clock.next()).toBeUndefined();
        expect(random).not.toHaveBeenCalled();
        expect(planes()).toHaveLength(0);
        expect(stop).not.toThrow();
    });

    it('is over once they are stopped, in the sky or to come', () => {
        const { clock, events, planes, stop } = setup();
        events.emit('plane.wished', { kind: 'jet' });

        stop();

        expect(planes()).toHaveLength(0);
        expect(clock.next()).toBeUndefined();
        events.emit('plane.wished', { kind: 'jet' });
        expect(planes()).toHaveLength(0);
        expect(setup().stop).not.toThrow();
    });
});
