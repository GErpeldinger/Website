import { describe, expect, it } from 'vitest';
import duck from '../../../../../assets/game/activities/monkey/duck';
import { acting, knowing, play, type Changing } from './acting';
import { stage } from './stage';

const resting: Changing = {
    free: true,
    grounded: true,
    zeroGravity: false,
    inBackground: false,
    hasCigarette: true,
    roll: 0.5,
};
const jet = { at: { x: 640, y: 200 } };
const ducks = { type: 'duck', ms: 1500 };
const starts = { type: 'mood', mood: 'scared', ms: 700 };
const drops = { type: 'lose', cause: 'fright' };

const under = (world: Changing = {}): { asked: unknown[]; said: unknown[] } => {
    const act = acting({ ...resting, ...world });
    const { asked } = play(duck.run(act.context(), act));
    return { asked, said: act.say.mock.calls.flat() };
};

describe('a jet over him', () => {
    it('has him duck, whatever his body is at, then say a word', () => {
        const { events, motor, log } = stage({ duck }, { context: resting });

        events.emit('jet.passing', jet);
        expect(motor.requests).toEqual([ducks]);
        expect(motor.layers).toEqual(['overlay']);
        expect(log).toEqual(['+monkey/duck']);

        expect(under()).toEqual({ asked: [ducks], said: ['jet'] });
        expect(duck.lines).toEqual(['jet']);
    });

    it('has him duck in his armchair', () => {
        const seated = { inBackground: true, seated: true };
        expect(under({ ...seated, running: ['monkey/sit'] })).toEqual({
            asked: [ducks],
            said: ['jet'],
        });
    });

    it('has him duck on the edge of a piece, but only start as he hangs from it', () => {
        const running = ['monkey/perch'];
        expect(under({ running })).toEqual({ asked: [ducks], said: ['jet'] });
        expect(under({ running, roll: 0 }).asked).toEqual([ducks, drops]);
        expect(under({ grounded: false, hanging: true })).toEqual({
            asked: [starts],
            said: [],
        });
    });

    it('costs him his cigarette now and then, which is his word', () => {
        expect(under({ roll: 0.119 })).toEqual({
            asked: [ducks, drops],
            said: [],
        });
        expect(under({ roll: 0.12 }).said).toEqual(['jet']);
        expect(under({ roll: undefined }).said).toEqual(['jet']);
    });

    it.each<Changing>([
        { hasCigarette: false },
        { inBackground: true },
        { hasCigarette: undefined },
    ])('leaves it to him when he has none to drop here: %o', (world) => {
        expect(under({ roll: 0, ...world })).toEqual({
            asked: [ducks],
            said: ['jet'],
        });
    });

    it.each([0, 0.5])('is over once something calls him (%d)', (roll) => {
        const world: Changing = { ...resting, roll };
        const act = acting(world);
        const run = duck.run(knowing(world), act);
        run.next('done');
        world.running = ['monkey/flee_bomb'];

        expect(run.next('done').done).toBe(true);
        expect(act.say).not.toHaveBeenCalled();
    });

    it('only makes him start at anything that matters, and he goes on', () => {
        expect(under({ running: ['monkey/rebuild'] })).toEqual({
            asked: [starts],
            said: [],
        });
        expect(under({ zeroGravity: true }).asked).toEqual([starts]);
    });

    it('is nothing to him in the hand, out of the page or burnt', () => {
        expect(duck.canStart(knowing(resting))).toBe(true);
        expect(duck.canStart(knowing({ ...resting, free: false }))).toBe(false);
        expect(duck.canStart(knowing({}))).toBe(false);
        const running = ['monkey/smoke'];
        expect(duck.canStart(knowing({ ...resting, running }))).toBe(true);
        const burnt = [...running, 'monkey/burnt'];
        expect(duck.canStart(knowing({ ...resting, running: burnt }))).toBe(
            false,
        );
    });
});
