import { expect, test } from '@playwright/test';
import { homes, open, pages } from './pages.ts';

// The owner's iPhone, its browser's bars shown.
test.use({ viewport: { width: 430, height: 714 } });

// On an iPhone, a page as high as the screen still scrolls by the height of the browser's bars. Only
// the value can be read here: Chromium never moves such a page.
for (const path of [...pages, '/fr/nowhere']) {
    test(`${path} can't be dragged past its ends`, async ({ page }) => {
        await page.goto(path);
        const { x, y } = await page.evaluate(() => {
            const style = getComputedStyle(document.documentElement);
            return {
                x: style.overscrollBehaviorX,
                y: style.overscrollBehaviorY,
            };
        });
        expect(y).toBe('none');
        // A trackpad still goes back in the history.
        expect(x).toBe('auto');
    });
}

for (const path of homes) {
    test(`${path} is no higher than the screen`, async ({ page }) => {
        await open(page, path);
        expect(
            await page.evaluate(() => document.documentElement.scrollHeight),
        ).toBe(714);
    });
}
