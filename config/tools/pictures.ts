import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

// The pictures made from others, written to public/ and committed: `make pictures`, again by hand
// when what they show changes.

const browser = await chromium.launch();

// The tab's icon, for what doesn't read favicon.svg.
const icon = readFileSync('public/favicon.svg', 'utf8');
const drawn = async (svg: string, size: number): Promise<Buffer> => {
    const page = await browser.newPage({
        viewport: { width: size, height: size },
    });
    await page.setContent(`<body style="margin:0;display:flex">${svg}</body>`);
    const picture = await page.screenshot({ omitBackground: true });
    await page.close();
    return picture;
};

// iOS rounds the corners itself, and fills a transparent one with black.
writeFileSync(
    'public/apple-touch-icon.png',
    await drawn(icon.replace(' rx="7"', ''), 180),
);

// An .ico: 6 bytes, then 16 for each picture (its size, its weight, its place), then the pictures.
const sizes = [16, 32];
const pictures = await Promise.all(sizes.map((size) => drawn(icon, size)));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let place = header.length;
for (const [i, picture] of pictures.entries()) {
    const entry = 6 + 16 * i;
    header.writeUInt8(sizes[i] ?? 0, entry);
    header.writeUInt8(sizes[i] ?? 0, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(picture.length, entry + 8);
    header.writeUInt32LE(place, entry + 12);
    place += picture.length;
}
writeFileSync('public/favicon.ico', Buffer.concat([header, ...pictures]));

await browser.close();
