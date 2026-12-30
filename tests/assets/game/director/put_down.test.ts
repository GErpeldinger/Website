import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    putBesideHim,
    putOnName,
} from '../../../../assets/game/director/put_down';
import { rect } from '../dom';
import { place, watchTheHand } from './hand_fixture';

const { frames, seen } = watchTheHand();

beforeEach(() => {
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(
        1000,
    );
});

// It falls from his mouth: a stick at (300, 690).
const knockOff = (then: () => void): undefined => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('lost-cigarette');
    svg.getBoundingClientRect = (): DOMRect => rect(290, 680, 20, 20);
    document.body.append(svg);
    then();
};

const him = (x: number, size = 1): void => {
    const [width, height] = [56 * size, 72 * size];
    const box = rect(x - width / 2, 650 - height / 2, width, height);
    place({ pose: 'stand' }, box);
};

describe('his cigarette on the name', () => {
    it('is put down on the top of the first letter, 0.7 s after it fell', () => {
        place({ physics: 'letter' }, rect(50, 140, 60, 100));
        place({ physics: 'letter' }, rect(110, 140, 60, 100));

        expect(putOnName(knockOff)).toBeUndefined();

        frames.step(6);
        expect(seen).toEqual([]);
        frames.step(1);
        expect(seen).toEqual([['pointerdown', 300, 690]]);
        frames.step(60);
        expect(seen.slice(1)).toEqual([['pointerup', 80, 140]]);
        expect(frames.pending()).toBe(0);
    });

    it('says so when there is no name, or when it does not fall', () => {
        expect(putOnName(knockOff)).toBe('There is no name on the page.');

        place({ physics: 'letter' });
        expect(putOnName(() => 'He has none.')).toBe('He has none.');
        expect(seen).toEqual([]);
    });

    it('is left alone if it is gone by then', () => {
        place({ physics: 'letter' });
        putOnName((then) => {
            then();
            return undefined;
        });
        frames.step(20);

        expect(seen).toEqual([]);
        expect(frames.pending()).toBe(0);
    });
});

describe('his cigarette on a piece beside him', () => {
    it.each([
        { x: 499, to: 584 },
        { x: 500, to: 415 },
        // 35 px more, for one twice as big.
        { x: 499, to: 619, size: 2 },
    ])('lays a link on his roomier side, from $x', ({ x, to, size }) => {
        place({ physics: 'link' }, rect(0, 400, 100, 40));
        him(x, size);
        const knock = vi.fn(knockOff);

        expect(putBesideHim(knock)).toBeUndefined();
        expect(knock).not.toHaveBeenCalled();
        frames.step(80);

        expect(knock).toHaveBeenCalledOnce();
        // The link, then the cigarette on its top, where the page says it is.
        expect(seen).toEqual([
            ['pointerdown', 50, 420],
            ['pointerup', to, 650],
            ['pointerdown', 300, 690],
            ['pointerup', 50, 400],
        ]);
    });

    it('says so when he or the links are not on the page', () => {
        const refusal = 'He, or a link to lay beside him, is not on the page.';
        him(300);
        expect(putBesideHim(knockOff)).toBe(refusal);

        document.body.innerHTML = '';
        place({ physics: 'link' });
        expect(putBesideHim(knockOff)).toBe(refusal);
        expect(seen).toEqual([]);
    });
});
