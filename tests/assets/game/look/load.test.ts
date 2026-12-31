import { describe, expect, it } from 'vitest';
import {
    palmsOn,
    turned,
    type Load,
    type Palm,
} from '../../../../assets/game/look/load';

// A letter over his head, where he carries it.
const letter: Load = {
    x: 0,
    y: -52,
    width: 30,
    height: 40,
    angle: 0,
    how: 'holds',
};

const near = (x: number, y: number, hand: Palm['hand']): unknown => ({
    x: expect.closeTo(x, 1) as number,
    y: expect.closeTo(y, 1) as number,
    hand,
});

describe('his palms on what he has over his head', () => {
    it('are one on each side of it, a little under its middle', () => {
        expect(palmsOn([letter])).toEqual([
            near(-15.5, -48, 'holds'),
            near(15.5, -48, 'holds'),
        ]);
    });

    it('stay each on their side, whatever way it is turned', () => {
        const spun = { ...letter, angle: Math.PI };
        expect(palmsOn([spun])).toEqual([
            near(-15.5, -48, 'holds'),
            near(15.5, -48, 'holds'),
        ]);

        const [left, right] = palmsOn([{ ...letter, angle: 0.2 }]);
        expect(left).toEqual(near(-15.99, -51.16, 'holds'));
        expect(right).toEqual(near(14.4, -45, 'holds'));
    });

    it('are under what is wider than his reach', () => {
        const wide = { ...letter, y: -46, height: 20 };

        expect(palmsOn([{ ...wide, width: 47 }])).toEqual([
            near(-18, -36, 'holds'),
            near(18, -36, 'holds'),
        ]);
        expect(palmsOn([{ ...wide, width: 46 }])).toEqual([
            near(-23.5, -44, 'holds'),
            near(23.5, -44, 'holds'),
        ]);
        // Upside down, it is its top that they are under.
        expect(palmsOn([{ ...wide, width: 100, angle: Math.PI }])).toEqual([
            near(-18, -36, 'holds'),
            near(18, -36, 'holds'),
        ]);
    });

    it('move with it when it moves', () => {
        expect(palmsOn([{ ...letter, how: 'moves' }])).toEqual([
            near(-15.5, -48, 'moves'),
            near(15.5, -48, 'moves'),
        ]);
    });

    it('open on nothing where his arms are too short', () => {
        const [left, right] = palmsOn([{ ...letter, y: -90 }]);

        // Straight up, 60 px from his shoulder at most.
        expect(left?.hand).toBe('opens');
        expect(right?.hand).toBe('opens');
        expect(
            Math.hypot((right?.x ?? 0) - 12.8, (right?.y ?? 0) - 7.4),
        ).toBeCloseTo(60, 1);
        expect(left?.x).toBeCloseTo(-(right?.x ?? 0));
    });
});

