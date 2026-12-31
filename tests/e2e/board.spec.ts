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
    // Several seconds go by twice before the figures do.
    test.slow();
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

const openWithBirds = async (page: Page, path: string): Promise<void> => {
    await onStrongDevice(page);
    await open(page, path);
    await expect(page.locator('.birds')).toBeVisible({ timeout: 20_000 });
};

test('the birds of the wire say how many visitors there are, one more when another comes', async ({
    page,
}) => {
    await openWithBirds(page, '/fr/');
    const birds = page.locator('.birds');
    const words = birds.locator('.words');
    await expect(birds).toHaveAccessibleName(
        /^(Un visiteur en ce moment\u{A0}: toi|\d+ visiteurs en ce moment, dont toi)$/u,
    );
    await expect(words).toHaveCSS('opacity', '0');
    await birds.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(birds).toBeFocused();
    await expect(words).not.toHaveCSS('opacity', '0');
    await birds.blur();
    await expect(words).toHaveCSS('opacity', '0');

    // Tried again when a page of the other tests leaves as this one comes.
    await expect(async () => {
        const before = await online(page);
        const other = await page.context().newPage();
        await open(other, '/en/');
        await expect
            .poll(() => online(page), { timeout: 3_000 })
            .toBeGreaterThan(before);
    }).toPass({ timeout: 20_000 });
    // Read together: the pages of the other tests come and go.
    await expect
        .poll(() =>
            page.evaluate(() => {
                const [said, count] = [
                    '.birds .words',
                    '[data-board-target="online"]',
                ].map((one) => document.querySelector(one)?.textContent);
                return (
                    said === `${String(count)} visiteurs en ce moment, dont toi`
                );
            }),
        )
        .toBe(true);
});

test('the birds say it to a pointer, but not through a piece', async ({
    page,
}) => {
    await openWithBirds(page, '/fr/');
    const birds = page.locator('.birds');
    const words = birds.locator('.words');
    // The last bird of the wire is clear of the content at this size.
    const point = await birds.evaluate((element) => {
        const { left, top, width, height } = element.getBoundingClientRect();
        for (let part = 0.02; part < 1; part += 0.02) {
            const at = [left + width * part, top + height * part] as const;
            const piece = document
                .elementFromPoint(...at)
                ?.closest('[data-physics], a, button');
            if (!piece) {
                return at;
            }
        }
        return undefined;
    });
    expect(point).toBeDefined();
    await page.mouse.move(...(point ?? [0, 0]));
    await expect(words).not.toHaveCSS('opacity', '0');
    const name = await page.locator('h1 [data-physics]').first().boundingBox();
    await page.mouse.move((name?.x ?? 0) + 5, (name?.y ?? 0) + 5);
    await expect(words).toHaveCSS('opacity', '0');
});

// As many visitors as there are seats, and four totals of six digits: the most there is on the wire.
const crowd = async (page: Page): Promise<void> => {
    await page.addInitScript(() => {
        class Hub extends EventTarget {
            static readonly CLOSED = 2;
            readonly readyState = 1;
            constructor() {
                super();
                setTimeout(() => {
                    const [bombs, tornadoes, throws, repairs] =
                        Array<number>(4).fill(888_888);
                    for (const data of [
                        { online: 10 },
                        { bombs, tornadoes, throws, repairs },
                    ]) {
                        const message = { data: JSON.stringify(data) };
                        this.dispatchEvent(
                            new MessageEvent('message', message),
                        );
                    }
                }, 100);
            }
            close(): void {
                // Nothing to close.
            }
        }
        Object.assign(window, { EventSource: Hub });
    });
};

for (const [width, height] of [
    [320, 568],
    [320, 640],
    [375, 667],
    [375, 812],
    [412, 730],
    [430, 601],
    [568, 320],
    [640, 340],
    [667, 375],
    [740, 360],
    [844, 390],
    [887, 941],
    [1280, 800],
    [2560, 480],
] as const) {
    test(`what is on the wire has its own room at ${String(width)} by ${String(height)}`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height });
        await crowd(page);
        await openWithBirds(page, '/fr/');
        await expect(page.locator('.figure').last()).toHaveText(/888.888/u);
        await expect(page.locator('.birds > .words')).toHaveText(/^10 /u);
        const boxes = await page.evaluate(() => {
            interface Named {
                name: string;
                left: number;
                top: number;
                right: number;
                bottom: number;
            }
            const boxOf = (
                name: string,
                element: Element,
                opens: number,
            ): Named => {
                const { left, top, right, bottom } =
                    element.getBoundingClientRect();
                return {
                    name,
                    left: left - opens,
                    top,
                    right: right + opens,
                    bottom,
                };
            };
            const all = (name: string, selector: string, opens = 0): Named[] =>
                [...document.querySelectorAll(selector)].map((element, i) =>
                    boxOf(`${name} ${String(i)}`, element, opens),
                );
            return {
                figures: all('figure', '.figure'),
                words: all('words', '.birds > .words'),
                birds: all('birds', '.birds'),
                page: [
                    ...all('name', 'h1 > span'),
                    ...all('role', '.role'),
                    ...all('tools', '.dock-tools'),
                    ...all('box', '[data-meter]'),
                ],
                cards: all('cards', '.cards'),
                open: all('open cards', '.cards', 100),
            };
        });
        const { figures, words, birds, cards, open } = boxes;
        expect([figures.length, words.length, cards.length]).toEqual([4, 1, 1]);
        const met = (
            some: typeof words,
            others: typeof words,
        ): readonly string[] =>
            some.flatMap((a) =>
                others
                    .filter(
                        (b) =>
                            a !== b &&
                            a.left < b.right &&
                            b.left < a.right &&
                            a.top < b.bottom &&
                            b.top < a.bottom,
                    )
                    .map((b) => `${a.name} on ${b.name}`),
            );
        const shown = [...figures, ...words];
        // A phone held upright keeps the height for them between its cards and the wire.
        if (width < 480) {
            await expect(page.locator('.figure[data-under]')).toHaveCount(0);
        }
        expect([
            ...met(shown, [...shown, ...birds, ...boxes.page, ...open]),
            ...met(birds, [...boxes.page, ...cards]),
        ]).toEqual([]);
        for (const { left, right } of [...shown, ...birds]) {
            expect(left).toBeGreaterThanOrEqual(0);
            expect(right).toBeLessThanOrEqual(width);
        }
        for (const { top, bottom } of figures) {
            // On one line.
            expect(bottom - top).toBeLessThan(40);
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
