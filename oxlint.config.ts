import { defineConfig } from '@apify/oxlint-config';

export default defineConfig({
    ignorePatterns: ['**/node_modules', '**/dist', 'coverage'],
    categories: {
        correctness: 'error',
    },
    rules: {
        'no-param-reassign': 'off',
        // The preset enables these as `typescript/*` and turns the base rule off. Oxlint treats both names
        // as one rule, so the later `off` wins and they have to be enabled again here.
        'no-shadow': 'error',
        'no-useless-constructor': 'error',
        'default-param-last': 'error',
        'no-empty-function': 'error',
        'consistent-return': 'error',
        'dot-notation': 'error',
    },
    overrides: [
        {
            files: ['test/**'],
            rules: {
                'consistent-return': 'off',
                'no-empty-function': 'off',
                'jest/no-conditional-expect': 'off',
                'vitest/no-conditional-expect': 'off',
                'vitest/no-conditional-tests': 'off',
                'vitest/expect-expect': 'off',
                'vitest/valid-title': 'off',
            },
        },
        {
            // Plain JavaScript outside any tsconfig, as before the type-aware rules do not apply.
            files: ['examples/**'],
            rules: {
                'typescript/no-floating-promises': 'off',
                'no-empty-function': 'off',
            },
        },
    ],
});
