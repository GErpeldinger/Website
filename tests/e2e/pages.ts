import type { Page } from '@playwright/test';

// Every page the app serves (bin/console debug:router): the home page, once per locale. `/`
// only redirects to one of them, and the error preview exists in dev only.
export const pages = ['/fr/', '/en/'] as const;

// The dock is hidden until the game has started (fonts, first paint, the script): a test run
// before that would skip it, axe included.
export async function open(page: Page, path: string): Promise<void> {
    await page.goto(path);
    await page.locator('.dock[data-ready]').waitFor({ state: 'visible' });
}
