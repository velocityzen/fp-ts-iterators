import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    coverage: {
      include: ["lib/**/*.ts"],
    },
    typecheck: {
      enabled: true,
      // covers lib and tests; tsconfig.json only covers lib
      tsconfig: "./tsconfig.eslint.json",
    },
  },
});
