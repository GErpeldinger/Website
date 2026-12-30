import { spawnSync } from 'node:child_process';
import {
    cpSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
    componentCss,
    components,
    regenerate,
} from '../../config/tools/design-sidecar.ts';
import type { ComponentConfig } from '../../config/tools/design-sidecar.ts';

const config = (over: Partial<ComponentConfig> = {}): ComponentConfig => ({
    file: 'x.css',
    preamble: '',
    ...over,
});

const configOf = (name: string): ComponentConfig => {
    const found = components[name];
    if (found === undefined) {
        throw new Error(name);
    }
    return found;
};

describe('componentCss', () => {
    it('strips comments, prefixes classes, squashes whitespace and keeps order', () => {
        const css =
            '/* c */\n.card:focus-visible,\n.card > .tag {\n  color: red; /* d\n e */\n  transition:\n    a 1s,\n    b 2s;\n}';
        expect(componentCss(css, config())).toBe(
            '.ds-card:focus-visible, .ds-card > .ds-tag { color: red; transition: a 1s, b 2s; }',
        );
    });

    it('does not touch numbers in values', () => {
        expect(componentCss('.a { line-height: 1.35; }', config())).toBe(
            '.ds-a { line-height: 1.35; }',
        );
    });

    it('keeps !important', () => {
        expect(componentCss('.a { b: c !important; }', config())).toBe(
            '.ds-a { b: c !important; }',
        );
    });

    it('keeps braces, semicolons and comment openers inside a string in a value', () => {
        expect(
            componentCss(
                '.a { content: "}/* ; {"; width: calc(1px + 2px); }',
                config(),
            ),
        ).toBe('.ds-a { content: "}/* ; {"; width: calc(1px + 2px); }');
    });

    it('renames classes only, not a dot in a quoted attribute value', () => {
        expect(
            componentCss(
                '.a[href$=\'.pdf\'], .b:not(.c)[x="a.b"] { d: e }',
                config(),
            ),
        ).toBe('.ds-a[href$=\'.pdf\'], .ds-b:not(.ds-c)[x="a.b"] { d: e; }');
    });

    it('renames with the explicit map first', () => {
        expect(
            componentCss(
                '.dock-tools {a: b} .dock-tool {c: d}',
                config({ classes: { 'dock-tools': 'ds-dock' } }),
            ),
        ).toBe('.ds-dock { a: b; } .ds-dock-tool { c: d; }');
    });

    it('puts the preamble first', () => {
        expect(
            componentCss('.a {b: c}', config({ preamble: '.ds-a { x: y; }' })),
        ).toBe('.ds-a { x: y; } .ds-a { b: c; }');
    });

    it('nests rules in a media and unwraps a layer', () => {
        const css =
            '@layer blocks { .a { b: c } @media (hover: hover) { .a:hover { d: e } } }';
        expect(componentCss(css, config())).toBe(
            '.ds-a { b: c; } @media (hover: hover) { .ds-a:hover { d: e; } }',
        );
    });

    it('drops rules by their shipped selector, anywhere', () => {
        const css =
            '.dock { a: b } .dock-tools { c: d } @media (x) { .dock { e: f } .g { h: i } }';
        expect(
            componentCss(
                css,
                config({
                    classes: { 'dock-tools': 'ds-dock' },
                    dropRules: ['.dock'],
                }),
            ),
        ).toBe('.ds-dock { c: d; } @media (x) { .ds-g { h: i; } }');
    });

    it('drops an at-rule whole, and one left empty', () => {
        const css =
            '@media print { .a { b: c } } @media (x) { .e { f: g } } .d { e: f }';
        expect(
            componentCss(
                css,
                config({ dropAtRules: ['@media print'], dropRules: ['.e'] }),
            ),
        ).toBe('.ds-d { e: f; }');
    });

    it('drops declarations, and a rule left with none', () => {
        const css = '.a { b: c; d: e } .f { g: h }';
        expect(
            componentCss(
                css,
                config({ dropDeclarations: { '.a': ['b'], '.f': ['g'] } }),
            ),
        ).toBe('.ds-a { d: e; }');
    });

    it('replaces a declaration in place and adds a missing one first', () => {
        const css = '.a { x: 1; display: flex; y: 2 } .b { z: 3 }';
        expect(
            componentCss(
                css,
                config({
                    setDeclarations: {
                        '.a': { display: 'inline-flex' },
                        '.b': { display: 'block' },
                    },
                }),
            ),
        ).toBe(
            '.ds-a { x: 1; display: inline-flex; y: 2; } .ds-b { display: block; z: 3; }',
        );
    });

    it('applies the declaration edits to the top-level rule only', () => {
        const css = '.a { x: 1; y: 2 } @media (m) { .a { x: 3; y: 4 } }';
        expect(
            componentCss(
                css,
                config({
                    dropDeclarations: { '.a': ['y'] },
                    setDeclarations: { '.a': { x: '9' } },
                }),
            ),
        ).toBe('.ds-a { x: 9; } @media (m) { .ds-a { x: 3; y: 4; } }');
    });

    it.each([
        ['nesting', '.a { .b { c: d } }'],
        ['a nested &', '.a { &:hover { c: d } }'],
        ['a top-level &', '& .a { b: c }'],
        ['@import', "@import 'x.css'; .a { b: c }"],
        ['another at-rule', '@supports (a: b) { .a { b: c } }'],
    ])('refuses %s', (_, css) => {
        expect(() => componentCss(css, config())).toThrow(/not supported/);
    });

    it('refuses an unclosed block', () => {
        expect(() => componentCss('.a { b: c', config())).toThrow();
    });

    it.each([
        ['classes', { classes: { nope: 'ds-x' } }, 'classes nope'],
        ['dropRules', { dropRules: ['.nope'] }, 'dropRules .nope'],
        [
            'dropAtRules',
            { dropAtRules: ['@media print'] },
            'dropAtRules @media print',
        ],
        [
            'dropDeclarations rule',
            { dropDeclarations: { '.nope': ['b'] } },
            'dropDeclarations .nope b',
        ],
        [
            'dropDeclarations property',
            { dropDeclarations: { '.a': ['nope'] } },
            'dropDeclarations .a nope',
        ],
        [
            'setDeclarations',
            { setDeclarations: { '.nope': { b: 'c' } } },
            'setDeclarations .nope',
        ],
    ] satisfies [string, Partial<ComponentConfig>, string][])(
        'refuses an unused %s key, naming the component and the key',
        (_, over, key) => {
            expect(() =>
                componentCss('.a { b: c }', config(over), 'Thing'),
            ).toThrow(
                new RegExp(
                    `^Thing: the config key "${key}" matched nothing in x.css`,
                ),
            );
        },
    );

    it('does not count a declaration edit inside a media as a match', () => {
        expect(() =>
            componentCss(
                '@media (m) { .a { b: c } }',
                config({ setDeclarations: { '.a': { b: 'd' } } }),
            ),
        ).toThrow(/matched nothing/);
    });

    it('gives a specimen the page reset, the body defaults and the focus ring', () => {
        const css = componentCss('', configOf('Link Pill'));
        expect(css).toContain(
            '.ds-pill, .ds-pill *, .ds-pill *::before, .ds-pill *::after { box-sizing: border-box; margin: 0; }',
        );
        expect(css).toContain(
            '.ds-pill { color: var(--fg); font-family: var(--font); font-size: var(--step-0); font-weight: var(--weight-regular); line-height: 1.5; }',
        );
        expect(css).toContain(
            '.ds-pill:focus-visible, .ds-pill :focus-visible { outline: 2px solid var(--accent);',
        );
    });

    it("refuses a class whose specimen name is another class's mapped name", () => {
        expect(() =>
            componentCss(
                '.dock { a: b } .dock-tools { c: d }',
                config({ classes: { 'dock-tools': 'ds-dock' } }),
            ),
        ).toThrow(/"\.dock" would be renamed "\.ds-dock"/);
    });
});

