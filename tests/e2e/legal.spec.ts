import { expect, test } from '@playwright/test';
import { homes, legals, open } from './pages.ts';

// What the legal page says of the site, and the page itself without its script.

test('the site keeps nothing in the browser and asks no other site for anything', async ({
    page,
    context,
    baseURL,
}) => {
    const elsewhere: string[] = [];
    page.on('request', (request) => {
        if (!request.url().startsWith(`${String(baseURL)}/`)) {
            elsewhere.push(request.url());
        }
    });
    await open(page, homes[0]);
    // A bomb, so that the page reports it: not to the server, as board.spec.ts counts there.
    await page.route('**/counts', (route) => route.abort());
    const reported = page.waitForRequest('**/counts');
    await page.getByRole('button', { name: 'Bombe' }).click();
    await page.mouse.click(200, 200);
    await reported;
    await open(page, legals[0]);

    expect(elsewhere).toEqual([]);
    expect(await context.cookies()).toEqual([]);
    expect(
        await page.evaluate(() => localStorage.length + sessionStorage.length),
    ).toBe(0);
});

for (const tool of ['Bomb', 'Tornado']) {
    test(`the link to it opens with the ${tool} in hand`, async ({ page }) => {
        await open(page, homes[1]);
        await page.getByRole('button', { name: tool }).click();
        await page.getByRole('link', { name: 'Legal notice' }).click();
        await expect(page).toHaveURL(legals[1]);
    });
}

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    for (const [i, path] of legals.entries()) {
        test(`${path} is reached from the home page, read, and left`, async ({
            page,
        }) => {
            const home = homes[i] ?? '';
            await page.goto(home);
            await page.locator(`a[href="${path}"]`).click();
            await expect(page).toHaveURL(path);
            await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
            await expect(page.getByText('OVH SAS')).toBeVisible();
            await page.locator(`main a[href="${home}"]`).click();
            await expect(page).toHaveURL(home);
        });
    }
});
