import { expect, test, type Locator, type Page } from '@playwright/test';
import { homes, onStrongDevice, open } from './pages.ts';

const NAMES = {
    '/fr/': ['LinkedIn', 'GitHub', 'M’écrire'],
    '/en/': ['LinkedIn', 'GitHub', 'Write to me'],
};

// What is wrong with an open card: its name that is cut by its own card or by the next one, or see-through.
const faults = (page: Page, open: number): Promise<string[]> =>
    page.evaluate((open) => {
        const faces = [...document.querySelectorAll('.card-face')].map((face) =>
            face.getBoundingClientRect(),
        );
        const name = document.querySelectorAll('.card-name')[open];
        const face = faces[open];
        if (!name || !face) {
            return ['no such card'];
        }
        const { left, right } = name.getBoundingClientRect();
        const next = faces[open + 1]?.left ?? innerWidth;
        return [
            getComputedStyle(name).opacity === '1' ? '' : 'see-through',
            left < face.left || right > face.right ? 'cut' : '',
            right > next ? 'covered' : '',
            [...document.querySelectorAll('.dock-tool')]
                .map((tool) => tool.getBoundingClientRect())
                .some(
                    (tool) =>
                        tool.left < face.right &&
                        tool.right > face.left &&
                        tool.top < face.bottom &&
                        tool.bottom > face.top,
                )
                ? 'over the tools'
                : '',
            face.left < 0 || face.right > innerWidth ? 'out of the page' : '',
        ].filter((fault) => fault !== '');
    }, open);

const isReadable = async (page: Page, card: number): Promise<void> => {
    await expect.poll(() => faults(page, card)).toEqual([]);
};
const isClosed = async (card: Locator): Promise<void> => {
    await expect(card.locator('.card-name')).toHaveCSS('opacity', '0');
};
const centre = async (card: Locator): Promise<{ x: number; y: number }> => {
    const box = await card.boundingBox();
    return {
        x: (box?.x ?? NaN) + (box?.width ?? NaN) / 2,
        y: (box?.y ?? NaN) + (box?.height ?? NaN) / 2,
    };
};

for (const home of homes) {
    for (const [width, height] of [
        [1280, 800],
        [887, 941],
        [844, 390],
        [640, 340],
        [375, 812],
        [320, 568],
    ] as const) {
        test(`the cards of ${home} show their names at ${String(width)} by ${String(height)}`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height });
            await open(page, home);
            const cards = page.locator('.card');

            for (const [card, name] of NAMES[home].entries()) {
                await expect(cards.nth(card)).toHaveText(name);
                await isClosed(cards.nth(card));
                const { x, y } = await centre(cards.nth(card));
                await page.mouse.move(x, y);
                await isReadable(page, card);
                await page.mouse.move(x, y + 120);
                await isClosed(cards.nth(card));
            }
        });
    }
}

test('the keyboard opens the card it is on, and follows it', async ({
    page,
}) => {
    await open(page, '/fr/');
    const cards = page.locator('.card');

    for (const card of [0, 1, 2]) {
        await page.keyboard.press('Tab');
        await expect(cards.nth(card)).toBeFocused();
        await isReadable(page, card);
    }
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/fr\/contact$/);
});

test('an open card is taken by its end as a closed one, and the others wait for it', async ({
    page,
}) => {
    await open(page, '/fr/');
    const cards = page.locator('.card');
    const { x, y } = await centre(cards.first());
    await page.mouse.move(x, y);
    await isReadable(page, 0);

    // The far end of its name, where its place is not.
    await page.mouse.move(x - 70, y);
    await page.mouse.down();
    await page.mouse.move(x - 90, y + 80, { steps: 8 });
    await expect(cards.first()).toHaveAttribute('data-state', 'held');
    await isClosed(cards.first());
    await expect
        .poll(async () => {
            const held = await centre(cards.first());
            return Math.hypot(held.x - x + 90, held.y - y - 80);
        })
        .toBeLessThan(45);

    await page.mouse.up();
    await expect(page).toHaveURL(/\/fr\/$/);
    const other = await centre(cards.nth(1));
    await page.mouse.move(other.x, other.y);
    await page.waitForTimeout(400);
    await isClosed(cards.nth(1));
});

