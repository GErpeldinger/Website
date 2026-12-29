import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { brotliCompressSync } from 'node:zlib';

// The Brotli copies of the files that only change with the image, which Caddy sends as they are
// (`precompressed`). Run by the Dockerfile: precompress.ts SOURCE TARGET, once a pair of folders.

// The length from which Caddy's `encode` compresses.
const minimumLength = 512;

export const precompress = (source: string, target: string): void => {
    // Dot folders are left out: Caddy hides what Vite writes in .vite/.
    const files = globSync('**/*.{css,html,js,md,svg,txt}', { cwd: source });
    if (files.length === 0) {
        throw new Error(`${source} has no file to compress.`);
    }
    for (const file of files) {
        const content = readFileSync(join(source, file));
        if (content.length < minimumLength) {
            continue;
        }
        const copy = join(target, `${file}.br`);
        mkdirSync(dirname(copy), { recursive: true });
        // At quality 11, Node's default and the best.
        writeFileSync(copy, brotliCompressSync(content));
    }
};

if (import.meta.main) {
    const [source, target] = process.argv.slice(2);
    if (source === undefined || target === undefined) {
        throw new Error('Usage: precompress.ts SOURCE TARGET');
    }
    precompress(source, target);
}
