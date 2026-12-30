import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { onStrongDevice, open } from './pages.ts';

// Real fingers, through the browser's own input: it decides what scrolls, what zooms and which
// press becomes a click, which events made in the page would not show.

// Shorter than the page, so that it scrolls.
test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 450 },
});

interface Place {
    x: number;
    y: number;
}

class Fingers {
    readonly #page: Page;
    readonly #session: CDPSession;
    readonly #sent: Promise<unknown>[] = [];

    constructor(page: Page, session: CDPSession) {
        this.#page = page;
        this.#session = session;
    }

    static async on(page: Page): Promise<Fingers> {
        return new Fingers(page, await page.context().newCDPSession(page));
    }

    // Not held back by a busy page, which would make a swipe a long press: the browser queues them.
    async #send(
        type: 'touchStart' | 'touchMove' | 'touchEnd',
        places: Place[],
    ): Promise<void> {
        this.#sent.push(
            this.#session.send('Input.dispatchTouchEvent', {
                type,
                touchPoints: places.map(({ x, y }, id) => ({ x, y, id })),
            }),
        );
        await this.#page.waitForTimeout(16);
    }

    // Once the page has had them all.
    async #settled(): Promise<void> {
        await Promise.all(this.#sent.splice(0));
    }

    async down(...places: Place[]): Promise<void> {
        await this.#send('touchStart', places);
    }

    // Each finger from its place to the one of the same rank, in ten steps.
    async move(from: Place[], to: Place[]): Promise<void> {
        for (let step = 1; step <= 10; step += 1) {
            await this.#send(
                'touchMove',
                from.map(({ x, y }, id) => {
                    const end = to[id] ?? { x, y };
                    return {
                        x: x + ((end.x - x) * step) / 10,
                        y: y + ((end.y - y) * step) / 10,
                    };
                }),
            );
        }
        await this.#settled();
    }

    async up(): Promise<void> {
        await this.#send('touchEnd', []);
        await this.#settled();
    }

    async tap(at: Place): Promise<void> {
        await this.down(at);
        await this.up();
    }

    async swipe(from: Place, to: Place): Promise<void> {
        await this.down(from);
        await this.move([from], [to]);
        await this.up();
        // A scroll goes on for a moment.
        await this.#page.waitForTimeout(300);
    }
}

const middle = async (page: Page, selector: string): Promise<Place> => {
    const box = await page.locator(selector).first().boundingBox();
    return {
        x: (box?.x ?? NaN) + (box?.width ?? NaN) / 2,
        y: (box?.y ?? NaN) + (box?.height ?? NaN) / 2,
    };
};

const above = ({ x, y }: Place, by: number): Place => ({ x, y: y - by });

const scrolled = (page: Page): Promise<number> =>
    page.evaluate(() => window.scrollY);

const zoom = (page: Page): Promise<number> =>
    page.evaluate(() => window.visualViewport?.scale ?? 1);

const LETTER = 'h1 [data-physics]';
const LINK = '.card[href*="github"]';
// The tools are on the road, at the end of a page that scrolls: down for one, and back up with it.
const pick = async (
    page: Page,
    fingers: Fingers,
    tool: string,
): Promise<void> => {
    const button = `[data-dock-tool-param="${tool}"]`;
    await page.locator(button).scrollIntoViewIfNeeded();
    await fingers.tap(await middle(page, button));
    await expect(page.locator(button)).toHaveAttribute('data-pressed', 'true');
    await page.evaluate(() => {
        window.scrollTo(0, 0);
    });
};

// The page's own margin.
const MARGIN = { x: 8, y: 300 };