test('a card held still is taken, and not followed; a right click is the browser’s', async ({
    page,
}) => {
    await open(page, '/fr/');
    const card = page.locator('.card').last();
    const { x, y } = await centre(card);
    await page.mouse.move(x, y);

    await page.mouse.down({ button: 'right' });
    await page.waitForTimeout(800);
    await page.mouse.up({ button: 'right' });
    await expect(card).toHaveAttribute('data-state', 'pinned');

    await page.mouse.down();
    await expect(card).toHaveAttribute('data-state', 'held');
    await page.mouse.up();
    await expect(card).toHaveAttribute('data-state', 'loose');
    await expect(page).toHaveURL(/\/fr\/$/);
});

test.describe('without scripts', () => {
    test.use({ javaScriptEnabled: false });

    for (const [width, height] of [
        [1280, 800],
        [887, 941],
        [320, 568],
    ] as const) {
        test(`the three names show at ${String(width)} by ${String(height)}`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height });
            await page.goto('/en/');

            for (const card of [0, 1, 2]) {
                expect(await faults(page, card)).toEqual([]);
            }
        });
    }
});

test('the monkey plays the cards, and stops for whoever points at one', async ({
    page,
}) => {
    // He climbs there first, at the few frames a second of a browser without a graphics card.
    test.slow();
    await page.addInitScript(() => {
        window.addEventListener('game:started', (event) => {
            const { game } = (event as CustomEvent<{ game: object }>).detail;
            Reflect.set(window, 'game', game);
        });
    });
    await onStrongDevice(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, '/en/');
    // Not while he is at something more important, as when he sees the visitor come.
    const starts = (): Promise<boolean> =>
        page.evaluate(() => {
            const { engine } = Reflect.get(window, 'game') as {
                engine: {
                    brain: (name: string) => { start: (id: string) => boolean };
                };
            };
            return engine.brain('monkey').start('monkey/play');
        });
    await expect.poll(starts).toBe(true);
    const monkey = page.locator('svg.monkey');
    await expect(monkey).toHaveAttribute('data-pose', 'play', {
        timeout: 40_000,
    });
    await expect(monkey.locator('.cig')).toBeVisible();
    await expect(monkey.locator('.front .arm-l .grip')).toBeVisible();

    const { x, y } = await centre(page.locator('.card').last());
    await page.mouse.move(x, y);
    await isReadable(page, 2);
    await page.waitForTimeout(2000);
    expect(await faults(page, 2)).toEqual([]);
    await expect(monkey).toHaveAttribute('data-pose', 'play');
});

test.describe('under a finger', () => {
    test.use({
        hasTouch: true,
        isMobile: true,
        viewport: { width: 375, height: 812 },
    });

    test('the cards show their names once, by themselves', async ({ page }) => {
        await onStrongDevice(page);
        // They may do it before the dock is there: the page itself notes each name it has shown whole.
        await page.addInitScript(() => {
            const shown: number[] = [];
            Reflect.set(window, 'shown', shown);
            const look = (): void => {
                document.querySelectorAll('.card').forEach((card, index) => {
                    const name = card.querySelector('.card-name');
                    const face = card.querySelector('.card-face');
                    if (
                        name &&
                        face &&
                        getComputedStyle(name).opacity === '1' &&
                        name.getBoundingClientRect().right <=
                            face.getBoundingClientRect().right &&
                        shown.at(-1) !== index
                    ) {
                        shown.push(index);
                    }
                });
                requestAnimationFrame(look);
            };
            look();
        });
        await open(page, '/fr/');

        await expect
            .poll(
                () =>
                    page.evaluate(
                        () => Reflect.get(window, 'shown') as number[],
                    ),
                { timeout: 20_000 },
            )
            .toEqual([0, 1, 2]);
        await isClosed(page.locator('.card').last());
    });

    test('a card is followed by one tap', async ({ page }) => {
        await open(page, '/fr/');
        await page.locator('.card').last().tap();

        await expect(page).toHaveURL(/\/fr\/contact$/);
    });
});
