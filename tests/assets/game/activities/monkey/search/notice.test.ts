import { describe, expect, it } from 'vitest';
import { fallen, held, looked, onStage } from './searching';

const left = { type: 'face', direction: 'left' };
const right = { type: 'face', direction: 'right' };

describe('noticing and looking', () => {
    it('stands still for 700 ms, then says where is it', () => {
        const { log, advance, next } = fallen();

        expect(next()).toBeUndefined();
        advance(699);
        expect(log).toEqual(['+monkey/search']);
        advance(1);
        expect(log).toEqual(['+monkey/search', 'search']);
    });

    it('takes 900 ms to notice after a sneeze', () => {
        const { events, log, advance, next } = onStage();
        events.emit('cig.lost', { cause: 'sneeze', at: { x: 600, y: 690 } });
        next();

        advance(899);
        expect(log).toEqual(['+monkey/search']);
        advance(1);
        expect(log).toEqual(['+monkey/search', 'search']);
    });

    it('turns the other way every 380 ms for 1.5 s: four turns, the last one short', () => {
        const { advance, asked, next } = fallen();
        next();
        advance(700);
        expect(asked()).toEqual(left);

        next();
        advance(379);
        expect(asked()).toBeUndefined();
        advance(1);
        expect(asked()).toEqual(right);
        next();
        advance(380);
        expect(asked()).toEqual(left);
        next();
        advance(380);
        expect(asked()).toEqual(right);

        next();
        advance(359);
        expect(asked()).toBeUndefined();
        advance(1);
        expect(asked()).toMatchObject({ type: 'go' });
    });

    it.each([
        { facing: 'left', first: right },
        { facing: undefined, first: left },
    ] as const)(
        'starts by turning away from the way he faces: $facing',
        ({ facing, first }) => {
            const { advance, asked, next } = fallen({ facing });
            next();
            advance(700);

            expect(asked()).toEqual(first);
        },
    );
});

describe('going the wrong way first', () => {
    it.each([
        { side: 'on his right', cigarette: 600, x: 190 },
        { side: 'on his left', cigarette: 100, x: 410 },
        { side: 'right above him', cigarette: 300, x: 410 },
    ])('walks 110 px away from a cigarette $side', ({ cigarette, x }) => {
        const { asked } = looked({ cigarette: { x: cigarette, y: 690 } });

        expect(asked()).toEqual({ type: 'go', to: { x }, wary: true });
    });

    it('stops 40 px inside the page', () => {
        const atLeft = looked({ monkeyX: 60 });
        expect(atLeft.asked()).toEqual({
            type: 'go',
            to: { x: 40 },
            wary: true,
        });

        const atRight = looked({ monkeyX: 960, cigarette: { x: 100, y: 690 } });
        expect(atRight.asked()).toEqual({
            type: 'go',
            to: { x: 960 },
            wary: true,
        });
    });

    it('stops clear of a notch', () => {
        const atLeft = looked({ monkeyX: 100, pageInset: 47 });
        expect(atLeft.asked()).toMatchObject({ type: 'go', to: { x: 87 } });

        const atRight = looked({
            monkeyX: 900,
            cigarette: { x: 100, y: 690 },
            pageInset: 47,
        });
        expect(atRight.asked()).toMatchObject({ type: 'go', to: { x: 913 } });
    });

    it('goes as far for him when he is bigger, and stops as far inside', () => {
        const big = { monkeyScale: 1.5, monkeyX: 400 };
        const x = (over: object): unknown =>
            looked({ ...big, ...over }).asked();

        expect(x({})).toMatchObject({ to: { x: 235 } });
        expect(x({ monkeyX: 100 })).toMatchObject({ to: { x: 60 } });
        expect(
            x({ monkeyX: 900, cigarette: { x: 100, y: 690 } }),
        ).toMatchObject({ to: { x: 940 } });
    });

    it('says where is it again once he has gone, if he has not just spoken', () => {
        const spoken = looked();
        spoken.next();
        expect(spoken.log).toEqual(['+monkey/search', 'search']);

        const silent = looked();
        // The time between two of his lines, which the first has long used up.
        silent.advance(1700);
        silent.next();
        expect(silent.log).toEqual(['+monkey/search', 'search', 'search']);
    });
});

describe('the visitor taking it meanwhile', () => {
    const chase = { type: 'go', to: { x: 340 }, pace: 'chase', wary: true };

    it('leaves nothing to notice, to look for or to go the wrong way for', () => {
        const { motor, log } = held();

        expect(motor.requests).toEqual([{ type: 'stand' }, chase]);
        expect(log).toEqual(['+monkey/search']);
    });

    it('ends the notice', () => {
        const { context, log, advance, asked, next } = fallen();
        next();
        context.cigaretteHeld = true;

        advance(700);

        expect(asked()).toEqual(chase);
        expect(log).toEqual(['+monkey/search']);
    });

    it('ends the look', () => {
        const { context, advance, asked, next } = fallen();
        next();
        advance(700);
        next();
        context.cigaretteHeld = true;

        advance(380);

        expect(asked()).toEqual(chase);
    });

    it('is seen at the end of the wrong way', () => {
        expect(looked().next({ cigaretteHeld: true })).toEqual(chase);
    });
});
