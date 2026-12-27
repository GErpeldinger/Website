import { expect, it } from 'vitest';
import { totalsIn } from '../../../assets/board/totals';

it('reads the totals the server sends', () => {
    const totals = { bombs: 3, tornadoes: 0, throws: 12, repairs: 1 };

    expect(totalsIn(totals)).toEqual(totals);
});

it('leaves out what is not a number or not a counter it knows', () => {
    expect(
        totalsIn({ bombs: '3', tornadoes: null, throws: 12, fireworks: 9 }),
    ).toEqual({ throws: 12 });
});

it.each([null, undefined, 3, 'bombs', [], {}])(
    'finds none in %j',
    (nothing) => {
        expect(totalsIn(nothing)).toEqual({});
    },
);
