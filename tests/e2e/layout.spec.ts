import { expect, test } from '@playwright/test';
import { homes, open, pages } from './pages.ts';

// The narrowest phone the layout supports.
test.use({ viewport: { width: 320, height: 640 } });

for (const path of pages) {
    test.describe(path, () => {
        test('nothing overflows the page horizontally', async ({ page }) => {
            await open(page, path);
            // The scene clips what overflows it, so the document's own width proves nothing:
            // the scene's scroll width and every element of the content are read too.
            await expect(page.locator('.scene')).toHaveCount(1);
            const overflow = await page.evaluate(() => {
                const width = document.documentElement.clientWidth;
                const scene = document.querySelector('.scene');
                const outside = [
                    ...document.querySelectorAll(
                        'main, main *, .dock, .dock *',
                    ),
                ]
                    // The name of a closed card is cut by it, and see-through.
                    .filter((element) =>
                        element.checkVisibility({ opacityProperty: true }),
                    )
                    .filter((element) => {
                        const { left, right } = element.getBoundingClientRect();
                        return left < 0 || right > width;
                    })
                    .map(
                        (element) =>
                            element.tagName.toLowerCase() +
                            '.' +
                            element.className,
                    );
                return {
                    document: document.documentElement.scrollWidth - width,
                    scene: scene ? scene.scrollWidth - width : NaN,
                    outside,
                };
            });
            expect(overflow).toEqual({ document: 0, scene: 0, outside: [] });
        });
    });
}

for (const path of homes) {
    test.describe(path, () => {
        test('the name never wraps inside a word', async ({ page }) => {
            await open(page, path);
            // The name is a span per word, each holding a span per letter: a word that wraps puts
            // its letters on different lines, so their tops differ.
            const linesPerWord = await page.evaluate(() =>
                [...document.querySelectorAll('h1 > span')].map(
                    (word) =>
                        new Set(
                            [
                                ...word.querySelectorAll(
                                    '[data-physics="letter"]',
                                ),
                            ].map((letter) =>
                                Math.round(letter.getBoundingClientRect().top),
                            ),
                        ).size,
                ),
            );
            expect(linesPerWord.length).toBeGreaterThan(1);
            expect(linesPerWord.every((lines) => lines === 1)).toBe(true);
        });
    });
}
