import { defineConfig } from "vitest/config";

const nightly = process.env.PROPERTY_TESTS === "nightly";

export default defineConfig({
  test: {
    coverage: {
      include: ["lib/**/*.ts"],
      // just under what the tests cover: test:coverage fails if less is
      thresholds: { statements: 96, branches: 96, functions: 94, lines: 96 },
    },
    typecheck: {
      enabled: true,
      // covers lib and tests; tsconfig.json only covers lib
      tsconfig: "./tsconfig.eslint.json",
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["tests/*.test.ts"],
          // CI measures coverage on a slow machine, which makes a test up to 4
          // times as slow.
          testTimeout: 30_000,
        },
      },
      {
        extends: true,
        test: {
          name: "properties",
          include: ["tests/properties/**/*.test.ts"],
          setupFiles: ["tests/properties/setup.ts"],
          // Hegel runs every case of a property inside one test, and a hang
          // costs one deadline per shrink attempt.
          testTimeout: nightly ? 1_800_000 : 120_000,
          typecheck: { enabled: false },
        },
      },
    ],
  },
});
