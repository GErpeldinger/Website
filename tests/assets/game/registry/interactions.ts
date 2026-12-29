/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { registered } from '../../../../assets/game/registry/behaviours';
import { root } from './consistency';

// How the tables of docs/interactions.md start: the first cell of each kind.
const ELEMENTS = 'Element';
const CROSSED = 'Who acts';
const TO_COME = 'To come';
const REACTIONS = 'The visitor…';

const read = (path: string): string => readFileSync(join(root, path), 'utf8');

const filesIn = (directory: string, ending: string): string[] =>
    readdirSync(join(root, directory), { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith(ending))
        .map((file) => basename(file, ending));

const found = (text: string, pattern: RegExp): string[] =>
    [...text.matchAll(pattern)].map(([, name = '']) => name);

const textOf = (directory: string, ending: string): string =>
    readdirSync(join(root, directory), { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith(ending))
        .map((file) => read(join(directory, file)))
        .join('\n');

// What the patterns below can't name is '?', which is no element: it fails instead of being missed.
const UNREAD = '?';

// The tools of the dock, by their icon, wherever it stands among what the partial is given.
export const toolsIn = (templates: string): string[] =>
    templates
        .split(/dock_tool\.html\.twig['"]/u)
        .slice(1)
        .map(
            (given) =>
                /\bicon['"]?\s*:\s*['"]([^'"]+)/u.exec(
                    given.split('include(')[0] ?? '',
                )?.[1] ?? UNREAD,
        );

// What the hologram projects, by its controller. A quoted attribute may hold a `>`.
export const projectedIn = (templates: string): string[] => {
    const tags = found(templates, /(<\w(?:[^>"']|"[^"]*"|'[^']*')*>)/gu).filter(
        (tag) => tag.includes('data-projectable'),
    );
    const marks = found(templates, /(data-projectable)/gu);
    return [
        ...tags.map(
            (tag) => /data-controller=["']([^"']+)/u.exec(tag)?.[1] ?? UNREAD,
        ),
        ...marks.slice(tags.length).map(() => UNREAD),
    ];
};

// The collision categories: what a filter is given, or lets collide.
export const bodiesIn = (source: string): string[] => [
    ...found(source, /\bcategory\s*:\s*(?!number\b)([^\s,})]+)/gu),
    ...found(source, /\bwallFilter\(\s*([^\s,)]+)/gu),
    ...found(source, /\bmask\s*:\s*([^,}]+)/gu).flatMap((mask) =>
        found(mask, /\b([A-Z][A-Z\d_]*)\b/gu),
    ),
];

// What lives in a scene, by its name there.
export const lifeIn = (scene: string): string[] =>
    Object.keys((JSON.parse(scene) as { life?: object }).life ?? {});

// What a piece can be in turn: the fields of `Piece` that change.
export const statesIn = (source: string): string[] =>
    found(
        /interface Piece \{(.*?)^\}/msu.exec(source)?.[1] ?? '',
        /^ {4}(\w+):/gmu,
    );

// Everything in the game that can act on something or be acted on, by the name the code gives it.
export const namesInCode = (): string[] => {
    const templates = textOf('templates', '.twig');
    const kinds = JSON.parse(read('assets/game/physics/kinds.json')) as {
        kinds: Record<string, unknown>;
    };
    const scenes = readdirSync(join(root, 'assets/game/projection')).filter(
        (file) => file.endsWith('.json'),
    );
    const names = {
        tool: toolsIn(templates),
        actor: registered.map(({ actor }) => actor),
        kind: Object.keys(kinds.kinds),
        state: statesIn(read('assets/game/physics/pieces.ts')),
        body: bodiesIn(textOf('assets/game/physics', '.ts')),
        art: filesIn('assets/game', '.svg'),
        scene: scenes.map((file) => basename(file, '.json')),
        life: scenes.flatMap((file) =>
            lifeIn(read(`assets/game/projection/${file}`)),
        ),
        projected: projectedIn(templates),
    };
    return [
        ...new Set(
            Object.entries(names).flatMap(([source, list]) =>
                list.map((name) => `${source}:${name}`),
            ),
        ),
    ];
};

export const page = (): string => read('docs/interactions.md');

// The anchors of the sections of docs/todo.md, as GitHub makes them.
export const sectionsOf = (markdown: string): string[] =>
    found(markdown, /^#+ (.+)$/gmu).map((heading) =>
        heading
            .toLowerCase()
            .replace(/[^\p{L}\p{N} _-]/gu, '')
            .replaceAll(' ', '-'),
    );

export const plans = (): string[] => sectionsOf(read('docs/todo.md'));

interface Table {
    columns: string[];
    rows: { name: string; cells: string[] }[];
}

const cellsOf = (line: string): string[] =>
    line
        .trim()
        .replace(/^\||\|$/gu, '')
        .split('|')
        .map((cell) => cell.trim());

// The tables whose first cell is `corner`.
const tablesOf = (markdown: string, corner: string): Table[] =>
    found(markdown, /((?:^\|.*\n?)+)/gmu).flatMap((block) => {
        const [head = [], , ...rows] = block.trim().split('\n').map(cellsOf);
        const [first, ...columns] = head;
        return first === corner
            ? [
                  {
                      columns,
                      rows: rows.map(([name = '', ...cells]) => ({
                          name,
                          cells,
                      })),
                  },
              ]
            : [];
    });

// One state, at the end: no other asterisk.
const STATE =
    /^[^*]*[^*\s] \*\*(?:(?:built|to decide)\*\*|planned\*\*: \[[^\]*]+\]\(todo\.md#[^)*]+\))$/u;

// What is wrong with one cell, or undefined.
const wrongIn = (cell: string): string | undefined => {
    if (cell === '') {
        return 'is empty: write "nothing" if nothing happens';
    }
    const line = cell
        .split('<br>')
        .map((text) => text.trim())
        .find((text) => !STATE.test(text));
    return cell === 'nothing' || line === undefined
        ? undefined
        : `needs one known state (built, planned with its section of todo.md, to decide) in "${line}"`;
};

export interface Interactions {
    // docs/interactions.md.
    markdown: string;
    names: readonly string[];
    sections: readonly string[];
}

// What docs/interactions.md lacks, one sentence each.
export const gaps = ({ markdown, names, sections }: Interactions): string[] => {
    const elements = tablesOf(markdown, ELEMENTS).flatMap(({ rows }) =>
        rows.map(({ name, cells }) => ({
            name,
            inCode: found(cells.join(' '), /`([^`]+)`/gu),
        })),
    );
    const crossed = tablesOf(markdown, CROSSED);
    const toCome = tablesOf(markdown, TO_COME);
    const claimed = elements.flatMap(({ inCode }) => inCode);
    const hasRow = ({ rows }: Table, name: string): boolean =>
        rows.some((row) => row.name === name);
    return [
        ...[ELEMENTS, CROSSED, TO_COME, REACTIONS]
            .filter((corner) => tablesOf(markdown, corner).length === 0)
            .map((corner) => `No table starts with "${corner}"`),
        // Wherever it stands: in a cell, or in the text.
        ...markdown.split('\n').flatMap((line, index) =>
            found(line, /todo\.md#([^)\s]+)/gu)
                .filter((section) => !sections.includes(section))
                .map(
                    (section) =>
                        `Line ${String(index + 1)} links to "${section}", which is no section of todo.md`,
                ),
        ),
        ...names
            .filter((name) => !claimed.includes(name))
            .map((name) => `"${name}" is in the code, and is no element`),
        ...claimed
            .filter((name) => !names.includes(name))
            .map((name) => `"${name}" is an element, and not in the code`),
        ...elements.flatMap(({ name, inCode }) =>
            inCode.length > 0
                ? [
                      ...crossed
                          .filter((table) => !hasRow(table, name))
                          .map(
                              ({ columns }) =>
                                  `"${name}" has no row in the table of ${columns.join(', ')}`,
                          ),
                      ...(crossed.some(({ columns }) => columns.includes(name))
                          ? []
                          : [`"${name}" has no column`]),
                  ]
                : [`From ${name}`, `On ${name}`]
                      .filter((row) => !toCome.some((t) => hasRow(t, row)))
                      .map((row) => `"${row}" has no row`),
        ),
        ...[
            ...crossed,
            ...toCome,
            // The counter is no interaction.
            ...tablesOf(markdown, REACTIONS).map(({ columns, rows }) => ({
                columns: columns.filter((column) => column !== 'Counter'),
                rows,
            })),
        ].flatMap(({ columns, rows }) =>
            rows.flatMap(({ name, cells }) =>
                columns.flatMap((column, index) => {
                    const wrong = wrongIn(cells[index] ?? '');
                    return wrong === undefined
                        ? []
                        : [`The cell "${name}" → "${column}" ${wrong}`];
                }),
            ),
        ),
    ];
};
