import { defineConfig } from "vitest/config";

// Each test file boots PGlite with pgvector and runs all migrations, which can
// exceed the 5 s default when many files run in parallel.
export default defineConfig({
  test: { testTimeout: 30_000, hookTimeout: 30_000 },
});
