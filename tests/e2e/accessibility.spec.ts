import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { open, pages } from './pages.ts';

for (const path of pages) {
    test(`${path} has no axe violation`, async ({ page }) => {
        await open(page, path);
        const results = await new AxeBuilder({ page }).analyze();
        expect(results.violations).toEqual([]);
    });
}
