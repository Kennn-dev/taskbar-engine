import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "plugins-dev/tests/**/*.test.js"],
    environment: "node",
  },
});
