import type { KnipConfig } from 'knip';

// Unused files, exports and npm packages. The controllers and the behaviours are found by
// import.meta.glob, which knip can't follow: they are entries, so their own exports are not checked.
const config: KnipConfig = {
    // A `!` marks what ships: `--production` then lists what only the tests use.
    entry: [
        'assets/controllers/*_controller.ts!',
        'assets/game/activities/*/*.ts!',
        'config/tools/*.ts',
        'tests/**/*.{test,spec}.ts',
    ],
    project: ['assets/**/*.ts!', 'config/tools/*.ts', 'tests/**/*.ts'],
    // Read as text by tests/eslint/architecture.ts.
    ignore: ['tests/eslint/fixtures/**'],
    // The fonts are reached by path from fonts.css, and Prettier is run by the Makefile.
    ignoreDependencies: ['@fontsource/baloo-2', 'prettier'],
    stryker: { config: 'config/tools/stryker.config.json' },
};

export default config;
