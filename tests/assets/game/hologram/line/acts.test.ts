import { describe, expect, it } from 'vitest';
import {
    PASTIMES,
    posed,
    REACTIONS,
    STEP,
    type Act,
    type Doing,
} from '../../../../../assets/game/hologram/line/acts';
import {
    AT_EASE,
    type Pose,
} from '../../../../../assets/game/hologram/line/pose';

const doing = (act: Act, over: Partial<Doing> = {}): Doing => ({
    act,
    since: 1000,
    lasts: 1000,
    much: 1,
    side: 1,
    ...over,
});
const at = (act: Act, part: number, over: Partial<Doing> = {}): Pose =>
    posed(AT_EASE, doing(act, over), 1000 + part * 1000);
const PARTS = Array.from({ length: 101 }, (_, i) => i / 100);
const most = (act: Act, of: 'lift' | 'fluff', much = 1): number =>
    Math.max(...PARTS.map((part) => at(act, part, { much })[of]));
// What is not 0, in one line.
const told = (pose: Pose): string =>
    Object.entries(pose)
        .filter(([, value]) => Math.abs(Number(value)) > 0.0005)
        .map(([name, value]) => `${name} ${Number(value).toFixed(3)}`)
        .join(', ');

describe.each([...PASTIMES, ...REACTIONS])('%s', (act) => {
    it('goes from how it sits and comes back to it, without a jump', () => {
        // A step begins beside where it ends.
        const { ahead } = at(act, 0);
        expect(ahead).toBeCloseTo(act === 'step' ? -STEP : 0);
        expect(at(act, 1).ahead).toBeCloseTo(0);
        for (const pose of [at(act, 0), at(act, 1)]) {
            const { head, nod, squash, lean, droop, fluff, lift } = pose;
            expect(head).toBeCloseTo(1);
            for (const none of [nod, squash, lean, droop, fluff, lift]) {
                expect(none).toBeCloseTo(0);
            }
            const turns = pose.roll / (2 * Math.PI);
            expect(turns).toBeCloseTo(Math.round(turns));
        }
        for (const part of PARTS.slice(1)) {
            const [before, after] = [at(act, part - 0.01), at(act, part)];
            expect(Math.abs(after.lift - before.lift)).toBeLessThan(0.1);
            expect(Math.abs(after.head - before.head)).toBeLessThan(0.4);
            expect(Math.abs(after.roll - before.roll)).toBeLessThan(0.3);
        }
    });

    it('moves as it was drawn', () => {
        const parts = [0.05, 0.2, 0.35, 0.5, 0.62, 0.8, 0.95];
        expect(
            parts.flatMap((part) =>
                ([1, -1] as const).map((side) =>
                    told(at(act, part, { side, much: 1.2 })),
                ),
            ),
        ).toMatchSnapshot();
    });
});

describe('what a swallow does on the spot', () => {
    it('is a look to one side, then to the other', () => {
        expect(at('look', 0.25).head).toBeCloseTo(1);
        expect(at('look', 0.75).head).toBeCloseTo(-1);
        expect(at('look', 0.25, { side: -1 }).head).toBeCloseTo(-1);
    });

    it('is a step that ends where it sits from then on', () => {
        expect(at('step', 0, { side: -1 }).ahead).toBeCloseTo(STEP);
        expect(at('step', 0.5).ahead).toBeCloseTo(-STEP / 2);
        expect(at('step', 1).ahead).toBeCloseTo(0);
    });

    it('is on a jolt a small hop, or a flutter over the wire that goes higher', () => {
        expect(most('hop', 'lift')).toBeCloseTo(0.3);
        expect(most('hop', 'lift', 0.5)).toBeCloseTo(0.15);
        expect(most('flutter', 'lift')).toBeCloseTo(0.85);
        expect(most('flutter', 'lift', 2)).toBeCloseTo(1.7);
    });

    it('is a turn round the wire, head down in the middle of it', () => {
        expect(at('swing', 0.24).roll).toBeCloseTo(Math.PI);
        // It hangs there by its feet, its wings folded, and sways.
        expect(at('swing', 0.5).wings).toBeUndefined();
        expect(at('swing', 0.34).roll).toBeGreaterThan(Math.PI + 0.5);
        expect(at('swing', 0.54).roll).toBeLessThan(Math.PI - 0.3);
        expect(at('swing', 0.95).wings).toBeDefined();
        expect(at('swing', 1).roll).toBeCloseTo(2 * Math.PI);
        expect(at('swing', 1, { side: -1 }).roll).toBeCloseTo(-2 * Math.PI);
    });

    it('is feathers on end, or hardly anything', () => {
        expect(most('bristle', 'fluff')).toBeGreaterThan(0.95);
        expect(most('shrug', 'lift') + most('shrug', 'fluff')).toBe(0);
    });

    it('starts from how each sits', () => {
        const rest = { ...AT_EASE, head: -1, squash: 1 };
        expect(posed(rest, doing('hop'), 1000)).toMatchObject({
            head: -1,
            squash: 1,
        });
        expect(posed(rest, doing('hop'), 1500).squash).toBeCloseTo(0.6);
    });
});
