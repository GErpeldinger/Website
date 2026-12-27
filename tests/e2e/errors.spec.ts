import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// make e2e copies the pages out of the image: only the 404 can be asked for from here. The others
// take its place in its own answer, so they load under the headers Caddy sends with an error.
const errors = ['403', '404', '500', '502', '503'].flatMap((code) =>
    ['fr', 'en'].map((locale) => ({ code, locale })),
);

async function open(page: Page, code: string, locale: string): Promise<void> {
    await page.unrouteAll();
    await page.route(`**/${locale}/nowhere`, async (route) => {
        const response = await route.fetch();
        await route.fulfill({
            response,
            body: readFileSync(`.cache/errors/${locale}/${code}.html`),
        });
    });
    const response = await page.goto(`/${locale}/nowhere`);
    expect(response?.status()).toBe(404);
    // Two frames: the places follow the size of the stage, which the first one sets.
    await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
    });
}

// Loaded at its size: after a resize, Chromium lays the page out over several frames.
async function openAt(
    page: Page,
    code: string,
    locale: string,
    [width, height]: readonly [number, number],
): Promise<void> {
    await page.setViewportSize({ width, height });
    await open(page, code, locale);
}

test.use({ contextOptions: { reducedMotion: 'reduce' } });

// Phones, a tablet, desktops, a phone on its side, and 1280 x 800 zoomed at 200 %.
const windows = [
    [320, 568],
    [390, 664],
    [430, 714],
    [768, 1024],
    [900, 560],
    [1280, 800],
    [2560, 1200],
    [844, 390],
    [640, 400],
] as const;

for (const { code, locale } of errors) {
    test.describe(`${code} ${locale}`, () => {
        test('no axe violation, and nothing refused by the policy', async ({
            page,
        }) => {
            const refused: string[] = [];
            page.on('console', (message) => {
                // The browser reports the 404 itself.
                if (!message.text().includes('status of 404')) {
                    refused.push(message.text());
                }
            });
            for (const [width, height] of [
                [1280, 800],
                [390, 664],
            ] as const) {
                await openAt(page, code, locale, [width, height]);
                const results = await new AxeBuilder({ page }).analyze();
                expect(results.violations).toEqual([]);
            }
            expect(refused).toEqual([]);
        });

        test('its words fit and keep apart, whatever the window', async ({
            page,
        }) => {
            for (const [width, height] of windows) {
                await openAt(page, code, locale, [width, height]);
                const wrong = await page.evaluate(() => {
                    const { clientWidth, scrollWidth, scrollHeight } =
                        document.documentElement;
                    const box = (selector: string): DOMRect =>
                        document
                            .querySelector(selector)
                            ?.getBoundingClientRect() ?? new DOMRect();
                    const parts = [
                        '.error-site',
                        '.error-words',
                        '.error-line',
                    ].map((name) => ({ name, rect: box(name) }));
                    const wrong = scrollWidth > clientWidth ? ['the page'] : [];
                    for (const { name, rect } of parts) {
                        if (
                            rect.left < 0 ||
                            rect.right > clientWidth ||
                            rect.top + scrollY < 0 ||
                            rect.bottom + scrollY > scrollHeight
                        ) {
                            wrong.push(
                                `${name} is cut: ${JSON.stringify(rect)} in ${String(clientWidth)} x ${String(scrollHeight)}`,
                            );
                        }
                        for (const other of parts) {
                            if (
                                name < other.name &&
                                rect.left < other.rect.right &&
                                other.rect.left < rect.right &&
                                rect.top < other.rect.bottom &&
                                other.rect.top < rect.bottom
                            ) {
                                wrong.push(`${name} is on ${other.name}`);
                            }
                        }
                    }
                    for (const link of document.querySelectorAll<HTMLElement>(
                        '.error-actions a',
                    )) {
                        // Its laid out height: the one on the screen is a hair off.
                        if (link.offsetHeight !== 44) {
                            wrong.push(
                                `a button is ${String(link.offsetHeight)} px high, not one line of 44`,
                            );
                        }
                    }
                    return wrong;
                });
                expect(wrong, `${String(width)} x ${String(height)}`).toEqual(
                    [],
                );
            }
        });

        test('it is no higher than the owner’s phone', async ({ page }) => {
            await openAt(page, code, locale, [430, 714]);
            expect(
                await page.evaluate(
                    () => document.documentElement.scrollHeight,
                ),
            ).toBe(714);
        });

        test('its words stand out from the drawing under them', async ({
            page,
            context,
        }) => {
            // Reads the captures: the error page's own policy refuses data: images.
            const reader = await context.newPage();
            for (const [width, height] of [
                [1280, 800],
                [320, 568],
                [390, 664],
            ] as const) {
                await openAt(page, code, locale, [width, height]);
                for (const selector of [
                    '.error-site',
                    '.error-words h1',
                    '.error-words > p',
                ]) {
                    const text = page.locator(selector);
                    if ((await text.count()) === 0) continue;
                    const colour = await text.evaluate((element) => {
                        const { color } = getComputedStyle(element);
                        element.style.color = 'transparent';
                        // Its words, not the signpost at the end of the line.
                        element.style.width = 'fit-content';
                        return color;
                    });
                    const image = await text.screenshot();
                    const contrast = await reader.evaluate(worstContrast, {
                        image: image.toString('base64'),
                        colour,
                    });
                    expect(
                        contrast,
                        `${selector} at ${String(width)} px`,
                    ).toBeGreaterThan(4.5);
                }
            }
        });
    });
}

