import { expect, test, type Page } from '@playwright/test';
import { open, withoutPictures } from './pages.ts';

// Which screens let the mouse take his cigarette from him: the stylesheet says it, and only a browser
// knows what the pointer meets.

// Presses on the cigarette in his mouth and pulls, then says what he is left with. He moves while the page
// answers: the pointer goes to it again until it is over what the press has to find.
const pull = async (
    page: Page,
    target: string,
): Promise<{ state: string | null; cigarette: string | null }> => {
    await withoutPictures(page);
    await open(page, '/fr/');
    const monkey = page.locator('svg.monkey');
    let [x, y] = [0, 0];
    await expect(async () => {
        const box = await monkey.locator('.cig > .paper').boundingBox();
        if (!box) {
            throw new Error('He has no cigarette in his mouth.');
        }
        [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        await page.mouse.move(x, y);
        await expect(page.locator(`${target}:hover`)).toHaveCount(1, {
            timeout: 100,
        });
    }).toPass();
    await page.mouse.down();
    await page.mouse.move(x + 20, y - 20, { steps: 4 });
    return {
        state: await monkey.getAttribute('data-state'),
        cigarette: await monkey.getAttribute('data-cigarette'),
    };
};

test.describe('a press on his cigarette', () => {
    test('takes it with a mouse on a wide page', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 800 });

        expect(await pull(page, '.cig-grip')).toEqual({
            state: 'free',
            cigarette: 'lost',
        });
    });

    test('takes him on a narrow one', async ({ page }) => {
        await page.setViewportSize({ width: 860, height: 800 });

        expect(await pull(page, 'svg.monkey')).toEqual({
            state: 'held',
            cigarette: null,
        });
    });
});