describe('his palms on what he lifts', () => {
    const lifted = (x: number, y: number): Load => ({
        ...letter,
        x,
        y,
        how: 'moves',
    });

    it('are the one of its side alone, on its nearest point, while it is low', () => {
        // The other hand is at ease.
        expect(palmsOn([lifted(40, 20)])).toEqual([
            near(-19.6, 26, 'moves'),
            near(25, 7.4, 'moves'),
        ]);
        expect(palmsOn([lifted(-40, 20)])).toEqual([
            near(-25, 7.4, 'moves'),
            near(19.6, 26, 'moves'),
        ]);
        expect(palmsOn([lifted(40, 60)])[1]).toEqual(near(25, 40, 'moves'));
    });

    it('are both on it little by little as it comes over his head', () => {
        const [left, right] = palmsOn([lifted(10, -18)]);
        const [later] = palmsOn([lifted(5, -30)]);

        expect(left).toEqual(near(-12.55, 6, 'moves'));
        expect(right).toEqual(near(21.15, -6, 'moves'));
        expect(later?.y).toBeLessThan(left?.y ?? 0);
    });

    it('join it as they do on a narrow one, from further when it is wide', () => {
        const aside = { ...lifted(44, -60), width: 32, height: 20 };
        // On its way over his head from the side: 0 for what is 44 px or more from his middle, half as wide
        // and 28 px.
        expect(palmsOn([aside])[0]).toEqual(near(-19.6, 26, 'moves'));
        const [left] = palmsOn([{ ...aside, x: 33 }]);
        // Four tenths of the way there, or 0.352 once eased.
        expect(left).toEqual(near(-22, -3.59, 'moves'));
        const [wide] = palmsOn([{ ...aside, x: 33, width: 100 }]);
        expect(wide?.y).toBeLessThan(-40);
    });

    it('are on it as far as his arm goes, 38 px down', () => {
        const at = (y: number): Load => ({
            ...lifted(12.8, y),
            width: 0,
            height: 0,
        });
        expect(palmsOn([at(45.4)])[1]).toEqual(near(12.8, 45.4, 'moves'));
        expect(palmsOn([at(46)])[1]).toEqual(near(12.8, 45.4, 'opens'));
    });

    it('stay close to a narrow one that passes close to his face', () => {
        const by = (
            x: number,
            y: number,
            width: number,
        ): (Palm | undefined)[] => [...palmsOn([{ ...lifted(x, y), width }])];

        // 2 off where it holds it, by his jaw, then beside his glasses.
        expect(by(10, -10, 10)[1]).toEqual(near(13.31, 4.87, 'moves'));
        expect(by(10, -24, 10)[1]).toEqual(near(18, -15.85, 'moves'));
        // Going to them, and from them.
        expect(by(2, -17, 4)[1]).toEqual(near(7, -4.33, 'moves'));
        expect(by(2, -30, 4)[1]).toEqual(near(9.56, -24.81, 'moves'));
        expect(by(10, -24, 10)[0]).toEqual(near(-22, -8.07, 'moves'));
    });

    it('never cover his glasses, however narrow it is', () => {
        for (let y = 20; y > -60; y -= 2) {
            for (const x of [2, 6, 10, 14]) {
                const narrow = { ...lifted(x, y), width: 4 };
                const { x: at = 0, y: high = 0 } = palmsOn([narrow])[1] ?? {};
                expect(
                    high > -22 && high < -8 && at < 17.5,
                    `${String(x)}, ${String(y)}: ${String(at)}`,
                ).toBe(false);
            }
        }
    });

    it('leave his face clear: the one that joins goes round it', () => {
        for (let y = 20; y > -60; y -= 4) {
            const [left] = palmsOn([lifted(12, y)]);
            const { x = 0, y: at = 0 } = left ?? {};
            expect(at > -32 && at < 0 && Math.abs(x) < 21.9).toBe(false);
        }
    });

    it('are turned as it is', () => {
        const [, right] = palmsOn([
            { ...lifted(40, 20), width: 10, angle: Math.PI / 2 },
        ]);
        // On its side, it is 40 px wide and 10 high.
        expect(right).toEqual(near(20, 15, 'moves'));
    });
});

describe('his hand held out to what he goes for', () => {
    const wanted = (x: number, y = 20): Load => ({
        x,
        y,
        width: 0,
        height: 0,
        angle: 0,
        how: 'takes',
    });

    it('is on it once it is near enough, open, the other one left to the pose', () => {
        expect(palmsOn([wanted(40)])).toEqual([
            undefined,
            near(40, 20, 'opens'),
        ]);
        expect(palmsOn([wanted(-40)])).toEqual([
            near(-40, 20, 'opens'),
            undefined,
        ]);
        expect(palmsOn([wanted(0, 40)])[1]).toEqual(near(0, 40, 'opens'));
    });

    it('comes up as he comes near, from where it hangs', () => {
        expect(palmsOn([wanted(72.79, 7.4)])[1]).toEqual(
            near(19.6, 26, 'opens'),
        );
        // 49 px from his shoulder, half of the way between 60 and 38.
        expect(palmsOn([wanted(61.8, 7.4)])[1]).toEqual(
            near(35.2, 16.7, 'opens'),
        );
    });

    it.each([
        ['aside', 72.8, 7.4],
        ['far aside', 200, 7.4],
        ['over him', 12.8, -52.6],
        ['far over him', 12.8, -300],
        ['under him', 12.8, 67.4],
        ['far under him', 12.8, 300],
    ])('is not, out of his reach %s: the pose has it', (_where, x, y) => {
        expect(palmsOn([wanted(x, y)])).toEqual([undefined, undefined]);
    });
});

