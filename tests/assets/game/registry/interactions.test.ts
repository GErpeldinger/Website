import { describe, expect, it } from 'vitest';
import {
    bodiesIn,
    gaps,
    lifeIn,
    namesInCode,
    page,
    plans,
    projectedIn,
    sectionsOf,
    statesIn,
    toolsIn,
} from './interactions';

// docs/interactions.md says how everything acts on everything. The first block is the gate; the
// others prove it can fail.

const real = (markdown: string): string[] =>
    gaps({ markdown, names: namesInCode(), sections: plans() });

describe('the page as it is', () => {
    it('has a row, a column and a known state for everything in the game', () => {
        expect(real(page())).toEqual([]);
    });

    it('would fail without the rows of an element, or with a cell left empty', () => {
        const markdown = page();
        const tornado = /^\| Tornado +\| (?!`).*\n/gmu;
        const gone = real(markdown.replace(tornado, ''));
        const [empty, ...others] = real(
            markdown.replace(/\| nothing +\|/u, '| |'),
        );

        expect(gone).toHaveLength(3);
        for (const gap of gone) {
            expect(gap).toMatch(/^"Tornado" has no row in the table of /u);
        }
        expect(empty).toMatch(/^The cell .+ is empty: write "nothing"/u);
        expect(others).toEqual([]);
    });
});

const tables = (cell = 'nothing', last = 'nothing'): string => `
| Element | In the code |
| ------- | ----------- |
| Bomb    | \`tool:bomb\` \`body:BOMB\` |
| Monkey  | \`actor:monkey\` |
| Cat     | not yet |

| Who acts | Bomb |
| --- | --- |
| Bomb | ${cell} |
| Monkey | nothing |

| Who acts | Monkey |
| --- | --- |
| Bomb | Burns him **built** |
| Monkey | nothing |

| To come | All |
| --- | --- |
| From Cat | nothing |
| On Cat | nothing |

| The visitor… | Monkey | Counter |
| --- | --- | --- |
| waits | ${last} | — |
`;

const names = ['tool:bomb', 'body:BOMB', 'actor:monkey'];

const gapsIn = (markdown: string, inCode = names): string[] =>
    gaps({ markdown, names: inCode, sections: ['he-climbs'] });

describe('what it catches', () => {
    it('nothing when every cell is filled', () => {
        expect(gapsIn(tables())).toEqual([]);
        expect(
            gapsIn(
                tables(
                    'Kicks it **built**<br>Eats it **planned**: [up](todo.md#he-climbs)<br>Sings **to decide**',
                ),
            ),
        ).toEqual([]);
    });

    it('something new in the code, and something gone from it', () => {
        expect(gapsIn(tables(), [...names, 'tool:glue'])).toEqual([
            '"tool:glue" is in the code, and is no element',
        ]);
        expect(gapsIn(tables(), names.slice(1))).toEqual([
            '"tool:bomb" is an element, and not in the code',
        ]);
    });

    it('an element without its rows or its column', () => {
        const glue = tables().replace(
            '| Cat ',
            '| Glue | `tool:glue` |\n| Dog | not yet |\n| Cat ',
        );

        expect(gapsIn(glue, [...names, 'tool:glue'])).toEqual([
            '"Glue" has no row in the table of Bomb',
            '"Glue" has no row in the table of Monkey',
            '"Glue" has no column',
            '"From Dog" has no row',
            '"On Dog" has no row',
        ]);
    });

    it.each([
        ['', 'is empty: write "nothing" if nothing happens'],
        [
            'Kicks it',
            'needs one known state (built, planned with its section of todo.md, to decide) in "Kicks it"',
        ],
        [
            'Kicks it **built**<br>Eats it **maybe**',
            'needs one known state (built, planned with its section of todo.md, to decide) in "Eats it **maybe**"',
        ],
        [
            'Eats it **planned**',
            'needs one known state (built, planned with its section of todo.md, to decide) in "Eats it **planned**"',
        ],
        [
            'Kicks it **built',
            'needs one known state (built, planned with its section of todo.md, to decide) in "Kicks it **built"',
        ],
        [
            'Kicks it **built** **to decide**',
            'needs one known state (built, planned with its section of todo.md, to decide) in "Kicks it **built** **to decide**"',
        ],
        [
            'Kicks it **built** and eats it **built**',
            'needs one known state (built, planned with its section of todo.md, to decide) in "Kicks it **built** and eats it **built**"',
        ],
        [
            '**built**',
            'needs one known state (built, planned with its section of todo.md, to decide) in "**built**"',
        ],
    ])('the cell "%s"', (cell, wrong) => {
        expect(gapsIn(tables(cell))).toEqual([
            `The cell "Bomb" → "Bomb" ${wrong}`,
        ]);
        expect(gapsIn(tables('nothing', cell))).toEqual([
            `The cell "waits" → "Monkey" ${wrong}`,
        ]);
    });
});

describe('what it catches besides', () => {
    it('a section that is gone, whatever the state beside it', () => {
        const dead = 'links to "gone", which is no section of todo.md';

        expect(
            gapsIn(tables('Eats it **planned**: [up](todo.md#gone)')),
        ).toEqual([`Line 10 ${dead}`]);
        expect(gapsIn(tables('As [there](todo.md#gone) **built**'))).toEqual([
            `Line 10 ${dead}`,
        ]);
        expect(gapsIn(`See [it](todo.md#gone).\n${tables()}`)).toEqual([
            `Line 1 ${dead}`,
        ]);
    });

    it('a table that is gone', () => {
        expect(gapsIn(tables().replace('| The visitor… ', '| Else '))).toEqual([
            'No table starts with "The visitor…"',
        ]);
    });
});

describe('what it reads in the code', () => {
    it('a tool of the dock, wherever its icon is', () => {
        expect(
            toolsIn(`
                {{ include('partials/dock_tool.html.twig', {icon: 'grab', label: 'a'}) }}
                {{ include('partials/dock_tool.html.twig', {label: 'b', 'icon': "glue-gun"}) }}
                {{ include("partials/dock_tool.html.twig", {label: 'c'}) }}
                {{ include('other.html.twig', {icon: 'no'}) }}`),
        ).toEqual(['grab', 'glue-gun', '?']);
    });

    it('what is projected, whatever the order of its attributes', () => {
        expect(
            projectedIn(`
                <p data-projectable="block" data-action="a->b" data-controller="board">
                <p data-controller='clock' data-action="a->b" data-projectable>
                <p data-projectable="block"><p data-controller="no">
                {{ include('x', {'data-projectable': 'block'}) }}`),
        ).toEqual(['board', 'clock', '?', '?']);
    });

    it('a collision category, however it is written', () => {
        expect(
            bodiesIn(`
                ({ category: DRONE_2, mask: GROUND | (walled ? SIDE : 0), group: 0 })
                ({ category: bird, mask: 0 }) ({ category: 256 })
                const wallFilter = (category: number) => ({ category, mask: 0xffff })
                wallFilter(ROOF)`),
        ).toEqual(['DRONE_2', 'bird', '256', 'ROOF', 'GROUND', 'SIDE']);
    });
});

it('reads the states of a piece from what changes in it', () => {
    expect(
        statesIn(`interface Piece {
    readonly id: number;
    // pinned: no field
    pinned: boolean;
    lit: Box | undefined;
}
interface Other {
    open: boolean;
}`),
    ).toEqual(['pinned', 'lit']);
    expect(statesIn('')).toEqual([]);
});

it('reads what lives in a scene, if anything does', () => {
    expect(lifeIn('{"life": {"squirrel": {}, "cat": {}}}')).toEqual([
        'squirrel',
        'cat',
    ]);
    expect(lifeIn('{}')).toEqual([]);
});

describe('namesInCode', () => {
    it('finds something in each place it looks', () => {
        expect(namesInCode()).toEqual(
            expect.arrayContaining([
                'tool:gravity',
                'actor:monkey',
                'kind:letter',
                'body:BOMB',
                'body:SIDE',
                'state:planted',
                'art:drone',
                'scene:house',
                'life:squirrel',
                'projected:board',
            ]),
        );
    });
});

describe('sectionsOf', () => {
    it('names a heading as GitHub does', () => {
        expect(
            sectionsOf('# To do\n\ntext\n\n## Beside, at any time\n'),
        ).toEqual(['to-do', 'beside-at-any-time']);
    });
});
