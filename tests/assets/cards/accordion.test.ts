import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Accordion } from '../../../assets/cards/accordion';
import { rect } from '../game/dom';
import { layRow, shown, wide } from './row';

let cards: HTMLElement[];
let still: boolean;
let row: Accordion;

const turn = (card: number, state: string): void => {
    cards[card]?.setAttribute('data-state', state);
};

beforeEach(() => {
    vi.useFakeTimers();
    cards = layRow();
    still = false;
    row = new Accordion(
        document.querySelector('nav') ?? document.body,
        cards,
        () => still,
    );
});

afterEach(() => {
    row.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
});

describe('the row of cards', () => {
    it('is drawn closed', () => {
        expect(shown()).toEqual([]);
        expect([0, 1, 2].map(wide)).toEqual([51, 51, 51]);
    });

    it('opens the card looked at, little by little, then stops', () => {
        row.look(0);
        vi.advanceTimersByTime(32);
        expect(wide(0)).toBeGreaterThan(51);
        expect(wide(0)).toBeLessThan(110);

        vi.advanceTimersByTime(1500);
        expect(shown()).toEqual([0]);
        expect(wide(0)).toBe(127);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('goes from one card to the next without a new loop', () => {
        const request = vi.spyOn(window, 'requestAnimationFrame');
        row.look(0);
        row.look(2);
        row.look(1);
        expect(request).toHaveBeenCalledOnce();

        vi.advanceTimersByTime(1500);
        expect(shown()).toEqual([1]);
    });

    it('moves the edges of the open card faster than those it pushes', () => {
        row.look(1);
        vi.advanceTimersByTime(48);
        const [left, , right] = cards.map(({ style }) =>
            parseFloat(style.getPropertyValue('--shift')),
        );

        // The left card is caught up by the middle one, and narrower for a while. So is the right one.
        expect(wide(0)).toBeLessThan(51);
        expect(wide(2)).toBeLessThan(51);
        expect(left).toBeLessThan(0);
        expect(right).toBeGreaterThan(0);
    });

    it('closes all of its edges as fast', () => {
        row.look(1);
        vi.advanceTimersByTime(1500);
        row.leave('keyboard', 0);
        vi.advanceTimersByTime(64);

        expect(wide(1)).toBeLessThan(120);
        expect(wide(0)).toBeCloseTo(51, 1);
        expect(wide(2)).toBeCloseTo(51, 1);
    });

    it('opens and closes at once for who asked for less motion', () => {
        still = true;
        row.look(2);
        vi.advanceTimersByTime(20);
        expect(shown()).toEqual([2]);
        expect(vi.getTimerCount()).toBe(0);

        row.leave('keyboard', 100);
        vi.advanceTimersByTime(99);
        expect(shown()).toEqual([2]);
        vi.advanceTimersByTime(20);
        expect(shown()).toEqual([]);
    });

    it('stays open for who comes back in time', () => {
        still = true;
        row.look(0);
        row.leave('keyboard', 160);
        vi.advanceTimersByTime(100);
        row.look(0);
        vi.advanceTimersByTime(1000);

        expect(shown()).toEqual([0]);
    });

    it('leaves the time to read to the one who left, whoever else was not there', () => {
        still = true;
        row.look(0, 330);
        row.leave('pointer', 900);
        row.leave('keyboard', 60);
        vi.advanceTimersByTime(890);
        expect(shown()).toEqual([0]);
        vi.advanceTimersByTime(30);
        expect(shown()).toEqual([]);
    });

    it('keeps clear of what the page says is at its right', () => {
        still = true;
        vi.spyOn(window, 'getComputedStyle').mockReturnValue({
            scrollMarginRight: '500px',
        } as CSSStyleDeclaration);
        row.look(2);
        vi.advanceTimersByTime(20);

        // The page is 1000 px wide and the row's middle at 400: 92 px are left.
        expect(wide(2)).toBe(77);
    });

    it('fits in the page as it is when a card opens', () => {
        still = true;
        vi.spyOn(
            document.documentElement,
            'clientWidth',
            'get',
        ).mockReturnValue(500);
        row.look(2);
        vi.advanceTimersByTime(20);

        // 92 px from the middle of the row to 8 px of the side, less half a card, and its margins.
        expect(wide(2)).toBe(92 - 22 + 7);

        // Its middle is then at 100.
        const nav = document.querySelector('nav');
        if (nav) {
            nav.getBoundingClientRect = (): DOMRect => rect(34, 200, 132, 44);
        }
        row.look(0);
        vi.advanceTimersByTime(20);
        expect(wide(0)).toBe(92 - 22 + 7);
    });

    it('keeps the closing card under the pointer that comes back to it', () => {
        row.look(0, 400 - 90);
        vi.advanceTimersByTime(1500);
        row.leave('pointer', 0);
        vi.advanceTimersByTime(112);
        expect(wide(0)).toBeLessThan(75);

        row.look(0, 400 - 90);
        vi.advanceTimersByTime(16);

        // From a pixel past the pointer to its other edge, and its margins.
        expect(wide(0)).toBeGreaterThanOrEqual(91 - 22 + 7);
    });

    it('comes to rest with the pointer at its very edge', () => {
        row.look(0, 400 - 141.5);
        vi.advanceTimersByTime(1500);

        expect(wide(0)).toBe(127);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('is not held by a pointer that left, once the keyboard opens it', () => {
        row.look(0, 400 - 130);
        row.leave('pointer', 0);
        vi.advanceTimersByTime(1500);
        row.look(0);
        vi.advanceTimersByTime(16);

        expect(wide(0)).toBeLessThan(80);
    });
});

describe('a mouse and a keyboard on two cards', () => {
    beforeEach(() => {
        still = true;
    });

    it('falls back to the card that has the focus once the mouse left', () => {
        row.look(0);
        row.look(2, 440);
        vi.advanceTimersByTime(20);
        expect(shown()).toEqual([2]);
        row.leave('pointer', 160);
        vi.advanceTimersByTime(150);
        expect(shown()).toEqual([2]);
        vi.advanceTimersByTime(30);
        expect(shown()).toEqual([0]);

        row.leave('keyboard', 60);
        vi.advanceTimersByTime(80);
        expect(shown()).toEqual([]);
    });

    it('falls back to the card under the mouse once the focus left', () => {
        row.look(2, 440);
        row.look(0);
        vi.advanceTimersByTime(20);
        expect(shown()).toEqual([0]);
        row.leave('keyboard', 60);
        vi.advanceTimersByTime(80);

        expect(shown()).toEqual([2]);
    });

    it('shows the last one looked at, whoever had been first', () => {
        row.look(0);
        row.look(2, 440);
        row.look(1);
        vi.advanceTimersByTime(20);

        expect(shown()).toEqual([1]);
    });

    it('is not taken back by a mouse that lies still as the cards move under it', () => {
        row.look(2, 440);
        row.look(0);
        row.look(1, 440, true);
        vi.advanceTimersByTime(20);
        expect(shown()).toEqual([0]);

        // The mouse is still on a card, not the one it was on.
        row.leave('keyboard', 60);
        vi.advanceTimersByTime(80);
        expect(shown()).toEqual([1]);
    });

    it('stays with the mouse that came last, though the cards move under it', () => {
        row.look(0);
        row.look(2, 440);
        row.look(2, 440, true);
        vi.advanceTimersByTime(20);

        expect(shown()).toEqual([2]);
    });

    it('holds the card again under the mouse it falls back to, and no other', () => {
        still = false;
        row.look(0, 400 - 130);
        row.look(0);
        vi.advanceTimersByTime(16);
        expect(wide(0)).toBeLessThan(80);

        row.leave('keyboard', 0);
        vi.advanceTimersByTime(17);
        expect(wide(0)).toBeGreaterThan(131 - 22);
    });
});

describe('a page that changes size', () => {
    it('gives the open card the room there is now', () => {
        still = true;
        row.look(2, 440);
        vi.advanceTimersByTime(20);
        expect(wide(2)).toBe(127);
        vi.spyOn(
            document.documentElement,
            'clientWidth',
            'get',
        ).mockReturnValue(500);
        row.measure();
        vi.advanceTimersByTime(20);

        expect(wide(2)).toBe(92 - 22 + 7);
        expect(shown()).toEqual([2]);
    });
});

describe('a card out of its place', () => {
    it('leaves the others closed as the focus goes from one to the next', () => {
        turn(2, 'loose');
        row.check();
        row.look(0);
        row.leave('keyboard', 60);
        row.look(1);
        vi.advanceTimersByTime(500);
        expect([0, 1, 2].map(wide)).toEqual([51, 51, 51]);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('closes the row at once, and nothing opens until the three are home', () => {
        row.look(0);
        vi.advanceTimersByTime(300);
        turn(2, 'held');
        row.check();
        expect([0, 1, 2].map(wide)).toEqual([51, 51, 51]);
        expect(vi.getTimerCount()).toBe(0);

        row.look(1);
        expect(vi.getTimerCount()).toBe(0);
        turn(2, 'loose');
        row.look(1);
        expect(vi.getTimerCount()).toBe(0);

        turn(2, 'pinned');
        row.look(1);
        vi.advanceTimersByTime(1500);
        expect(shown()).toEqual([1]);
    });

    it('counts one the game has moved without taking it', () => {
        cards[0]?.setAttribute('style', 'transform: rotate(3deg)');
        row.look(1);

        expect(vi.getTimerCount()).toBe(0);
    });

    it('leaves an open card open while all are home', () => {
        still = true;
        row.look(0);
        vi.advanceTimersByTime(20);
        turn(0, 'pinned');
        row.check();

        expect(shown()).toEqual([0]);
    });

    it('opens the card that got the focus meanwhile, once the three are home', () => {
        still = true;
        turn(2, 'loose');
        row.check();
        row.look(1);
        vi.advanceTimersByTime(20);
        expect(shown()).toEqual([]);

        turn(2, 'pinned');
        row.check();
        vi.advanceTimersByTime(20);
        expect(shown()).toEqual([1]);
    });

    it('opens none that has lost it since, nor one the mouse was on', () => {
        still = true;
        row.look(0, 330);
        turn(2, 'loose');
        row.check();
        row.look(1);
        row.leave('keyboard', 60);
        row.look(0, 330);
        turn(2, 'pinned');
        row.check();
        vi.advanceTimersByTime(200);

        expect(shown()).toEqual([]);
    });

    it('goes on showing its names when all are home', () => {
        still = true;
        row.introduce();
        vi.advanceTimersByTime(1540);
        row.check();
        vi.advanceTimersByTime(20);

        expect(shown()).toEqual([0]);
    });

    it('drops what was about to come', () => {
        still = true;
        row.introduce();
        turn(1, 'loose');
        row.check();
        turn(1, 'pinned');
        vi.advanceTimersByTime(5000);

        expect(shown()).toEqual([]);
    });
});

describe('the row that shows itself', () => {
    beforeEach(() => {
        still = true;
    });

    it('opens each card in turn, then closes', () => {
        row.introduce();
        vi.advanceTimersByTime(1490);
        expect(shown()).toEqual([]);
        for (const card of [0, 1, 2]) {
            vi.advanceTimersByTime(card === 0 ? 40 : 610);
            expect(shown()).toEqual([card]);
        }
        vi.advanceTimersByTime(610);
        expect(shown()).toEqual([]);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('has each name read once it is open, however late the page paints', () => {
        still = false;
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((then) =>
            window.setTimeout(() => {
                then(performance.now());
            }, 1000),
        );
        row.introduce();
        const seen: string[] = [];
        for (let i = 0; i < 1400; i++) {
            vi.advanceTimersByTime(50);
            const open = [0, 1, 2].filter((card) => wide(card) > 110).join();
            if (open !== seen.at(-1)) {
                seen.push(open);
            }
        }

        expect(seen.filter((open) => open !== '')).toEqual(['0', '1', '2']);
        expect(shown()).toEqual([]);
    });

    it('waits for nothing more once the visitor has come between two names', () => {
        still = false;
        row.introduce();
        vi.advanceTimersByTime(1550);
        row.look(2);
        row.leave('keyboard', 100);
        vi.advanceTimersByTime(5000);

        expect(shown()).toEqual([]);
    });

    it('gives way to the visitor', () => {
        row.introduce();
        vi.advanceTimersByTime(1540);
        row.look(2);
        vi.advanceTimersByTime(5000);

        expect(shown()).toEqual([2]);
    });

    it('stops at a card that left its place before its turn', () => {
        row.introduce();
        turn(0, 'loose');
        vi.advanceTimersByTime(1540);
        turn(0, 'pinned');
        vi.advanceTimersByTime(5000);

        expect(shown()).toEqual([]);
    });
});

describe('the row he plays', () => {
    // As many frames as it takes, 16 ms each.
    const play = (ms: number): ReturnType<Accordion['play']> => {
        let reach = row.play(0);
        for (let left = ms; left > 0; left -= 16) {
            reach = row.play(Math.min(16, left));
        }
        return reach;
    };

    it('has a seat in the middle of its top edge, on the page', () => {
        vi.spyOn(window, 'scrollX', 'get').mockReturnValue(5);
        vi.spyOn(window, 'scrollY', 'get').mockReturnValue(30);

        expect(row.seat).toEqual({ x: 405, y: 230 });
    });

    it('has none while the visitor is at a card, nor while one is out of its place', () => {
        still = true;
        row.look(1);
        expect(row.seat).toBeUndefined();
        row.leave('keyboard', 100);
        expect(row.seat).toBeUndefined();
        vi.advanceTimersByTime(200);
        expect(row.seat).toBeDefined();

        turn(2, 'loose');
        expect(row.seat).toBeUndefined();
        expect(row.play(16)).toBeUndefined();
    });

    it('comes together in his hands, then opens to the left on the second beat', () => {
        play(600);
        expect(wide(0)).toBeCloseTo(39, 0);
        expect(row.play(0)).toEqual({
            from: expect.closeTo(400 - 48, 0) as number,
            to: expect.closeTo(400 + 48, 0) as number,
            watched: false,
        });

        play(630);
        expect(shown()).toEqual([0]);
        expect(row.play(0)).toEqual({
            from: expect.closeTo(400 - 112, 0) as number,
            to: expect.closeTo(400 + 64, 0) as number,
            watched: false,
        });
        // It moves by his frames only.
        expect(vi.getTimerCount()).toBe(0);
    });

    it('says where its ends are on the page, whatever is scrolled', () => {
        vi.spyOn(window, 'scrollX', 'get').mockReturnValue(5);

        expect(row.play(0)).toEqual({ from: 339, to: 471, watched: false });
    });

    it('goes slower than under a pointer', () => {
        play(620 + 80);
        const played = wide(0);
        row.rest();
        vi.advanceTimersByTime(3000);
        row.look(0);
        vi.advanceTimersByTime(80);

        expect(played).toBeLessThan(wide(0) - 10);
    });

    it('leans more as he pushes', () => {
        const askew = (): number =>
            Number(cards[2]?.style.getPropertyValue('--askew'));
        play(400);
        expect(askew()).toBeGreaterThan(1.9);
        play(700);
        expect(askew()).toBeLessThan(1.2);
        play(600);
        row.rest();
        expect(askew()).toBeGreaterThan(1.9);
        vi.advanceTimersByTime(3000);
        expect(askew()).toBe(1);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('stops at the card the visitor looks at, and keeps it open', () => {
        play(640);
        row.look(2);
        play(1500);
        expect(row.play(16)?.watched).toBe(true);
        expect(shown()).toEqual([2]);

        row.rest();
        vi.advanceTimersByTime(3000);
        expect(shown()).toEqual([2]);
        row.leave('keyboard', 100);
        vi.advanceTimersByTime(3000);
        expect(shown()).toEqual([]);
    });

    it('is no more the visitor’s once he left, and goes on where the tune was', () => {
        play(640);
        row.look(2);
        play(300);
        row.leave('keyboard', 100);
        vi.advanceTimersByTime(150);

        expect(row.play(16)?.watched).toBe(false);
        play(500);
        expect(shown()).toEqual([0]);
    });

    it('is not held by a mouse that crossed it and was leaving as he took it', () => {
        row.look(1, 400);
        row.leave('pointer', 160);
        expect(row.play(0)?.watched).toBe(true);
        vi.advanceTimersByTime(170);

        expect(row.play(16)?.watched).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('is flat at once for who asks for less motion as he pushes', () => {
        play(400);
        still = true;
        row.play(16);
        expect(cards[2]?.style.getPropertyValue('--askew')).toBe('1.000');
        row.rest();
        vi.advanceTimersByTime(100);

        expect(vi.getTimerCount()).toBe(0);
    });

    it('closes when he lets go of it, and only then', () => {
        play(1200);
        expect(shown()).toEqual([0]);
        row.rest();
        vi.advanceTimersByTime(3000);
        expect([0, 1, 2].map(wide)).toEqual([51, 51, 51]);

        // Not his: nothing to let go of.
        row.look(1);
        vi.advanceTimersByTime(3000);
        row.rest();
        vi.advanceTimersByTime(3000);
        expect(shown()).toEqual([1]);
    });

    it('starts its tune anew each time', () => {
        play(700);
        row.rest();
        play(500);

        expect(shown()).toEqual([]);
    });

    it('is taken from its own names, which then show no more', () => {
        row.introduce();
        play(100);
        expect(vi.getTimerCount()).toBe(0);
        vi.advanceTimersByTime(3000);

        expect(shown()).toEqual([]);
    });

    it('is taken while a name is opening, whose loop then stops', () => {
        row.introduce();
        vi.advanceTimersByTime(1550);
        expect(vi.getTimerCount()).toBe(1);
        row.play(16);

        expect(vi.getTimerCount()).toBe(0);
    });

    it('closes at once when a card is taken from it', () => {
        play(1200);
        turn(1, 'held');
        row.check();
        expect([0, 1, 2].map(wide)).toEqual([51, 51, 51]);
        row.rest();
        expect(vi.getTimerCount()).toBe(0);

        turn(1, 'pinned');
        expect(row.seat).toBeDefined();
        play(500);
        expect(wide(0)).toBeLessThan(45);
    });
});

it('does nothing more once stopped', () => {
    row.look(0);
    vi.advanceTimersByTime(32);
    row.leave('keyboard', 100);
    const before = wide(0);
    row.stop();
    vi.advanceTimersByTime(5000);
    expect(wide(0)).toBe(before);

    row.look(0);
    vi.advanceTimersByTime(1500);
    expect(shown()).toEqual([0]);
});