test.describe('a finger', () => {
    test('that moves on a piece takes it and throws it, and the page stays', async ({
        page,
    }) => {
        await open(page, '/fr/');
        const letter = page.locator(LETTER).first();
        const fingers = await Fingers.on(page);
        const from = await middle(page, LETTER);
        const to = above(from, 60);

        await fingers.down(from);
        await fingers.move([from], [to]);
        await expect(letter).toHaveAttribute('data-state', 'held');
        expect(await scrolled(page)).toBe(0);

        await fingers.up();
        await expect(letter).toHaveAttribute('data-state', 'loose');
        expect(await scrolled(page)).toBe(0);
    });

    test('that moves beside the pieces scrolls the page', async ({ page }) => {
        await open(page, '/fr/');

        await (await Fingers.on(page)).swipe(MARGIN, above(MARGIN, 150));

        expect(await scrolled(page)).toBeGreaterThan(50);
        await expect(page.locator('[data-state="held"]')).toHaveCount(0);
    });

    test('scrolls a long page of text to its end', async ({ page }) => {
        await open(page, '/fr/legal');
        const fingers = await Fingers.on(page);
        const left = (): Promise<number> =>
            page.evaluate(
                () =>
                    document.documentElement.scrollHeight -
                    window.innerHeight -
                    window.scrollY,
            );
        expect(await left()).toBeGreaterThan(1000);

        await expect(async () => {
            await fingers.swipe({ x: 195, y: 440 }, { x: 195, y: 40 });
            expect(await left()).toBeLessThan(2);
        }).toPass();
    });

    test('that moves on the monkey takes him, and the page stays', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 390, height: 500 });
        await open(page, '/fr/');
        await page.evaluate(() => {
            window.scrollTo(0, document.documentElement.scrollHeight);
        });
        const before = await scrolled(page);
        expect(before).toBeGreaterThan(0);
        const fingers = await Fingers.on(page);
        // His hoodie: the middle of his picture may be between his arm and his body.
        const from = await middle(page, '.monkey');

        await fingers.down(from);
        await fingers.move([from], [{ x: from.x, y: from.y + 60 }]);
        await expect(page.locator('.monkey')).toHaveAttribute(
            'data-state',
            'held',
        );

        expect(await scrolled(page)).toBe(before);
        await fingers.up();
    });

    test('that taps a link follows it, and one that drags it does not', async ({
        page,
    }) => {
        await page.route('https://github.com/**', (route) =>
            route.fulfill({ body: 'GitHub' }),
        );
        await open(page, '/fr/');
        const fingers = await Fingers.on(page);
        const link = await middle(page, LINK);

        await fingers.swipe(link, above(link, 80));
        await expect(page.locator(LINK)).toHaveAttribute('data-state', 'loose');
        await expect(page).toHaveURL(/\/fr\/$/);

        await page.reload();
        await page.locator('.dock[data-ready]').waitFor();
        await fingers.tap(link);
        await expect(page).toHaveURL(/github\.com/);
    });

    test('that rests on a link takes it, and does not follow it once lifted', async ({
        page,
    }) => {
        await open(page, '/fr/');
        const fingers = await Fingers.on(page);
        const link = await middle(page, LINK);
        const card = page.locator(LINK);

        await fingers.down(link);
        await expect(card).toHaveAttribute('data-state', 'held');
        await fingers.move([link], [above(link, 60)]);
        await expect(card).toHaveAttribute('data-state', 'held');
        expect(await scrolled(page)).toBe(0);
        await fingers.up();

        await expect(card).toHaveAttribute('data-state', 'loose');
        await expect(page).toHaveURL(/\/fr\/$/);
    });

    test('scrolls from a piece and from the monkey with a bomb in hand, and places none', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 390, height: 480 });
        await open(page, '/fr/');
        const fingers = await Fingers.on(page);
        await pick(page, fingers, 'bomb');
        const letter = await middle(page, LETTER);

        await fingers.swipe(letter, above(letter, 70));
        const down = await scrolled(page);
        expect(down).toBeGreaterThan(30);
        const him = await middle(page, '.monkey');
        await fingers.swipe(him, { x: him.x, y: him.y + 60 });
        expect(await scrolled(page)).toBeLessThan(down);

        await expect(page.locator('.bomb')).toHaveCount(0);
        await expect(page.locator('[data-state="held"]')).toHaveCount(0);
    });

    // An iPhone makes no click of a tap on what it doesn't find clickable, as seen on the owner's.
    for (const [tool, placed] of [
        ['bomb', '.bomb'],
        ['tornado', '[data-tornado]'],
    ] as const) {
        test(`that taps the page with a ${tool} in hand places it, without a click`, async ({
            page,
        }) => {
            await page.addInitScript(() => {
                window.addEventListener(
                    'click',
                    (event) => {
                        if (!(event.target as Element).closest('a, button')) {
                            event.stopImmediatePropagation();
                        }
                    },
                    { capture: true },
                );
            });
            await onStrongDevice(page);
            await open(page, '/fr/');
            const fingers = await Fingers.on(page);
            await pick(page, fingers, tool);

            await fingers.tap(MARGIN);

            await expect(page.locator(placed)).toHaveCount(1);
        });
    }

    test('that rests with a bomb in hand selects no text, and places it once lifted', async ({
        page,
    }) => {
        const selectable = (selector: string): Promise<string> =>
            page
                .locator(selector)
                .first()
                .evaluate((element) => getComputedStyle(element).userSelect);
        await open(page, '/fr/');
        const fingers = await Fingers.on(page);
        expect(await selectable('.scene')).toBe('auto');
        await pick(page, fingers, 'bomb');
        expect(await selectable('.scene')).toBe('none');
        await expect(page.locator('.scene')).toHaveCSS(
            'touch-action',
            'manipulation',
        );

        await fingers.down(MARGIN);
        await page.waitForTimeout(1200);
        await expect(page.locator('.bomb')).toHaveCount(0);
        expect(
            await page.evaluate(() => window.getSelection()?.toString()),
        ).toBe('');
        await fingers.up();

        await expect(page.locator('.bomb')).toHaveCount(1);
    });

    test('scrolls from the legal link, which it follows even with a bomb in hand', async ({
        page,
    }) => {
        await open(page, '/fr/');
        const fingers = await Fingers.on(page);
        const link = await middle(page, '.legal');
        await pick(page, fingers, 'bomb');
        await fingers.tap(link);
        await expect(page).toHaveURL(/\/fr\/legal$/);

        await open(page, '/fr/');
        await fingers.swipe(link, above(link, 150));
        expect(await scrolled(page)).toBeGreaterThan(50);
        await expect(page).toHaveURL(/\/fr\/$/);
    });

    test('scrolls from a piece too on a page without the game', async ({
        browser,
        baseURL,
    }) => {
        const context = await browser.newContext({
            baseURL: baseURL ?? '',
            hasTouch: true,
            isMobile: true,
            ignoreHTTPSErrors: true,
            javaScriptEnabled: false,
            viewport: { width: 390, height: 450 },
        });
        const page = await context.newPage();
        await page.goto('/fr/');
        const card = await middle(page, '.card');

        await (await Fingers.on(page)).swipe(card, above(card, 150));

        expect(await scrolled(page)).toBeGreaterThan(50);
        await context.close();
    });
});

