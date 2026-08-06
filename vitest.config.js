import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.js';

// Merged with the app's Vite config so component tests get the same React and
// Tailwind transforms the real build uses.
export default mergeConfig(
  viteConfig,
  defineConfig({
    // The React plugin configures the automatic JSX runtime for the client
    // build, but Vitest transforms through the SSR pipeline, which does not pick
    // it up — without this, JSX in tests compiles to `React.createElement` and
    // every render throws "React is not defined".
    esbuild: { jsx: 'automatic', jsxImportSource: 'react' },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.js'],
      css: true,
      restoreMocks: true,
      // The full-flow test drives ~40 user-event interactions, each of which
      // waits out its own timers. That fits in 5s normally but not under v8
      // coverage instrumentation, so the ceiling is raised rather than the test
      // being trimmed.
      testTimeout: 30_000,
      coverage: {
        provider: 'v8',
        reporter: ['text', 'html', 'lcov'],
        include: ['src/**/*.{js,jsx}'],
        exclude: [
          'src/**/*.test.{js,jsx}',
          'src/test/**',
          'src/main.jsx',
          'src/**/index.js',
          // Type declarations only — JSDoc typedefs plus `export {}`. There is
          // no runtime behaviour here to exercise, and the types it declares are
          // checked by `npm run typecheck`, not by tests.
          'src/domain/types.js',
        ],
        // The domain layer is the money math: nothing in it may go unexercised.
        thresholds: {
          lines: 85,
          functions: 85,
          branches: 85,
          statements: 85,
          'src/domain/**/*.js': {
            lines: 100,
            functions: 100,
            branches: 100,
            statements: 100,
          },
        },
      },
    },
  }),
);
