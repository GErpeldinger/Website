import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { homes, onStrongDevice } from '../../tests/e2e/pages.ts';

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

// The picture of a shared link: the site itself by night, without its dock, its counts (all at 0 here)
// and what he says. Larger than life by a quarter, as it is seen small, and less of the empty road. Some
// apps only show the square in its middle: the name, on two lines, the role, the cards and he stand in it.
// Without a graphics card, Chromium leaves out the part of a canvas that something opaque covers,
// but at the wrong end: the road cut the top of the beam and of the trees. So the road isn't opaque.
const width = 960;
const height = 504;
const stage = `<style>
    .figure, .bubble, .legal, .dock { display: none !important; }
    :root {
        --name-size: 82px; --first-x: 264px; --first-y: 152px; --last-x: 264px; --last-y: 230px;
        --role-size: 32px; --role-x: 266px; --role-y: 284px;
        --cards-x: 628px; --cards-y: 251px;
    }
    .monkey { translate: 396px; }
    .ground { opacity: 0.999; }
</style></head>`;
for (const path of homes) {
    const page = await browser.newPage({
        baseURL: 'https://localhost',
        ignoreHTTPSErrors: true,
        bypassCSP: true,
        viewport: { width, height: height + 40 },
        deviceScaleFactor: 1200 / width,
    });
    await onStrongDevice(page);
    await page.route(path, async (route) => {
        const response = await route.fetch();
        const html = await response.text();
        await route.fulfill({
            response,
            body: html.replace('</head>', stage),
        });
    });
    await page.goto(path);
    const changes = JSON.parse(
        (await page.locator('html').getAttribute('data-sky-changes-value')) ??
            '[]',
    ) as { at: number; time: string }[];
    const night = changes.find(({ time }) => time === 'night')?.at ?? NaN;
    await page.clock.setFixedTime(night + 3_600_000);
    // Not open(), which waits for the dock to show.
    await page.goto(path);
    await page.locator('canvas.hologram').waitFor();
    await page.waitForTimeout(5000);
    await page.screenshot({
        path: `public/images/share-${path.replaceAll('/', '')}.jpg`,
        quality: 88,
        clip: { x: 0, y: 0, width, height },
    });
    await page.close();
}

await browser.close();
