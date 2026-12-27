import { expect, test } from '@playwright/test';

// The owner's phone, its browser's bars shown. On an iPhone, a browser other than Safari may give
// an svh taller than that: written over the stylesheet here, as Chromium's is right.
const HEIGHT = 731;
const WRONG = 763;

test.use({ viewport: { width: 440, height: HEIGHT } });

for (const path of ['/fr/', '/fr/nowhere']) {
    test(`${path} fits the screen when the browser says svh is taller`, async ({
        page,
    }) => {
        let rewritten = 0;
        await page.route('**/*.css', async (route) => {
            const response = await route.fetch();
            const body = (await response.text()).replace(
                /([\d.]+)svh/g,
                (_, share: string) => {
                    rewritten += 1;
                    return `${String((Number(share) * WRONG) / 100)}px`;
                },
            );
            await route.fulfill({ response, body });
        });
        await page.goto(path);

        expect(rewritten).toBeGreaterThan(0);
        await expect
            .poll(() =>
                page.evaluate(() => document.documentElement.scrollHeight),
            )
            .toBe(HEIGHT);
    });
}