describe('his hands as he lets a piece go', () => {
    const sent = (over: Partial<Load>): Load => ({
        ...letter,
        how: 'sends',
        gone: 0,
        ...over,
    });

    it('open on it as it leaves, and follow it', () => {
        expect(palmsOn([sent({})])).toEqual([
            near(-15.5, -48, 'opens'),
            near(15.5, -48, 'opens'),
        ]);
        expect(palmsOn([sent({ gone: 0.5 })])).toEqual([
            near(-15.5, -48, 'opens'),
            near(15.5, -48, 'opens'),
        ]);
        expect(palmsOn([sent({ gone: undefined })])[0]).toEqual(
            near(-15.5, -48, 'opens'),
        );
    });

    it('then come down, wide of his face', () => {
        expect(palmsOn([sent({ gone: 0.75 })])).toEqual([
            near(-24.75, -24, 'opens'),
            near(24.75, -24, 'opens'),
        ]);
        expect(palmsOn([sent({ gone: 1 })])).toEqual([
            near(-34, 0, 'opens'),
            near(34, 0, 'opens'),
        ]);
    });

    it('do not cross to the other side after it, nor go down', () => {
        expect(palmsOn([sent({ x: 40 })])).toEqual([
            undefined,
            expect.objectContaining({ hand: 'opens' }),
        ]);
        expect(palmsOn([sent({ x: 40, y: 0 })])).toEqual([
            undefined,
            undefined,
        ]);
        expect(palmsOn([sent({ x: 15.5, y: -4 })])).toEqual([
            undefined,
            undefined,
        ]);
    });
});

describe('his hands on a stack', () => {
    const base: Load = { ...letter, y: -50, width: 40, height: 20 };
    const held = [near(-20.5, -48, 'holds'), near(20.5, -48, 'holds')];

    it('are one on what he moves, and the other under them all', () => {
        const next: Load = {
            ...letter,
            x: 40,
            y: 20,
            how: 'moves',
        };

        expect(palmsOn([next, base])).toEqual([
            held[0],
            near(25, 7.4, 'moves'),
        ]);
        expect(palmsOn([{ ...next, x: -40 }, base])).toEqual([
            near(-25, 7.4, 'moves'),
            held[1],
        ]);
    });

    it('leave the top of a high one to the stack', () => {
        const top: Load = { ...letter, x: 5, how: 'sends' };

        expect(palmsOn([{ ...top, y: -62.5 }, base])).toEqual(held);
        expect(palmsOn([{ ...top, y: -62 }, base])[1]?.hand).toBe('opens');
    });

    it('put the first one over his head before anything else', () => {
        const low: Load = { ...base, x: 40, y: 20, how: 'moves' };

        expect(palmsOn([{ ...letter, x: 60, y: 20 }, low])).toEqual(
            palmsOn([low]),
        );
        // Half of the way up is enough for his other hand to go for the next one.
        const next: Load = { ...letter, x: 40, y: 20, how: 'takes' };
        const half: Load = { ...base, y: -18, how: 'moves' };
        expect(palmsOn([next, half])[1]?.hand).toBe('opens');
    });
});

it('leaves his hands to the pose when he has nothing', () => {
    expect(palmsOn([])).toEqual([undefined, undefined]);
});

it('turns a point round the origin, clockwise on the page', () => {
    const { x, y } = turned({ x: 10, y: 2 }, Math.PI / 2);

    expect(x).toBeCloseTo(-2);
    expect(y).toBeCloseTo(10);
});
