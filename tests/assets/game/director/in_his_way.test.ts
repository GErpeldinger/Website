import { describe, expect, it, vi } from 'vitest';
import { blockHisWay } from '../../../../assets/game/director/in_his_way';
import { rect } from '../dom';
import { place, watchTheHand, type Seen } from './hand_fixture';

const { frames, seen } = watchTheHand();

const screen = (width: number): void => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(
        width,
    );
};

// His picture, with its middle at (x, 650), and two links 100 px wide and a block of 300 above him.
const stage = (x: number, size = 1): void => {
    const [width, height] = [56 * size, 72 * size];
    const box = rect(x - width / 2, 650 - height / 2, width, height);
    place({ pose: 'stand' }, box);
    place({ physics: 'block' }, rect(0, 0, 10, 10));
    place({ physics: 'block' }, rect(0, 0, 20, 10));
    place({ physics: 'link' }, rect(0, 400, 100, 40));
    place({ physics: 'link' }, rect(100, 400, 100, 40));
    place({ physics: 'block' }, rect(400, 200, 300, 80));
};

// Where each piece is put down, in the order.
const laid = (): number[] =>
    seen
        .filter(([type]) => type === 'pointerup')
        .map(([, x, y]) => {
            expect(y).toBe(650);
            return x;
        });

describe('laying pieces in his way', () => {
    it('puts the links, then the last block, in a row on his roomier side', () => {
        screen(1000);
        stage(200);
        const knockOff = vi.fn();

        expect(blockHisWay(knockOff)).toBeUndefined();
        expect(knockOff).not.toHaveBeenCalled();
        frames.step(200);

        // 45 px from him, and 10 px apart.
        expect(laid()).toEqual([295, 405, 615]);
        expect(knockOff).toHaveBeenCalledOnce();
    });

    it('starts farther from him the bigger he is', () => {
        screen(1000);
        stage(200, 2);

        blockHisWay(vi.fn());
        frames.step(200);

        expect(laid()).toEqual([340, 450, 660]);
    });

    it.each([
        [500, [405, 295]],
        [499, [594, 704]],
    ])('is to his left from the middle on: %d', (x, places) => {
        screen(1000);
        stage(x);

        blockHisWay(vi.fn());
        frames.step(200);

        expect(laid()).toEqual(places);
    });

    it('leaves out what would not leave 50 px for the cigarette', () => {
        const with2nd = 45 + 100 + 10 + 100 + 50;
        screen(100 + with2nd);
        stage(100);
        blockHisWay(vi.fn());
        frames.step(200);
        expect(laid()).toHaveLength(2);

        document.body.innerHTML = '';
        seen.length = 0;
        screen(100 + with2nd - 1);
        stage(100);
        blockHisWay(vi.fn());
        frames.step(200);
        expect(laid()).toHaveLength(1);
    });

    it('says so when he is not there, or when nothing fits', () => {
        expect(blockHisWay(vi.fn())).toBe('The monkey is not on the page.');

        screen(300);
        stage(150);
        const knockOff = vi.fn();
        expect(blockHisWay(knockOff)).toBe('No piece fits beside him here.');
        frames.step(50);
        expect(seen).toEqual([]);
        expect(knockOff).not.toHaveBeenCalled();
    });
});

describe('the cigarette', () => {
    const lost = (box: DOMRect): void => {
        const svg = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'svg',
        );
        svg.classList.add('lost-cigarette');
        svg.getBoundingClientRect = (): DOMRect => box;
        document.body.append(svg);
    };
    // The pieces are laid, and it falls where he stands: what the hand then does.
    const thrown = (width: number, x: number): Seen => {
        screen(width);
        stage(x);
        blockHisWay((then) => {
            lost(rect(x - 10, 670, 20, 20));
            seen.length = 0;
            then();
        });
        while (document.querySelector('.lost-cigarette') === null) {
            frames.step(1);
        }
        frames.step(2);
        expect(seen).toEqual([]);
        frames.step(1);
        expect(seen).toEqual([['pointerdown', x, 680]]);
        frames.step(20);
        return seen.slice(1);
    };

    it('is thrown over them 0.3 s after it fell, 25 px a frame at most', () => {
        expect(thrown(1000, 200)).toEqual([['pointerup', 350, 608]]);
    });

    it('is thrown to the other side when they lie there', () => {
        expect(thrown(1000, 800)).toEqual([['pointerup', 650, 608]]);
    });

    it('is thrown less hard where the side is near', () => {
        // 280 px to it, so 10 px a frame.
        expect(thrown(380, 100)).toEqual([['pointerup', 160, 608]]);
    });

    it('is left alone if it is gone by then', () => {
        screen(1000);
        stage(200);
        blockHisWay((then) => {
            seen.length = 0;
            then();
        });

        frames.step(200);

        expect(seen).toEqual([]);
        expect(frames.pending()).toBe(0);
    });
});
