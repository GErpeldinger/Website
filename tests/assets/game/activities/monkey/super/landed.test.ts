import { expect, it } from 'vitest';
import { landed } from '../../../../../../assets/game/activities/monkey/super/landed';
import type { Act } from '../../../../../../assets/game/brain/behaviour';

const waits = (grounded: () => boolean | undefined): unknown[] => {
    const act: Act = {
        say: () => true,
        emit: () => undefined,
        context: () => {
            const on = grounded();
            return {
                actor: 'monkey',
                now: 0,
                ...(on === undefined ? {} : { grounded: on }),
            };
        },
    };
    const steps = landed(act);
    const taken: unknown[] = [];
    for (let step = steps.next('done'); !step.done; step = steps.next('done')) {
        taken.push(step.value);
    }
    return taken;
};

it('waits for nothing on his feet', () => {
    expect(waits(() => true)).toEqual([]);
});

it('looks every 100 ms until he is on them', () => {
    let looks = 0;

    expect(waits(() => ++looks > 3)).toEqual(
        Array.from({ length: 3 }, () => ({ type: 'wait', ms: 100 })),
    );
});

it('gives up after 2 s, or when nobody says', () => {
    expect(waits(() => false)).toHaveLength(20);
    expect(waits(() => undefined)).toHaveLength(20);
});
