import { expect, test, type Page } from '@playwright/test';
import { onStrongDevice, open, withoutPictures } from './pages.ts';

const total = (page: Page, action: string): Promise<number> =>
    page
        .locator(`dd[data-action-name="${action}"]`)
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
            'dd[data-action-name="bombs"]',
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

const figures = (page: Page): ReturnType<Page['locator']> =>
    page.locator('.figure[data-shown]');

// The page with the hologram, once the figures of its arrival are gone.
const openWithFigures = async (page: Page, path: string): Promise<void> => {
    await onStrongDevice(page);
    await open(page, path);
    await expect(figures(page)).toHaveCount(4, { timeout: 20_000 });
    await expect(figures(page)).toHaveCount(0, { timeout: 20_000 });
};

test('the counts show as the hologram comes, and when the electricity box is pressed', async ({
    page,
}) => {
    await openWithFigures(page, '/fr/');
    const box = page.getByRole('button', {
        name: 'Montrer les compteurs sur la ligne électrique',
    });
    await expect(box).toHaveAccessibleDescription(/Bombes \d.*Réparations \d/);
    await box.focus();
    await page.keyboard.press('Enter');
    await expect(figures(page)).toHaveCount(4);
    // What the tests that run meanwhile count keeps one lit.
    await expect(figures(page)).toHaveCount(0, { timeout: 20_000 });
    // No tool takes it from the visitor.
    await page.getByRole('button', { name: 'Bombe' }).click();
    await box.click();
    await expect(figures(page)).toHaveCount(4);
    await expect(page.locator('.bomb')).toHaveCount(0);
});

test('a count that another visitor moves shows alone, then goes', async ({
    page,
    browser,
}) => {
    await openWithFigures(page, '/fr/');
    const other = await browser.newPage();
    await open(other, '/en/');
    // The tests that run meanwhile move the counts too, but none takes off.
    await other.getByRole('button', { name: 'Tornado' }).focus();
    await other.keyboard.press('Enter');

    const tornadoes = page.locator('[data-figure="tornadoes"]');
    await expect(tornadoes).toHaveAttribute('data-shown', { timeout: 15_000 });
    await expect(tornadoes).toHaveText(String(await total(page, 'tornadoes')));
    await expect(tornadoes).not.toHaveAttribute('data-shown');
    await other.close();
});

for (const [width, height] of [
    [320, 568],
    [375, 812],
    [844, 390],
    [1280, 800],
    [2560, 480],
] as const) {
    test(`the wire holds four totals of six digits at ${String(width)} px`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height });
        await openWithFigures(page, '/fr/');
        const boxes = await page.locator('.figure').evaluateAll((all) =>
            all.map((figure) => {
                const value = figure.querySelector('[data-board-target]');
                if (value) {
                    value.textContent = new Intl.NumberFormat('fr').format(
                        888_888,
                    );
                }
                const { left, right, height } = figure.getBoundingClientRect();
                return { left, right, height };
            }),
        );
        for (const [i, { left, right, height }] of boxes.entries()) {
            expect(left).toBeGreaterThanOrEqual(boxes[i - 1]?.right ?? 0);
            expect(right).toBeLessThanOrEqual(width);
            // On one line.
            expect(height).toBeLessThan(40);
        }
    });
}

test('a page without the hologram shows no count, and says them all', async ({
    page,
}) => {
    await withoutPictures(page);
    await open(page, '/en/');
    await expect(page.locator('.figure').first()).toBeHidden();
    await expect(
        page.getByRole('button', { name: 'Show the counters' }),
    ).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'The site, live' }))
        .toMatchAriaSnapshot(`
        - heading "The site, live" [level=2]
        - term: Bombs
        - definition: /\\d/
        - term: Tornadoes
        - definition: /\\d/
        - term: Throws
        - definition: /\\d/
        - term: Repairs
        - definition: /\\d/
        - term: Online
        - definition
        - paragraph: /Anonymous/
    `);
});
