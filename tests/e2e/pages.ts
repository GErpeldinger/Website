import type { Page } from '@playwright/test';

// Every page the app serves (bin/console debug:router), once per locale. `/` only redirects to one of
// them, and the error preview exists in dev only.
export const homes = ['/fr/', '/en/'] as const;
export const legals = ['/fr/legal', '/en/legal'] as const;
export const contacts = ['/fr/contact', '/en/contact'] as const;
export const sents = ['/fr/contact/sent', '/en/contact/sent'] as const;
export const pages = [...homes, ...legals, ...contacts, ...sents] as const;

// Frames from a timer, `ms` apart, however slowly the browser paints.
export async function framesEvery(page: Page, ms: number): Promise<void> {
    await page.addInitScript((delay) => {
        window.requestAnimationFrame = (callback): number =>
            window.setTimeout(() => {
                callback(performance.now());
            }, delay);
        window.cancelAnimationFrame = (handle): void => {
            window.clearTimeout(handle);
        };
    }, ms);
}

// The tests' browser draws without a graphics card, so its frames may read as those of a weak device, which
// goes without the hologram. These make it a strong one.
export async function onStrongDevice(page: Page): Promise<void> {
    await framesEvery(page, 16);
}

// The tests' browser is told to draw without a graphics card, so it doesn't count that as a caveat: one that does.
export async function withoutGraphicsCard(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const { prototype } = HTMLCanvasElement;
        const get: (kind: string, options?: object) => unknown = Reflect.get(
            prototype,
            'getContext',
        );
        prototype.getContext = function (
            this: HTMLCanvasElement,
            kind: string,
            options: WebGLContextAttributes = {},
        ) {
            return options.failIfMajorPerformanceCaveat
                ? null
                : get.call(this, kind, options);
        } as typeof prototype.getContext;
    });
}

// A browser that has no WebGL2.
export async function withoutWebGL(page: Page): Promise<void> {
    await page.addInitScript(() => {
        const { prototype } = HTMLCanvasElement;
        const get: (kind: string, options?: object) => unknown = Reflect.get(
            prototype,
            'getContext',
        );
        prototype.getContext = function (
            this: HTMLCanvasElement,
            kind: string,
            options?: object,
        ) {
            return kind === 'webgl2' ? null : get.call(this, kind, options);
        } as typeof prototype.getContext;
    });
}

// A browser that draws no picture at all, moving or still, on any device: without a graphics card, the hologram
// can hold a busy machine's page for seconds, and a bomb with it.
export async function withoutPictures(page: Page): Promise<void> {
    await page.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = (): null => null;
    });
}

// The dock is hidden until the game has started (fonts, first paint, the script): a test run
// before that would skip it, axe included. A page without a game has none.
export async function open(page: Page, path: string): Promise<void> {
    await page.goto(path);
    if ((await page.locator('.dock').count()) > 0) {
        await page.locator('.dock[data-ready]').waitFor({ state: 'visible' });
    }
}
