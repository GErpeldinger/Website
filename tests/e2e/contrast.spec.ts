import { expect, test, type Page } from '@playwright/test';
import { homes, onStrongDevice, open, withoutWebGL } from './pages.ts';

// Axe can't judge text over a picture: this reads the pixels behind the text that sits right on
// the sky, at each time of day, with whatever is drawn there. The figures of the power line and what its
// birds say count too.

const HOUR = 3_600_000;
const sizes = [
    { width: 1440, height: 900 },
    { width: 1024, height: 700 },
    { width: 375, height: 812 },
    { width: 320, height: 640 },
    { width: 844, height: 390 },
    { width: 667, height: 375 },
];

// The browser's clock decides once the page is open: half an hour into the first such sky to come.
const openAt = async (
    page: Page,
    path: string,
    time: string,
): Promise<void> => {
    await page.goto(path);
    const changes = await page.locator('html').evaluate(
        ({ dataset }) =>
            JSON.parse(dataset.skyChangesValue ?? '[]') as {
                at: number;
                time: string;
            }[],
    );
    const at = changes.find((change) => change.time === time)?.at ?? NaN;
    await page.clock.setFixedTime(at + HOUR / 2);
    await open(page, path);
    await expect(page.locator('html')).toHaveAttribute(
        'data-time-of-day',
        time,
    );
};

// The contrast of each text with what is behind it: its colour against the pixels of its box, the
// 1% worst left out (a star, a stray dot).
const contrasts = async (
    page: Page,
    selector: string,
): Promise<{ text: string; contrast: number; needed: number }[]> => {
    const texts = await page.locator(selector).evaluateAll((elements) =>
        elements.map((element) => {
            const { color, fontSize, fontWeight } = getComputedStyle(element);
            const { x, y, width, height } = element.getBoundingClientRect();
            const large =
                parseFloat(fontSize) >= 24 ||
                (parseFloat(fontSize) >= 18.66 && Number(fontWeight) >= 700);
            return {
                text: element.textContent,
                colour: (color.match(/\d+/g) ?? []).map(Number),
                box: { x, y, width, height },
                needed: large ? 3 : 4.5,
            };
        }),
    );
    // A page of its own to read the picture: the site's policy allows no image from memory.
    const reader = await page.context().newPage();
    const results = [];
    // The text alone goes, through the CSSOM as the policy refuses an inline style: the panel behind
    // it stays.
    await page.evaluate(() => {
        for (const element of document.querySelectorAll<HTMLElement>(
            'main *, .legal, .legal > a, .figure, .birds > .words',
        )) {
            element.style.transition = 'none';
            element.style.setProperty('color', 'transparent', 'important');
        }
        // The i of the name is drawn, not written.
        for (const drawn of document.querySelectorAll<HTMLElement>(
            '.stem, .dot',
        )) {
            drawn.style.visibility = 'hidden';
        }
        // What he says may pass over a text, for a moment.
        document
            .querySelector<HTMLElement>('.bubble')
            ?.style.setProperty('display', 'none', 'important');
    });
    for (const { text, colour, box, needed } of texts) {
        const picture = await page.screenshot({ clip: box });
        const contrast = await reader.evaluate(
            async ({ png, ink }) => {
                const bytes = Uint8Array.from(atob(png), (c) =>
                    c.charCodeAt(0),
                );
                const image = await createImageBitmap(new Blob([bytes]));
                const canvas = new OffscreenCanvas(image.width, image.height);
                const context = canvas.getContext('2d');
                context?.drawImage(image, 0, 0);
                const { data } = context?.getImageData(
                    0,
                    0,
                    image.width,
                    image.height,
                ) ?? { data: new Uint8ClampedArray() };
                const luminance = (rgb: ArrayLike<number>): number => {
                    const [r = 0, g = 0, b = 0] = [...Array(3).keys()].map(
                        (i) => {
                            const c = (rgb[i] ?? 0) / 255;
                            return c <= 0.04045
                                ? c / 12.92
                                : ((c + 0.055) / 1.055) ** 2.4;
                        },
                    );
                    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
                };
                const own = luminance(ink);
                const all = [];
                for (let i = 0; i < data.length; i += 4) {
                    const behind = luminance(data.subarray(i, i + 3));
                    all.push(
                        (Math.max(own, behind) + 0.05) /
                            (Math.min(own, behind) + 0.05),
                    );
                }
                all.sort((a, b) => a - b);
                return all[Math.floor(all.length / 100)] ?? 0;
            },
            { png: picture.toString('base64'), ink: colour },
        );
        results.push({ text, contrast, needed });
    }
    await reader.close();
    return results;
};

// The text on the sky, then what the page has in the picture, against whatever is drawn there.
const expectReadable = async (page: Page): Promise<void> => {
    await expect(page.locator('.bolt')).toBeVisible();
    // The colours cross-fade, and the hologram arrives. Its figures are kept from going.
    await page.waitForTimeout(2500);
    const found = await contrasts(page, 'h1 > span, .role, .legal > a');
    expect(found).toHaveLength(2 + 1 + 1);
    // The figures pass behind the page: against the scene alone, without what crosses it for a moment
    // on the line (a bird that lands, a jolt).
    await page.locator('main').evaluate((main) => {
        main.style.visibility = 'hidden';
        document.styleSheets[0]?.insertRule(
            '.power-line { visibility: hidden; }',
        );
    });
    const reveal = (selector: string): Promise<void> =>
        page.locator(selector).evaluateAll((all) => {
            for (const { style } of all as HTMLElement[]) {
                style.removeProperty('color');
                style.visibility = 'visible';
                style.opacity = '1';
            }
        });
    await reveal('.figure');
    const figures = await contrasts(page, '.figure > span');
    expect(figures).toHaveLength(4);
    // What the birds of the wire say, once they are there.
    await expect(page.locator('.birds')).toBeVisible({
        timeout: 20_000,
    });
    await reveal('.birds > .words');
    const words = await contrasts(page, '.birds > .words');
    expect(words).toHaveLength(1);
    found.push(...figures, ...words);
    for (const { text, contrast, needed } of found) {
        expect(contrast, text).toBeGreaterThanOrEqual(needed);
    }
};

for (const time of ['night', 'dusk', 'day']) {
    for (const size of sizes) {
        test(`the text on the sky is readable by ${time}, ${String(size.width)} by ${String(size.height)}`, async ({
            page,
        }) => {
            await page.setViewportSize(size);
            await onStrongDevice(page);
            await openAt(page, homes[0], time);
            await expectReadable(page);
        });
    }
    // The same colours by another way: a wide page and a phone tell.
    for (const size of [sizes[0], sizes[2]] as {
        width: number;
        height: number;
    }[]) {
        test(`the text on the sky is readable on the still picture by ${time}, ${String(size.width)} by ${String(size.height)}`, async ({
            page,
        }) => {
            await page.setViewportSize(size);
            await onStrongDevice(page);
            await withoutWebGL(page);
            await openAt(page, homes[0], time);
            await expect(page.locator('canvas.still')).toBeVisible();
            await expectReadable(page);
        });
    }
}

for (const time of ['night', 'dusk', 'day']) {
    test(`the legal notice is readable by ${time} without a picture`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1024, height: 700 });
        await page.route(/\/(hologram|still)-[^/]*\.js$/, (route) =>
            route.abort(),
        );
        await openAt(page, homes[0], time);
        await expect(page.locator('.bolt')).toBeHidden();
        await page.waitForTimeout(1000);
        const notice = (await contrasts(page, '.legal > a'))[0];
        expect(notice?.contrast).toBeGreaterThanOrEqual(4.5);
    });
}
