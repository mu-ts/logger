import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['spec/**/*.{test,spec}.ts'],
    exclude: ['node_modules', 'lib', 'coverage', '.build'],
    environment: 'node',
    globals: false,
    silent: 'passed-only',
    pool: 'forks',
    isolate: true,
    testTimeout: 10000,
    hookTimeout: 10000,
    typecheck: {
      enabled: false,
    },
    reporters: ['default', ['junit', { outputFile: './coverage/junit.xml' }]],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'cobertura', 'json'],
      reportsDirectory: './coverage',
      include: ['src/**/*.ts'],
      thresholds: {
        'lines': 97,
        'branches': 82,
        'functions': 100,
        'statements': 94,
        'src/emit/emf.ts': {
          branches: 78,
          lines: 96,
          statements: 96,
          functions: 100,
        },
        'src/metrics/EmfMetrics.ts': {
          branches: 60,
          lines: 85,
          statements: 85,
          functions: 100,
        },
      },
    },
  },
});
