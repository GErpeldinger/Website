import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { pureModules } from './game-modules.ts';
import { NearestFirst } from './nearest-first.ts';

// The root is explicit so the config works wherever the file lives and wherever Stryker runs it from.
const root = fileURLToPath(new URL('../..', import.meta.url));

// The tests mirror the sources (tests/assets/game/clock/clock.test.ts tests
// assets/game/clock/clock.ts). The pure game modules run in plain Node, so a DOM global fails
// there as it does under tsconfig.game.json. Every other test gets a DOM, so a test in a new
// folder runs too.
const pure = `tests/assets/game/{${pureModules.join(',')}}/**/*.test.ts`;

// A test that plays whole games or journeys takes seconds, and five times that on a busy CI machine: Vitest's 5 s
// would fail it there. Stryker counts such a failure as a kill, so only its own timeout (timeoutMS) ends a run.
const isMutating = process.env.STRYKER_MUTATOR_WORKER !== undefined;
const patience = isMutating
    ? { testTimeout: 300_000, hookTimeout: 300_000 }
    : { testTimeout: 120_000 };
// Whole seeded games: each covers nearly all of the game, so nearly every mutant would replay them all.
const games = isMutating ? ['tests/assets/game/play/**'] : [];

export default defineConfig({
    root,
    cacheDir: '.cache/vitest',
    test: {
        ...patience,
        sequence: { sequencer: NearestFirst },
        projects: [
            {
                extends: true,
                test: {
                    name: 'game',
                    environment: 'node',
                    include: [pure],
                },
            },
            {
                // The scripts of config/tools/ and the checks on the files of the repository, in Node.
                extends: true,
                test: {
                    name: 'tools',
                    environment: 'node',
                    include: ['tests/tools/**/*.test.ts'],
                },
            },
            {
                extends: true,
                test: {
                    name: 'dom',
                    environment: 'happy-dom',
                    include: ['tests/assets/**/*.test.ts'],
                    exclude: [pure, ...games],
                    setupFiles: ['tests/assets/happy_dom.ts'],
                },
            },
        ],
    },
});
