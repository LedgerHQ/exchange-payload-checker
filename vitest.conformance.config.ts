import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["conformance/**/*.conformance.ts"],
    environment: "node",
    // A test runs the CLI up to a thousand times.
    testTimeout: 120_000,
  },
});
