import { expect, test, type Page } from '@playwright/test';
import { onStrongDevice, open, withoutPictures } from './pages.ts';

const total = (page: Page, action: string): Promise<number> =>
    page
        .locator(`[data-action-name="${action}"]`)
        .evaluate((element) => Number((element as HTMLElement).dataset.total));

test('what one visitor does moves the number of another, and stays', async ({
    page,
    browser,
}) => {
    await open(page, '/fr/');
    const other = await browser.newContext();
    const watching = await other.newPage();
    // The stream answers before its first message: from here on, nothing is missed.
    const connected = watching.waitForResponse(/\.well-known\/mercure/);
    await open(watching, '/en/');
    expect((await connected).status()).toBe(200);
    const before = await total(watching, 'bombs');

    await page.getByRole('button', { name: 'Bombe' }).focus();
    await page.keyboard.press('Enter');

    await expect
        .poll(() => total(watching, 'bombs'), { timeout: 15_000 })
        .toBe(before + 1);
    await expect.poll(() => total(page, 'bombs')).toBe(before + 1);
    await watching.reload();
    expect(await total(watching, 'bombs')).toBe(before + 1);
    // Anonymous: neither the page nor the hub leaves a cookie.
    expect(await other.cookies()).toEqual([]);
    await other.close();
});

// NaN while it is a dash.
const online = (page: Page): Promise<number> =>
    page
        .locator('[data-board-target="online"]')
        .evaluate((element) => Number(element.textContent));

test('visitors see how many they are, when some come and when they leave', async ({
    page,
    browser,
}) => {
    // Drawn without a graphics card, the hologram can hold a page for seconds, and its number with it.
    await withoutPictures(page);
    await open(page, '/fr/');
    await expect.poll(() => online(page)).toBeGreaterThanOrEqual(1);
    const other = await browser.newPage();
    await withoutPictures(other);
    await open(other, '/en/');
    await expect.poll(() => online(page)).toBeGreaterThanOrEqual(2);
    await expect.poll(() => online(other)).toBeGreaterThanOrEqual(2);

    // A crowd, since the pages of the tests that run meanwhile are visitors too.
    const before = await online(page);
    const crowd = await browser.newPage();
    await crowd.goto('/fr/legal');
    await crowd.evaluate(() => {
        const streams = Array.from(
            { length: 20 },
            () => new EventSource('/.well-known/mercure?match=board'),
        );
        Object.assign(window, { streams });
    });
    await expect.poll(() => online(page)).toBeGreaterThan(before + 10);
    await crowd.close();
    await expect.poll(() => online(page)).toBeLessThan(before + 10);
    await other.close();
});

test('the visitor’s own number moves with the blast, however slow the server', async ({
    page,
}) => {
    await page.route('**/counts', async (route) => {
        if (route.request().method() === 'POST') {
            await new Promise((resolve) => setTimeout(resolve, 2000));
        }
        await route.continue();
    });
    await open(page, '/fr/');
    const before = await total(page, 'bombs');
    const answered = page.waitForResponse(
        (response) => response.request().method() === 'POST',
    );
    // In the page, so that the test's own round trips are not in the delay.
    await page.evaluate(() => {
        const number = document.querySelector<HTMLElement>(
            '[data-action-name="bombs"]',
        );
        const seen = { blast: 0, moved: 0, values: [] as string[] };
        Object.assign(window, { seen });
        new MutationObserver((changes) => {
            for (const { target, addedNodes } of changes) {
                for (const node of addedNodes) {
                    if (
                        node instanceof HTMLElement &&
                        node.dataset.blast !== undefined
                    ) {
                        seen.blast ||= performance.now();
                    }
                }
                if (target === number && addedNodes.length > 0) {
                    seen.values.push(number.dataset.total ?? '');
                    seen.moved ||= performance.now();
                }
            }
        }).observe(document.body, { childList: true, subtree: true });
    });

    await page.getByRole('button', { name: 'Bombe' }).focus();
    await page.keyboard.press('Enter');
    await expect
        .poll(() => total(page, 'bombs'), { timeout: 15_000 })
        .toBe(before + 1);
    await answered;
    await page.waitForTimeout(300);

    const seen = await page.evaluate(
        () =>
            Reflect.get(window, 'seen') as {
                blast: number;
                moved: number;
                values: string[];
            },
    );
    // Once: neither back nor up again when the server confirms.
    expect(seen.values).toEqual([String(before + 1)]);
    expect(seen.blast).toBeGreaterThan(0);
    expect(seen.moved - seen.blast).toBeLessThan(200);
});

test('the policy lets the page reach its server and its hub', async ({
    page,
}) => {
    const refused: string[] = [];
    page.on('console', (message) => {
        if (message.type() === 'error') {
            refused.push(message.text());
        }
    });
    const stream = page.waitForResponse(/\.well-known\/mercure/);
    await open(page, '/en/');

    expect((await stream).headers()['content-encoding']).toBeUndefined();
    expect(refused).toEqual([]);
});

