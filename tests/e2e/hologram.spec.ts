import { expect, test, type Page } from '@playwright/test';
import { homes, onStrongDevice, open, withoutPictures } from './pages.ts';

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

// What the page has in the picture: the boxes by the road, that only show with it.
const boxes = (page: Page): ReturnType<Page['locator']> =>
    page.locator('.meter');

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
    await expect(boxes(page).first()).toBeVisible();
    const context = await hologram(page).evaluateHandle((canvas) =>
        (canvas as HTMLCanvasElement)
            .getContext('webgl2')
            ?.getExtension('WEBGL_lose_context'),
    );

    await context.evaluate((extension) => extension?.loseContext());
    await expect(page.locator('.hologram, .drone')).toHaveCount(0);
    await expect(boxes(page).first()).toBeHidden();
    await context.evaluate((extension) => extension?.restoreContext());
    await expect(hologram(page)).toBeVisible();
    await expect(boxes(page).first()).toBeVisible();
    await expect(page.locator('.drone')).toBeVisible();
    expect(heard).toEqual([]);
});

test('a browser without WebGL2 has the page without the hologram', async ({
    page,
}) => {
    const heard = messages(page);
    await onStrongDevice(page);
    await withoutPictures(page);
    const loaded = page.waitForResponse(/hologram-.*\.js/);
    await open(page, '/en/');
    await loaded;
    await page.getByRole('button', { name: 'Bomb' }).click();
    await expect(boxes(page).first()).toBeHidden();
    await expect(page.locator('.hologram, .drone')).toHaveCount(0);
    expect(heard).toEqual([]);
});

// The page served with no other piece than the board and one letter, the first: nothing else can be
// knocked loose, and drift or fall in front of it.
const oneLetterOnly = async (page: Page, path: string): Promise<void> => {
    await page.route(`**${path}`, async (route) => {
        const response = await route.fetch();
        let letters = 0;
        const body = (await response.text()).replace(
            /data-(?:physics|split)="(\w+)"/g,
            (piece: string, kind: string) =>
                kind === 'letter' && letters++ === 0 ? piece : '',
        );
        await route.fulfill({ response, body });
    });
};

test('a loose letter passes in front of the electricity box, and is grabbed there', async ({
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
    const electricity = page.locator('button.meter');
    await expect(electricity).toBeVisible();
    // No piece of the page: the letter is the only one.
    await expect(page.locator('[data-physics]')).toHaveCount(1);
    const box = await electricity.boundingBox();
    if (!box) {
        throw new Error('The electricity has no box.');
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
                over.some((below) => below.matches('button.meter'))
            );
        });
    // From here the game only moves when told to, however slow the machine.
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await letter.hover({ force: true });
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 15, { steps: 20 });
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
    await page.mouse.move(box.x + box.width / 2, box.y + 40, { steps: 20 });
    await expect(letter).toHaveAttribute('data-state', 'held');
    expect(await isInFront()).toBe(true);
});

test('the monkey goes behind the boxes by the road, and a press there is theirs', async ({
    page,
}) => {
    test.slow();
    await page.clock.install();
    await onStrongDevice(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
        window.addEventListener('game:started', (event) => {
            const { game } = (event as CustomEvent<{ game: object }>).detail;
            Reflect.set(window, 'game', game);
        });
    });
    await open(page, '/en/');
    await expect(boxes(page).first()).toBeVisible();
    const monkey = page.locator('svg.monkey');
    // From here the game only moves when told to, however slow the machine.
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    expect(
        await monkey.evaluate((element) => getComputedStyle(element).clipPath),
    ).toBe('none');
    // By the drain pipe that is behind them.
    await page.evaluate(() => {
        interface Perch {
            x: number;
            y: number;
            far?: boolean;
        }
        const { events, perches } = Reflect.get(window, 'game') as {
            events: { emit: (name: string, payload: object) => void };
            perches: Perch[];
        };
        events.emit('climb.wished', {
            to: perches.filter(({ far }) => far),
            by: 'wing 1',
        });
    });

    // What takes a press at his middle, once that is over a box.
    const pressed = (): Promise<string | undefined> =>
        monkey.evaluate((element) => {
            const { x, y, width, height } = element.getBoundingClientRect();
            const at = [x + width / 2, y + height / 2] as const;
            const isOver = [...document.querySelectorAll('.meter')].some(
                (box) => {
                    const { left, right, top, bottom } =
                        box.getBoundingClientRect();
                    return (
                        at[0] > left &&
                        at[0] < right &&
                        at[1] > top + 8 &&
                        at[1] < bottom
                    );
                },
            );
            const isBehind = element.getAttribute('data-plane') === 'back';
            if (!isOver || !isBehind) {
                return undefined;
            }
            const top = document.elementFromPoint(...at);
            return top?.closest('.meter') ? 'the box' : (top?.tagName ?? '');
        });
    let found: string | undefined;
    for (let step = 0; step < 400 && found === undefined; step++) {
        await page.clock.runFor(100);
        found = await pressed();
    }
    expect(found).toBe('the box');
});
