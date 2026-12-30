import { afterEach, describe, expect, it, vi } from 'vitest';
import { splitWords } from '../../../../assets/game/page/split';
import { select } from '../dom';

const page = `<main><p>
    <span data-split="block" data-physics="block"><span>w</span><span>e</span><span>b</span></span>
    <span><span data-physics="letter">n</span></span>
</p></main>`;

const pieces = (): string[] =>
    [...document.querySelectorAll('[data-physics]')].map(
        (piece) =>
            `${piece.getAttribute('data-physics') ?? ''} ${piece.textContent}`,
    );

const roomy = (matches: boolean): void => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
        (query) =>
            ({
                matches:
                    matches && query === '(width > 860px) and (height > 500px)',
            }) as MediaQueryList,
    );
};

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

describe('splitWords', () => {
    it('makes a piece of each letter where the page has the room', () => {
        document.body.innerHTML = page;
        roomy(true);

        splitWords(select('main'));

        expect(pieces()).toEqual([
            'letter w',
            'letter e',
            'letter b',
            'letter n',
        ]);
    });

    it('leaves the word whole elsewhere, and puts it back together on the way there', () => {
        document.body.innerHTML = page;
        roomy(false);

        splitWords(select('main'));
        expect(pieces()).toEqual(['block web', 'letter n']);

        roomy(true);
        splitWords(select('main'));
        roomy(false);
        splitWords(select('main'));
        expect(pieces()).toEqual(['block web', 'letter n']);
    });

    it('hands the page back as the server wrote it', () => {
        document.body.innerHTML = page;
        const before = document.body.innerHTML;
        roomy(true);
        splitWords(select('main'));

        splitWords(select('main'), false);

        expect(document.body.innerHTML).toBe(before);
    });
});
