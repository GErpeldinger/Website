import { expect, test, type Page } from '@playwright/test';
import { homes, onStrongDevice, open } from './pages.ts';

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

// The board is unseen until the hologram brings it, or the page knows it won't: never for good.
const opacity = (page: Page): Promise<string> =>
    page.locator('.board').evaluate((board) => getComputedStyle(board).opacity);

declare global {
    interface Window {
        draws: number;
    }
}

for (const path of homes) {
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
    const board = page.locator('.board');
    await expect(board).toHaveAttribute('data-projected');
    await expect(board).not.toHaveAttribute('data-physics');
    const context = await hologram(page).evaluateHandle((canvas) =>
        (canvas as HTMLCanvasElement)
            .getContext('webgl2')
            ?.getExtension('WEBGL_lose_context'),
    );

    await context.evaluate((extension) => extension?.loseContext());
    await expect(page.locator('.hologram, .drone')).toHaveCount(0);
    // The numbers stay, on the page's own board.
    await expect(board).toBeVisible();
    await expect(board).not.toHaveAttribute('data-projected');
    await expect(board).toHaveAttribute('data-physics', 'block');
    expect(await opacity(page)).toBe('1');
    await context.evaluate((extension) => extension?.restoreContext());
    await expect(hologram(page)).toBeVisible();
    await expect(board).toHaveAttribute('data-projected');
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
    // Told as soon as it is known: the board doesn't sit out the delay.
    await expect(page.locator('.board')).toHaveAttribute('data-settled');
    expect(await opacity(page)).toBe('1');
    await page.getByRole('button', { name: 'Bomb' }).click();
    await expect(page.locator('.board')).toHaveAttribute(
        'data-physics',
        'block',
    );
    await expect(page.locator('.hologram, .drone')).toHaveCount(0);
    expect(heard).toEqual([]);
});

// The wait, held `at` ms into its delay and fade, so that no test races the clock. It has to be
// there to be held: a test can't pass on a board that was never waiting.
const holdWait = async (page: Page, at: number): Promise<void> => {
    const held = await page.locator('.board').evaluate((board, time) => {
        const waits = board.getAnimations();
        for (const wait of waits) {
            wait.pause();
            wait.currentTime = time;
        }
        return waits.length;
    }, at);
    expect(held).toBe(1);
};

// `open`, with the wait held before the game is waited for.
const openWaiting = async (page: Page, at = 0): Promise<void> => {
    await page.goto('/en/');
    await holdWait(page, at);
    await page.locator('.dock[data-ready]').waitFor({ state: 'visible' });
};

const holdScript = async (page: Page, script: RegExp): Promise<() => void> => {
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => {
        release = resolve;
    });
    await page.route(script, async (route) => {
        await held;
        await route.continue();
    });
    return release;
};

test('the board waits unseen for the hologram, and arrives with it', async ({
    page,
}) => {
    await onStrongDevice(page);
    const release = await holdScript(page, /hologram-.*\.js/);
    await openWaiting(page);
    expect(await opacity(page)).toBe('0');
    // The title's color as the board is projected, read at once: a transition would still be gold.
    await page.locator('.board').evaluate((board) => {
        new MutationObserver((_, observer) => {
            const title = board.querySelector('h2') as Element;
            const { color } = getComputedStyle(title);
            Object.assign(window, { titleColor: color });
            observer.disconnect();
        }).observe(board, { attributeFilter: ['data-projected'] });
    });
    // Read out all along.
    await expect(
        page.getByRole('region', { name: 'The site, live' }),
    ).toBeAttached();

    release();
    await expect(page.locator('.board')).toHaveAttribute(
        'data-projected',
        'arriving',
    );
    // In the light's colors from the start: nothing of the gold box shows as it fades in.
    expect(
        await page.evaluate(() => Reflect.get(window, 'titleColor') as string),
    ).toBe('rgb(143, 230, 255)');
    await expect.poll(() => opacity(page)).toBe('1');
});

test('a hologram that takes too long finds the board on the page', async ({
    page,
}) => {
    await onStrongDevice(page);
    const release = await holdScript(page, /hologram-.*\.js/);
    await openWaiting(page, 10_000);
    expect(await opacity(page)).toBe('1');
    release();
    await expect(page.locator('.board')).toHaveAttribute(
        'data-projected',
        'true',
    );
    expect(await opacity(page)).toBe('1');
});

