import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts", "eslint-rules/**/*.cjs"],
      reporter: ["text", "lcov"],
      reportsDirectory: "coverage"
    }
  }
});
