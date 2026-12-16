import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      // The domain core runs without a DOM, so a browser global there fails its tests.
      { test: { name: "domain", include: ["src/domain/**/*.test.ts"], environment: "node" } },
      {
        test: {
          name: "ui",
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: ["src/domain/**"],
          environment: "jsdom",
          setupFiles: ["src/test-setup.ts"],
        },
      },
      { test: { name: "backend", include: ["amplify/**/*.test.ts"], environment: "node" } },
    ],
    coverage: {
      provider: "v8",
      include: ["src/domain/**/*.ts"],
      thresholds: { perFile: true, lines: 90, branches: 90, functions: 90, statements: 90 },
    },
  },
});
