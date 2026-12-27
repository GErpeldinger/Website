import { expect, it } from 'vitest';
import { hold } from '../../../../../../assets/game/activities/monkey/rebuild/hold';
import type { Act } from '../../../../../../assets/game/brain/behaviour';

const world = { now: 1000, free: true };
const act: Act = {
    say: () => true,
    emit: () => undefined,
    context: () => ({ actor: 'monkey', ...world }),
};

it('holds the pose for its time, looking every 100 ms whether it should', () => {
    world.now = 1000;
    const steps = hold(act, 'bow', 250, ({ free }) => free === true);

    expect(steps.next().value).toEqual({ type: 'pose', pose: 'bow', ms: 100 });
    world.now = 1100;
    expect(steps.next('done').value).toMatchObject({ ms: 100 });
    // A frame late: what is left is shorter.
    world.now = 1217;
    expect(steps.next('done').value).toEqual({
        type: 'pose',
        pose: 'bow',
        ms: 33,
    });
    world.now = 1250;
    expect(steps.next('done').done).toBe(true);
});

it('ends at the first look that says no, or before it starts', () => {
    world.now = 1000;
    const steps = hold(act, 'bow', 250, ({ free }) => free === true);
    steps.next();
    world.free = false;

    expect(steps.next('done').done).toBe(true);
    expect(hold(act, 'bow', 250, () => false).next().done).toBe(true);
    world.free = true;
});
