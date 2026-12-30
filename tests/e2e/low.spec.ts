import { expect, test, type Page } from '@playwright/test';
import { homes, open, withoutPictures } from './pages.ts';

// A phone held sideways: a low page, where everything is on the first screen.
test.use({ hasTouch: true, isMobile: true });

// With the browser's bars, on a phone with a notch on each side and on one without.
const phones = [
    { width: 640, height: 340, notch: 0 },
    { width: 667, height: 375, notch: 44 },
    { width: 844, height: 340, notch: 47 },
    { width: 932, height: 430, notch: 59 },
];

// What a notch, and the bar at the bottom of such a phone, cover of the page.
const under = async (page: Page, notch: number): Promise<void> => {
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setSafeAreaInsetsOverride', {
        insets: { left: notch, right: notch, bottom: notch && 21 },
    });
};

// Such a phone turned over: the notch goes to the other side, and the page keeps its size. The browser
// says where the notch is well after the turn, as nothing holds it to a time.
const turnOver = async (
    page: Page,
    size: { width: number; height: number },
    from: 'landscapePrimary' | 'landscapeSecondary',
    insets: { left: number; right: number },
): Promise<void> => {
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setDeviceMetricsOverride', {
        ...size,
        deviceScaleFactor: 1,
        mobile: true,
        screenOrientation: {
            type: from,
            angle: from === 'landscapePrimary' ? 90 : 270,
        },
    });
    await page.waitForTimeout(500);
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets });
};

// What is wrong with the page: each of its texts, links and tools that is cut, under a notch, too
// small for a finger, or touches one it should not.
const faults = (page: Page, notch: number): Promise<string[]> =>
    page.evaluate((notch) => {
        const boxes = (selector: string): [string, DOMRect][] =>
            [...document.querySelectorAll(selector)].map((element) => [
                `${String(element.getAttribute('class'))} ${element.textContent.trim()}`,
                element.getBoundingClientRect(),
            ]);
        const meet = (a: DOMRect, b: DOMRect): boolean =>
            a.left < b.right &&
            b.left < a.right &&
            a.top < b.bottom &&
            b.top < a.bottom;
        const pieces = boxes('[data-physics], .legal, .meter');
        const tools = boxes('.dock-tool');
        const [floor] = boxes('.ground');
        const monkey = boxes('svg.monkey');
        const apart = [
            ...boxes('h1 > span, .role, .cards, .legal, .meter, .dock-tools'),
            ...monkey,
        ];
        return [
            ...[...pieces, ...tools]
                .filter(
                    ([, { left, right, top }]) =>
                        left < notch || right > innerWidth - notch || top < 0,
                )
                .map(([name]) => `cut: ${name}`),
            ...[...tools, ...boxes('.card, .legal')]
                .filter(([, { width, height }]) => width < 44 || height < 44)
                .map(([name]) => `small: ${name}`),
            ...apart.flatMap(([name, box], i) =>
                apart
                    .slice(i + 1)
                    .filter(([, other]) => meet(box, other))
                    .map(([other]) => `${name} on ${other}`),
            ),
            ...(monkey.length === 1 && (floor?.[1].top ?? NaN) < innerHeight
                ? []
                : ['no monkey, or no floor']),
        ];
    }, notch);

const heightOf = (page: Page): Promise<number> =>
    page.evaluate(() => document.documentElement.scrollHeight);

for (const { width, height, notch } of phones) {
    test(`${String(width)} by ${String(height)} holds it all, with nothing under the dock`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height });
        await under(page, notch);
        // In French, whose texts are the longer.
        await open(page, homes[0]);
        expect(await faults(page, notch)).toEqual([]);
        expect(await heightOf(page)).toBe(height);
    });
}

test('a page of text stays out of the notch', async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 375 });
    await under(page, 44);
    await open(page, '/fr/contact');
    const box = await page.locator('.document').boundingBox();
    expect(box?.x).toBe(44);
    expect(box?.width).toBe(667 - 88);
});

test('turning the device puts the page back in its new layout, and the game goes on', async ({
    page,
}) => {
    const across = { width: 844, height: 390 };
    const upright = { width: 390, height: 740 };
    const loose = page.locator(
        '[data-physics][data-state]:not([data-state="pinned"])',
    );
    // On the floor, inside the page.
    const heStands = (): Promise<boolean> =>
        page.evaluate(() => {
            const him = document
                .querySelector('svg.monkey')
                ?.getBoundingClientRect();
            const floor = document
                .querySelector('.ground')
                ?.getBoundingClientRect().top;
            return (
                him !== undefined &&
                Math.abs(him.bottom - (floor ?? NaN)) < 4 &&
                him.left > -20 &&
                him.right < innerWidth + 20
            );
        });
    // It falls on the name.
    const bomb = async (y: number): Promise<void> => {
        await page.locator('[data-dock-tool-param="bomb"]').tap();
        await page.touchscreen.tap(100, y);
        await expect.poll(() => loose.count()).toBeGreaterThan(3);
    };
    await withoutPictures(page);
    await page.setViewportSize(across);
    await open(page, '/fr/');
    await bomb(40);
    for (const [to, y] of [
        [upright, 80],
        [across, 40],
    ] as const) {
        await page.setViewportSize(to);
        await expect(loose).toHaveCount(0);
        await expect.poll(heStands).toBe(true);
        expect(await heightOf(page)).toBe(to.height);
        await bomb(y);
    }
});

test('turning it over, its notch on the other side, puts the pieces back beside their letters', async ({
    page,
}) => {
    const size = { width: 844, height: 390 };
    const loose = page.locator(
        '[data-physics][data-state]:not([data-state="pinned"])',
    );
    const nameAt = (): Promise<number | undefined> =>
        page
            .locator('h1 > span')
            .first()
            .boundingBox()
            .then((box) => box?.x);
    await withoutPictures(page);
    await page.setViewportSize(size);
    await turnOver(page, size, 'landscapePrimary', { left: 47, right: 0 });
    await open(page, '/fr/');
    expect(await nameAt()).toBe(47);
    await page.locator('[data-dock-tool-param="bomb"]').tap();
    await page.touchscreen.tap(120, 40);
    await expect.poll(() => loose.count()).toBeGreaterThan(3);

    await turnOver(page, size, 'landscapeSecondary', { left: 0, right: 47 });

    await expect.poll(nameAt).toBeLessThan(47);
    await expect(loose).toHaveCount(0);
});