const read = (file: string): string => readFileSync(file, 'utf8');

const shipped = (): {
    components: { name: string; css: string; html: string }[];
    extra: { a: number };
} => ({
    components: Object.keys(components).map((name) => ({
        name,
        css: 'old',
        html: '<a></a>',
    })),
    extra: { a: 1 },
});

describe('regenerate', () => {
    it('rewrites stale css, reports every component and leaves the other keys alone', () => {
        const result = regenerate(shipped(), read);
        expect(result.drifted).toEqual(Object.keys(components));
        expect(result.sidecar.extra).toEqual({ a: 1 });
        expect(result.sidecar.components.map((c) => c.html)).toEqual(
            Object.keys(components).map(() => '<a></a>'),
        );
        expect(
            result.sidecar.components.every((c) => c.css.startsWith('.ds-')),
        ).toBe(true);
    });

    it('reports nothing for an up to date file', () => {
        expect(
            regenerate(regenerate(shipped(), read).sidecar, read).drifted,
        ).toEqual([]);
    });

    it('refuses a component without a block file', () => {
        const sidecar = shipped();
        sidecar.components.push({ name: 'Nope', css: '', html: '' });
        expect(() => regenerate(sidecar, read)).toThrow(/"Nope"/);
    });

    it('refuses a configured component the sidecar lacks', () => {
        const sidecar = shipped();
        sidecar.components = sidecar.components.filter(
            (c) => c.name !== 'Dock',
        );
        expect(() => regenerate(sidecar, read)).toThrow(
            /no component named "Dock"/,
        );
    });
});

