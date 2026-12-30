import { describe, expect, it } from 'vitest';
import { isIdle } from '../../../../../../assets/game/activities/monkey/rest/idle';
import { knowing, type Changing } from '../acting';

const resting: Changing = { free: true, grounded: true, zeroGravity: false };
const idle = (over: Changing = {}): boolean =>
    isIdle(knowing({ ...resting, ...over }));

describe('having nothing to do', () => {
    it('is standing there, smoking, or sitting on a piece or in the armchair', () => {
        expect(idle()).toBe(true);
        expect(idle({ running: [] })).toBe(true);
        expect(idle({ running: ['monkey/smoke'] })).toBe(true);
        expect(idle({ running: ['monkey/perch'] })).toBe(true);
        expect(
            idle({
                inBackground: true,
                seated: true,
                running: ['monkey/sit'],
            }),
        ).toBe(true);
    });

    it.each(['monkey/climb_up', 'monkey/stroll', 'monkey/retreat'])(
        'is sitting up there after %s, not the climb',
        (id) => {
            expect(idle({ perched: true, running: [id] })).toBe(true);
            // On a roof, he is seated in the picture too.
            const onRoof = { perched: true, seated: true, inBackground: true };
            expect(idle({ ...onRoof, running: [id] })).toBe(true);
            expect(idle({ perched: false, running: [id] })).toBe(false);
            expect(idle({ running: [id] })).toBe(false);
        },
    );

    // His feet are on the ground all the way.
    it.each<Changing>([
        { inBackground: false, seated: false },
        { inBackground: true, seated: false },
    ])('is not walking to the armchair or back: %o', (where) => {
        expect(idle({ ...where, running: ['monkey/sit'] })).toBe(false);
    });

    it.each<Changing>([
        { free: false },
        { grounded: false },
        { grounded: false, hanging: true, running: ['monkey/perch'] },
        { zeroGravity: true },
        { running: ['monkey/rebuild'] },
        { running: ['monkey/smoke', 'monkey/flee_bomb'] },
    ])('is not %o', (over) => {
        expect(idle(over)).toBe(false);
    });

    it('is not said when the world does not tell', () => {
        expect(isIdle(knowing({ grounded: true, zeroGravity: false }))).toBe(
            false,
        );
        expect(isIdle(knowing({ free: true, zeroGravity: false }))).toBe(false);
        expect(isIdle(knowing({ free: true, grounded: true }))).toBe(false);
    });

    it('is still so as he looks at what passes', () => {
        expect(idle({ running: ['monkey/watch_airliner'] })).toBe(true);
        expect(idle({ running: ['monkey/smoke', 'monkey/duck'] })).toBe(true);
        expect(idle({ running: ['monkey/watch_squirrel'] })).toBe(true);
    });
});
