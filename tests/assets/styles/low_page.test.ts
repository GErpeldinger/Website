import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOW_AND_NARROW, LOW_PAGE } from '../../../assets/game/projection/view';

// A stylesheet can't share a media query: each of theirs about a low page is one the game knows.
const known = [
    LOW_PAGE,
    `(640px <= width < ${String(LOW_AND_NARROW)}px) and (height <= 500px)`,
];
// The dock's labels, on a wide page that is not low.
const others = [
    '(width > 860px) and (height > 500px)',
    // Where a mouse takes the cigarette from him.
    '(pointer: fine) and (width > 860px) and (height > 500px)',
];

const queriesOf = (css: string): string[] =>
    [...css.matchAll(/@media ([^{]+) \{/g)].flatMap(([, list = '']) =>
        list.split(',').map((query) => query.replace(/\s+/g, ' ').trim()),
    );
const about = (css: string): string[] =>
    queriesOf(css).filter((query) => /height [<>]=? ?[45]\d\dpx/.test(query));

describe('the media queries of a low page', () => {
    it('would be caught with another limit', () => {
        const css =
            '@media (width <= 480px), (width >= 640px) and\n (height <= 490px) {';

        expect(about(css)).toEqual(['(width >= 640px) and (height <= 490px)']);
        expect(known).not.toContain(about(css)[0]);
    });

    it('are the same in every stylesheet and in the game', () => {
        const found = globSync('assets/styles/**/*.css').flatMap((file) =>
            about(readFileSync(file, 'utf8')),
        );

        expect(found).toContain(known[0]);
        expect(found).toContain(known[1]);
        expect([...known, ...others]).toEqual(
            expect.arrayContaining([...new Set(found)]),
        );
    });
});