// At 861 px the page has just taken its two columns, and the board is at its narrowest.
for (const width of [320, 861, 1280]) {
    for (const look of ['on the page', 'projected']) {
        test(`the board holds eight-digit totals at ${String(width)} px, ${look}`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height: 800 });
            if (look === 'projected') {
                await onStrongDevice(page);
            }
            // The language that writes the longest labels.
            await open(page, '/fr/');
            const board = page.locator(
                look === 'projected' ? '.board[data-projected]' : '.board',
            );
            const height = await board.evaluate(
                (element) => element.getBoundingClientRect().height,
            );
            const spilled = await board.evaluate((element) => {
                const lang = document.documentElement.lang;
                const rows = [
                    ...element.querySelectorAll('.board-head, dl > div'),
                ];
                const grouped = new Intl.NumberFormat(lang);
                for (const value of element.querySelectorAll<HTMLElement>(
                    '[data-board-target]',
                )) {
                    value.textContent = grouped.format(
                        // The hub takes 2,000 streams.
                        value.dataset.boardTarget === 'online'
                            ? 2000
                            : 88_888_888,
                    );
                }
                return rows.filter(
                    (row) =>
                        row.scrollWidth > row.clientWidth ||
                        [...row.children].some(
                            (part) =>
                                part.getClientRects().length !== 1 ||
                                part.getBoundingClientRect().height > 40,
                        ),
                ).length;
            });

            expect(spilled).toBe(0);
            // A number that grows must not move the page under the game, which has measured it.
            expect(
                await board.evaluate(
                    (element) => element.getBoundingClientRect().height,
                ),
            ).toBe(height);
        });
    }
}

// How many lines the counters are on, once each has a number of five digits, and what is wrong.
const laidOut = (
    page: Page,
): Promise<{ lines: number; spilled: string[]; height: number }> =>
    page.locator('.board').evaluate((board) => {
        const grouped = new Intl.NumberFormat(document.documentElement.lang);
        const totals = [...board.querySelectorAll('dl')].at(-1);
        const counters = [...(totals?.children ?? [])];
        for (const value of board.querySelectorAll<HTMLElement>(
            '[data-board-target]',
        )) {
            value.textContent = grouped.format(
                // The hub takes 2,000 streams.
                value.dataset.boardTarget === 'online' ? 2000 : 88_888,
            );
        }
        const inside = totals?.getBoundingClientRect();
        const written = (part: Element): Range => {
            const text = document.createRange();
            text.selectNodeContents(part);
            return text;
        };
        const parts = [
            ...counters.flatMap((counter) =>
                [...counter.children].map((part) => ({ counter, part })),
            ),
            // The title and the visitors online, each next to the other.
            ...[...board.querySelectorAll('h2, .board-head :is(dt, dd)')].map(
                (part) => ({ counter: part, part }),
            ),
        ].map(({ counter, part }) => ({ counter, text: written(part) }));
        return {
            lines: new Set(
                counters.map((counter) => counter.getBoundingClientRect().top),
            ).size,
            spilled: parts
                .filter(({ counter, text }) => {
                    const next = counter.nextElementSibling;
                    const { right } = text.getBoundingClientRect();
                    const sameLine =
                        next?.getBoundingClientRect().top ===
                        counter.getBoundingClientRect().top;
                    return (
                        text.getClientRects().length !== 1 ||
                        right > (inside?.right ?? 0) ||
                        // Words that touch read as one.
                        (sameLine &&
                            right + 4 > next.getBoundingClientRect().left)
                    );
                })
                .map(({ text }) => text.toString()),
            height: board.getBoundingClientRect().height,
        };
    });

for (const path of ['/fr/', '/en/']) {
    test(`${path} keeps the board low on a short phone`, async ({ page }) => {
        for (const [width, height] of [
            [430, 714],
            [375, 553],
            [320, 568],
        ] as const) {
            await page.setViewportSize({ width, height });
            await open(page, path);
            const { lines, spilled, height: high } = await laidOut(page);
            const at = `${String(width)} x ${String(height)}`;
            expect(lines, at).toBe(1);
            expect(spilled, at).toEqual([]);
            expect(high, at).toBeLessThanOrEqual(85);
        }
        await page.setViewportSize({ width: 430, height: 714 });
        const box = await page.locator('.board').boundingBox();
        // The tip of the house's gable, there.
        expect((box?.y ?? NaN) + (box?.height ?? NaN)).toBeLessThan(455);
        // Out of sight, not out of hearing.
        const note = path === '/fr/' ? /Compteurs anonymes/ : /Anonymous/;
        await expect(page.locator('.board')).toMatchAriaSnapshot(
            `- paragraph: ${String(note)}`,
        );
    });
}

test('a taller phone has room for two counters a line and the note', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, '/fr/');

    expect(await laidOut(page)).toMatchObject({ lines: 2, spilled: [] });
    const note = await page.locator('.board p').boundingBox();
    expect(note?.height).toBeGreaterThan(10);
});
