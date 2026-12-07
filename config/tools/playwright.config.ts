import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: '../../tests/e2e',
    outputDir: '../../.cache/playwright',
    forbidOnly: true,
    reporter: [['list']],
    use: {
        // The php container's own network (make e2e).
        baseURL: 'https://localhost',
        // Caddy's internal CA is not in the container's trust store.
        ignoreHTTPSErrors: true,
        trace: 'retain-on-failure',
    },
    projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
