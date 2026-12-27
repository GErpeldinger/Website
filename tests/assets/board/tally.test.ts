import { beforeEach, describe, expect, it } from 'vitest';
import { Tally } from '../../../assets/board/tally';
import type { Counts } from '../../../assets/board/totals';

let shown: (number | undefined)[];
let tally: Tally;

const bombs = (total: number): Counts => ({ bombs: total });

beforeEach(() => {
    shown = [];
    tally = new Tally(({ bombs: total }) => {
        shown.push(total);
    });
    tally.hear(bombs(100));
    shown = [];
});

describe('an action', () => {
    it('shows at once, on top of the server’s total', () => {
        tally.did('bombs');
        tally.did('bombs');

        expect(shown).toEqual([101, 102]);
    });

    it('is not counted twice, whether the hub or the answer comes first', () => {
        tally.did('bombs');
        tally.sent(bombs(1));
        tally.hear(bombs(101));
        tally.settle(bombs(1), bombs(101));
        tally.did('bombs');
        tally.sent(bombs(1));
        tally.settle(bombs(1), bombs(102));
        tally.hear(bombs(102));

        expect(shown).toEqual([101, 101, 101, 102, 102, 102]);
    });

    it('counts one by one of each kind', () => {
        const all: Counts[] = [];
        const board = new Tally((totals) => all.push(totals));
        board.hear({ bombs: 1, throws: 5 });
        board.did('throws');

        // No key for a counter without a total.
        expect(all).toStrictEqual([
            { bombs: 1, throws: 5 },
            { bombs: 1, throws: 6 },
        ]);
    });

    it('made while a report is in flight stays on top of it', () => {
        tally.did('bombs');
        tally.sent(bombs(1));
        tally.did('bombs');
        tally.hear(bombs(101));
        tally.settle(bombs(1), bombs(101));
        tally.sent(bombs(1));
        tally.settle(bombs(1), bombs(102));

        expect(shown).toEqual([101, 102, 102, 102, 102]);
    });

    it('waits for a first total: the counter shows none until then', () => {
        const values: (number | undefined)[] = [];
        const board = new Tally(({ throws }) => values.push(throws));
        board.did('throws');
        board.sent({ throws: 1 });
        board.settle({ throws: 1 }, { throws: 7 });
        board.did('throws');

        expect(values).toEqual([undefined, 7, 8]);
    });
});

describe('what other visitors do', () => {
    it('shows on top of his own', () => {
        tally.did('bombs');
        tally.hear(bombs(103));

        expect(shown).toEqual([101, 104]);
    });

    it('shows while his report is in flight, as far as it is sure', () => {
        tally.did('bombs');
        tally.sent(bombs(1));
        // Four of theirs, or three and his: the total is 104 at least.
        tally.hear(bombs(104));
        tally.settle(bombs(1), bombs(105));

        expect(shown).toEqual([101, 104, 105]);
    });

    it('never makes the number go back, in whatever order the totals come', () => {
        tally.hear(bombs(110));
        tally.hear(bombs(109));

        expect(shown).toEqual([110, 110]);
    });
});

describe('two reports in flight', () => {
    beforeEach(() => {
        tally.did('bombs');
        tally.sent(bombs(1));
        tally.hear(bombs(105));
        tally.did('bombs');
        tally.did('bombs');
        shown = [];
        tally.sent(bombs(2));
    });

    it('keep the number until both are answered, in any order', () => {
        tally.settle(bombs(2), bombs(107));
        tally.settle(bombs(1), bombs(108));

        expect(shown).toEqual([107, 108]);
    });

    it('take back only the one that is lost', () => {
        tally.settle(bombs(2), {});
        tally.settle(bombs(1), bombs(105));

        expect(shown).toEqual([105, 105]);
    });

    it('do not end with the first: what the second holds stays shown', () => {
        tally.settle(bombs(1), bombs(105));

        expect(shown).toEqual([107]);
    });
});

describe('a report that is not counted', () => {
    it('gives its actions back, and leaves those that came after', () => {
        tally.did('bombs');
        tally.did('bombs');
        tally.sent(bombs(2));
        tally.did('bombs');
        tally.settle(bombs(2), {});

        expect(shown).toEqual([101, 102, 103, 101]);
    });

    it('keeps the number when the hub says it was counted after all', () => {
        tally.did('bombs');
        tally.sent(bombs(1));
        tally.hear(bombs(101));
        tally.settle(bombs(1), {});

        expect(shown).toEqual([101, 101, 101]);
    });

    it('leaves no trace on the next one', () => {
        tally.did('bombs');
        tally.sent(bombs(1));
        tally.settle(bombs(1), {});
        tally.did('bombs');
        tally.sent(bombs(1));
        tally.settle(bombs(1), bombs(101));

        expect(shown).toEqual([101, 100, 101, 101]);
    });

    it('settles on the server’s total when it only counted a part', () => {
        for (let i = 0; i < 25; i++) {
            tally.did('bombs');
        }
        tally.sent(bombs(25));
        tally.settle(bombs(25), bombs(120));

        expect(shown.at(-2)).toBe(125);
        expect(shown.at(-1)).toBe(120);
    });
});
