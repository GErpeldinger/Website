import { describe, expect, it } from 'vitest';
import { Shake } from '../../../../assets/game/page/shake';
import { STEP } from '../../../../assets/game/physics/world';
import { rumble } from '../../../../assets/game/sky/rumble';
import { loosen, setup, spec, type Harness } from '../physics/world_fixture';

interface Rumbling extends Harness {
    shake: Shake;
    page: HTMLElement;
    jet: () => void;
    stop: () => void;
}

// A page where pieces 1 and 2 hang badly, and 3 is home. The draws say which one falls.
const rumbling = (...draws: number[]): Rumbling => {
    const harness = setup({
        specs: [spec(1, 200, 300), spec(2, 500, 300), spec(3, 800, 300)],
    });
    for (const id of [1, 2]) {
        loosen(harness.world, id);
        harness.world.send(id, 'arc', { lean: 0.3 });
    }
    harness.advance(200);
    expect(harness.world.turned()).toHaveLength(2);
    const page = document.createElement('main');
    const shake = new Shake(page, () => 1);
    return {
        ...harness,
        page,
        shake,
        jet: (): void => {
            harness.bus.emit('jet.passing', { at: { x: 500, y: 100 } });
        },
        stop: rumble({
            events: harness.bus,
            random: () => draws.shift() ?? 1,
            shake,
            world: () => harness.world,
        }),
    };
};

describe('a jet over the page', () => {
    it('brings down a piece that hangs badly, six times in ten each', () => {
        const { world, advance, jet, events } = rumbling(0.6, 0.59);

        jet();
        expect(world.loose().map(({ id }) => id)).toEqual([2]);
        expect(world.turned().map(({ id }) => id)).toEqual([1]);
        expect(world.resting).toBe(false);

        const { length } = events('item.freed');
        advance(200);
        expect(world.piece(2)?.position.y).toBeGreaterThan(600);
        expect(world.piece(3)).toMatchObject({ pinned: true, angle: 0 });
        expect(events('item.freed')).toHaveLength(length);
    });

    it('makes it tremble, much less than a bomb and for longer than as weak a one', () => {
        const { page, shake, jet } = rumbling();

        jet();
        shake.step(STEP);
        expect(page.style.translate).toBe('3.0px 3.0px');
        shake.step(STEP);
        expect(page.style.translate).toBe('2.8px 2.8px');
    });

    it('is no more once it is stopped', () => {
        const { world, shake, jet, stop } = rumbling(0, 0);
        stop();

        jet();

        expect(shake.active).toBe(false);
        expect(world.turned()).toHaveLength(2);
    });
});
