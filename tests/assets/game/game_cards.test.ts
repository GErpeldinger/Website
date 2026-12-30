import { expect, it, vi } from 'vitest';
import play from '../../../assets/game/activities/monkey/play';
import type { Accordion } from '../../../assets/game/ports/accordion';
import { byId, rect } from './dom';
import { monkey, monkeys, play as start } from './game_fixture';

it('plays the row of cards the page lends him, from its seat', () => {
    const playing = start({
        behaviours: monkeys({ play }),
        random: (): number => 0.5,
    });
    byId('link').getBoundingClientRect = (): DOMRect => rect(480, 660, 44, 44);
    playing.resize({ width: 1001 });
    playing.run(2);
    const beat = vi.fn<Accordion['play']>(() => ({
        from: 450,
        to: 560,
        watched: false,
    }));
    const row = { seat: { x: 502, y: 660 }, play: beat, rest: vi.fn() };
    const step = (frames: number): void => {
        for (let frame = 0; frame < frames; frame++) {
            if (!playing.browser.pending) {
                playing.browser.fireTimeout();
            }
            playing.run(1);
        }
    };

    step(3000);
    expect(monkey().dataset.pose).not.toBe('play');

    playing.game.lend(row);
    for (let frame = 0; frame < 3000 && beat.mock.calls.length < 5; frame++) {
        step(1);
    }
    expect(monkey().dataset.pose).toBe('play');
    expect(beat.mock.calls.at(-1)?.[0]).toBeGreaterThan(0);
});
