import { describe, expect, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import { SMOKED } from '../../../../assets/game/physics/world';
import { pageOf, playOn, rob, type Played } from './playing';

// What he says of his cigarette once he has it.
const SAID = ['found', 'snatched', 'giveUp'];

const saidOf = ({ names }: Played): string[] =>
    names('line.said')
        .map((payload) => (payload as { key: string }).key)
        .filter((key) => SAID.includes(key));

// The same, but the visitor keeps it in hand there.
const teaseWith = ({ world, monkey, tick }: Played, { x, y }: Point): void => {
    const from = { ...monkey.position };
    world.grab(SMOKED, from);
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
                    { x: 17, y: -120 },
                    { x: 30, y: -130 },
                    { x: 70, y: -140 },
                    { x: 0, y: -160 },
                ].entries()) {
                    const game = playOn(pageOf(size), 5 + index);
                    const { world, monkey, until, errors } = game;
                    until(() => monkey.grounded, 2);
                    (isKept ? teaseWith : rob)(game, at);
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
