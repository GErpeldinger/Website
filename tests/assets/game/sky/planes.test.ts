import { afterEach, describe, expect, it } from 'vitest';
import { Shake } from '../../../../assets/game/page/shake';
import { planes, type SkyOptions } from '../../../../assets/game/sky/planes';
import { setup as openWorld } from '../physics/world_fixture';
import { openSky, type Sky } from './sky_fixture';

afterEach(() => {
    document.body.innerHTML = '';
    delete document.documentElement.dataset.timeOfDay;
});

interface Flying extends Sky {
    fly: () => void;
    shake: Shake;
    stop: () => void;
    // How many of each are in its slot.
    count: () => { airliners: number; jets: number };
}

const setup = (
    time: string,
    over: Partial<Pick<SkyOptions, 'calm' | 'still'>> = {},
    low = 'low',
): Flying => {
    document.documentElement.dataset.timeOfDay = time;
    document.body.innerHTML = `
        <div data-air="high"></div><div data-air="${low}"></div>`;
    const opened = openSky();
    const { world } = openWorld();
    const shake = new Shake(document.body, () => 1);
    const { stop } = planes({
        ...opened.options,
        calm: false,
        shake,
        world: () => world,
        ...over,
    });
    const count = (selector: string): number =>
        document.querySelectorAll(selector).length;
    return {
        ...opened,
        shake,
        stop,
        fly: (): void => {
            opened.events.emit('plane.wished', { kind: 'airliner' });
            opened.events.emit('plane.wished', { kind: 'jet' });
        },
        count: () => ({
            airliners: count('[data-air="high"] > .airliner'),
            jets: Math.min(1, count('[data-air="low"] > .jet')),
        }),
    };
};

describe('what flies over the page', () => {
    it('is an airliner high up, and jets under the clouds', () => {
        const { fly, count } = setup('day');
        fly();
        expect(count()).toEqual({ airliners: 1, jets: 1 });
    });

    it.each(['dusk', 'night'])('is no jet at %s', (time) => {
        const { fly, count } = setup(time);
        fly();
        expect(count()).toEqual({ airliners: 1, jets: 0 });
    });

    it('is no jet on a weak device, and nothing under reduced motion', () => {
        const weak = setup('day', { calm: true });
        weak.fly();
        expect(weak.count()).toEqual({ airliners: 1, jets: 0 });

        const still = setup('day', { calm: true, still: true });
        still.fly();
        expect(still.count()).toEqual({ airliners: 0, jets: 0 });
    });

    it.each([
        ['on a weak device', { calm: true }, 'low'],
        ['on a page without their slot', {}, 'none'],
    ])('has nothing rumble where no jet can come, %s', (_, over, air) => {
        const { events, shake } = setup('day', over, air);

        events.emit('jet.passing', { at: { x: 500, y: 100 } });

        expect(shake.active).toBe(false);
    });

    it('shakes the page, until it is all stopped', () => {
        const { events, fly, count, shake, stop } = setup('day');
        const at = { x: 500, y: 100 };
        events.emit('jet.passing', { at });
        expect(shake.active).toBe(true);
        shake.stop();
        fly();

        stop();

        expect(count()).toEqual({ airliners: 0, jets: 0 });
        fly();
        events.emit('jet.passing', { at });
        expect(count()).toEqual({ airliners: 0, jets: 0 });
        expect(shake.active).toBe(false);
    });
});