test.describe('two fingers', () => {
    test('zoom the page from a piece, which stays home', async ({ page }) => {
        await open(page, '/fr/');
        const fingers = await Fingers.on(page);
        const from = await middle(page, LETTER);
        const other = { x: from.x + 60, y: from.y + 60 };

        await fingers.down(from);
        await fingers.down(from, other);
        await fingers.move(
            [from, other],
            [
                { x: from.x - 20, y: from.y - 20 },
                { x: from.x + 200, y: from.y + 200 },
            ],
        );

        expect(await zoom(page)).toBeGreaterThan(1.2);
        await expect(page.locator(LETTER).first()).toHaveAttribute(
            'data-state',
            'pinned',
        );
        await fingers.up();
    });

    test('zoom the page once one holds a piece, which is let go of', async ({
        page,
    }) => {
        await open(page, '/fr/');
        const fingers = await Fingers.on(page);
        const from = await middle(page, LETTER);
        const held = { x: from.x, y: from.y + 60 };
        const other = { x: held.x + 60, y: held.y + 60 };

        await fingers.down(from);
        await fingers.move([from], [held]);
        await expect(page.locator(LETTER).first()).toHaveAttribute(
            'data-state',
            'held',
        );
        await fingers.down(held, other);
        await fingers.move(
            [held, other],
            [held, { x: held.x + 200, y: held.y + 200 }],
        );

        await expect(page.locator('[data-state="held"]')).toHaveCount(0);
        await fingers.up();
        expect(await zoom(page)).toBeGreaterThan(1.2);
    });
});

// Phones, short ones, a phone on its side, and 1280 x 1024 zoomed at 200 and 400 %.
const screens = [
    [430, 714],
    [390, 600],
    [375, 553],
    [320, 568],
    [844, 390],
    [640, 512],
    [320, 256],
] as const;

for (const [width, height] of screens) {
    test(`there is always room to start a scroll at ${String(width)} x ${String(height)}`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height });
        await open(page, '/fr/');
        const smallest = await page.evaluate(async () => {
            const STEP = 4;
            const free = (x: number, y: number): boolean =>
                document
                    .elementFromPoint(x, y)
                    ?.closest('.dock, .monkey, [data-physics]') === null;
            // The largest free square on the screen, in px.
            const room = (): number => {
                let best = 0;
                let above: number[] = [];
                for (let y = 0; y < window.innerHeight; y += STEP) {
                    const row: number[] = [];
                    for (let x = 0; x < window.innerWidth; x += STEP) {
                        const i = x / STEP;
                        row.push(
                            free(x, y)
                                ? 1 +
                                      Math.min(
                                          row[i - 1] ?? 0,
                                          above[i] ?? 0,
                                          above[i - 1] ?? 0,
                                      )
                                : 0,
                        );
                    }
                    best = Math.max(best, ...row);
                    above = row;
                }
                return best * STEP;
            };
            const end =
                document.documentElement.scrollHeight - window.innerHeight;
            const rooms = [];
            for (let y = 0; y <= end; y += 40) {
                window.scrollTo(0, y);
                await new Promise((resolve) => requestAnimationFrame(resolve));
                rooms.push(room());
            }
            return Math.min(...rooms);
        });
        // A finger's width.
        expect(smallest).toBeGreaterThanOrEqual(44);
    });
}
