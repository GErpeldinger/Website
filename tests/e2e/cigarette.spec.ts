import { expect, test, type Page } from '@playwright/test';
import { open } from './pages.ts';

// Which screens let the mouse take his cigarette from him: the stylesheet says it, and only a browser
// knows what the pointer meets.

// Presses on the cigarette in his mouth and pulls, then says what he is left with.
const pull = async (
    page: Page,
): Promise<{ state: string | null; cigarette: string | null }> => {
    await open(page, '/fr/');
    const monkey = page.locator('svg.monkey');
    const box = await monkey.locator('.cig > .paper').boundingBox();
    if (!box) {
        throw new Error('He has no cigarette in his mouth.');
    }
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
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

        expect(await pull(page)).toEqual({ state: 'free', cigarette: 'lost' });
    });

    test('takes him on a narrow one', async ({ page }) => {
        await page.setViewportSize({ width: 860, height: 800 });

        expect(await pull(page)).toEqual({ state: 'held', cigarette: null });
    });
});
