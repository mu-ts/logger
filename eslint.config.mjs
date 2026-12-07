import importX from 'eslint-plugin-import-x';
import js from '@eslint/js';
import security from 'eslint-plugin-security';
import sonarjs from 'eslint-plugin-sonarjs';
import stylistic from '@stylistic/eslint-plugin';
import tseslint from 'typescript-eslint';

const importOrderBase = {
  groups: ['builtin', 'external', 'internal', ['parent', 'sibling'], 'index'],
  'newlines-between': 'always',
  alphabetize: { order: 'asc', caseInsensitive: true },
};

export default tseslint.config(
  js.configs.recommended,
  stylistic.configs.recommended,
  security.configs.recommended,
  sonarjs.configs.recommended,
  importX.flatConfigs.recommended,
  importX.flatConfigs.typescript,
  ...tseslint.configs.recommendedTypeChecked,
  {
    ignores: [
      '**/.cache/**',
      'node_modules/**',
      'dist/**',
      'coverage/**',
      '.nyc_output/**',
      'lib/**',
      '.build/**',
      'spec/**',
      'eslint.config.mjs',
      // Agent verification harnesses are plain Node CJS outside tsconfig.
      '.cursor/**',
    ],
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        ecmaVersion: 2022,
        sourceType: 'module',
        project: './tsconfig.json',
      },
    },
    plugins: { '@typescript-eslint': tseslint.plugin },
    settings: {
      'import-x/parsers': {
        '@typescript-eslint/parser': ['.js', '.ts'],
      },
      'import-x/resolver': {
        typescript: {
          alwaysTryTypes: true,
          project: './tsconfig.json',
        },
        node: {
          extensions: ['.js', '.ts'],
        },
      },
    },
    rules: {
      '@stylistic/brace-style': ['error', '1tbs', { allowSingleLine: true }],
      '@stylistic/member-delimiter-style': [
        'error',
        {
          multiline: {
            delimiter: 'semi',
            requireLast: true,
          },
          multilineDetection: 'brackets',
          overrides: {
            interface: {
              multiline: {
                delimiter: 'semi',
                requireLast: true,
              },
            },
          },
          singleline: {
            delimiter: 'semi',
          },
        },
      ],
      '@stylistic/semi': ['error', 'always'],
      '@stylistic/object-curly-spacing': ['error', 'always'],
      'no-undef': 'off',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': 'warn',
      'sonarjs/no-nested-functions': 'warn',
      // sonarjs 4.2 flags every non-test src file; vitest already fails on an empty test file.
      'sonarjs/no-empty-test-file': 'off',
      'sonarjs/no-commented-code': 'warn',
      'sonarjs/fixme-tag': 'warn',
      'sonarjs/no-dead-store': 'warn',
      'sonarjs/todo-tag': 'warn',
      'sonarjs/cognitive-complexity': 'warn',
      'sonarjs/no-ignored-exceptions': 'warn',
      'sonarjs/no-undefined-argument': 'warn',
      'sonarjs/function-return-type': 'warn',
      'import-x/order': [
        'error',
        {
          ...importOrderBase,
          pathGroupsExcludedImportTypes: [],
          pathGroups: [
            { pattern: '@authvia-v3/**', group: 'external', position: 'before' },
            { pattern: '@mu-ts/**', group: 'external', position: 'before' },
            { pattern: '@aws-sdk/**', group: 'external', position: 'before' },
          ],
        },
      ],
      'import-x/newline-after-import': 'error',
      'import-x/no-duplicates': 'error',
      'import-x/no-unresolved': 'error',
      'import-x/named': 'error',
      'import-x/namespace': 'error',
      'import-x/default': 'error',
      'import-x/export': 'error',
      '@typescript-eslint/no-namespace': 'off',
      'sonarjs/different-types-comparison': 'off',
    },
  },
  {
    files: ['vitest.config.mts'],
    extends: [tseslint.configs.disableTypeChecked],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
);
