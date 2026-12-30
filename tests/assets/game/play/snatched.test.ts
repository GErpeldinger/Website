import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import { CIGARETTE } from '../../../../assets/game/physics/world';
import { pageOf, playOn, type Played } from './playing';

// What he says of his cigarette once he has it.
const SAID = ['found', 'snatched', 'giveUp'];

const saidOf = ({ names }: Played): string[] =>
    names('line.said')
        .map((payload) => (payload as { key: string }).key)
        .filter((key) => SAID.includes(key));

// The visitor takes it right from him and carries it off that far, then lets go of it, or keeps it there.
const rob = (game: Played, { x, y }: Point, isKept = false): void => {
    const { world, tick, drag } = game;
    world.loseCigarette(1, 'taken');
    const from = world.cigarette();
    if (!from) {
        throw new Error('He had none.');
    }
    const to = { x: from.x + x, y: from.y + y };
    if (!isKept) {
        drag(CIGARETTE, from, to, 30);
        return;
    }
    world.grab(CIGARETTE, from);
    for (let step = 1; step <= 30; step++) {
        world.drag({
            x: from.x + (x * step) / 30,
            y: from.y + (y * step) / 30,
        });
        tick();
    }
};

describe('his cigarette, taken right from him and caught in a leap', () => {
    it.each(['1280x800', '887x941', '375x812'])(
        'is lit where he comes down, and he says so once, as he takes it (%s)',
        (size) => {
            for (const isKept of [false, true]) {
                for (const [index, at] of [
                    { x: 0, y: -90 },
                    { x: 20, y: -120 },
                    { x: 60, y: -140 },
                    { x: 0, y: -160 },
                ].entries()) {
                    const game = playOn(pageOf(size), 5 + index);
                    const { world, monkey, until, errors } = game;
                    until(() => monkey.grounded, 2);
                    rob(game, at, isKept);
                    let wasInTheAir = false;

                    const isBack = until(() => {
                        wasInTheAir ||= !monkey.grounded;
                        return world.cigarette() === undefined;
                    }, 6);
                    const what = `${JSON.stringify(at)} ${String(isKept)}`;
                    expect(isBack, what).toBe(true);
                    expect(wasInTheAir, what).toBe(true);
                    expect(saidOf(game), what).toEqual(['snatched']);
                    // He is still in the air, and lands a little further.
                    until(() => monkey.grounded, 2);
                    const { x } = monkey.position;
                    const isLit = until(
                        () => world.cigaretteState === 'lit',
                        2.5,
                    );

                    expect(isLit, what).toBe(true);
                    expect(monkey.onFloor).toBe(true);
                    expect(Math.abs(monkey.position.x - x)).toBeLessThan(10);
                    expect(saidOf(game), what).toEqual(['snatched']);
                    expect(errors).toEqual([]);
                }
            }
        },
    );
});