describe('the command', () => {
    const script = fileURLToPath(
        new URL('../../config/tools/design-sidecar.ts', import.meta.url),
    );
    const dirs: string[] = [];

    afterEach(() => {
        for (const dir of dirs.splice(0)) {
            rmSync(dir, { recursive: true, force: true });
        }
    });

    // A project folder with the real blocks and a sidecar whose pill css is `css`, and the command run in it.
    const run = (
        css: string,
        args: string[],
    ): { status: number | null; stderr: string; sidecar: string } => {
        const dir = mkdtempSync(join(tmpdir(), 'sidecar-'));
        dirs.push(dir);
        mkdirSync(join(dir, '.impeccable'));
        cpSync('assets/styles/blocks', join(dir, 'assets/styles/blocks'), {
            recursive: true,
        });
        const sidecar = regenerate(shipped(), read).sidecar;
        sidecar.components[0] = {
            ...(sidecar.components[0] as { name: string; html: string }),
            css,
        };
        writeFileSync(
            join(dir, '.impeccable/design.json'),
            JSON.stringify(sidecar, null, 4),
        );
        const result = spawnSync(process.execPath, [script, ...args], {
            cwd: dir,
            encoding: 'utf8',
        });
        return {
            status: result.status,
            stderr: result.stderr,
            sidecar: readFileSync(join(dir, '.impeccable/design.json'), 'utf8'),
        };
    };

    const pill = (): string =>
        componentCss(
            read('assets/styles/blocks/pill.css'),
            configOf('Link Pill'),
        );

    it('--check fails on a drifted file, naming the fix, and writes nothing', () => {
        const result = run('stale', ['--check']);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('Link Pill');
        expect(result.stderr).toContain('make fmt');
        expect(result.sidecar).toContain('"css": "stale"');
    });

    it('--check passes on an up to date file', () => {
        expect(run(pill(), ['--check']).status).toBe(0);
    });

    it('writes the generated css and keeps the other keys', () => {
        const result = run('stale', []);
        expect(result.status).toBe(0);
        expect(result.sidecar).toContain(JSON.stringify(pill()));
        expect(result.sidecar).toContain('"extra": {');
    });
});
