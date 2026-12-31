import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
    framesEvery,
    onStrongDevice,
    open,
    withoutGraphicsCard,
    withoutWebGL,
} from './pages.ts';

const mention = (page: Page): Locator => page.locator('[data-version] summary');
const showAll = (page: Page): Locator =>
    page.getByRole('link', { name: 'Show everything anyway' });

test('a visitor told he has the light version can have everything, and come back', async ({
    page,
}) => {
    await onStrongDevice(page);
    await withoutGraphicsCard(page);
    await open(page, '/en/');
    await expect(
        mention(page).getByText('Light version', { exact: true }),
    ).toBeVisible();
    await mention(page).click();
    await expect(
        page.getByText('Your browser is drawing without a graphics card.'),
    ).toBeVisible();
    await expect(page.getByText('You chose the light version')).toBeHidden();
    await showAll(page).click();

    await expect(page.locator('canvas.hologram')).toBeVisible();
    await expect(page).toHaveURL(/\/en\/\?version=full$/);
    await expect(
        mention(page).getByText('Full version', { exact: true }),
    ).toBeVisible();
    await mention(page).click();
    await expect(showAll(page)).toBeHidden();
    await page.getByRole('link', { name: 'Back to the light version' }).click();

    await expect(page.locator('canvas.still')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tornado' })).toBeHidden();
    await mention(page).click();
    await expect(page.getByText('You chose the light version')).toBeVisible();
    // It is all in the address: the legal notice says that nothing is kept.
    expect(
        await page.evaluate(() => [
            localStorage.length,
            sessionStorage.length,
            document.cookie,
        ]),
    ).toEqual([0, 0, '']);
});

test('the full version is not offered where the browser can’t draw it', async ({
    page,
}) => {
    await onStrongDevice(page);
    await withoutWebGL(page);
    await open(page, '/en/');
    await mention(page).click();
    await expect(page.getByText('Your browser lacks WebGL')).toBeVisible();
    await expect(showAll(page)).toBeHidden();
});

test('why it is light is read with the keyboard, without an axe violation', async ({
    page,
}) => {
    await open(page, '/en/?version=light');
    await expect(mention(page)).toBeVisible();
    // From the legal notice, just before it.
    await page.getByRole('link', { name: 'Legal notice' }).focus();
    await page.keyboard.press('Tab');
    await expect(mention(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(showAll(page)).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);

    await page.keyboard.press('Tab');
    await expect(showAll(page)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(showAll(page)).toBeHidden();
    await expect(mention(page)).toBeFocused();
});

test('Escape closes the reason after a press on its text, and leaves the tool in hand', async ({
    page,
}) => {
    await open(page, '/en/?version=light');
    const bomb = page.getByRole('button', { name: 'Bomb' });
    await bomb.click();
    await mention(page).click();
    await page.getByText('You chose the light version').click();
    await expect(showAll(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(showAll(page)).toBeHidden();
    await expect(mention(page)).toBeFocused();
    await expect(bomb).toHaveAttribute('aria-pressed', 'true');
    // Closed, the key is the tools' again.
    await page.keyboard.press('Escape');
    await expect(bomb).toHaveAttribute('aria-pressed', 'false');
});

test('the monkey says it once, after his first word', async ({ page }) => {
    await open(page, '/en/?version=light');
    await expect(page.locator('.bubble')).toHaveText(
        'Noted, nice and quiet. I put the set on pause.',
        { timeout: 20_000 },
    );
});

for (const [width, height] of [
    [320, 568],
    [390, 844],
    [667, 375],
    [844, 390],
    [1440, 900],
    [1920, 1080],
] as const) {
    test(`the mention is clear of the tools and the boxes at ${String(width)} by ${String(height)}`, async ({
        page,
    }) => {
        await page.setViewportSize({ width, height });
        // A device that struggles: its reason is the longest.
        await framesEvery(page, 60);
        await open(page, '/fr/');
        await expect(mention(page)).toBeVisible();
        const taken = await page
            .locator('.dock-tool, [data-meter], [data-name], .cards')
            .evaluateAll((elements) =>
                elements
                    .map((element) => element.getBoundingClientRect())
                    .filter(({ width: wide }) => wide > 0)
                    .map(({ left, right, top, bottom }) => ({
                        left,
                        right,
                        top,
                        bottom,
                    })),
            );
        const words = await mention(page).boundingBox();
        const own = words ?? { x: 0, y: 0, width: 0, height: 0 };
        expect(own.width).toBeGreaterThan(0);
        expect(own.y + own.height).toBeLessThanOrEqual(height);
        expect(
            taken.filter(
                ({ left, right, top, bottom }) =>
                    left < own.x + own.width &&
                    right > own.x &&
                    top < own.y + own.height &&
                    bottom > own.y,
            ),
        ).toEqual([]);

        // All of the reason is on the screen, with the way to the full version in it.
        await mention(page).click();
        await expect(
            page.getByRole('link', { name: 'Tout afficher quand même' }),
        ).toBeInViewport({ ratio: 1 });
        const panel = page.locator('.version-panel');
        await expect(panel).toBeInViewport({ ratio: 1 });
        // On a wide enough page, beside him where he starts: clear of all that is drawn of him.
        if (width >= 640) {
            const his = await page.evaluate(async () => {
                let right = 0;
                // His cigarette comes and goes: the furthest it gets in a while.
                for (let look = 0; look < 30; look += 1) {
                    for (const part of document.querySelectorAll(
                        'svg.monkey :is(path, rect, circle, use)',
                    )) {
                        if (
                            part.checkVisibility({
                                opacityProperty: true,
                                visibilityProperty: true,
                            })
                        ) {
                            right = Math.max(
                                right,
                                part.getBoundingClientRect().right,
                            );
                        }
                    }
                    await new Promise((resolve) => {
                        setTimeout(resolve, 100);
                    });
                }
                return right;
            });
            expect(his).toBeGreaterThan(0);
            expect((await panel.boundingBox())?.x).toBeGreaterThanOrEqual(his);
        }
    });
}

test.describe('with less motion asked for', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } });

    test('nothing is said: he has the hologram', async ({ page }) => {
        await onStrongDevice(page);
        await open(page, '/en/');
        await expect(page.locator('canvas.hologram')).toBeVisible();
        await expect(page.locator('[data-version]')).toBeHidden();
    });
});
