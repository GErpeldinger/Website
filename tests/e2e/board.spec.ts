import { expect, test, type Page } from '@playwright/test';
import { onStrongDevice, open } from './pages.ts';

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

for (const width of [320, 1280]) {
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
                const rows = [...element.querySelectorAll('dl > div')];
                for (const value of element.querySelectorAll(
                    '[data-board-target]',
                )) {
                    value.textContent = new Intl.NumberFormat(lang).format(
                        88_888_888,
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
