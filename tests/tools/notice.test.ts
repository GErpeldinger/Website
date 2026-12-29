import { globSync, readFileSync } from 'node:fs';
import { matchesGlob } from 'node:path';
import { describe, expect, it } from 'vitest';

// NOTICE.md names in backticks the files that come from others, and the packages the site ships.
const section = (notice: string, title: string): string => {
    const [, text] = notice.split(`\n## ${title}\n`);
    if (text === undefined) {
        throw new Error(`NOTICE.md has no section "${title}".`);
    }
    return text.split('\n## ')[0] ?? '';
};
const captured = (text: string, pattern: RegExp): string[] =>
    [...text.matchAll(pattern)].map((match) => match[1] ?? '');
const named = (text: string): string[] => captured(text, /`([^`]+)`/g);

const listedPaths = (notice: string): string[] => [
    ...named(section(notice, 'Copied into the repository')),
    ...named(section(notice, 'Starting points, changed since')),
    ...captured(notice, /\]\((?!https?:)([^)]+)\)/g),
];
const missingPaths = (notice: string): string[] =>
    listedPaths(notice).filter((path) => globSync(path).length === 0);

const uncredited = (notice: string, packages: string[]): string[] => {
    const credited = named(section(notice, 'Shipped with the site'));
    return packages.filter(
        (name) => !credited.some((pattern) => matchesGlob(name, pattern)),
    );
};

const keys = (file: string, key: string): string[] => {
    const manifest = JSON.parse(readFileSync(file, 'utf8')) as Record<
        string,
        Record<string, string>
    >;
    return Object.keys(manifest[key] ?? {});
};
// PHP and its extensions are the platform's, not packages.
const composer = keys('composer.json', 'require').filter((name) =>
    name.includes('/'),
);
const npm = keys('package.json', 'dependencies');

describe('NOTICE.md', () => {
    const sample = `
## Copied into the repository

- **[A](https://a.test)** ([text](gone/LICENSE)): \`Makefile\`, \`gone.md\` and \`compose*.yaml\`.

## Starting points, changed since

- **[B](https://b.test)**: \`gone/\` and \`gone-*.md\`.

## Shipped with the site

- **[C](https://c.test)**: \`symfony/*\` and \`matter-js\`.
`;

    it('would be caught with a path that is gone', () => {
        expect(missingPaths(sample)).toEqual([
            'gone.md',
            'gone/',
            'gone-*.md',
            'gone/LICENSE',
        ]);
    });

    it('would be caught without a package', () => {
        expect(
            uncredited(sample, ['symfony/form', 'matter-js', 'matter', 'x/y']),
        ).toEqual(['matter', 'x/y']);
    });

    it('would be caught without one of its sections', () => {
        expect(() => uncredited('', [])).toThrow('Shipped with the site');
    });

    it('lists only paths that exist', () => {
        expect(missingPaths(readFileSync('NOTICE.md', 'utf8'))).toEqual([]);
    });

    it('credits every package the site ships', () => {
        expect(composer).toContain('symfony/form');
        expect(npm).toContain('matter-js');
        expect(
            uncredited(readFileSync('NOTICE.md', 'utf8'), [
                ...composer,
                ...npm,
            ]),
        ).toEqual([]);
    });
});
