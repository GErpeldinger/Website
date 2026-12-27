import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import { architecture } from './eslint.architecture.ts';

// Type-aware rules read the same projects as `tsc`.
const projects = [
    './tsconfig.json',
    './tsconfig.node.json',
    './tsconfig.e2e.json',
];

export default defineConfig(
    globalIgnores(['public/build/', 'tests/eslint/fixtures/']),
    js.configs.recommended,
    tseslint.configs.strictTypeChecked,
    tseslint.configs.stylisticTypeChecked,
    {
        languageOptions: {
            parserOptions: {
                project: projects,
                tsconfigRootDir: import.meta.dirname,
            },
        },
        rules: {
            '@typescript-eslint/consistent-type-imports': 'error',
            '@typescript-eslint/explicit-function-return-type': 'error',
            '@typescript-eslint/no-floating-promises': 'error',
            // Stimulus lifecycle hooks are empty until a controller needs them.
            '@typescript-eslint/no-empty-function': 'off',
        },
    },
    {
        // Matter types Vector as a class, but its API takes and returns plain { x, y } objects, and
        // the rule has no option to exempt one class: it is off where the code handles Matter.
        files: [
            'assets/game/physics/**',
            'tests/assets/game/{physics,motor,monkey}/**',
        ],
        rules: {
            '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
        },
    },
    {
        // A longer source holds several responsibilities: split it (docs/architecture.md, Decisions).
        ignores: ['tests/**'],
        rules: {
            'max-lines': [
                'error',
                { max: 450, skipBlankLines: true, skipComments: true },
            ],
        },
    },
    {
        // Every branch is tested (mutation testing), so the CRAP score comes down to the complexity.
        files: ['assets/**/*.ts'],
        rules: { complexity: ['error', 15] },
    },
    {
        // Still to split. The limit is the worst function of the two: it only goes down.
        files: [
            'assets/game/activities/monkey/search.ts',
            'assets/game/activities/monkey/rebuild/tidy.ts',
        ],
        rules: { complexity: ['error', 39] },
    },
    {
        // One case per request the Motor knows: the whole switch counts as one branch.
        files: ['assets/game/motor/moves.ts'],
        rules: { complexity: ['error', { max: 15, variant: 'modified' }] },
    },
    architecture,
    // Last: switches off every rule that would fight Prettier.
    prettier,
);
