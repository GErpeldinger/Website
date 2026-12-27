import { expect, test } from '@playwright/test';
import { pages } from './pages.ts';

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
