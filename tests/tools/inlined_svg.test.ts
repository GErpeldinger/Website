import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The production policy refuses an inline style, and nothing says so before a browser does: these
// drawings are put in the page as they are, by the scripts and the templates.
const inlineStyles = (svg: string): string[] =>
    svg.match(/<style\b|\sstyle\s*=/gi) ?? [];

// How many numbers each command of a path takes: a browser stops drawing at the first one that is short of some.
const TAKES: Record<string, number> = {
    m: 2,
    l: 2,
    h: 1,
    v: 1,
    c: 6,
    s: 4,
    q: 4,
    t: 2,
    a: 7,
    z: 0,
};
// The two flags of an arc may touch what follows them.
const arcs = (numbers: string): string =>
    numbers.replace(
        /((?:[-+]?[\d.]+[\s,]*){3})([01])[\s,]*([01])[\s,]*/g,
        '$1$2 $3 ',
    );
const brokenPaths = (svg: string): string[] =>
    [...svg.matchAll(/\sd="([^"]*)"/g)].flatMap(([, path = '']) =>
        [...path.matchAll(/([a-df-z])([^a-df-z]*)/gi)].flatMap(
            ([part, command = '', numbers = '']) => {
                const takes = TAKES[command.toLowerCase()] ?? NaN;
                const has = (
                    (takes === 7 ? arcs(numbers) : numbers).match(
                        /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi,
                    ) ?? []
                ).length;
                const whole =
                    takes === 0 ? has === 0 : has > 0 && has % takes === 0;
                return whole ? [] : [part];
            },
        ),
    );

describe('the drawings put in the page', () => {
    it.each([
        '<svg><style>path { fill: red }</style></svg>',
        '<svg><style/></svg>',
        '<svg><path style="fill: red"/></svg>',
        "<svg><path d=''\n style = 'fill: red'/></svg>",
    ])('would be caught with an inline style: %s', (svg) => {
        expect(inlineStyles(svg)).toHaveLength(1);
    });

    it('may name a class after a style', () => {
        expect(
            inlineStyles('<svg><path class="style" data-style="a"/></svg>'),
        ).toEqual([]);
    });

    const drawings = globSync('assets/**/*.svg');

    it('are found', () => {
        expect(drawings).toContain('assets/game/look/monkey.svg');
    });

    it.each(drawings)('has no inline style: %s', (drawing) => {
        expect(inlineStyles(readFileSync(drawing, 'utf8'))).toEqual([]);
    });

    it.each([
        ['M1 2Q3 4 5 6 7 8z', 'Q3 4 5 6 7 8'],
        ['M1 2C3 4 5 6 7 8L9z', 'L9'],
        ['M1 2z3', 'z3'],
        ['M1 2h', 'h'],
        ['M1 2a3 3 0 1 0 4', 'a3 3 0 1 0 4'],
        ['M1 2e3 4', 'M1 2e3 4'],
    ])('would be caught with a path cut short: %s', (path, part) => {
        expect(brokenPaths(`<svg><path d="${path}"/></svg>`)).toEqual([part]);
    });

    it.each([
        'M.5-.5 1-1h0V-2zM1e-2 3',
        'M1 2a4.6 4.6 0 0 1-.5-7a3 3 0 104 5z',
    ])('may have a path written short: %s', (path) => {
        expect(brokenPaths(`<svg><path d="${path}"/></svg>`)).toEqual([]);
    });

    it.each(drawings)('has every path whole: %s', (drawing) => {
        expect(brokenPaths(readFileSync(drawing, 'utf8'))).toEqual([]);
    });
});