test('a hologram that comes as the board fades in lets it finish', async ({
    page,
}) => {
    await onStrongDevice(page);
    const release = await holdScript(page, /hologram-.*\.js/);
    // Half way through the fade that follows the delay.
    await openWaiting(page, 4350);
    const board = page.locator('.board');
    const halfway = await opacity(page);
    expect(Number(halfway)).toBeGreaterThan(0);
    expect(Number(halfway)).toBeLessThan(1);
    release();
    await expect(board).toHaveAttribute('data-projected', 'true');
    expect(await opacity(page)).toBe(halfway);
});

test('a board knocked about before the hologram comes is seen, even back in place', async ({
    page,
}) => {
    await onStrongDevice(page);
    await holdScript(page, /hologram-.*\.js/);
    await openWaiting(page);
    expect(await opacity(page)).toBe('0');
    const board = page.locator('.board');
    const box = await board.boundingBox();
    if (!box) {
        throw new Error('The board has no box.');
    }
    await board.hover({ force: true });
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y - 40, { steps: 10 });
    await expect(board).toHaveAttribute('data-state', 'held');
    expect(await opacity(page)).toBe('1');
    await page.mouse.up();
    // A resize measures the page again, and puts every piece back.
    await page.setViewportSize({ width: 1100, height: 720 });
    await expect(board).toHaveAttribute('data-state', 'pinned');
    expect(await opacity(page)).toBe('1');
});

test('without JavaScript the board is there at once', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/en/');
    expect(await opacity(page)).toBe('1');
    await context.close();
});

test('scripts that never come leave the board seen all the same', async ({
    page,
}) => {
    await page.route(/\/build\/.*\.js/, (route) => route.abort());
    await page.goto('/en/');
    await holdWait(page, 0);
    expect(await opacity(page)).toBe('0');
    await page.locator('.board').evaluate((board) => {
        for (const wait of board.getAnimations()) {
            wait.play();
        }
    });
    await expect.poll(() => opacity(page), { timeout: 10_000 }).toBe('1');
});

// The page served with no other piece than the board and one letter, the first: nothing else can be
// knocked loose, and drift or fall in front of it.
const oneLetterOnly = async (page: Page, path: string): Promise<void> => {
    await page.route(`**${path}`, async (route) => {
        const response = await route.fetch();
        let letters = 0;
        const body = (await response.text()).replace(
            /(aria-labelledby="board-title"\s+)?data-(?:physics|split)="(\w+)"/g,
            (piece: string, board: string | undefined, kind: string) =>
                board || (kind === 'letter' && letters++ === 0) ? piece : '',
        );
        await route.fulfill({ response, body });
    });
};

// On the page's own board, a piece like the others, a letter knocks it down instead.
test('a loose letter passes in front of the projected board, and is grabbed there', async ({
    page,
}) => {
    // Before the timer that stands for the frames, so that the game's time can be stopped.
    await page.clock.install();
    await onStrongDevice(page);
    // A picture that fades in without flying, and a page that keeps still: much less for a machine
    // without a graphics card to draw before the test can start.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await oneLetterOnly(page, '/en/');
    await open(page, '/en/');
    const board = page.locator('.board');
    await expect(board).toHaveAttribute('data-projected');
    // The board is no piece while projected: the letter is the only one.
    await expect(page.locator('[data-physics]')).toHaveCount(1);
    const box = await board.boundingBox();
    if (!box) {
        throw new Error('The board has no box.');
    }
    const letter = page.locator('[data-physics="letter"]');
    const isInFront = (): Promise<boolean> =>
        letter.evaluate((element) => {
            const { x, y, width, height } = element.getBoundingClientRect();
            const over = document.elementsFromPoint(
                x + width / 2,
                y + height / 2,
            );
            return (
                over[0] === element &&
                over.some((below) => below.matches('.board'))
            );
        });
    // From here the game only moves when told to, however slow the machine.
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await letter.hover({ force: true });
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 20 });
    await expect(letter).toHaveAttribute('data-state', 'held');
    // Time for it to come to the pointer.
    await page.clock.runFor(2000);
    // Seen there from the next paint on.
    await expect.poll(isInFront).toBe(true);

    // Let go of, it stays there: no time passes for it to fall.
    await page.mouse.up();
    await expect(letter).toHaveAttribute('data-state', 'loose');
    expect(await isInFront()).toBe(true);

    await letter.hover({ force: true });
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 60, { steps: 20 });
    await expect(letter).toHaveAttribute('data-state', 'held');
    expect(await isInFront()).toBe(true);
});
