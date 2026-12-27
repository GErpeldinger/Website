import { expect, test, type Page } from '@playwright/test';
import { onStrongDevice, open, pages } from './pages.ts';

// The hologram is extra: these check that it comes, rests, and leaves a complete page without it.

const hologram = (page: Page): ReturnType<Page['locator']> =>
    page.locator('canvas.hologram');

const messages = (page: Page): string[] => {
    const heard: string[] = [];
    page.on('console', (message) => {
        // The driver's own remarks (a slow read of the pixels by a screenshot).
        if (!message.text().includes('GL Driver Message')) {
            heard.push(message.text());
        }
    });
    page.on('pageerror', (error) => heard.push(error.message));
    return heard;
};

declare global {
    interface Window {
        draws: number;
    }
}

for (const path of pages) {
    test(`${path} shows the hologram, then draws nothing more`, async ({
        page,
    }) => {
        const heard = messages(page);
        await onStrongDevice(page);
        await page.addInitScript(() => {
            window.draws = 0;
            const { prototype } = WebGL2RenderingContext;
            const draw: WebGL2RenderingContext['drawArrays'] = Reflect.get(
                prototype,
                'drawArrays',
            );
            prototype.drawArrays = function (...values): void {
                window.draws += 1;
                draw.apply(this, values);
            };
        });
        await open(page, path);
        await expect(hologram(page)).toBeVisible();

        const draws = (): Promise<number> => page.evaluate(() => window.draws);
        await expect.poll(draws).toBeGreaterThan(0);
        // Once two readings a second apart agree, it has arrived.
        let last = -1;
        await expect
            .poll(
                async () => {
                    const before = last;
                    last = await draws();
                    return last - before;
                },
                { intervals: [1000], timeout: 20_000 },
            )
            .toBe(0);
        expect(heard).toEqual([]);
    });
}

test('the hologram leaves with its graphics context, and comes back with it', async ({
    page,
}) => {
    const heard = messages(page);
    await onStrongDevice(page);
    await open(page, '/en/');
    await expect(hologram(page)).toBeVisible();
    const context = await hologram(page).evaluateHandle((canvas) =>
        (canvas as HTMLCanvasElement)
            .getContext('webgl2')
            ?.getExtension('WEBGL_lose_context'),
    );

    await context.evaluate((extension) => extension?.loseContext());
    await expect(page.locator('.hologram, .drone')).toHaveCount(0);
    await context.evaluate((extension) => extension?.restoreContext());
    await expect(hologram(page)).toBeVisible();
    await expect(page.locator('.drone')).toBeVisible();
    expect(heard).toEqual([]);
});

test('a browser without WebGL2 has the page without the hologram', async ({
    page,
}) => {
    const heard = messages(page);
    await onStrongDevice(page);
    await page.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = (): null => null;
    });
    const loaded = page.waitForResponse(/hologram-.*\.js/);
    await open(page, '/en/');
    await loaded;
    await page.getByRole('button', { name: 'Bomb' }).click();
    await expect(page.locator('.hologram, .drone')).toHaveCount(0);
    expect(heard).toEqual([]);
});