/** The lowest contrast between a colour and the pixels of an image, 1 % of them left out (stars). */
async function worstContrast({
    image,
    colour,
}: {
    image: string;
    colour: string;
}): Promise<number> {
    const luminance = (rgb: ArrayLike<number>): number =>
        [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
            const value = (rgb[index] ?? 0) / 255;
            return (
                sum +
                weight *
                    (value <= 0.03928
                        ? value / 12.92
                        : ((value + 0.055) / 1.055) ** 2.4)
            );
        }, 0);
    const picture = new Image();
    picture.src = `data:image/png;base64,${image}`;
    await picture.decode();
    const canvas = new OffscreenCanvas(picture.width, picture.height);
    const context = canvas.getContext('2d');
    if (!context) return 0;
    context.drawImage(picture, 0, 0);
    const { data } = context.getImageData(0, 0, picture.width, picture.height);
    const words = luminance((colour.match(/[\d.]+/g) ?? []).map(Number));
    const contrasts = Array.from({ length: data.length / 4 }, (_, pixel) => {
        const under = luminance(data.subarray(pixel * 4, pixel * 4 + 3));
        return (
            (Math.max(words, under) + 0.05) / (Math.min(words, under) + 0.05)
        );
    }).sort((a, b) => a - b);
    return contrasts[Math.floor(contrasts.length / 100)] ?? 0;
}

test('the keyboard reaches the way home first', async ({ page }) => {
    await open(page, '404', 'fr');
    await page.keyboard.press('Tab');
    await expect(
        page.getByRole('link', { name: 'Retour à l’accueil' }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/fr\/$/);
});

test.describe('motion', () => {
    // Without the transitions, which only a pointer or the focus starts.
    const running = (page: Page): Promise<number[]> =>
        page.evaluate(() =>
            document
                .getAnimations()
                .filter((animation) => animation instanceof CSSAnimation)
                .map((animation) =>
                    Number(animation.effect?.getComputedTiming().duration),
                ),
        );

    test('stops when the visitor asks for less of it', async ({ page }) => {
        for (const { code } of errors) {
            await open(page, code, 'fr');
            await page.waitForTimeout(100);
            expect(await running(page), code).toEqual([]);
        }
    });

    test('is slow: nothing flashes', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        for (const { code } of errors) {
            await open(page, code, 'fr');
            const durations = await running(page);
            expect(durations.length, code).toBeGreaterThan(0);
            expect(Math.min(...durations), code).toBeGreaterThan(1000);
        }
    });
});
