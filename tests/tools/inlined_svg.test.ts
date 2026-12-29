import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The production policy refuses an inline style, and nothing says so before a browser does: these
// drawings are put in the page as they are, by the scripts and the templates.
const inlineStyles = (svg: string): string[] =>
    svg.match(/<style\b|\sstyle\s*=/gi) ?? [];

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
});
