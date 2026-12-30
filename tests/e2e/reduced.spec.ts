import { expect, test } from '@playwright/test';
import { homes, open, withoutPictures } from './pages.ts';

// The visitor asks for less motion: nothing glides, so what the game reads of the page is where things are.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('a window that changes over a page in pieces leaves each to be taken where it is drawn', async ({
    page,
}) => {
    await withoutPictures(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, homes[0]);
    const pieces = page.locator('[data-physics]');
    const loose = page.locator('[data-physics][data-state="loose"]');
    const all = await pieces.count();
    const gravity = page.locator('[data-dock-target="gravity"]');
    await gravity.click();
    await expect(loose).toHaveCount(all);
    await gravity.click();
    // All the way down, or their homes would be too near to be missed.
    const places = (): Promise<string> =>
        pieces.evaluateAll((elements) =>
            elements.map((element) => element.getAttribute('style')).join(),
        );
    let before = '';
    await expect
        .poll(
            async () => {
                const last = before;
                before = await places();
                return before === last;
            },
            { intervals: [500], timeout: 20_000 },
        )
        .toBe(true);

    await page.setViewportSize({ width: 1160, height: 800 });
    await expect(loose).toHaveCount(0);

    // From the lowest up, and straight down: let go of, a piece falls on none that is still to be taken.
    const lowestFirst = await pieces.evaluateAll((elements) =>
        elements
            .map((element, at) => ({
                at,
                bottom: element.getBoundingClientRect().bottom,
            }))
            .sort((a, b) => b.bottom - a.bottom)
            .map(({ at }) => at),
    );
    for (const at of lowestFirst) {
        const piece = pieces.nth(at);
        const box = await piece.boundingBox();
        if (!box) {
            throw new Error('A piece is not drawn.');
        }
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x, y + 8, { steps: 2 });
        await expect(piece, `piece ${String(at)}`).toHaveAttribute(
            'data-state',
            'held',
        );
        await page.mouse.up();
    }
});
