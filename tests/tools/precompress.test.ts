import {
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { precompress } from '../../config/tools/precompress.ts';

let folder: string;
let source: string;
let target: string;

beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'precompress-'));
    source = join(folder, 'public');
    target = join(folder, 'out');
});

afterEach(() => {
    rmSync(folder, { recursive: true });
});

const add = (file: string, content: string): void => {
    const path = join(source, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
};

const written = (): string[] =>
    readdirSync(target, { encoding: 'utf8', recursive: true })
        .filter((file) => file.endsWith('.br'))
        .toSorted();

const long = 'let answer = "é";\n'.repeat(100);

describe('precompress', () => {
    it('writes a smaller copy that decodes to the same bytes, at the same place', () => {
        add('build/assets/game-1a.js', long);
        precompress(source, target);
        const copy = readFileSync(join(target, 'build/assets/game-1a.js.br'));
        expect(copy.length).toBeLessThan(long.length);
        expect(brotliDecompressSync(copy).toString()).toBe(long);
    });

    it('takes the text files only', () => {
        const texts = ['a.css', 'a.html', 'a.js', 'a.md', 'a.svg', 'a.txt'];
        for (const file of [
            ...texts,
            'a.php',
            'a.png',
            'a.webp',
            'a.woff2',
            'build/.vite/a.js',
        ]) {
            add(file, long);
        }
        precompress(source, target);
        expect(written()).toEqual(texts.map((file) => `${file}.br`));
    });

    it('leaves out what Caddy would not compress either: under 512 bytes', () => {
        add('small.svg', 'a'.repeat(511));
        add('large.svg', 'a'.repeat(512));
        precompress(source, target);
        expect(written()).toEqual(['large.svg.br']);
    });

    it('refuses a folder with nothing to compress: a wrong path would go unnoticed', () => {
        add('a.png', long);
        expect(() => {
            precompress(source, target);
        }).toThrow(source);
    });
});
